import { MAX_LOCAL_BASIN_DISTANCE_M } from '../data/ensenadaLayers';
import type {
  CliffDistanceResult,
  DownstreamExposureResult,
  ElevationCrossSample,
  HazardDominant,
  RadarPointReading,
  RiskAssessment,
  RiskLevel,
  RiskSubFactorItem,
  SlopeZoneMatch,
  SoilSaturationLevel,
  WaterwayDistanceResult,
} from '../types/gis';

/**
 * Classifies antecedent 5-day accumulated precipitation into a Soil Saturation Index.
 * > 30 mm in 5 days corresponds to High prior saturation.
 */
export function computeSoilSaturation(accumulated5dMm: number): {
  level: SoilSaturationLevel;
  label: string;
  thresholdMultiplier: number;
  pctReduction: number;
} {
  if (accumulated5dMm > 30) {
    return {
      level: 'ALTO',
      label: 'Alto',
      thresholdMultiplier: 0.6,
      pctReduction: 40,
    };
  }
  if (accumulated5dMm >= 12) {
    return {
      level: 'MEDIO',
      label: 'Medio',
      thresholdMultiplier: 0.85,
      pctReduction: 15,
    };
  }
  return {
    level: 'BAJO',
    label: 'Bajo',
    thresholdMultiplier: 1.0,
    pctReduction: 0,
  };
}

