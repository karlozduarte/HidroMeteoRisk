import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Crosshair,
  Info,
  Loader2,
  MapPin,
  Navigation,
  Radar,
  ShieldAlert,
  ShieldCheck,
  X,
  ZoomIn,
} from 'lucide-react';
import { MAX_LOCAL_BASIN_DISTANCE_M, QUICK_TEST_POINTS } from '../data/ensenadaLayers';
import type {
  LiveRainfallData,
  PointAnalysis,
  RiskLevel,
  SoilSaturationLevel,
  TerrainMorphology,
} from '../types/gis';

interface ExecutivePanelProps {
  analysis: PointAnalysis | null;
  history: PointAnalysis[];
  liveRain?: LiveRainfallData | null;
  loading: boolean;
  error: string | null;
  gpsLoading: boolean;
  gpsError: string | null;
  onQuickAnalyze: (lat: number, lng: number) => void;
  onLocateGps: () => void;
  onSelectHistory: (item: PointAnalysis) => void;
  onFocusPoint: (lat: number, lng: number) => void;
}

const RISK_STYLES: Record<
  RiskLevel,
  { container: string; title: string; badgeText: string; bar: string }
> = {
  BAJO: {
    container: 'bg-emerald-50 border-emerald-200',
    title: 'text-emerald-900',
    badgeText: 'text-emerald-700',
    bar: '#15803d',
  },
  MEDIO: {
    container: 'bg-amber-50 border-amber-200',
    title: 'text-amber-900',
    badgeText: 'text-amber-700',
    bar: '#b45309',
  },
  CRITICO: {
    container: 'bg-rose-50 border-rose-200',
    title: 'text-rose-900',
    badgeText: 'text-rose-700',
    bar: '#b91c1c',
  },
};

const SATURATION_STYLES: Record<
  SoilSaturationLevel,
  { container: string; text: string; dot: string }
> = {
  BAJO: {
    container: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-800',
    dot: 'bg-emerald-600',
  },
  MEDIO: {
    container: 'bg-amber-50 border-amber-200',
    text: 'text-amber-800',
    dot: 'bg-amber-500',
  },
  ALTO: {
    container: 'bg-rose-50 border-rose-200',
    text: 'text-rose-800',
    dot: 'bg-rose-600',
  },
};

const MORPHOLOGY_STYLES: Record<TerrainMorphology, { container: string; text: string }> = {
  PLANICIE: { container: 'bg-slate-50 border-slate-200', text: 'text-slate-800' },
  TERRENO_ONDULADO: { container: 'bg-slate-50 border-slate-200', text: 'text-slate-800' },
  DEPRESION_CONCAVA: { container: 'bg-sky-50 border-sky-200', text: 'text-sky-900' },
  LADERA_MODERADA: { container: 'bg-amber-50 border-amber-200', text: 'text-amber-900' },
  LADERA_PRONUNCIADA: { container: 'bg-orange-50 border-orange-200', text: 'text-orange-900' },
  ESCARPE_CRITICO: { container: 'bg-rose-50 border-rose-200', text: 'text-rose-900' },
};

function RiskIcon({ level, className }: { level: RiskLevel; className?: string }) {
  if (level === 'CRITICO') return <ShieldAlert className={className} aria-hidden="true" />;
  if (level === 'MEDIO') return <AlertTriangle className={className} aria-hidden="true" />;
  return <ShieldCheck className={className} aria-hidden="true" />;
}

/**
 * Compact inline SVG rendering both E-W and N-S elevation cross-sections
 * from the real 5-point Open-Meteo Elevation sample.
 */
