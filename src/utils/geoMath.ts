import type { Feature, FeatureCollection, GeoJsonObject, Position } from 'geojson';
import type {
  ElevationCrossSample,
  GisLayerRecord,
  LatLngPoint,
  SlopeZoneMatch,
  WaterwayDistanceResult,
} from '../types/gis';

const EARTH_RADIUS_M = 6371000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function haversineMeters(a: LatLngPoint, b: LatLngPoint): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLng = (b.lng - a.lng) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function offsetPointMeters(
  origin: LatLngPoint,
  northMeters: number,
  eastMeters: number
): LatLngPoint {
  const dLat = northMeters / 111320;
  const cosLat = Math.max(0.01, Math.cos(origin.lat * DEG_TO_RAD));
  const dLng = eastMeters / (111320 * cosLat);
  return {
    lat: Number((origin.lat + dLat).toFixed(6)),
    lng: Number((origin.lng + dLng).toFixed(6)),
  };
}

export function getSamplingCrossPoints(center: LatLngPoint, offsetM = 50) {
  return {
    center,
    north: offsetPointMeters(center, offsetM, 0),
    south: offsetPointMeters(center, -offsetM, 0),
    east: offsetPointMeters(center, 0, offsetM),
    west: offsetPointMeters(center, 0, -offsetM),
  };
}

function getAspectLabel(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  if (normalized >= 337.5 || normalized < 22.5) return 'Norte';
  if (normalized < 67.5) return 'Noreste';
  if (normalized < 112.5) return 'Este';
  if (normalized < 157.5) return 'Sureste';
  if (normalized < 202.5) return 'Sur';
  if (normalized < 247.5) return 'Suroeste';
  if (normalized < 292.5) return 'Oeste';
  return 'Noroeste';
}

export function computeSlopeFromCross(
  coords: ReturnType<typeof getSamplingCrossPoints>,
  elevations: [number, number, number, number, number]
): ElevationCrossSample {
  const [zCenter, zNorth, zSouth, zEast, zWest] = elevations;
  const spanNS = Math.max(1, haversineMeters(coords.south, coords.north));
  const spanEW = Math.max(1, haversineMeters(coords.west, coords.east));

  const dzdx = (zEast - zWest) / spanEW;
  const dzdy = (zNorth - zSouth) / spanNS;
  const slopeRatio = Math.sqrt(dzdx * dzdx + dzdy * dzdy);
  const slopePct = slopeRatio * 100;
  const slopeDeg = Math.atan(slopeRatio) * RAD_TO_DEG;

  // Aspect points downslope (compass bearing: 0=N, 90=E, 180=S, 270=W)
  let aspectDeg: number | null = null;
  let aspectLabel = 'Plano';
  if (slopePct >= 0.8) {
    const downX = -dzdx;
    const downY = -dzdy;
    aspectDeg = ((Math.atan2(downX, downY) * RAD_TO_DEG) + 360) % 360;
    aspectLabel = getAspectLabel(aspectDeg);
  }

  return {
    center: { ...coords.center, elev: zCenter },
    north: { ...coords.north, elev: zNorth },
    south: { ...coords.south, elev: zSouth },
    east: { ...coords.east, elev: zEast },
    west: { ...coords.west, elev: zWest },
    spanNorthSouthM: spanNS,
    spanEastWestM: spanEW,
    slopePct,
    slopeDeg,
    aspectDeg,
    aspectLabel,
  };
}

function pointToSegmentNearest(
  p: LatLngPoint,
  a: LatLngPoint,
  b: LatLngPoint
): { point: LatLngPoint; distanceM: number } {
  const cosLat = Math.cos(p.lat * DEG_TO_RAD);
  const ax = (a.lng - p.lng) * cosLat;
  const ay = a.lat - p.lat;
  const bx = (b.lng - p.lng) * cosLat;
  const by = b.lat - p.lat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  }

  const nearest: LatLngPoint = {
    lat: a.lat + t * (b.lat - a.lat),
    lng: a.lng + t * (b.lng - a.lng),
  };

  return { point: nearest, distanceM: haversineMeters(p, nearest) };
}

function pointInRing(p: LatLngPoint, ring: Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect =
      yi > p.lat !== yj > p.lat &&
      p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonCoords(p: LatLngPoint, rings: Position[][]): boolean {
  if (!rings.length || !pointInRing(p, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(p, rings[i])) return false;
  }
  return true;
}

function extractFeatures(obj: GeoJsonObject): Feature[] {
  if (!obj) return [];
  if (obj.type === 'FeatureCollection') {
    return (obj as FeatureCollection).features || [];
  }
  if (obj.type === 'Feature') {
    return [obj as Feature];
  }
  return [
    {
      type: 'Feature',
      properties: {},
      geometry: obj as Feature['geometry'],
    },
  ];
}

export function getFeatureTypeLabel(props: Record<string, unknown> | null | undefined): string {
  if (!props) return '';
  if (typeof props.tipo === 'string' && props.tipo.trim().length > 0) {
    return props.tipo.trim();
  }
  const waterway = typeof props.waterway === 'string' ? props.waterway : '';
  const natural = typeof props.natural === 'string' ? props.natural : '';
  const water = typeof props.water === 'string' ? props.water : '';
  const wetland = typeof props.wetland === 'string' ? props.wetland : '';

  if (waterway === 'river') return 'Río / Arroyo principal';
  if (waterway === 'stream') return 'Arroyo estacional';
  if (waterway === 'drain') return 'Dren pluvial';
  if (waterway === 'canal') return 'Canal pluvial';
  if (natural === 'cliff') return 'Acantilado / Escarpe';
  if (natural === 'wetland') return wetland === 'swamp' ? 'Humedal / Zona pantanosa' : 'Humedal';
  if (water === 'reservoir') return 'Presa / Embalse';
  if (water === 'pond') return 'Laguna / Estanque';
  if (water === 'basin') return 'Laguna / Cuenca pluvial';
  if (water === 'wastewater') return 'Laguna de aguas residuales';
  if (water === 'river') return 'Cauce de río / arroyo';
  if (natural === 'water') return 'Cuerpo de agua';
  if (waterway) return waterway;
  return '';
}

export function getFeatureDisplayName(feature: Feature, fallback: string): string {
  const props = feature.properties || {};
  const candidates = [props.nombre, props.name, props.NOMBRE, props.NAME];
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim().length > 0) {
      return c.trim();
    }
  }
  const typeLabel = getFeatureTypeLabel(props);
  if (typeLabel) return typeLabel;
  for (const c of [props.description, props.descripcion]) {
    if (typeof c === 'string' && c.trim().length > 0) {
      return c.trim();
    }
  }
  return fallback;
}

