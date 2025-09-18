import React, { useEffect, useState } from "react";
import { FuseScrollbars } from "@fuse";
import { withRouter } from "react-router-dom";
import * as Actions from "../store/actions";
import { useSelector } from "react-redux";
import { useLazyQuery } from "@apollo/react-hooks";
import { MDText } from "i18n-react";
import i18n from "../i18n";
import {
  onReporterVehicleStatsModified,
  GetFleetStatistics,
} from "../gql/VehicleStats";

function VehicleStatssTable(props) {
  const gqlVehicle = GetFleetStatistics();
  const [readVehicle, readVehicleResult] = useLazyQuery(gqlVehicle.query, {
    fetchPolicy: gqlVehicle.fetchPolicy,
  });
  const user = useSelector(({ auth }) => auth.user);
  const T = new MDText(i18n.get(user.locale));

  useEffect(() => {
    readVehicle({ variables: { id: "jhones" } });
  }, []);

  useEffect(() => {
    if (readVehicleResult.data) {
      console.log("data:::", readVehicleResult.data.GetFleetStatistics);
    }
  }, [readVehicleResult]);

  return (
    <div className="w-full flex flex-col">
      <FuseScrollbars className="flex-grow overflow-x-auto"></FuseScrollbars>
    </div>
  );
}

export default withRouter(VehicleStatssTable);
