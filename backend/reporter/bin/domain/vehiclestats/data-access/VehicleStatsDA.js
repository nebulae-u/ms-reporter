"use strict";

let mongoDB = undefined;
const { map, mapTo, mergeMap } = require("rxjs/operators");
const { from, Observable, defer } = require("rxjs");

const { CustomError } = require("@nebulae/backend-node-tools").error;

const CollectionName = "VehicleStats";

class VehicleStatsDA {
  static start$(mongoDbInstance) {
    return Observable.create((observer) => {
      if (mongoDbInstance) {
        mongoDB = mongoDbInstance;
        observer.next(`${this.name} using given mongo instance`);
      } else {
        mongoDB = require("../../../tools/mongo-db/MongoDB").singleton();
        observer.next(
          `${this.name} using singleton system-wide mongo instance`
        );
      }
      observer.next(`${this.name} started`);
      observer.complete();
    });
  }

  static getProcessedAids$(_ids, collectionName) {
    const collection = mongoDB.db.collection(collectionName);

    return defer(() =>
      collection.bulkWrite(
        _ids.map((_id) => ({
          updateOne: {
            filter: { _id },
            update: { $setOnInsert: { _id } },
            upsert: true,
          },
        }))
      )
    ).pipe(
      mergeMap((result) => {
        const insertedIds = Object.values(result.upsertedIds || {});
        return from([insertedIds]);
      }),
      map((newIds) => newIds)
    );
  }

  static updateFleeStats$(_id, properties, collectionName) {
    const collection = mongoDB.db.collection(collectionName);
    const { hp, type, year, topSpeed } = properties;

    // Calcular década
    const decade = Math.floor(year / 10) * 10 + "s";

    // Clasificación de velocidad
    let speedClass;
    if (topSpeed < 140) speedClass = "Lento";
    else if (topSpeed <= 240) speedClass = "Normal";
    else speedClass = "Rapido";

    // Aggregation pipeline update
    const update = [
      {
        $set: {
          totalVehicles: { $add: [{ $ifNull: ["$totalVehicles", 0] }, 1] },
          [`vehiclesByType.${type}`]: {
            $add: [{ $ifNull: [`$vehiclesByType.${type}`, 0] }, 1],
          },
          [`vehiclesByDecade.d${decade}`]: {
            $add: [{ $ifNull: [`$vehiclesByDecade.d${decade}`, 0] }, 1],
          },
          [`vehiclesBySpeedClass.${speedClass}`]: {
            $add: [{ $ifNull: [`$vehiclesBySpeedClass.${speedClass}`, 0] }, 1],
          },
          "hpStats.sum": { $add: [{ $ifNull: ["$hpStats.sum", 0] }, hp] },
          "hpStats.count": { $add: [{ $ifNull: ["$hpStats.count", 0] }, 1] },
          "hpStats.min": {
            $cond: [
              { $lt: [hp, { $ifNull: ["$hpStats.min", hp] }] },
              hp,
              { $ifNull: ["$hpStats.min", hp] },
            ],
          },
          "hpStats.max": {
            $cond: [
              { $gt: [hp, { $ifNull: ["$hpStats.max", hp] }] },
              hp,
              { $ifNull: ["$hpStats.max", hp] },
            ],
          },
          "hpStats.avg": {
            $divide: [
              { $add: [{ $ifNull: ["$hpStats.sum", 0] }, hp] },
              { $add: [{ $ifNull: ["$hpStats.count", 0] }, 1] },
            ],
          },
          lastUpdated: new Date().toISOString(),
        },
      },
    ];
    return defer(() =>
      collection.findOneAndUpdate({ _id }, update, {
        upsert: true,
        returnDocument: "after",
      })
    ).pipe(
      map(({ value }) => {
        if (value) {
          const { _id, ...data } = value;
          console.log("new doc:::", data);
          return { ...data, id: _id };
        }
        return {
          id: "",
          totalVehicles: 0,
        };
      })
    );
  }

  /**
   * Gets an user by its username
   */
  static getFleetStatistics$(id, collectionName) {
    const collection = mongoDB.db.collection(collectionName);

    const query = {
      _id: id,
    };
    return defer(() => collection.findOne(query)).pipe(
      map((res) => {
        if (res) {
          const { _id, ...resp } = res;
          return { ...resp, id: _id };
        }
        return {};
      })
    );
  }

