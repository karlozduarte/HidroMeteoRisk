import {
  AlertCircle,
  AlertTriangle,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  ZoomIn,
} from 'lucide-react';
import { MAX_LOCAL_BASIN_DISTANCE_M, QUICK_TEST_POINTS } from '../data/ensenadaLayers';
import type { PointAnalysis, RiskLevel } from '../types/gis';

interface ExecutivePanelProps {
  analysis: PointAnalysis | null;
  history: PointAnalysis[];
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
        <span className="font-medium text-slate-700">Perfil topográfico cruzado (±50 m)</span>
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
          -50m (O/S)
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
          +50m (E/N)
        </text>
      </svg>

      <div className="grid grid-cols-5 gap-1 text-center font-mono tabular-nums text-[10px] text-slate-600">
        <div>
          <span className="text-slate-400 block">O</span>
          <span>{west.elev.toFixed(1)}</span>
        </div>
        <div>
          <span className="text-slate-400 block">S</span>
          <span>{south.elev.toFixed(1)}</span>
        </div>
        <div className="font-semibold text-slate-900">
          <span className="text-slate-500 block font-normal">C</span>
          <span>{center.elev.toFixed(1)}</span>
        </div>
        <div>
          <span className="text-slate-400 block">N</span>
          <span>{north.elev.toFixed(1)}</span>
        </div>
        <div>
          <span className="text-slate-400 block">E</span>
          <span>{east.elev.toFixed(1)}</span>
        </div>
      </div>
    </div>
  );
}

export function ExecutivePanel({
  analysis,
  history,
  loading,
  error,
  gpsLoading,
  gpsError,
  onQuickAnalyze,
  onLocateGps,
  onSelectHistory,
  onFocusPoint,
}: ExecutivePanelProps) {
  return (
    <aside className="bg-white border-l border-slate-200 flex flex-col h-full overflow-y-auto">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
          Reporte Ejecutivo
        </h2>
        {analysis && (
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {analysis.timestamp}
          </span>
        )}
      </div>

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
                Consultando elevación en 5 puntos…
              </p>
              <p className="text-[11px] text-slate-500">
                Open-Meteo Elevation (centro y desplazamientos ±50 m)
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
                  <span
                    className={`text-xl font-bold leading-none ${
                      RISK_STYLES[analysis.risk.level].title
                    }`}
                  >
                    {analysis.risk.score}
                  </span>
                  <span className="text-[10px] text-slate-500 block">/ 100</span>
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
                  {analysis.sample.slopePct.toFixed(1)}%
                </p>
                <p className="text-[10px] font-mono text-slate-500">
                  {analysis.sample.slopeDeg.toFixed(1)}° · {analysis.sample.aspectLabel}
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
