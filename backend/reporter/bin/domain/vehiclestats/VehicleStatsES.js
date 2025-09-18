"use strict";

const { iif, of, forkJoin } = require("rxjs");
const { tap, map, mergeMap } = require("rxjs/operators");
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
    //this.vehiclesSavedByAid = {};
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

    // if (this.vehiclesSavedByAid[aid]) {
    //   ConsoleLogger.i(`Vehicle already saved: aid=${aid}`);
    //   return of({});
    // }
    // this.vehiclesSavedByAid[aid] = true;
    return VehicleStatsDA.insertNewAid$(aid, "processed_vehicles").pipe(
      mergeMap((update) =>
        update
          ? VehicleStatsDA.updateFleeStats$(
              "jhones",
              aggregateData,
              "fleet_statistics"
            )
          : of(0)
      )
      // tap((data) => {
      //   broker.send$(
      //     MATERIALIZED_VIEW_TOPIC,
      //     `ReporterVehicleStatsModified`,
      //     data
      //   );
      // })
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
  }
  return instance;
};
