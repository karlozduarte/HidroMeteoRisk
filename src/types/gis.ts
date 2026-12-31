import type { GeoJsonObject } from 'geojson';

export type LayerCategory = 'waterway' | 'floodzone' | 'slope' | 'custom';

export interface GisLayerRecord {
  id: string;
  name: string;
  source: 'base' | 'geojson';
  category: LayerCategory;
  visible: boolean;
  featureCount: number;
  data: GeoJsonObject;
  color: string;
  fillColor?: string;
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export type TerrainMorphology =
  | 'PLANICIE'
  | 'TERRENO_ONDULADO'
  | 'DEPRESION_CONCAVA'
  | 'LADERA_MODERADA'
  | 'LADERA_PRONUNCIADA'
  | 'ESCARPE_CRITICO';

export type ElevationPointWithZ = LatLngPoint & { elev: number };

export interface ElevationGrid3x3 {
  nw: ElevationPointWithZ;
  n: ElevationPointWithZ;
  ne: ElevationPointWithZ;
  w: ElevationPointWithZ;
  c: ElevationPointWithZ;
  e: ElevationPointWithZ;
  sw: ElevationPointWithZ;
  s: ElevationPointWithZ;
  se: ElevationPointWithZ;
}

export interface ElevationCrossSample {
  center: ElevationPointWithZ;
  north: ElevationPointWithZ;
  south: ElevationPointWithZ;
  east: ElevationPointWithZ;
  west: ElevationPointWithZ;
  grid: ElevationGrid3x3;
  spacingM: number;
  spanNorthSouthM: number;
  spanEastWestM: number;
  slopePct: number;
  slopeDeg: number;
  aspectDeg: number | null;
  aspectLabel: string;
  neighborsMeanElev: number;
  tpiM: number;
  isConcaveDepression: boolean;
  morphology: TerrainMorphology;
  morphologyLabel: string;
  morphologyDetail: string;
}

export interface WaterwayDistanceResult {
  distanceM: number;
  nearestName: string;
  nearestPoint: LatLngPoint;
  insideChannel: boolean;
  featureTag: string;
  featureTypeLabel: string;
  hazardWeight: number;
  hazardTierLabel: string;
  isMajorHydraulic: boolean;
}

export interface DownstreamExposureResult {
  referenceName: string;
  referenceTag: string;
  referenceDistanceM: number;
  referenceElevM: number;
  dropM: number;
  isDownstream: boolean;
}

export interface CliffDistanceResult {
  distanceM: number;
  nearestName: string;
}

export interface SlopeZoneMatch {
  name: string;
  description?: string;
}

export type RiskLevel = 'BAJO' | 'MEDIO' | 'CRITICO';
export type HazardDominant = 'INUNDACION' | 'DESLAVE' | 'COMBINADO' | 'MINIMO';
export type SoilSaturationLevel = 'BAJO' | 'MEDIO' | 'ALTO';

export interface AntecedentRainfallData {
  accumulated5dMm: number;
  accumulated24hMm: number;
  currentPrecipitationMmH: number;
  saturationLevel: SoilSaturationLevel;
  saturationLabel: string;
  fetchedAt: string;
  windowLabel: string;
  soilMoistureSurfaceM3: number | null;
  soilMoistureRootM3: number | null;
}

export type RadarMode =
  | 'sar_flood'
  | 'sar_soil_moisture'
  | 'insar_deform'
  | 'gpm_precip'
  | 'generic_index';

export interface RadarLayerRecord {
  id: string;
  name: string;
  visible: boolean;
  featureCount: number;
  data: GeoJsonObject;
  mode: RadarMode;
  valueField: string;
  availableNumericFields: string[];
  unit: string;
  minValue: number;
  maxValue: number;
  captureRadiusM: number;
  hasCategoricalMask: boolean;
}

export interface RainViewerFrame {
  time: number;
  path: string;
  label: string;
}

export interface RainViewerMeta {
  host: string;
  frames: RainViewerFrame[];
  selectedIndex: number;
  fetchedAt: string;
}

export interface RadarPointReading {
  source: 'preprocessed' | 'rainviewer';
  layerName: string;
  mode: RadarMode | 'rainviewer_dbz';
  modeLabel: string;
  rawValue: number | null;
  valueText: string;
  unit: string;
  normalizedScore: number;
  dbz?: number;
  rainRateMmH?: number;
  matchType: 'inside' | 'nearest' | 'tile_pixel' | 'no_echo';
  distanceM: number | null;
  propertyKey?: string;
  timestampLabel?: string;
  hasSignal: boolean;
}

export interface RiskSubFactorItem {
  id: 'hidrografia' | 'topografia' | 'lluvia' | 'saturacion' | 'radar';
  label: string;
  score: number;
  weightPct: number;
  contribution: number;
  detail: string;
}

export interface RiskAssessment {
  level: RiskLevel;
  label: string;
  score: number;
  floodScore: number;
  landslideScore: number;
  dominant: HazardDominant;
  dominantLabel: string;
  diagnosis: string;
  actions: [string, string];
  triggers: string[];
  antecedent5dMm: number | null;
  soilSaturationLevel: SoilSaturationLevel;
  soilSaturationLabel: string;
  rainThresholdPctReduction: number;
  effectiveRainScaleMm: number;
  subFactors: RiskSubFactorItem[];
  downstreamExposure: DownstreamExposureResult | null;
  radarUsed: boolean;
  radarReading: RadarPointReading | null;
  soilMoistureBaseM3: number | null;
  soilMoistureAdjustedM3: number | null;
  soilMoistureRelativePct: number | null;
  soilMoistureAdjustmentLabel: string;
}

export interface PointAnalysis {
  id: string;
  timestamp: string;
  lat: number;
  lng: number;
  sample: ElevationCrossSample;
  waterway: WaterwayDistanceResult | null;
  majorWaterwayRef: WaterwayDistanceResult | null;
  majorWaterwayElevM: number | null;
  cliffDistance: CliffDistanceResult | null;
  inSlopeZone: SlopeZoneMatch | null;
  rainfallMmUsed: number;
  antecedentRain: AntecedentRainfallData | null;
  radarReading: RadarPointReading | null;
  liveRadarSample: RadarPointReading | null;
  preprocessedRadarSample: RadarPointReading | null;
  risk: RiskAssessment;
}

export interface LiveRainfallData {
  accumulated24hMm: number;
  accumulated5dMm: number;
  saturationLevel: SoilSaturationLevel;
  saturationLabel: string;
  currentPrecipitationMmH: number;
  currentRainMmH: number;
  temperatureC: number | null;
  fetchedAt: string;
  windowLabel: string;
  timezone: string;
  soilMoistureSurfaceM3: number | null;
  soilMoistureRootM3: number | null;
}

export type BasemapType = 'osm' | 'topo';