export function countGeoJsonFeatures(obj: GeoJsonObject): number {
  return extractFeatures(obj).length;
}

function checkPolylineCoords(
  p: LatLngPoint,
  coords: Position[],
  featureName: string,
  best: WaterwayDistanceResult | null
): WaterwayDistanceResult | null {
  let currentBest = best;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = { lat: coords[i][1], lng: coords[i][0] };
    const b = { lat: coords[i + 1][1], lng: coords[i + 1][0] };
    const res = pointToSegmentNearest(p, a, b);
    if (!currentBest || res.distanceM < currentBest.distanceM) {
      currentBest = {
        distanceM: res.distanceM,
        nearestName: featureName,
        nearestPoint: res.point,
        insideChannel: false,
      };
    }
  }
  return currentBest;
}

/**
 * Calculates minimum distance (in meters) from a clicked point to all loaded
 * waterway lines, flood polygons, and custom GeoJSON waterways.
 */
export function minDistanceToWaterways(
  p: LatLngPoint,
  layers: GisLayerRecord[]
): WaterwayDistanceResult | null {
  let best: WaterwayDistanceResult | null = null;

  for (const layer of layers) {
    if (!layer.visible) continue;
    // Skip hillside slope polygons when measuring distance to waterways/arroyos
    if (layer.category === 'slope') continue;

    const features = extractFeatures(layer.data);
    for (const feature of features) {
      const geom = feature.geometry;
      if (!geom) continue;
      const name = getFeatureDisplayName(feature, layer.name);

      if (geom.type === 'LineString') {
        best = checkPolylineCoords(p, geom.coordinates, name, best);
      } else if (geom.type === 'MultiLineString') {
        for (const line of geom.coordinates) {
          best = checkPolylineCoords(p, line, name, best);
        }
      } else if (geom.type === 'Polygon') {
        if (pointInPolygonCoords(p, geom.coordinates)) {
          return {
            distanceM: 0,
            nearestName: name,
            nearestPoint: p,
            insideChannel: true,
          };
        }
        for (const ring of geom.coordinates) {
          best = checkPolylineCoords(p, ring, name, best);
        }
      } else if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          if (pointInPolygonCoords(p, poly)) {
            return {
              distanceM: 0,
              nearestName: name,
              nearestPoint: p,
              insideChannel: true,
            };
          }
          for (const ring of poly) {
            best = checkPolylineCoords(p, ring, name, best);
          }
        }
      } else if (geom.type === 'Point' && layer.category === 'custom') {
        const pt = { lat: geom.coordinates[1], lng: geom.coordinates[0] };
        const d = haversineMeters(p, pt);
        if (!best || d < best.distanceM) {
          best = {
            distanceM: d,
            nearestName: name,
            nearestPoint: pt,
            insideChannel: false,
          };
        }
      }
    }
  }

  return best;
}

/**
 * Checks whether a point lies inside any visible vulnerable hillside polygon.
 */
export function checkInsideSlopeZone(
  p: LatLngPoint,
  layers: GisLayerRecord[]
): SlopeZoneMatch | null {
  for (const layer of layers) {
    if (!layer.visible || layer.category !== 'slope') continue;
    const features = extractFeatures(layer.data);
    for (const feature of features) {
      const geom = feature.geometry;
      if (!geom) continue;
      const name = getFeatureDisplayName(feature, layer.name);
      const description =
        typeof feature.properties?.descripcion === 'string'
          ? feature.properties.descripcion
          : typeof feature.properties?.description === 'string'
            ? feature.properties.description
            : undefined;

      if (geom.type === 'Polygon' && pointInPolygonCoords(p, geom.coordinates)) {
        return { name, description };
      }
      if (geom.type === 'MultiPolygon') {
        for (const poly of geom.coordinates) {
          if (pointInPolygonCoords(p, poly)) {
            return { name, description };
          }
        }
      }
    }
  }
  return null;
}

export function classifyUploadedGeoJsonCategory(obj: GeoJsonObject): GisLayerRecord['category'] {
  const features = extractFeatures(obj);
  let hasLine = false;
  let hasSlopeHint = false;
  let hasWaterHint = false;

  for (const f of features) {
    const type = f.geometry?.type;
    if (type === 'LineString' || type === 'MultiLineString') hasLine = true;
    const text = JSON.stringify(f.properties || {}).toLowerCase();
    if (/ladera|deslave|pendiente|talud|slope|landslide/.test(text)) hasSlopeHint = true;
    if (/waterway|stream|river|arroyo|canal|cauce|inund|flood|drain|water/.test(text)) {
      hasWaterHint = true;
    }
  }

  if (hasSlopeHint && !hasWaterHint) return 'slope';
  if (hasWaterHint || hasLine) return 'waterway';
  return 'custom';
}