  static generateListingQuery(filter) {
    const query = {};
    if (filter.name) {
      query["name"] = { $regex: filter.name, $options: "i" };
    }
    if (filter.organizationId) {
      query["organizationId"] = filter.organizationId;
    }
    if (filter.active !== undefined) {
      query["active"] = filter.active;
    }
    return query;
  }

  static getVehicleStatsList$(filter = {}, pagination = {}, sortInput) {
    const collection = mongoDB.db.collection(CollectionName);
    const { page = 0, count = 10 } = pagination;

    const query = this.generateListingQuery(filter);
    const projection = { name: 1, active: 1 };

    let cursor = collection
      .find(query, { projection })
      .skip(count * page)
      .limit(count);

    const sort = {};
    if (sortInput) {
      sort[sortInput.field] = sortInput.asc ? 1 : -1;
    } else {
      sort["metadata.createdAt"] = -1;
    }
    cursor = cursor.sort(sort);

    return mongoDB
      .extractAllFromMongoCursor$(cursor)
      .pipe(map((res) => ({ ...res, id: res._id })));
  }

  static getVehicleStatsSize$(filter = {}) {
    const collection = mongoDB.db.collection(CollectionName);
    const query = this.generateListingQuery(filter);
    return defer(() => collection.countDocuments(query));
  }

  /**
   * creates a new VehicleStats
   * @param {*} id VehicleStats ID
   * @param {*} VehicleStats properties
   */
  static createVehicleStats$(_id, properties, createdBy) {
    const metadata = {
      createdBy,
      createdAt: Date.now(),
      updatedBy: createdBy,
      updatedAt: Date.now(),
    };
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() =>
      collection.insertOne({
        _id,
        ...properties,
        metadata,
      })
    ).pipe(
      map(({ insertedId }) => ({ id: insertedId, ...properties, metadata }))
    );
  }

  /**
   * modifies the VehicleStats properties
   * @param {String} id  VehicleStats ID
   * @param {*} VehicleStats properties to update
   */
  static updateVehicleStats$(_id, properties, updatedBy) {
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() =>
      collection.findOneAndUpdate(
        { _id },
        {
          $set: {
            ...properties,
            "metadata.updatedBy": updatedBy,
            "metadata.updatedAt": Date.now(),
          },
        },
        {
          returnOriginal: false,
        }
      )
    ).pipe(
      map((result) =>
        result && result.value
          ? { ...result.value, id: result.value._id }
          : undefined
      )
    );
  }

  /**
   * modifies the VehicleStats properties
   * @param {String} id  VehicleStats ID
   * @param {*} VehicleStats properties to update
   */
  static updateVehicleStatsFromRecovery$(_id, properties, av) {
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() =>
      collection.updateOne(
        {
          _id,
        },
        { $set: { ...properties } },
        {
          returnOriginal: false,
          upsert: true,
        }
      )
    ).pipe(
      map((result) =>
        result && result.value
          ? { ...result.value, id: result.value._id }
          : undefined
      )
    );
  }

  /**
   * modifies the VehicleStats properties
   * @param {String} id  VehicleStats ID
   * @param {*} VehicleStats properties to update
   */
  static replaceVehicleStats$(_id, properties) {
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() => collection.replaceOne({ _id }, properties)).pipe(
      mapTo({ id: _id, ...properties })
    );
  }

  /**
   * deletes an VehicleStats
   * @param {*} _id  VehicleStats ID
   */
  static deleteVehicleStats$(_id) {
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() => collection.deleteOne({ _id }));
  }

  /**
   * deletes multiple VehicleStats at once
   * @param {*} _ids  VehicleStats IDs array
   */
  static deleteVehicleStatss$(_ids) {
    const collection = mongoDB.db.collection(CollectionName);
    return defer(() => collection.deleteMany({ _id: { $in: _ids } })).pipe(
      map(({ deletedCount }) => deletedCount > 0)
    );
  }
}
/**
 * @returns {VehicleStatsDA}
 */
module.exports = VehicleStatsDA;
