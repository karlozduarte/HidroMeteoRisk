import { ENSENADA_CENTER } from '../data/ensenadaLayers';
import type {
  AntecedentRainfallData,
  ElevationCrossSample,
  LatLngPoint,
  LiveRainfallData,
} from '../types/gis';
import { computeTerrainFromGrid3x3, getSamplingGrid3x3Points } from './geoMath';
import { computeSoilSaturation } from './riskEngine';

interface ParsedHourlyPrecip {
  accumulated24hMm: number;
  accumulated5dMm: number;
  currentPrecipitationMmH: number;
  currentRainMmH: number;
  temperatureC: number | null;
  windowLabel24h: string;
  windowLabel5d: string;
  timezone: string;
  fetchedAt: string;
}

function parseOpenMeteoForecastPrecip(data: Record<string, unknown>): ParsedHourlyPrecip {
  const hourly = (data?.hourly ?? {}) as { time?: string[]; precipitation?: number[] };
  const current = (data?.current ?? {}) as {
    time?: string;
    precipitation?: number;
    rain?: number;
    temperature_2m?: number;
  };
  const times: string[] = Array.isArray(hourly.time) ? hourly.time : [];
  const precipValues: number[] = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
  const currentTime: string = typeof current.time === 'string' ? current.time : '';

  // Find index matching current hour (or latest past hour) so future forecast hours are excluded
  const currentHourPrefix = currentTime.slice(0, 13);
  let endIndex = currentHourPrefix ? times.findIndex((t) => t.startsWith(currentHourPrefix)) : -1;
  if (endIndex < 0) {
    endIndex = Math.min(120, Math.max(0, precipValues.length - 1));
  }

  const start24h = Math.max(0, endIndex - 23);
  let sum24h = 0;
  for (let i = start24h; i <= endIndex; i++) {
    const val = Number(precipValues[i]);
    if (Number.isFinite(val)) sum24h += val;
  }

  const start5d = Math.max(0, endIndex - 119);
  let sum5d = 0;
  for (let i = start5d; i <= endIndex; i++) {
    const val = Number(precipValues[i]);
    if (Number.isFinite(val)) sum5d += val;
  }

  const startLabel24h = times[start24h] ? times[start24h].slice(11, 16) : '00:00';
  const endLabel24h = times[endIndex] ? times[endIndex].slice(11, 16) : 'ahora';
  const startDate5d = times[start5d] ? times[start5d].slice(5, 10) : '-5 d';
  const endDate5d = times[endIndex] ? times[endIndex].slice(5, 10) : 'hoy';

  return {
    accumulated24hMm: Number(sum24h.toFixed(1)),
    accumulated5dMm: Number(sum5d.toFixed(1)),
    currentPrecipitationMmH: Number((current.precipitation ?? 0).toFixed(1)),
    currentRainMmH: Number((current.rain ?? 0).toFixed(1)),
    temperatureC:
      typeof current.temperature_2m === 'number'
        ? Number(current.temperature_2m.toFixed(1))
        : null,
    fetchedAt: new Date().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    windowLabel24h: `Últimas 24 h (${startLabel24h}–${endLabel24h})`,
    windowLabel5d: `Últimos 5 días (${startDate5d} al ${endDate5d})`,
    timezone: typeof data?.timezone === 'string' ? data.timezone : 'America/Tijuana',
  };
}

/**
 * Fetches real-time, 24-hour, and 5-day accumulated precipitation for Ensenada, B.C.
 * directly from Open-Meteo (free, no API key, CORS-enabled).
 */
export async function fetchRealRainfallEnsenada(): Promise<LiveRainfallData> {
  const [lat, lng] = ENSENADA_CENTER;
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lng}` +
    `&current=precipitation,rain,temperature_2m` +
    `&hourly=precipitation` +
    `&past_days=5&forecast_days=1` +
    `&timezone=America%2FTijuana`;

  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Open-Meteo respondió con estado ${response.status}`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const parsed = parseOpenMeteoForecastPrecip(data);
  const saturation = computeSoilSaturation(parsed.accumulated5dMm);

  return {
    accumulated24hMm: parsed.accumulated24hMm,
    accumulated5dMm: parsed.accumulated5dMm,
    saturationLevel: saturation.level,
    saturationLabel: saturation.label,
    currentPrecipitationMmH: parsed.currentPrecipitationMmH,
    currentRainMmH: parsed.currentRainMmH,
    temperatureC: parsed.temperatureC,
    fetchedAt: parsed.fetchedAt,
    windowLabel: parsed.windowLabel24h,
    timezone: parsed.timezone,
  };
}

