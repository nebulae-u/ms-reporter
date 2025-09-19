"use strict";

const { iif, of, Subject, Observable, from } = require("rxjs");
const {
  tap,
  map,
  bufferTime,
  filter,
  mergeMap,
  last,
  toArray,
  concatMap,
} = require("rxjs/operators");
const { ConsoleLogger } = require("@nebulae/backend-node-tools").log;
const { brokerFactory } = require("@nebulae/backend-node-tools").broker;
const broker = brokerFactory();
const MATERIALIZED_VIEW_TOPIC = "emi-gateway-materialized-view-updates";

const VehicleStatsDA = require("./data-access/VehicleStatsDA");
/**
 * Singleton instance
 * @type { VehicleStatsES }
 */
let instance;

class VehicleStatsES {
  constructor() {
    this.events$ = new Subject();
  }

  /**
   * Generates and returns an object that defines the Event-Sourcing events handlers.
   *
   * The map is a relationship of: AGGREGATE_TYPE VS { EVENT_TYPE VS  { fn: rxjsFunction, instance: invoker_instance } }
   *
   * ## Example
   *  { "User" : { "UserAdded" : {fn: handleUserAdded$, instance: classInstance } } }
   */
  generateEventProcessorMap() {
    return {
      VehicleStats: {
        VehicleStatsModified: {
          fn: instance.handleVehicleStatsModified$,
          instance,
          processOnlyOnSync: true,
        },
      },
      Vehicle: {
        VehicleGenerated: {
          fn: instance.handleVehicleModified$,
          instance,
          processOnlyOnSync: false,
        },
      },
    };
  }

  handleVehicleModified$({ etv, aid, av, data, user, timestamp }) {
    // mappers por versión
    const aggregateDataMapper = {
      0: () => {
        throw new Error("etv 0 is not an option");
      },
      1: (eventData) => {
        // Creamos un nuevo objeto sin modType
        const { modType, ...rest } = eventData;
        return rest;
      },
    };

    const aggregateData = aggregateDataMapper[etv](data);

    return new Observable((subscriber) => {
      this.events$.next(aggregateData), mergeMap(() => of(null));
    });
  }

  processBatch$() {
    return this.events$.pipe(
      // Acumula eventos durante 1000ms
      bufferTime(1000),
      // Solo continúa si el lote tiene eventos
      filter((buffer) => buffer.length > 0),
      mergeMap((batches) => {
        const agIds = batches.map((i) => i.id);
        return VehicleStatsDA.getProcessedAids$(
          agIds,
          "processed_vehicles"
        ).pipe(
          map((processedAids) =>
            processedAids
              .map((aid) => batches.find((item) => item.id === aid))
              .filter(Boolean)
          )
        );
      }),
      tap((data) => {
        console.log(data);
      }),
      filter((batch) => batch.length > 0),
      // Procesa el lote de nuevos vehículos
      mergeMap((newVehicles) => {
        ConsoleLogger.i(
          `Processing batch of ${newVehicles.length} new vehicles`
        );
        // Realiza la actualización atómica y luego inserta los AIDs
        return from(newVehicles).pipe(
          concatMap((vehicle) =>
            VehicleStatsDA.updateFleeStats$(
              "jhones",
              vehicle,
              "fleet_statistics"
            )
          ),
          last()
        );
      }),
      mergeMap((newStats) =>
        // Envía las estadísticas actualizadas por WebSockets
        broker.send$(
          MATERIALIZED_VIEW_TOPIC,
          `ReporterVehicleStatsModified`,
          newStats
        )
      )
    );
  }

  /**
   * Using the VehicleStatsModified events restores the MaterializedView
   * This is just a recovery strategy
   * @param {*} VehicleStatsModifiedEvent VehicleStats Modified Event
   */
  handleVehicleStatsModified$({ etv, aid, av, data, user, timestamp }) {
    const aggregateDataMapper = [
      /*etv=0 mapper*/ () => {
        throw new Error("etv 0 is not an option");
      },
      /*etv=1 mapper*/ (eventData) => {
        return { ...eventData, modType: undefined };
      },
    ];
    delete aggregateDataMapper.modType;
    const aggregateData = aggregateDataMapper[etv](data);
    return iif(
      () => data.modType === "DELETE",
      VehicleStatsDA.deleteVehicleStats$(aid),
      VehicleStatsDA.updateVehicleStatsFromRecovery$(aid, aggregateData, av)
    ).pipe(
      tap(() =>
        ConsoleLogger.i(
          `VehicleStatsES.handleVehicleStatsModified: ${data.modType}: aid=${aid}, timestamp=${timestamp}`
        )
      )
    );
  }
}

/**
 * @returns {VehicleStatsES}
 */
module.exports = () => {
  if (!instance) {
    instance = new VehicleStatsES();
    ConsoleLogger.i(`${instance.constructor.name} Singleton created`);

    // Inicia el procesamiento de lotes al crear la instancia
    instance.processBatch$().subscribe(
      () => {},
      (error) => ConsoleLogger.e(`Batch processing error: ${error.message}`),
      () => ConsoleLogger.i(`Batch processing complete`)
    );
  }
  return instance;
};