export function evaluateHydroRisk(params: {
  rainfallMm: number;
  antecedent5dMm?: number | null;
  sample: ElevationCrossSample;
  waterway: WaterwayDistanceResult | null;
  majorWaterwayRef?: WaterwayDistanceResult | null;
  majorWaterwayElevM?: number | null;
  cliffDistance?: CliffDistanceResult | null;
  inSlopeZone: SlopeZoneMatch | null;
  radarReading?: RadarPointReading | null;
  soilMoistureSurfaceM3?: number | null;
  soilMoistureRootM3?: number | null;
}): RiskAssessment {
  const {
    rainfallMm,
    antecedent5dMm = null,
    sample,
    waterway,
    majorWaterwayRef = null,
    majorWaterwayElevM = null,
    cliffDistance = null,
    inSlopeZone,
    radarReading = null,
    soilMoistureSurfaceM3 = null,
    soilMoistureRootM3 = null,
  } = params;
  const elevM = sample.center.elev;
  const slopePct = sample.slopePct;
  const rawDistM = waterway ? waterway.distanceM : 9999;
  const withinLocalBasin = Boolean(
    waterway && (waterway.insideChannel || rawDistM <= MAX_LOCAL_BASIN_DISTANCE_M)
  );
  const distM = withinLocalBasin ? rawDistM : 9999;
  const insideChannel = waterway?.insideChannel ?? false;

  // --- 0. REAL VOLUMETRIC SOIL MOISTURE MODULATED BY LOCAL RELIEF (HORN 3x3) ---
  let soilMoistureBaseM3: number | null = null;
  if (
    soilMoistureSurfaceM3 !== null &&
    Number.isFinite(soilMoistureSurfaceM3) &&
    soilMoistureRootM3 !== null &&
    Number.isFinite(soilMoistureRootM3)
  ) {
    soilMoistureBaseM3 = Number((soilMoistureSurfaceM3 * 0.4 + soilMoistureRootM3 * 0.6).toFixed(3));
  } else if (soilMoistureSurfaceM3 !== null && Number.isFinite(soilMoistureSurfaceM3)) {
    soilMoistureBaseM3 = Number(soilMoistureSurfaceM3.toFixed(3));
  } else if (soilMoistureRootM3 !== null && Number.isFinite(soilMoistureRootM3)) {
    soilMoistureBaseM3 = Number(soilMoistureRootM3.toFixed(3));
  }

  let topoMoistureDelta = 0;
  const adjReasons: string[] = [];
  if (sample.isConcaveDepression) {
    topoMoistureDelta += sample.tpiM <= -1.5 ? 0.045 : 0.028;
    adjReasons.push('retención cóncava');
  }
  if (elevM <= 15 && sample.slopeDeg < 2.5) {
    topoMoistureDelta += 0.02;
    adjReasons.push('cota baja');
  } else if (sample.slopeDeg >= 15) {
    topoMoistureDelta -= 0.035;
    adjReasons.push('drenaje en ladera');
  } else if (sample.slopeDeg >= 8) {
    topoMoistureDelta -= 0.018;
    adjReasons.push('drenaje moderado');
  }

  const soilMoistureAdjustedM3 =
    soilMoistureBaseM3 !== null
      ? Number(Math.max(0.02, Math.min(0.5, soilMoistureBaseM3 + topoMoistureDelta)).toFixed(3))
      : null;
  // Relative saturation against ~0.40 m3/m3 field saturation typical of Ensenada loam/sandy soils
  const soilMoistureRelativePct =
    soilMoistureAdjustedM3 !== null
      ? Math.round(Math.max(0, Math.min(100, (soilMoistureAdjustedM3 / 0.4) * 100)))
      : null;
  const soilMoistureAdjustmentLabel =
    soilMoistureBaseM3 === null
      ? ''
      : adjReasons.length === 0
        ? 'Sin ajuste topográfico'
        : `${topoMoistureDelta >= 0 ? '+' : ''}${topoMoistureDelta.toFixed(3)} m³/m³ (${adjReasons.join(', ')})`;

  // Soil saturation from 5-day antecedent precipitation + real adjusted soil moisture (m3/m3)
  const safe5dMm =
    antecedent5dMm !== null && Number.isFinite(antecedent5dMm) ? Math.max(0, antecedent5dMm) : 0;
  const rainSat = computeSoilSaturation(safe5dMm);
  const moistureSat: ReturnType<typeof computeSoilSaturation> =
    soilMoistureAdjustedM3 === null
      ? { level: 'BAJO', label: 'Bajo', thresholdMultiplier: 1.0, pctReduction: 0 }
      : soilMoistureAdjustedM3 >= 0.31
        ? { level: 'ALTO', label: 'Alto', thresholdMultiplier: 0.6, pctReduction: 40 }
        : soilMoistureAdjustedM3 >= 0.21
          ? { level: 'MEDIO', label: 'Medio', thresholdMultiplier: 0.85, pctReduction: 15 }
          : { level: 'BAJO', label: 'Bajo', thresholdMultiplier: 1.0, pctReduction: 0 };
  const satRank = (l: SoilSaturationLevel) => (l === 'ALTO' ? 2 : l === 'MEDIO' ? 1 : 0);
  const saturation =
    satRank(moistureSat.level) > satRank(rainSat.level) ? moistureSat : rainSat;

  const thresholdMult = saturation.thresholdMultiplier;
  const effectiveRainScaleMm = Math.round(100 * thresholdMult);
  const extremeThresholdMm = Math.round(75 * thresholdMult);
  const strongThresholdMm = Math.round(40 * thresholdMult);
  const moderateThresholdMm = Math.round(15 * thresholdMult);

  // Rainfall amplification factor normalized against saturation-adjusted threshold
  const rainFactor = Math.min(1, Math.max(0, rainfallMm / effectiveRainScaleMm));
  const rainIntensityTier =
    rainfallMm >= extremeThresholdMm
      ? 'tormenta extrema'
      : rainfallMm >= strongThresholdMm
        ? 'lluvia fuerte'
        : rainfallMm >= moderateThresholdMm
          ? 'lluvia moderada'
          : 'precipitación ligera o nula';

  // --- 1. HYDRAULIC WEIGHT & DOWNSTREAM EXPOSURE (500 m radius) ---
  const hazardWeight = withinLocalBasin && waterway ? waterway.hazardWeight : 0.6;
  const featureTag = withinLocalBasin && waterway ? waterway.featureTag : 'sin-cauce';

  let downstreamExposure: DownstreamExposureResult | null = null;
  if (
    majorWaterwayRef &&
    majorWaterwayElevM !== null &&
    Number.isFinite(majorWaterwayElevM) &&
    !majorWaterwayRef.insideChannel &&
    majorWaterwayRef.distanceM <= 500
  ) {
    const dropM = Number((majorWaterwayElevM - elevM).toFixed(1));
    downstreamExposure = {
      referenceName: majorWaterwayRef.nearestName,
      referenceTag: majorWaterwayRef.featureTag,
      referenceDistanceM: majorWaterwayRef.distanceM,
      referenceElevM: majorWaterwayElevM,
      dropM,
      isDownstream: dropM >= 0.5,
    };
  }

  let proximityScore = 0;
  if (!withinLocalBasin) {
    proximityScore = 0.08;
  } else if (insideChannel || distM <= 50) proximityScore = 1.0;
  else if (distM <= 150) proximityScore = 0.85;
  else if (distM <= 300) proximityScore = 0.65;
  else if (distM <= 600) proximityScore = 0.44;
  else if (distM <= 1100) proximityScore = 0.25;
  else proximityScore = 0.12;

  // Apply GeoJSON attribute weight (dam > river > stream/waterbody > drain/canal)
  const weightedProximity = Math.min(1, proximityScore * hazardWeight);

  // Downstream hydraulic exposure boost if point sits below a nearby dam/main arroyo (< 500 m)
  const downstreamBoost =
    downstreamExposure && downstreamExposure.isDownstream
      ? majorWaterwayRef?.featureTag === 'water=reservoir'
        ? downstreamExposure.dropM >= 5
          ? 0.32
          : 0.22
        : downstreamExposure.dropM >= 3
          ? 0.22
          : 0.14
      : 0;

  let lowElevScore = 0;
  if (elevM <= 8) lowElevScore = 1.0;
  else if (elevM <= 20) lowElevScore = 0.8;
  else if (elevM <= 40) lowElevScore = 0.55;
  else if (elevM <= 80) lowElevScore = 0.28;
  else lowElevScore = 0.1;

  // Concavity urban ponding bonus (even without nearby arroyo)
  const concavityBonus = sample.isConcaveDepression
    ? sample.tpiM <= -2.0
      ? 0.42
      : sample.tpiM <= -1.0
        ? 0.32
        : 0.22
    : 0;

  const radarUsed = Boolean(radarReading && radarReading.hasSignal);
  const radarScore = radarUsed && radarReading ? Math.round(Math.max(0, Math.min(100, radarReading.normalizedScore))) : 0;
  const radarFloodBoost =
    radarUsed && radarReading
      ? radarReading.mode === 'insar_deform'
        ? 0
        : radarReading.mode === 'sar_soil_moisture'
          ? (radarScore / 100) * 0.22
          : (radarScore / 100) * 0.28
      : 0;
  const radarSlideBoost =
    radarUsed && radarReading
      ? radarReading.mode === 'insar_deform'
        ? (radarScore / 100) * 0.34
        : radarReading.mode === 'sar_soil_moisture'
          ? (radarScore / 100) * 0.2
          : 0
      : 0;

  // --- 2. INDIVIDUAL HAZARD SCORES (0–100) ---
  const floodSusceptibility = Math.min(
    1,
    weightedProximity * 0.66 + lowElevScore * 0.24 + concavityBonus + downstreamBoost + radarFloodBoost
  );
  const floodScore = Math.round(
    Math.min(100, floodSusceptibility * (18 + rainFactor * 92))
  );

  let slopeScore = 0;
  if (slopePct >= 28) slopeScore = 1.0;
  else if (slopePct >= 18) slopeScore = 0.82;
  else if (slopePct >= 12) slopeScore = 0.6;
  else if (slopePct >= 7) slopeScore = 0.35;
  else if (slopePct >= 3) slopeScore = 0.15;
  else slopeScore = 0.04;

  const zoneBonus = inSlopeZone ? 0.22 : 0;
  const cliffBonus =
    cliffDistance && cliffDistance.distanceM <= 120
      ? cliffDistance.distanceM <= 50
        ? 0.24
        : 0.14
      : 0;
  const landslideSusceptibility = Math.min(
    1,
    slopeScore * 0.84 + zoneBonus + cliffBonus + radarSlideBoost
  );
  const landslideScore = Math.round(
    Math.min(100, landslideSusceptibility * (14 + rainFactor * 96))
  );

  // --- 3. AUDITABLE COMPOSITE RISK INDEX (0–100) ---
  // Uses 4 sub-factors (30/25/30/15%) by default, or rebalances to 5 sub-factors
  // (25/20/25/10/20%) when real satellite radar data covers the evaluated point.
  const hydroScore = Math.round(
    Math.min(100, (weightedProximity * 0.78 + downstreamBoost + (sample.isConcaveDepression ? 0.24 : 0)) * 100)
  );
  const topoScore = Math.round(
    Math.min(
      100,
      (Math.max(landslideSusceptibility, lowElevScore * 0.38 + (sample.isConcaveDepression ? 0.36 : 0))) * 100
    )
  );
  const rainScore = Math.round(rainFactor * 100);
  const rainSatScore =
    antecedent5dMm !== null && Number.isFinite(antecedent5dMm)
      ? Math.round(Math.min(100, (safe5dMm / 38) * 100))
      : 0;
  const moistureSatScore = soilMoistureRelativePct ?? 0;
  const satScore =
    soilMoistureAdjustedM3 !== null
      ? Math.round(Math.max(rainSatScore, moistureSatScore * 0.92))
      : rainSatScore;

  const wHydro = radarUsed ? 25 : 30;
  const wTopo = radarUsed ? 20 : 25;
  const wRain = radarUsed ? 25 : 30;
  const wSat = radarUsed ? 10 : 15;

  const subFactors: RiskSubFactorItem[] = [
    {
      id: 'hidrografia',
      label: 'Hidrografía',
      score: hydroScore,
      weightPct: wHydro,
      contribution: Number((hydroScore * (wHydro / 100)).toFixed(1)),
      detail: withinLocalBasin && waterway
        ? `${waterway.featureTypeLabel} (${waterway.featureTag}, ×${waterway.hazardWeight.toFixed(2)})${
            downstreamExposure?.isDownstream ? ' · Aguas abajo' : ''
          }`
        : sample.isConcaveDepression
          ? 'Sin cauce local · Depresión urbana'
          : 'Sin cauce local (< 2.5 km)',
    },
    {
      id: 'topografia',
      label: 'Topografía / Pendiente',
      score: topoScore,
      weightPct: wTopo,
      contribution: Number((topoScore * (wTopo / 100)).toFixed(1)),
      detail: `${sample.slopeDeg.toFixed(1)}° · ${sample.morphologyLabel}${
        cliffDistance && cliffDistance.distanceM <= 120 ? ' · Cerca de acantilado' : ''
      }`,
    },
    {
      id: 'lluvia',
      label: 'Lluvia Actual',
      score: rainScore,
      weightPct: wRain,
      contribution: Number((rainScore * (wRain / 100)).toFixed(1)),
      detail: `${rainfallMm.toFixed(0)} mm (escala umbral ${effectiveRainScaleMm} mm)`,
    },
    {
      id: 'saturacion',
      label: 'Saturación / Humedad del Suelo',
      score: satScore,
      weightPct: wSat,
      contribution: Number((satScore * (wSat / 100)).toFixed(1)),
      detail:
        soilMoistureAdjustedM3 !== null
          ? `${soilMoistureAdjustedM3.toFixed(3)} m³/m³ (${soilMoistureRelativePct}%) · ${safe5dMm.toFixed(1)} mm/5d · ${saturation.label}`
          : antecedent5dMm !== null && Number.isFinite(antecedent5dMm)
            ? `${safe5dMm.toFixed(1)} mm acum. · Nivel ${saturation.label}`
            : 'Sin datos previos de precipitación',
    },
  ];

  if (radarUsed && radarReading) {
    subFactors.push({
      id: 'radar',
      label: 'Radar Satelital',
      score: radarScore,
      weightPct: 20,
      contribution: Number((radarScore * 0.2).toFixed(1)),
      detail: `${radarReading.modeLabel} · ${radarReading.valueText}${
        radarReading.matchType === 'nearest' && radarReading.distanceM !== null
          ? ` (a ${Math.round(radarReading.distanceM)} m)`
          : ''
      }`,
    });
  }

  // Exact transparent weighted sum (equals 100% with or without radar)
  const score = Math.round(
    Math.min(
      100,
      subFactors.reduce((acc, item) => acc + item.score * (item.weightPct / 100), 0)
    )
  );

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
    if (floodScore >= 40 && landslideScore >= 40 && Math.abs(floodScore - landslideScore) <= 18) {
      dominant = 'COMBINADO';
      dominantLabel = 'Inundación y deslave';
    } else if (floodScore >= landslideScore) {
      dominant = 'INUNDACION';
      dominantLabel =
        downstreamExposure?.isDownstream && majorWaterwayRef?.featureTag === 'water=reservoir'
          ? 'Desfogue / Inundación aguas abajo de presa'
          : 'Inundación pluvial / fluvial';
    } else {
      dominant = 'DESLAVE';
      dominantLabel = 'Deslave / remoción en masa';
    }
  } else if (floodScore >= 20 || landslideScore >= 20) {
    dominant = floodScore >= landslideScore ? 'INUNDACION' : 'DESLAVE';
    dominantLabel =
      dominant === 'INUNDACION'
        ? sample.isConcaveDepression && !withinLocalBasin
          ? 'Exposición baja a encharcamiento urbano'
          : 'Exposición baja a escurrimiento'
        : 'Exposición baja por pendiente';
  }

  // Trigger tags for transparent technical reasoning
  const triggers: string[] = [];
  if (rainfallMm >= extremeThresholdMm) triggers.push(`Acumulado extremo (${rainfallMm.toFixed(0)} mm)`);
  else if (rainfallMm >= strongThresholdMm) triggers.push(`Acumulado fuerte (${rainfallMm.toFixed(0)} mm)`);
  else if (rainfallMm >= moderateThresholdMm) triggers.push(`Lluvia moderada (${rainfallMm.toFixed(0)} mm)`);

  if (antecedent5dMm !== null && Number.isFinite(antecedent5dMm)) {
    if (saturation.level === 'ALTO') {
      triggers.push(
        `Saturación previa alta (${safe5dMm.toFixed(1)} mm/5 d · umbral −${saturation.pctReduction}%)`
      );
    } else if (saturation.level === 'MEDIO') {
      triggers.push(
        `Saturación previa media (${safe5dMm.toFixed(1)} mm/5 d · umbral −${saturation.pctReduction}%)`
      );
    } else {
      triggers.push(`Saturación previa baja (${safe5dMm.toFixed(1)} mm/5 d)`);
    }
  }

  if (!withinLocalBasin) {
    triggers.push('Sin cauce local cargado (< 2.5 km)');
  } else if (insideChannel) {
    triggers.push(`Dentro de ${waterway?.featureTypeLabel.toLowerCase()} (${featureTag}, ×${hazardWeight.toFixed(2)})`);
  } else if (distM <= 200) {
    triggers.push(
      `Proximidad crítica a ${waterway?.featureTypeLabel.toLowerCase()} (${Math.round(distM)} m · ${featureTag}, ×${hazardWeight.toFixed(2)})`
    );
  } else if (distM <= 500) {
    triggers.push(
      `Cercanía a ${waterway?.featureTypeLabel.toLowerCase()} (${Math.round(distM)} m · ${featureTag}, ×${hazardWeight.toFixed(2)})`
    );
  }

  if (downstreamExposure?.isDownstream) {
    triggers.push(
      `Aguas abajo de ${downstreamExposure.referenceName} (−${downstreamExposure.dropM.toFixed(1)} m a ${Math.round(downstreamExposure.referenceDistanceM)} m)`
    );
  }

  if (sample.isConcaveDepression) {
    triggers.push(
      `Depresión cóncava (${sample.tpiM.toFixed(1)} m vs 8 vecinos · riesgo de encharcamiento)`
    );
  }
  if (cliffDistance && cliffDistance.distanceM <= 120) {
    triggers.push(`Proximidad a acantilado (${Math.round(cliffDistance.distanceM)} m · natural=cliff)`);
  }
  if (elevM <= 18) triggers.push(`Cota baja costera (${elevM.toFixed(1)} msnm)`);
  if (slopePct >= 18) triggers.push(`Pendiente pronunciada (${slopePct.toFixed(1)}%)`);
  else if (slopePct >= 10) triggers.push(`Pendiente moderada (${slopePct.toFixed(1)}%)`);
  if (inSlopeZone) triggers.push(`Dentro de polígono: ${inSlopeZone.name}`);
  if (radarUsed && radarReading) {
    triggers.push(`Radar satelital: ${radarReading.valueText} (${radarScore}/100)`);
  }

  // Hydrologically coherent technical diagnosis sentence
  const cauceRef = withinLocalBasin && waterway
    ? insideChannel
      ? `dentro de ${waterway.nearestName} (${waterway.featureTypeLabel.toLowerCase()}, ${waterway.featureTag}, peso ×${hazardWeight.toFixed(2)})`
      : `a ${Math.round(distM)} m de ${waterway.nearestName} (${waterway.featureTypeLabel.toLowerCase()}, ${waterway.featureTag}, peso ×${hazardWeight.toFixed(2)})`
    : 'sin cauce registrado dentro de su subcuenca (< 2.5 km)';

  const downstreamRef = downstreamExposure?.isDownstream
    ? `, ubicado aguas abajo (−${downstreamExposure.dropM.toFixed(1)} m de desnivel respecto a ${downstreamExposure.referenceName})`
    : '';

  const zoneRef = inSlopeZone ? ` y dentro de la zona de ladera "${inSlopeZone.name}"` : '';
  const moistureClause =
    soilMoistureAdjustedM3 !== null && soilMoistureRelativePct !== null
      ? ` y humedad estimada ${soilMoistureAdjustedM3.toFixed(3)} m³/m³ (${soilMoistureRelativePct}%)`
      : '';
  const saturationRef =
    antecedent5dMm !== null && Number.isFinite(antecedent5dMm)
      ? saturation.level === 'ALTO'
        ? ` y suelo con saturación previa alta (${safe5dMm.toFixed(1)} mm en 5 días${moistureClause}, que reduce el umbral de lluvia en ${saturation.pctReduction}%)`
        : saturation.level === 'MEDIO'
          ? ` y suelo con saturación previa media (${safe5dMm.toFixed(1)} mm en 5 días${moistureClause}, que reduce el umbral en ${saturation.pctReduction}%)`
          : ` y suelo con saturación previa baja (${safe5dMm.toFixed(1)} mm en 5 días${moistureClause})`
      : soilMoistureAdjustedM3 !== null && soilMoistureRelativePct !== null
        ? saturation.level === 'ALTO'
          ? ` y suelo con humedad estimada alta (${soilMoistureAdjustedM3.toFixed(3)} m³/m³, ${soilMoistureRelativePct}%, que reduce el umbral de lluvia en ${saturation.pctReduction}%)`
          : saturation.level === 'MEDIO'
            ? ` y suelo con humedad estimada media (${soilMoistureAdjustedM3.toFixed(3)} m³/m³, ${soilMoistureRelativePct}%, que reduce el umbral en ${saturation.pctReduction}%)`
            : ` y suelo con humedad estimada baja (${soilMoistureAdjustedM3.toFixed(3)} m³/m³, ${soilMoistureRelativePct}%)`
        : '';

  const morphRef = sample.isConcaveDepression
    ? `, morfología de ${sample.morphologyLabel.toLowerCase()} (${sample.tpiM.toFixed(1)} m respecto al promedio de sus 8 vecinos, propensa a encharcamiento urbano)`
    : `, morfología de ${sample.morphologyLabel.toLowerCase()}`;

  const radarRef =
    radarUsed && radarReading
      ? ` y señal de radar satelital (${radarReading.modeLabel.toLowerCase()}: ${radarReading.valueText}, ${radarScore}/100)`
      : '';

  let diagnosis = '';
  if (level === 'CRITICO') {
    diagnosis =
      `Índice compuesto crítico (${score}/100). Con ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm)${saturationRef}${radarRef}, este punto a ` +
      `${elevM.toFixed(1)} msnm con pendiente de ${sample.slopeDeg.toFixed(1)}° (${slopePct.toFixed(1)}%, Horn)${morphRef}, ` +
      `${cauceRef}${downstreamRef}${zoneRef}, requiere atención prioritaria por ${dominantLabel.toLowerCase()}.`;
  } else if (level === 'MEDIO') {
    diagnosis =
      `Índice compuesto moderado (${score}/100). Con ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm)${saturationRef}${radarRef}, el terreno a ${elevM.toFixed(1)} msnm ` +
      `y pendiente de ${sample.slopeDeg.toFixed(1)}° (${slopePct.toFixed(1)}%, Horn)${morphRef} (${cauceRef}${downstreamRef}${zoneRef}) presenta vulnerabilidad ` +
      `moderada frente a ${dominantLabel.toLowerCase()}.`;
  } else {
    diagnosis =
      `Índice compuesto bajo (${score}/100). Con ${rainIntensityTier} (${rainfallMm.toFixed(0)} mm)${saturationRef}${radarRef}, la ubicación a ${elevM.toFixed(1)} msnm ` +
      `con pendiente de ${sample.slopeDeg.toFixed(1)}° (${slopePct.toFixed(1)}%, Horn)${morphRef} (${cauceRef}${downstreamRef}${zoneRef}) mantiene condiciones estables.`;
  }

  // Exactly 2 prioritized operational actions for Protección Civil
  let actions: [string, string];
  if (level === 'CRITICO') {
    if (dominant === 'INUNDACION') {
      actions =
        downstreamExposure?.isDownstream && majorWaterwayRef?.featureTag === 'water=reservoir'
          ? [
              'Coordinar monitoreo inmediato del nivel y vertedor de la presa con CONAGUA/CESPE y cerrar vialidades ubicadas aguas abajo.',
              'Activar alerta y evacuación preventiva de viviendas en cota baja dentro del corredor de desfogue hacia refugio temporal.',
            ]
          : [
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
      actions =
        sample.isConcaveDepression && !withinLocalBasin
          ? [
              'Desplegar cuadrilla de desazolve y bombeo preventivo en esta depresión urbana, verificando bocas de tormenta y rejillas pluviales obstruidas.',
              'Emitir aviso vial y vecinal por riesgo de encharcamiento profundo en zona cóncava aunque no exista un arroyo próximo.',
            ]
          : [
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
    antecedent5dMm: antecedent5dMm !== null && Number.isFinite(antecedent5dMm) ? antecedent5dMm : null,
    soilSaturationLevel: saturation.level,
    soilSaturationLabel: saturation.label,
    rainThresholdPctReduction: saturation.pctReduction,
    effectiveRainScaleMm,
    subFactors,
    downstreamExposure,
    radarUsed,
    radarReading: radarUsed ? radarReading : null,
    soilMoistureBaseM3,
    soilMoistureAdjustedM3,
    soilMoistureRelativePct,
    soilMoistureAdjustmentLabel,
  };
}