/**
 * Fetches 5-day antecedent accumulated precipitation for a specific coordinate
 * using Open-Meteo Forecast API with past_days=5.
 */
export async function fetchAntecedentRainfallAtPoint(
  origin: LatLngPoint
): Promise<AntecedentRainfallData> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${origin.lat.toFixed(6)}&longitude=${origin.lng.toFixed(6)}` +
    `&current=precipitation` +
    `&hourly=precipitation` +
    `&past_days=5&forecast_days=1` +
    `&timezone=America%2FTijuana`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);
  let response: Response;
  try {
    response = await fetch(url, { mode: 'cors', signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('La consulta de lluvia previa (5 días) tardó demasiado.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(`Open-Meteo respondió con estado ${response.status}`);
  }

  const data = (await response.json()) as Record<string, unknown>;
  const parsed = parseOpenMeteoForecastPrecip(data);
  const saturation = computeSoilSaturation(parsed.accumulated5dMm);

  return {
    accumulated5dMm: parsed.accumulated5dMm,
    accumulated24hMm: parsed.accumulated24hMm,
    currentPrecipitationMmH: parsed.currentPrecipitationMmH,
    saturationLevel: saturation.level,
    saturationLabel: saturation.label,
    fetchedAt: parsed.fetchedAt,
    windowLabel: parsed.windowLabel5d,
  };
}

/**
 * Queries Open-Meteo Elevation API in a SINGLE HTTP request for a 3x3 matrix (9 points)
 * spaced ~30 m apart around the clicked coordinate, plus an optional 10th coordinate
 * representing the nearest dam/major arroyo segment within 500 m for downstream analysis.
 */
export async function fetchElevationCrossWithRef(
  origin: LatLngPoint,
  hydraulicRefPoint?: LatLngPoint | null
): Promise<{ sample: ElevationCrossSample; hydraulicRefElevM: number | null }> {
  const pts = getSamplingGrid3x3Points(origin, 30);
  const baseOrdered = [pts.nw, pts.n, pts.ne, pts.w, pts.c, pts.e, pts.sw, pts.s, pts.se];
  const ordered = hydraulicRefPoint ? [...baseOrdered, hydraulicRefPoint] : baseOrdered;
  const expectedCount = ordered.length;

  const latParam = ordered.map((p) => p.lat.toFixed(6)).join(',');
  const lngParam = ordered.map((p) => p.lng.toFixed(6)).join(',');
  const url = `https://api.open-meteo.com/v1/elevation?latitude=${latParam}&longitude=${lngParam}`;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);
  let response: Response;
  try {
    response = await fetch(url, { mode: 'cors', signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('La consulta a Open-Meteo Elevation tardó demasiado. Intenta de nuevo.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(`API de elevación respondió con estado ${response.status}`);
  }

  const data = await response.json();
  const elevs = data?.elevation;
  if (!Array.isArray(elevs) || elevs.length !== expectedCount) {
    throw new Error(
      `Respuesta incompleta del servicio de elevación (se esperaban ${expectedCount} puntos).`
    );
  }

  const numericElevs = elevs.map((v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('Valor de elevación no válido recibido de Open-Meteo.');
    return n;
  });

  const sample = computeTerrainFromGrid3x3(
    pts,
    numericElevs.slice(0, 9) as [number, number, number, number, number, number, number, number, number]
  );
  const hydraulicRefElevM =
    hydraulicRefPoint && numericElevs.length >= 10 ? numericElevs[9] : null;

  return { sample, hydraulicRefElevM };
}

export async function fetchElevationCross(origin: LatLngPoint): Promise<ElevationCrossSample> {
  const { sample } = await fetchElevationCrossWithRef(origin, null);
  return sample;
}