function ElevationCrossChart({ analysis }: { analysis: PointAnalysis }) {
  const { west, center, east, north, south } = analysis.sample;
  const allElevs = [west.elev, center.elev, east.elev, north.elev, south.elev];
  const minZ = Math.min(...allElevs);
  const maxZ = Math.max(...allElevs);
  const pad = Math.max(1, (maxZ - minZ) * 0.25);
  const yMin = minZ - pad;
  const yMax = maxZ + pad;

  const width = 280;
  const height = 84;
  const left = 36;
  const right = width - 14;
  const top = 12;
  const bottom = height - 20;

  const mapY = (z: number) =>
    bottom - ((z - yMin) / Math.max(0.01, yMax - yMin)) * (bottom - top);
  const x0 = left;
  const x1 = (left + right) / 2;
  const x2 = right;

  const ewPath = `M ${x0} ${mapY(west.elev)} L ${x1} ${mapY(center.elev)} L ${x2} ${mapY(east.elev)}`;
  const nsPath = `M ${x0} ${mapY(south.elev)} L ${x1} ${mapY(center.elev)} L ${x2} ${mapY(north.elev)}`;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-medium text-slate-700">Perfil topográfico cruzado (±30 m)</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-3 h-0.5 bg-sky-700 inline-block" aria-hidden="true" />
            O–E
          </span>
          <span className="inline-flex items-center gap-1">
            <span
              className="w-3 h-0.5 bg-slate-500 inline-block border-t border-dashed border-slate-600"
              aria-hidden="true"
            />
            S–N
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-22 bg-slate-50 border border-slate-200 rounded-md"
        role="img"
        aria-label="Perfil de elevación norte-sur y este-oeste de 5 puntos"
      >
        {/* Horizontal gridlines */}
        <line x1={left} y1={top} x2={right} y2={top} stroke="#e2e8f0" strokeWidth="1" />
        <line
          x1={left}
          y1={(top + bottom) / 2}
          x2={right}
          y2={(top + bottom) / 2}
          stroke="#e2e8f0"
          strokeWidth="1"
        />
        <line x1={left} y1={bottom} x2={right} y2={bottom} stroke="#cbd5e1" strokeWidth="1" />

        {/* Y-axis labels */}
        <text
          x={left - 5}
          y={top + 3}
          textAnchor="end"
          fontSize="9"
          fill="#64748b"
          fontFamily="IBM Plex Mono, monospace"
        >
          {maxZ.toFixed(0)}m
        </text>
        <text
          x={left - 5}
          y={bottom + 3}
          textAnchor="end"
          fontSize="9"
          fill="#64748b"
          fontFamily="IBM Plex Mono, monospace"
        >
          {minZ.toFixed(0)}m
        </text>

        {/* Cross-section paths */}
        <path
          d={nsPath}
          fill="none"
          stroke="#475569"
          strokeWidth="1.5"
          strokeDasharray="3 2.5"
        />
        <path d={ewPath} fill="none" stroke="#0369a1" strokeWidth="2" />

        {/* Sample vertices */}
        <circle cx={x0} cy={mapY(west.elev)} r="2.5" fill="#0369a1" />
        <circle cx={x2} cy={mapY(east.elev)} r="2.5" fill="#0369a1" />
        <circle cx={x0} cy={mapY(south.elev)} r="2.5" fill="#475569" />
        <circle cx={x2} cy={mapY(north.elev)} r="2.5" fill="#475569" />
        <circle
          cx={x1}
          cy={mapY(center.elev)}
          r="3.5"
          fill={RISK_STYLES[analysis.risk.level].bar}
          stroke="#ffffff"
          strokeWidth="1.2"
        />

        {/* X-axis labels */}
        <text
          x={x0}
          y={height - 5}
          textAnchor="start"
          fontSize="9"
          fill="#475569"
          fontFamily="IBM Plex Mono, monospace"
        >
          -30m (O/S)
        </text>
        <text
          x={x1}
          y={height - 5}
          textAnchor="middle"
          fontSize="9"
          fill="#0f172a"
          fontWeight="600"
          fontFamily="IBM Plex Mono, monospace"
        >
          {center.elev.toFixed(1)}m
        </text>
        <text
          x={x2}
          y={height - 5}
          textAnchor="end"
          fontSize="9"
          fill="#475569"
          fontFamily="IBM Plex Mono, monospace"
        >
          +30m (E/N)
        </text>
      </svg>

      {/* 3x3 Elevation Matrix (9 points, ~30 m spacing) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[10px] text-slate-500">
          <span>Matriz de elevación 3×3 (30 m)</span>
          <span className="font-mono tabular-nums">
            Prom. 8 vecinos: {analysis.sample.neighborsMeanElev.toFixed(1)} m
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[10px] text-center">
          {(
            [
              { lbl: 'NO', pt: analysis.sample.grid.nw },
              { lbl: 'N', pt: analysis.sample.grid.n },
              { lbl: 'NE', pt: analysis.sample.grid.ne },
              { lbl: 'O', pt: analysis.sample.grid.w },
              { lbl: 'C', pt: analysis.sample.grid.c, center: true },
              { lbl: 'E', pt: analysis.sample.grid.e },
              { lbl: 'SO', pt: analysis.sample.grid.sw },
              { lbl: 'S', pt: analysis.sample.grid.s },
              { lbl: 'SE', pt: analysis.sample.grid.se },
            ] as { lbl: string; pt: { elev: number }; center?: boolean }[]
          ).map(({ lbl, pt, center: isCenter }) => (
            <div
              key={lbl}
              className={`rounded border px-1 py-1 ${
                isCenter
                  ? analysis.sample.isConcaveDepression
                    ? 'bg-sky-50 border-sky-400 text-sky-950 font-semibold'
                    : 'bg-slate-900 border-slate-900 text-white font-semibold'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <span
                className={`block text-[9px] leading-none ${
                  isCenter
                    ? analysis.sample.isConcaveDepression
                      ? 'text-sky-700'
                      : 'text-slate-300'
                    : 'text-slate-400'
                }`}
              >
                {lbl}
              </span>
              <span className="leading-tight">{pt.elev.toFixed(1)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ModelInfoModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<'modelo' | 'controles'>('modelo');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[2000] bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-info-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] bg-white border border-slate-200 rounded-lg shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Info className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
            <h3 id="model-info-title" className="text-sm font-bold text-slate-900 truncate">
              Guía del Monitor y del Modelo de Riesgo
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar información"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 shrink-0">
          <button
            type="button"
            onClick={() => setTab('modelo')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'modelo'
                ? 'border-sky-700 text-sky-800 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Cómo funciona el modelo
          </button>
          <button
            type="button"
            onClick={() => setTab('controles')}
            className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === 'controles'
                ? 'border-sky-700 text-sky-800 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Cómo funcionan los controles
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 text-xs text-slate-700 leading-relaxed">
          {tab === 'modelo' ? (
            <>
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  1. Índice de Riesgo Compuesto (0 a 100)
                </h4>
                <p>
                  Cada punto evaluado recibe una calificación auditable formada por la suma
                  ponderada de 4 sub-factores independientes:
                </p>
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-slate-900">Hidrografía</span>
                    <span className="font-mono tabular-nums font-semibold text-sky-800">30%</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Distancia al elemento hídrico más cercano, peso según su etiqueta OSM/GeoJSON y
                    exposición adicional si el punto está aguas abajo.
                  </p>
                  <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-900">Lluvia Actual / Simulada</span>
                    <span className="font-mono tabular-nums font-semibold text-sky-800">30%</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Precipitación del deslizador (0–150 mm) normalizada frente al umbral efectivo
                    ajustado por la saturación previa del suelo.
                  </p>
                  <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-900">Topografía / Pendiente</span>
                    <span className="font-mono tabular-nums font-semibold text-sky-800">25%</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Pendiente calculada con una matriz 3×3 (cada 30 m) usando el método de Horn,
                    cota baja, laderas vulnerables, acantilados (≤ 120 m) y concavidad del terreno.
                  </p>
                  <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-900">
                      Saturación / Humedad del Suelo
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-sky-800">15%</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Lluvia real acumulada en las últimas 120 horas y humedad volumétrica del suelo
                    (0–9 cm y 9–27 cm en <span className="font-mono">m³/m³</span>, Open-Meteo{' '}
                    <span className="font-mono">past_days=5</span>), ajustada por pendiente y
                    concavidad local (Horn 3×3).
                  </p>
                  <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/80">
                    <span className="font-semibold text-slate-900">
                      Radar Satelital (cuando hay señal activa)
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-sky-800">20%</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Al activar el radar RainViewer con eco real (≥ 10 dBZ) o cargar una capa
                    procesada en <em>Opciones Avanzadas</em> (Sentinel-1 agua / humedad del suelo,
                    InSAR, GPM IMERG), los pesos se reajustan a 25% / 20% / 25% / 10% / 20% para
                    mantener suma exacta de 100%.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  2. Pesos según etiquetas reales del GeoJSON de Ensenada
                </h4>
                <ul className="space-y-1 text-[11px]">
                  <li className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span>Presas y embalses (ej. Emilio López Zamora · <span className="font-mono">water=reservoir</span>)</span>
                    <span className="font-mono font-semibold text-rose-700 shrink-0">×1.20</span>
                  </li>
                  <li className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span>Ríos y arroyos principales (<span className="font-mono">waterway=river</span>, <span className="font-mono">water=river</span>)</span>
                    <span className="font-mono font-semibold text-amber-700 shrink-0">×1.05</span>
                  </li>
                  <li className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span>Zonas de desbordamiento / inundación</span>
                    <span className="font-mono font-semibold text-amber-700 shrink-0">×1.00</span>
                  </li>
                  <li className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span>Arroyos estacionales y cuerpos de agua (<span className="font-mono">stream</span>, <span className="font-mono">natural=water</span>)</span>
                    <span className="font-mono font-semibold text-slate-800 shrink-0">×0.90–0.92</span>
                  </li>
                  <li className="flex justify-between gap-2 border-b border-slate-100 pb-1">
                    <span>Drenes y canales secundarios (<span className="font-mono">waterway=drain</span>, <span className="font-mono">canal</span>)</span>
                    <span className="font-mono font-semibold text-slate-600 shrink-0">×0.62</span>
                  </li>
                  <li className="flex justify-between gap-2">
                    <span>Acantilados (<span className="font-mono">natural=cliff</span>) a ≤ 120 m</span>
                    <span className="font-mono font-semibold text-orange-700 shrink-0">+deslave</span>
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  3. Saturación, aguas abajo y depresiones cóncavas
                </h4>
                <ul className="space-y-1 list-disc pl-4 text-[11px] text-slate-600">
                  <li>
                    <strong className="text-slate-800">Índice de Saturación del Suelo:</strong>{' '}
                    combina la lluvia acumulada de 5 días (&lt; 12 mm Bajo, 12–30 mm Medio{' '}
                    <strong>−15%</strong>, &gt; 30 mm Alto <strong>−40%</strong>) con la{' '}
                    <strong>humedad volumétrica real del suelo</strong> (Open-Meteo 0–9 cm y 9–27 cm
                    en <span className="font-mono">m³/m³</span>), modulada según la pendiente y
                    concavidad local (matriz 3×3: mayor retención en depresiones/cota baja y mayor
                    drenaje en laderas).
                  </li>
                  <li>
                    <strong className="text-slate-800">Exposición aguas abajo (≤ 500 m):</strong> se
                    consulta la altitud del tramo de presa o arroyo principal más cercano. Si el
                    punto evaluado está al menos 0.5 m más bajo, aumenta el factor hidráulico.
                  </li>
                  <li>
                    <strong className="text-slate-800">Depresión cóncava (matriz 3×3):</strong> si
                    el centro es ≥ 0.3 m más bajo que el promedio de sus 8 vecinos, se detecta riesgo
                    de <strong>encharcamiento urbano</strong> aunque no haya arroyos cerca.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  4. Umbrales de alerta
                </h4>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2">
                    <p className="font-bold text-emerald-800">Bajo</p>
                    <p className="font-mono text-emerald-700">0 – 35</p>
                  </div>
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-2">
                    <p className="font-bold text-amber-800">Medio</p>
                    <p className="font-mono text-amber-700">36 – 65</p>
                  </div>
                  <div className="rounded-md border border-rose-200 bg-rose-50 p-2">
                    <p className="font-bold text-rose-800">Crítico</p>
                    <p className="font-mono text-rose-700">66 – 100</p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  Nota: incluso con 0 mm de lluvia, los sub-factores de <em>Hidrografía</em> y{' '}
                  <em>Topografía</em> reflejan la susceptibilidad física del sitio mientras{' '}
                  <em>Lluvia Actual</em> permanece en 0/100.
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  Mapa y punto de análisis
                </h4>
                <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-slate-600">
                  <li>
                    <strong className="text-slate-800">Analizar una ubicación:</strong> haz clic
                    en cualquier punto del mapa, selecciona un punto de referencia rápido o pulsa{' '}
                    <strong>Evaluar mi ubicación por GPS</strong>.
                  </li>
                  <li>
                    <strong className="text-slate-800">Mover el punto:</strong> arrastra el
                    marcador de color sobre el mapa para recalcular otro sitio con su matriz 3×3 y
                    lluvia previa de 5 días.
                  </li>
                  <li>
                    <strong className="text-slate-800">Zoom de recuadro:</strong> activa la
                    herramienta de recuadro en el mapa para deslindar con un rectángulo la zona de
                    interés; el mapa la amplía automáticamente para que puedas señalar el punto de
                    interés con mayor precisión.
                  </li>
                  <li>
                    <strong className="text-slate-800">Zoom y encuadre:</strong> también puedes
                    usar la rueda del ratón, los botones <span className="font-mono">+/−</span> o
                    pulsar <strong>Acercar</strong> en el reporte para centrar el punto analizado.
                  </li>
                  <li>
                    <strong className="text-slate-800">Historial rápido:</strong> al final del
                    reporte puedes volver a abrir cualquiera de los últimos puntos evaluados.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  01. Capas y Cauces (panel izquierdo)
                </h4>
                <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-slate-600">
                  <li>
                    <strong className="text-slate-800">Capas base automáticas y Restablecer:</strong>{' '}
                    al abrir la app se cargan automáticamente los 75 elementos reales del GeoJSON de
                    Ensenada (arroyos, drenes, cuerpos de agua, presas y acantilados) más cauces
                    locales de referencia; el enlace discreto <strong>Restablecer capas base</strong>{' '}
                    vuelve a mostrarlas y reencuadra el mapa si las ocultaste.
                  </li>
                  <li>
                    <strong className="text-slate-800">Cargar Cauces de Esta Zona (OSM):</strong>{' '}
                    descarga en vivo cauces adicionales desde OpenStreetMap para el área visible del
                    mapa y los integra al cálculo de riesgo.
                  </li>
                  <li>
                    <strong className="text-slate-800">
                      Opciones Avanzadas › Cargar Polígonos/Cauces (.GeoJSON):
                    </strong>{' '}
                    sección colapsable para agregar tus propias capas de polígonos o líneas (se
                    integran al cálculo mientras estén visibles en la sección 01).
                  </li>
                  <li>
                    <strong className="text-slate-800">Iconos por capa:</strong> lupa para acercar,
                    ojo para mostrar/ocultar (afecta el cálculo) y papelera para eliminar capas
                    cargadas manualmente.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  02. Simulador de Lluvia y Exportación
                </h4>
                <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-slate-600">
                  <li>
                    <strong className="text-slate-800">Deslizador (0–150 mm) y escenarios:</strong>{' '}
                    ajusta la lluvia simulada o usa los botones <em>Seco, Moderada, Fuerte, Extrema</em>{' '}
                    para recalcular el reporte en tiempo real sin repetir consultas de elevación.
                  </li>
                  <li>
                    <strong className="text-slate-800">Obtener Lluvia Real (Open-Meteo):</strong>{' '}
                    consulta el acumulado real de las últimas 24 h (actualizando el deslizador), la
                    intensidad actual, la lluvia acumulada de 5 días y la humedad superficial del
                    suelo (0–9 cm en <span className="font-mono">m³/m³</span>).
                  </li>
                  <li>
                    <strong className="text-slate-800">Exportar HTML:</strong> desde la barra
                    superior puedes descargar una versión autónoma en un solo archivo HTML con tus
                    capas actuales y el mismo motor de riesgo.
                  </li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
                  03. Radar Satelital (panel izquierdo)
                </h4>
                <ul className="space-y-1.5 list-disc pl-4 text-[11px] text-slate-600">
                  <li>
                    <strong className="text-slate-800">Activar Radar en Vivo:</strong> superpone el
                    mosaico real procesado de RainViewer (escala Universal Blue en dBZ) y lee el
                    píxel exacto en cada clic para estimar mm/h (relación Marshall-Palmer).
                  </li>
                  <li>
                    <strong className="text-slate-800">
                      Opciones Avanzadas › Cargar Radar Procesado (.GeoJSON / .CSV):
                    </strong>{' '}
                    sección colapsable opcional para análisis fino (10–20 m). Permite importar
                    archivos reales (Sentinel-1 agua en dB o humedad del suelo en ΔdB positivo / % /
                    m³/m³, InSAR mm/año, GPM IMERG) y elegir tipo de dato y variable.
                  </li>
                </ul>
              </div>
            </>
          )}

          <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 leading-relaxed">
            <strong className="text-slate-900">Deslinde de responsabilidades:</strong> Este
            programa es una demostración educativa que utiliza índices heurísticos. No sirve para
            emitir dictámenes ni sustituye a Protección Civil, CONAGUA u otras autoridades
            competentes. Su uso e interpretación son responsabilidad exclusiva de quien lo aplique.
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] text-slate-500">
            Fuentes: OpenStreetMap · Open-Meteo Elevation &amp; Forecast · RainViewer
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}

export function ExecutivePanel({
  analysis,
  history,
  liveRain,
  loading,
  error,
  gpsLoading,
  gpsError,
  onQuickAnalyze,
  onLocateGps,
  onSelectHistory,
  onFocusPoint,
}: ExecutivePanelProps) {
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <aside className="bg-white border-l border-slate-200 flex flex-col h-full overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
          Reporte Ejecutivo
        </h2>
        <div className="flex items-center gap-2 shrink-0">
          {analysis && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {analysis.timestamp}
            </span>
          )}
          <button
            type="button"
            onClick={() => setInfoOpen(true)}
            title="Cómo funciona el modelo y los controles"
            aria-label="Información sobre el modelo y los controles"
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-sky-800 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Info</span>
          </button>
        </div>
      </div>

      {infoOpen && <ModelInfoModal onClose={() => setInfoOpen(false)} />}

      <div className="p-4 flex-1 space-y-4">
        {/* Error Banner */}
        {error && (
          <div className="flex items-start gap-2 p-3 rounded-md border bg-rose-50 border-rose-200 text-xs text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Error en consulta topográfica</p>
              <p className="mt-0.5 text-rose-700">{error}</p>
            </div>
          </div>
        )}

        {gpsError && (
          <div className="flex items-start gap-2 p-3 rounded-md border bg-amber-50 border-amber-200 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">No se pudo obtener ubicación GPS</p>
              <p className="mt-0.5 text-amber-800">{gpsError}</p>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="py-10 px-4 border border-slate-200 rounded-md bg-slate-50 flex flex-col items-center text-center gap-2.5">
            <Loader2 className="w-5 h-5 text-sky-700 animate-spin" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-800">
                Consultando topografía y lluvia previa…
              </p>
              <p className="text-[11px] text-slate-500">
                Matriz 3×3 (9 pts, cada 30 m) y lluvia acumulada de 5 días
              </p>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && !analysis && (
          <div className="space-y-4">
            <div className="p-4 rounded-md border border-dashed border-slate-300 bg-slate-50/70 text-center space-y-2">
              <Crosshair className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-slate-800">
                Selecciona un punto en el mapa
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Cada clic evalúa altitud, pendiente topográfica real y distancia mínima a los cauces
                cargados para clasificar el nivel de alerta de Protección Civil.
              </p>
            </div>

            {liveRain && (
              <div
                className={`rounded-md border p-3 space-y-2 ${
                  SATURATION_STYLES[liveRain.saturationLevel].container
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                    Lluvia acumulada (5 días)
                  </span>
                  <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                    {liveRain.accumulated5dMm.toFixed(1)} mm
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-black/5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                    Índice de Saturación del Suelo
                  </span>
                  <span
                    className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                      SATURATION_STYLES[liveRain.saturationLevel].text
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        SATURATION_STYLES[liveRain.saturationLevel].dot
                      }`}
                      aria-hidden="true"
                    />
                    {liveRain.saturationLabel}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500">
                  Referencia Ensenada · Actualizado {liveRain.fetchedAt}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={onLocateGps}
              disabled={gpsLoading}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              {gpsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {gpsLoading ? 'Obteniendo ubicación GPS…' : 'Evaluar mi ubicación por GPS'}
              </span>
            </button>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Puntos de referencia rápidos
              </p>
              <div className="space-y-1.5">
                {QUICK_TEST_POINTS.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => onQuickAnalyze(pt.lat, pt.lng)}
                    className="w-full text-left px-3 py-2 rounded-md border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{pt.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">{pt.detail}</p>
                    </div>
                    <MapPin className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Populated Executive Report */}
        {!loading && analysis && (
          <>
            {/* Alert Classification Banner */}
            <div
              className={`rounded-md border p-3.5 space-y-1.5 ${
                RISK_STYLES[analysis.risk.level].container
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RiskIcon
                    level={analysis.risk.level}
                    className={`w-5 h-5 shrink-0 ${RISK_STYLES[analysis.risk.level].badgeText}`}
                  />
                  <div>
                    <p
                      className={`text-sm font-bold leading-tight ${
                        RISK_STYLES[analysis.risk.level].title
                      }`}
                    >
                      {analysis.risk.label}
                    </p>
                    <p className="text-[11px] text-slate-600">{analysis.risk.dominantLabel}</p>
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0">
                  <span className="text-[9px] font-sans uppercase tracking-wider text-slate-600 block leading-none mb-0.5">
                    Índice compuesto
                  </span>
                  <span
                    className={`text-xl font-bold leading-none ${
                      RISK_STYLES[analysis.risk.level].title
                    }`}
                  >
                    {analysis.risk.score}
                  </span>
                  <span className="text-[10px] text-slate-500"> / 100</span>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/5">
                <p className="text-[11px] font-mono tabular-nums text-slate-600 truncate">
                  {analysis.lat.toFixed(5)}° N, {analysis.lng.toFixed(5)}° O · Lluvia:{' '}
                  {analysis.rainfallMmUsed.toFixed(0)} mm
                </p>
                <button
                  type="button"
                  onClick={() => onFocusPoint(analysis.lat, analysis.lng)}
                  title="Acercar mapa a este punto"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-800 hover:text-sky-950 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ZoomIn className="w-3 h-3" aria-hidden="true" />
                  <span>Acercar</span>
                </button>
              </div>
            </div>

            {/* Technical Metrics Grid */}
            <div className="grid grid-cols-3 border border-slate-200 rounded-md divide-x divide-slate-200 bg-white">
              <div className="p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Altitud</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                  {analysis.sample.center.elev.toFixed(1)}
                </p>
                <p className="text-[10px] font-mono text-slate-500">msnm</p>
              </div>
              <div className="p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Pendiente</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                  {analysis.sample.slopeDeg.toFixed(1)}°
                </p>
                <p className="text-[10px] font-mono text-slate-500">
                  {analysis.sample.slopePct.toFixed(1)}% · {analysis.sample.aspectLabel}
                </p>
              </div>
              <div className="p-2.5">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Dist. cauce</p>
                <p className="mt-1 font-mono tabular-nums text-base font-semibold text-slate-900">
                  {analysis.waterway
                    ? analysis.waterway.insideChannel
                      ? '0 m'
                      : analysis.waterway.distanceM > MAX_LOCAL_BASIN_DISTANCE_M
                        ? '> 2.5 km'
                        : analysis.waterway.distanceM >= 1000
                          ? `${(analysis.waterway.distanceM / 1000).toFixed(2)} km`
                          : `${Math.round(analysis.waterway.distanceM)} m`
                    : '—'}
                </p>
                <p
                  className="text-[10px] text-slate-500 truncate"
                  title={
                    analysis.waterway &&
                    (analysis.waterway.insideChannel ||
                      analysis.waterway.distanceM <= MAX_LOCAL_BASIN_DISTANCE_M)
                      ? analysis.waterway.nearestName
                      : 'Sin cauce local en subcuenca'
                  }
                >
                  {analysis.waterway
                    ? analysis.waterway.insideChannel
                      ? 'Dentro de cauce'
                      : analysis.waterway.distanceM > MAX_LOCAL_BASIN_DISTANCE_M
                        ? 'Otra subcuenca'
                        : analysis.waterway.nearestName
                    : 'Sin cauces'}
                </p>
              </div>
            </div>

            {/* Nearest Hydraulic Feature Tag & Downstream Exposure (500 m) */}
            {analysis.waterway &&
              (analysis.waterway.insideChannel ||
                analysis.waterway.distanceM <= MAX_LOCAL_BASIN_DISTANCE_M) && (
                <div
                  className={`rounded-md border p-2.5 space-y-1 text-xs ${
                    analysis.risk.downstreamExposure?.isDownstream
                      ? 'bg-sky-50 border-sky-300 text-sky-950'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      Elemento hídrico más cercano
                    </span>
                    <span className="font-mono tabular-nums text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      ×{analysis.waterway.hazardWeight.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-xs font-semibold truncate" title={analysis.waterway.nearestName}>
                    {analysis.waterway.nearestName}
                  </p>
                  <p className="text-[10px] text-slate-600 font-mono tabular-nums">
                    {analysis.waterway.featureTypeLabel} · {analysis.waterway.featureTag} ·{' '}
                    {analysis.waterway.hazardTierLabel}
                  </p>
                  {analysis.risk.downstreamExposure?.isDownstream && (
                    <p className="text-[11px] font-semibold text-sky-900 pt-1 border-t border-sky-200/70">
                      Aguas abajo de {analysis.risk.downstreamExposure.referenceName} (−
                      {analysis.risk.downstreamExposure.dropM.toFixed(1)} m a{' '}
                      {Math.round(analysis.risk.downstreamExposure.referenceDistanceM)} m): exposición
                      hidráulica incrementada.
                    </p>
                  )}
                </div>
              )}

            {/* Terrain Morphology (Horn 3x3 + Concavity Detection) */}
            <div
              className={`rounded-md border p-2.5 space-y-1 ${
                MORPHOLOGY_STYLES[analysis.sample.morphology].container
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                  Morfología del terreno
                </span>
                <span
                  className={`text-xs font-bold ${
                    MORPHOLOGY_STYLES[analysis.sample.morphology].text
                  }`}
                >
                  {analysis.sample.morphologyLabel}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>Método Horn 3×3 (30 m)</span>
                <span className="font-mono tabular-nums text-[10px] font-medium">
                  Δ vs vecinos: {analysis.sample.tpiM > 0 ? '+' : ''}
                  {analysis.sample.tpiM.toFixed(1)} m
                </span>
              </div>
              {analysis.sample.isConcaveDepression && (
                <p className="text-[11px] text-sky-900 font-medium pt-0.5 leading-snug">
                  Zona cóncava detectada: posible encharcamiento urbano aunque no haya un arroyo cercano.
                </p>
              )}
            </div>

            {/* Antecedent 5-day Rainfall & Soil Saturation Index */}
            <div
              className={`rounded-md border p-3 space-y-2 ${
                analysis.antecedentRain
                  ? SATURATION_STYLES[analysis.risk.soilSaturationLevel].container
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                    Lluvia acumulada (5 días)
                  </p>
                  {analysis.antecedentRain && (
                    <p className="text-[10px] text-slate-500 truncate">
                      {analysis.antecedentRain.windowLabel}
                    </p>
                  )}
                </div>
                <span className="font-mono tabular-nums text-base font-bold text-slate-900 shrink-0">
                  {analysis.antecedentRain
                    ? `${analysis.antecedentRain.accumulated5dMm.toFixed(1)} mm`
                    : 'N/D'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                  Índice de Saturación del Suelo
                </p>
                {analysis.antecedentRain ? (
                  <div className="text-right shrink-0">
                    <p
                      className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                        SATURATION_STYLES[analysis.risk.soilSaturationLevel].text
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          SATURATION_STYLES[analysis.risk.soilSaturationLevel].dot
                        }`}
                        aria-hidden="true"
                      />
                      {analysis.risk.soilSaturationLabel}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-slate-600">
                      {analysis.risk.rainThresholdPctReduction > 0
                        ? `Umbral lluvia −${analysis.risk.rainThresholdPctReduction}%`
                        : 'Umbral estándar'}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">Sin datos</p>
                )}
              </div>

              {analysis.risk.soilMoistureAdjustedM3 !== null && (
                <div className="pt-2 border-t border-black/5 space-y-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 font-medium">
                      Humedad estimada (ajustada por relieve)
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900 shrink-0">
                      {analysis.risk.soilMoistureAdjustedM3.toFixed(3)} m³/m³ ({analysis.risk.soilMoistureRelativePct}%)
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-600">
                    <span>
                      0–9 cm: {analysis.antecedentRain?.soilMoistureSurfaceM3?.toFixed(3) ?? '—'} · 9–27 cm:{' '}
                      {analysis.antecedentRain?.soilMoistureRootM3?.toFixed(3) ?? '—'}
                    </span>
                  </div>
                  {analysis.risk.soilMoistureAdjustmentLabel && (
                    <p className="text-[10px] text-slate-600">
                      Ajuste Horn 3×3: {analysis.risk.soilMoistureAdjustmentLabel}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Satellite Radar Reading (Pre-processed GeoJSON/CSV or live RainViewer) */}
            {(analysis.preprocessedRadarSample || analysis.liveRadarSample) && (
              <div
                className={`rounded-md border p-3 space-y-1.5 ${
                  analysis.risk.radarUsed
                    ? 'bg-sky-50 border-sky-300 text-sky-950'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                    <Radar className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
                    Radar Satelital
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-bold">
                    {analysis.risk.radarUsed && analysis.risk.radarReading
                      ? `${analysis.risk.radarReading.normalizedScore}/100`
                      : 'Sin eco / neutro'}
                  </span>
                </div>

                {analysis.preprocessedRadarSample && (
                  <div className="text-[11px] space-y-0.5 pt-1 border-t border-black/5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        {analysis.preprocessedRadarSample.layerName}
                      </span>
                      <span className="font-mono tabular-nums text-sky-900 shrink-0">
                        {analysis.preprocessedRadarSample.valueText}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-600">
                      {analysis.preprocessedRadarSample.modeLabel}
                      {analysis.preprocessedRadarSample.matchType === 'nearest' &&
                      analysis.preprocessedRadarSample.distanceM !== null
                        ? ` · nodo más cercano a ${Math.round(analysis.preprocessedRadarSample.distanceM)} m`
                        : ' · dentro del polígono'}
                    </p>
                  </div>
                )}

                {analysis.liveRadarSample && (
                  <div className="text-[11px] space-y-0.5 pt-1 border-t border-black/5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">
                        RainViewer {analysis.liveRadarSample.timestampLabel ? `(${analysis.liveRadarSample.timestampLabel} hrs)` : ''}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {analysis.liveRadarSample.valueText}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-600">
                      {analysis.liveRadarSample.hasSignal
                        ? 'Eco real detectado · tasa estimada Marshall-Palmer'
                        : 'Sin eco de lluvia activo sobre esta coordenada (0 dBZ)'}
                    </p>
                  </div>
                )}

                {analysis.risk.radarUsed && (
                  <p className="text-[10px] text-sky-900 font-medium pt-0.5">
                    Integrado en el Índice Compuesto con peso de 20%.
                  </p>
                )}
              </div>
            )}

            {/* Auditable Composite Risk Breakdown */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                  Índice de Riesgo Compuesto
                </p>
                <span className="font-mono tabular-nums text-xs font-bold text-slate-900">
                  {analysis.risk.score} / 100
                </span>
              </div>
              <div className="rounded-md border border-slate-200 bg-slate-50/60 p-2.5 space-y-2.5">
                {analysis.risk.subFactors.map((sf) => (
                  <div key={sf.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-800 font-medium truncate">
                        {sf.label}{' '}
                        <span className="text-[10px] font-mono text-slate-500">
                          ({sf.weightPct}%)
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px] shrink-0 text-slate-900">
                        <strong>{sf.score}</strong>/100{' '}
                        <span className="text-slate-500">(+{sf.contribution.toFixed(1)})</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${sf.score}%`,
                          backgroundColor:
                            sf.score >= 66 ? '#b91c1c' : sf.score >= 36 ? '#d97706' : '#0284c7',
                        }}
                      />
                    </div>
                    <p className="text-[10px] text-slate-500 leading-tight">{sf.detail}</p>
                  </div>
                ))}
                <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-700">
                  <span>Suma ponderada (100%)</span>
                  <strong className="text-slate-900">{analysis.risk.score} / 100</strong>
                </div>
              </div>
            </div>

            {/* Hazard Breakdown */}
            <div className="space-y-2.5 pt-1">
              <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                Desglose por Amenaza
              </p>
              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700 font-medium">Inundación pluvial / fluvial</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {analysis.risk.floodScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${analysis.risk.floodScore}%`,
                        backgroundColor:
                          analysis.risk.floodScore >= 66
                            ? '#b91c1c'
                            : analysis.risk.floodScore >= 36
                              ? '#d97706'
                              : '#0284c7',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-700 font-medium">
                      Deslave / remoción en masa
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {analysis.risk.landslideScore}/100
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${analysis.risk.landslideScore}%`,
                        backgroundColor:
                          analysis.risk.landslideScore >= 66
                            ? '#b91c1c'
                            : analysis.risk.landslideScore >= 36
                              ? '#d97706'
                              : '#c2410c',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Elevation Cross-Section */}
            <div className="pt-2 border-t border-slate-100">
              <ElevationCrossChart analysis={analysis} />
            </div>

            {/* Technical Diagnosis */}
            <div className="pt-2 border-t border-slate-100 space-y-1.5">
              <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                Diagnóstico Técnico
              </p>
              <p className="text-xs text-slate-700 leading-relaxed">{analysis.risk.diagnosis}</p>
              {analysis.risk.triggers.length > 0 && (
                <p className="text-[11px] text-slate-500 leading-relaxed pt-0.5">
                  Factores: {analysis.risk.triggers.join(' · ')}
                </p>
              )}
            </div>

            {/* 2 Recommended Actions for Civil Protection */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
                Acciones para Protección Civil
              </p>
              <ol className="space-y-2">
                {analysis.risk.actions.map((action, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 p-2.5 rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-800 leading-relaxed"
                  >
                    <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{action}</span>
                  </li>
                ))}
              </ol>
            </div>
          </>
        )}

        {/* Compact Recent Evaluation History */}
        {history.length > 0 && (
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Puntos Evaluados ({history.length})
            </p>
            <div className="space-y-1">
              {history.slice(0, 4).map((item) => {
                const isSelected = analysis?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectHistory(item)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md border text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-100 border-slate-300 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono tabular-nums truncate">
                      {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                    </span>
                    <span
                      className={`font-semibold shrink-0 ${RISK_STYLES[item.risk.level].badgeText}`}
                    >
                      {item.risk.level === 'CRITICO'
                        ? 'Crítico'
                        : item.risk.level === 'MEDIO'
                          ? 'Medio'
                          : 'Bajo'}{' '}
                      · {item.risk.score}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
