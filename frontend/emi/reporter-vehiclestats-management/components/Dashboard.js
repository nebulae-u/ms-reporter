import React from "react";
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Divider,
  Box,
} from "@material-ui/core";

const Dashboard = ({ data }) => {
  const {
    totalVehicles,
    vehiclesByType,
    vehiclesByDecade,
    vehiclesBySpeedClass,
    hpStats,
    lastUpdated,
  } = data;

  if (totalVehicles > 0)
    return (
      <Box p={3}>
        {/* Título */}
        <Typography variant="h5" gutterBottom align="center">
          🚗 DASHBOARD DE ANÁLISIS DE FLOTA
        </Typography>

        <Grid container spacing={3}>
          {/* Vehículos por Tipo */}
          <Grid item xs={12} md={4}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Vehículos por Tipo
                </Typography>
                <Divider />
                {Object.entries(vehiclesByType)
                  .toSpliced(-1, 1)
                  .map(([tipo, cantidad]) => (
                    <Typography key={tipo} variant="body1">
                      {tipo}: <b>{cantidad}</b> (
                      {((cantidad / totalVehicles) * 100).toFixed(1)}%)
                    </Typography>
                  ))}
              </CardContent>
            </Card>
          </Grid>

          {/* Vehículos por Década */}
          <Grid item xs={12} md={4}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Vehículos por Década
                </Typography>
                <Divider />
                {Object.entries(vehiclesByDecade)
                  .toSpliced(-1, 1)
                  .map(([decada, cantidad]) => (
                    <Typography key={decada} variant="body1">
                      {decada.replace("d", "")}: <b>{cantidad}</b> (
                      {((cantidad / totalVehicles) * 100).toFixed(1)}%)
                    </Typography>
                  ))}
              </CardContent>
            </Card>
          </Grid>

          {/* Potencia (HP) */}
          <Grid item xs={12} md={4}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Potencia (HP)
                </Typography>
                <Divider />
                <Typography variant="body1">
                  🔽 Mínimo: <b>{hpStats.min}</b>
                </Typography>
                <Typography variant="body1">
                  🔼 Máximo: <b>{hpStats.max}</b>
                </Typography>
                <Typography variant="body1">
                  ⚖️ Promedio: <b>{hpStats.avg && hpStats.avg.toFixed(2)}</b>
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          {/* Clasificación por Velocidad */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Clasificación por Velocidad
                </Typography>
                <Divider />
                <Typography variant="body1">
                  {"Lento (<140 km/h):"}
                  <b>{vehiclesBySpeedClass.Lento}</b> (
                  {((vehiclesBySpeedClass.Lento / totalVehicles) * 100).toFixed(
                    1
                  )}
                  %)
                </Typography>
                <Typography variant="body1">
                  Normal (140-240 km/h): <b>{vehiclesBySpeedClass.Normal}</b> (
                  {(
                    (vehiclesBySpeedClass.Normal / totalVehicles) *
                    100
                  ).toFixed(1)}
                  %)
                </Typography>
                <Typography variant="body1">
                  {"Rápido (>240 km/h):"} <b>{vehiclesBySpeedClass.Rapido}</b> (
                  {(
                    (vehiclesBySpeedClass.Rapido / totalVehicles) *
                    100
                  ).toFixed(1)}
                  %)
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Última actualización */}
        <Box mt={3} textAlign="center">
          <Typography variant="caption" color="textSecondary">
            Última actualización: {new Date(lastUpdated).toLocaleString()}
          </Typography>
        </Box>
      </Box>
    );

  return null;
};

export default Dashboard;
