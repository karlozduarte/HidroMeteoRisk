import { ENSENADA_CENTER } from '../data/ensenadaLayers';
import type { ElevationCrossSample, LatLngPoint, LiveRainfallData } from '../types/gis';
import { computeSlopeFromCross, getSamplingCrossPoints } from './geoMath';

/**
 * Fetches real-time and 24-hour accumulated precipitation for Ensenada, B.C.
 * directly from Open-Meteo (free, no API key, CORS-enabled).
 */
export async function fetchRealRainfallEnsenada(): Promise<LiveRainfallData> {
  const [lat, lng] = ENSENADA_CENTER;
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lng}` +
    `&current=precipitation,rain,temperature_2m` +
    `&hourly=precipitation` +
    `&past_days=1&forecast_days=1` +
    `&timezone=America%2FTijuana`;

  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) {
    throw new Error(`Open-Meteo respondió con estado ${response.status}`);
  }

  const data = await response.json();
  const times: string[] = data?.hourly?.time ?? [];
  const precipValues: number[] = data?.hourly?.precipitation ?? [];
  const currentTime: string = data?.current?.time ?? '';

  // Find index matching current hour (or closest past hour)
  const currentHourPrefix = currentTime.slice(0, 13);
  let endIndex = times.findIndex((t) => t.startsWith(currentHourPrefix));
  if (endIndex < 0) {
    endIndex = Math.min(23, Math.max(0, precipValues.length - 1));
  }

  const startIndex = Math.max(0, endIndex - 23);
  let sum24h = 0;
  for (let i = startIndex; i <= endIndex; i++) {
    const val = Number(precipValues[i]);
    if (Number.isFinite(val)) sum24h += val;
  }

  const startLabel = times[startIndex] ? times[startIndex].slice(11, 16) : '00:00';
  const endLabel = times[endIndex] ? times[endIndex].slice(11, 16) : 'ahora';

  return {
    accumulated24hMm: Number(sum24h.toFixed(1)),
    currentPrecipitationMmH: Number((data?.current?.precipitation ?? 0).toFixed(1)),
    currentRainMmH: Number((data?.current?.rain ?? 0).toFixed(1)),
    temperatureC:
      typeof data?.current?.temperature_2m === 'number'
        ? Number(data.current.temperature_2m.toFixed(1))
        : null,
    fetchedAt: new Date().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    windowLabel: `Últimas 24 h (${startLabel}–${endLabel})`,
    timezone: data?.timezone ?? 'America/Tijuana',
  };
}

/**
 * Queries Open-Meteo Elevation API in a SINGLE HTTP request for 5 points:
 * center plus ~50 m offsets North, South, East, and West.
 */
export async function fetchElevationCross(origin: LatLngPoint): Promise<ElevationCrossSample> {
  const pts = getSamplingCrossPoints(origin, 50);
  const ordered = [pts.center, pts.north, pts.south, pts.east, pts.west];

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
  if (!Array.isArray(elevs) || elevs.length !== 5) {
    throw new Error('Respuesta incompleta del servicio de elevación (se esperaban 5 puntos).');
  }

  const numericElevs = elevs.map((v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new Error('Valor de elevación no válido recibido de Open-Meteo.');
    return n;
  }) as [number, number, number, number, number];

  return computeSlopeFromCross(pts, numericElevs);
}
