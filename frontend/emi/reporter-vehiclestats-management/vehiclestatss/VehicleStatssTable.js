import React, { useEffect, useState } from "react";
import { withRouter } from "react-router-dom";
import { useSelector } from "react-redux";
import { useLazyQuery, useSubscription } from "@apollo/react-hooks";
import { MDText } from "i18n-react";
import i18n from "../i18n";
import {
  onReporterVehicleStatsModified,
  GetFleetStatistics,
} from "../gql/VehicleStats";

import Dashboard from "../components/Dashboard";

function VehicleStatssTable(props) {
  const gqlVehicle = GetFleetStatistics();
  const [readVehicle, { loading, data, error }] = useLazyQuery(
    gqlVehicle.query,
    {
      fetchPolicy: gqlVehicle.fetchPolicy,
    }
  );
  const user = useSelector(({ auth }) => auth.user);
  const T = new MDText(i18n.get(user.locale));
  const { data: newData } = useSubscription(
    ...onReporterVehicleStatsModified({ id: "jhones" })
  );
  const [stats, setStats] = useState(null);

  useEffect(() => {
    readVehicle({ variables: { id: "jhones" } });
  }, []);

  useEffect(() => {
    if (data && data.GetFleetStatistics) {
      setStats(data.GetFleetStatistics);
    }
  }, [data]);

  useEffect(() => {
    if (newData && newData.ReporterVehicleStatsModified) {
      setStats(newData.ReporterVehicleStatsModified);
    }
  }, [newData]);

  if (stats) {
    return (
      <div className="w-full flex flex-col">
        <Dashboard data={stats} />
      </div>
    );
  }
  return null;
}

export default withRouter(VehicleStatssTable);
