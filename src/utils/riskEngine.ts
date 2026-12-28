import { MAX_LOCAL_BASIN_DISTANCE_M } from '../data/ensenadaLayers';
import type {
  ElevationCrossSample,
  HazardDominant,
  RiskAssessment,
  RiskLevel,
  SlopeZoneMatch,
  WaterwayDistanceResult,
} from '../types/gis';

export function evaluateHydroRisk(params: {
  rainfallMm: number;
  sample: ElevationCrossSample;
  waterway: WaterwayDistanceResult | null;
  inSlopeZone: SlopeZoneMatch | null;
}): RiskAssessment {
  const { rainfallMm, sample, waterway, inSlopeZone } = params;
  const elevM = sample.center.elev;
  const slopePct = sample.slopePct;
  const rawDistM = waterway ? waterway.distanceM : 9999;
  const withinLocalBasin = Boolean(
    waterway && (waterway.insideChannel || rawDistM <= MAX_LOCAL_BASIN_DISTANCE_M)
  );
  const distM = withinLocalBasin ? rawDistM : 9999;
  const insideChannel = waterway?.insideChannel ?? false;

  // Rainfall amplification factor (0.05 at 0mm up to 1.0 at >= 100mm)
  const rainFactor = Math.min(1, Math.max(0, rainfallMm / 100));
  const rainIntensityTier =
    rainfallMm >= 75
      ? 'tormenta extrema'
      : rainfallMm >= 40
        ? 'lluvia fuerte'
        : rainfallMm >= 15
          ? 'lluvia moderada'
          : 'precipitación ligera o nula';

  // --- 1. FLOOD HAZARD SCORE (0–100) ---
  let proximityScore = 0;
  if (!withinLocalBasin) {
    // Do NOT attribute flood risk to an unrelated arroyo from another sub-basin (> 2.5 km)
    proximityScore = 0.08;
  } else if (insideChannel || distM <= 50) proximityScore = 1.0;
  else if (distM <= 150) proximityScore = 0.85;
  else if (distM <= 300) proximityScore = 0.65;
  else if (distM <= 600) proximityScore = 0.42;
  else if (distM <= 1100) proximityScore = 0.24;
  else proximityScore = 0.12;

  let lowElevScore = 0;
  if (elevM <= 8) lowElevScore = 1.0;
  else if (elevM <= 20) lowElevScore = 0.8;
  else if (elevM <= 40) lowElevScore = 0.55;
  else if (elevM <= 80) lowElevScore = 0.28;
  else lowElevScore = 0.1;

  const floodSusceptibility = proximityScore * 0.68 + lowElevScore * 0.32;
  const floodScore = Math.round(
    Math.min(100, floodSusceptibility * (18 + rainFactor * 92))
  );

  // --- 2. LANDSLIDE HAZARD SCORE (0–100) ---
  let slopeScore = 0;
  if (slopePct >= 28) slopeScore = 1.0;
  else if (slopePct >= 18) slopeScore = 0.82;
  else if (slopePct >= 12) slopeScore = 0.6;
  else if (slopePct >= 7) slopeScore = 0.35;
  else if (slopePct >= 3) slopeScore = 0.15;
  else slopeScore = 0.04;

  const zoneBonus = inSlopeZone ? 0.22 : 0;
  const landslideSusceptibility = Math.min(1, slopeScore * 0.88 + zoneBonus);
  const landslideScore = Math.round(
    Math.min(100, landslideSusceptibility * (14 + rainFactor * 96))
  );

  // --- 3. COMPOSITE DECISION ---
  const combinedMax = Math.max(floodScore, landslideScore);
  const synergisticBonus = floodScore >= 45 && landslideScore >= 45 ? 10 : 0;
  const score = Math.round(Math.min(100, combinedMax + synergisticBonus));

  let level: RiskLevel = 'BAJO';
  let label = 'Riesgo Bajo';
  if (score >= 66) {
    level = 'CRITICO';
    label = 'Riesgo Crítico';
  } else if (score >= 36) {
    level = 'MEDIO';
    label = 'Riesgo Medio';
  }

  let dominant: HazardDominant = 'MINIMO';
  let dominantLabel = 'Sin amenaza relevante';
  if (level !== 'BAJO') {
    if (floodScore >= 45 && landslideScore >= 45 && Math.abs(floodScore - landslideScore) <= 18) {
      dominant = 'COMBINADO';
      dominantLabel = 'Inundación y deslave';
    } else if (floodScore >= landslideScore) {
      dominant = 'INUNDACION';
      dominantLabel = 'Inundación pluvial / fluvial';
    } else {
      dominant = 'DESLAVE';
      dominantLabel = 'Deslave / remoción en masa';
    }
  } else if (floodScore >= 20 || landslideScore >= 20) {
    dominant = floodScore >= landslideScore ? 'INUNDACION' : 'DESLAVE';
    dominantLabel =
      dominant === 'INUNDACION'
        ? 'Exposición baja a escurrimiento'
        : 'Exposición baja por pendiente';
  }

  // Trigger tags for transparent technical reasoning
  const triggers: string[] = [];
  if (rainfallMm >= 75) triggers.push(`Acumulado extremo (${rainfallMm.toFixed(0)} mm)`);
  else if (rainfallMm >= 40) triggers.push(`Acumulado fuerte (${rainfallMm.toFixed(0)} mm)`);
  else if (rainfallMm >= 15) triggers.push(`Lluvia moderada (${rainfallMm.toFixed(0)} mm)`);

  if (!withinLocalBasin) {
    triggers.push('Sin cauce local cargado (< 2.5 km)');
  } else if (insideChannel) {
    triggers.push('Ubicación dentro de cauce/polígono inundable');
  } else if (distM <= 200) {
    triggers.push(`Proximidad crítica a cauce (${Math.round(distM)} m)`);
  } else if (distM <= 500) {
    triggers.push(`Cercanía moderada a cauce (${Math.round(distM)} m)`);
  }

  if (elevM <= 18) triggers.push(`Cota baja costera (${elevM.toFixed(1)} msnm)`);
  if (slopePct >= 18) triggers.push(`Pendiente pronunciada (${slopePct.toFixed(1)}%)`);
  else if (slopePct >= 10) triggers.push(`Pendiente moderada (${slopePct.toFixed(1)}%)`);
  if (inSlopeZone) triggers.push(`Dentro de polígono: ${inSlopeZone.name}`);

  // Hydrologically coherent technical diagnosis sentence
  const cauceRef = withinLocalBasin && waterway
    ? insideChannel
      ? `dentro del polígono o eje de ${waterway.nearestName}`
      : `a ${Math.round(distM)} m de ${waterway.nearestName}`
    : 'sin cauce registrado dentro de su subcuenca (< 2.5 km); carga los cauces locales de OpenStreetMap para mayor precisión';

  const zoneRef = inSlopeZone ? ` y dentro de la zona de ladera "${inSlopeZone.name}"` : '';

  let diagnosis = '';
  if (level === 'CRITICO') {
    diagnosis =
      `Bajo un escenario de ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm), este punto a ` +
      `${elevM.toFixed(1)} msnm con pendiente de ${slopePct.toFixed(1)}% (${sample.slopeDeg.toFixed(1)}°), ` +
      `${cauceRef}${zoneRef}, alcanza un umbral crítico por ${dominantLabel.toLowerCase()}.`;
  } else if (level === 'MEDIO') {
    diagnosis =
      `Con ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm), el terreno a ${elevM.toFixed(1)} msnm ` +
      `y pendiente de ${slopePct.toFixed(1)}% (${cauceRef}${zoneRef}) presenta vulnerabilidad ` +
      `moderada frente a ${dominantLabel.toLowerCase()}, susceptible a escalar si persiste la precipitación.`;
  } else {
    diagnosis =
      `Con ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm), la ubicación a ${elevM.toFixed(1)} msnm ` +
      `con pendiente de ${slopePct.toFixed(1)}% (${cauceRef}${zoneRef}) mantiene condiciones estables ` +
      `y margen operativo seguro para la población.`;
  }

  // Exactly 2 prioritized operational actions for Protección Civil
  let actions: [string, string];
  if (level === 'CRITICO') {
    if (dominant === 'INUNDACION') {
      actions = [
        'Cerrar preventivamente los vados y cruces viales próximos al cauce y desplegar señalización física de desvío para evitar vehículos varados.',
        'Activar perifoneo y evacuación preventiva de viviendas en cota baja hacia el refugio temporal más cercano, manteniendo vigilancia del tirante hidráulico.',
      ];
    } else if (dominant === 'DESLAVE') {
      actions = [
        'Acordonar el pie y la corona del talud con cinta de restricción y evacuar de forma inmediata edificaciones asentadas sobre la ladera saturada.',
        'Enviar brigada geotécnica para inspeccionar grietas de tensión, muros de contención y escurrimientos concentrados; cortar accesos si continúa lloviendo.',
      ];
    } else {
      actions = [
        'Establecer cierre perimetral inmediato por amenaza simultánea de avenida súbita y deslizamiento, priorizando la evacuación preventiva de residentes.',
        'Coordinar puesto de mando con Bomberos y Obras Públicas para maquinaria de desazolve, rescate acuático y monitoreo continuo del talud.',
      ];
    }
  } else if (level === 'MEDIO') {
    if (dominant === 'INUNDACION') {
      actions = [
        'Desplegar patrullaje preventivo en cruces del arroyo y verificar que rejillas pluviales y drenajes estén libres de basura y arrastre vegetal.',
        'Emitir aviso de precaución a vecinos de la zona baja para resguardar vehículos y documentos ante posibles encharcamientos o repuntes del caudal.',
      ];
    } else if (dominant === 'DESLAVE') {
      actions = [
        'Realizar inspección visual preventiva de laderas, bardas y cortes de camino para detectar desprendimientos menores o infiltración excesiva.',
        'Alertar a las familias de la pendiente media sobre rutas de evacuación y mantener lista la comunicación directa con el 9-1-1 ante ruidos o grietas.',
      ];
    } else {
      actions = [
        'Mantener rondines preventivos en la confluencia de ladera y cauce, restringiendo el tránsito peatonal no esencial en zonas de escurrimiento.',
        'Preparar equipo de bombeo y señalización vial en reserva en caso de que el acumulado supere los 60 mm en las próximas horas.',
      ];
    }
  } else {
    actions = [
      'Mantener monitoreo ordinario de pronósticos meteorológicos y confirmar la disponibilidad operativa de líneas de reporte ciudadano (9-1-1).',
      'Ejecutar recorridos rutinarios de limpieza preventiva en cunetas y desagües locales para conservar la capacidad hidráulica del sector.',
    ];
  }

  return {
    level,
    label,
    score,
    floodScore,
    landslideScore,
    dominant,
    dominantLabel,
    diagnosis,
    actions,
    triggers,
  };
}
