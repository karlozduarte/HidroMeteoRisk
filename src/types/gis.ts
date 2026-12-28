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

export interface ElevationCrossSample {
  center: LatLngPoint & { elev: number };
  north: LatLngPoint & { elev: number };
  south: LatLngPoint & { elev: number };
  east: LatLngPoint & { elev: number };
  west: LatLngPoint & { elev: number };
  spanNorthSouthM: number;
  spanEastWestM: number;
  slopePct: number;
  slopeDeg: number;
  aspectDeg: number | null;
  aspectLabel: string;
}

export interface WaterwayDistanceResult {
  distanceM: number;
  nearestName: string;
  nearestPoint: LatLngPoint;
  insideChannel: boolean;
}

export interface SlopeZoneMatch {
  name: string;
  description?: string;
}

export type RiskLevel = 'BAJO' | 'MEDIO' | 'CRITICO';
export type HazardDominant = 'INUNDACION' | 'DESLAVE' | 'COMBINADO' | 'MINIMO';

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
}

export interface PointAnalysis {
  id: string;
  timestamp: string;
  lat: number;
  lng: number;
  sample: ElevationCrossSample;
  waterway: WaterwayDistanceResult | null;
  inSlopeZone: SlopeZoneMatch | null;
  rainfallMmUsed: number;
  risk: RiskAssessment;
}

export interface LiveRainfallData {
  accumulated24hMm: number;
  currentPrecipitationMmH: number;
  currentRainMmH: number;
  temperatureC: number | null;
  fetchedAt: string;
  windowLabel: string;
  timezone: string;
}

export type BasemapType = 'osm' | 'topo';
