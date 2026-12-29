import { useRef } from 'react';
import {
  CloudRain,
  Eye,
  EyeOff,
  Loader2,
  Map as MapIcon,
  Trash2,
  Upload,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Waves,
  ZoomIn,
} from 'lucide-react';
import type { GisLayerRecord, LiveRainfallData } from '../types/gis';

interface ControlSidebarProps {
  layers: GisLayerRecord[];
  rainfallMm: number;
  liveRain: LiveRainfallData | null;
  rainLoading: boolean;
  rainError: string | null;
  layerMessage: { type: 'success' | 'error'; text: string } | null;
  overpassLoading: boolean;
  onRainfallChange: (value: number) => void;
  onFetchRealRain: () => void;
  onLoadBaseLayers: () => void;
  onFetchOverpass: () => void;
  onUploadGeoJson: (file: File) => void;
  onToggleLayer: (id: string) => void;
  onZoomToLayer: (id: string) => void;
  onRemoveLayer: (id: string) => void;
}

const RAIN_PRESETS = [
  { label: 'Seco', value: 0 },
  { label: 'Moderada', value: 25 },
  { label: 'Fuerte', value: 60 },
  { label: 'Extrema', value: 110 },
];

export function ControlSidebar({
  layers,
  rainfallMm,
  liveRain,
  rainLoading,
  rainError,
  layerMessage,
  overpassLoading,
  onRainfallChange,
  onFetchRealRain,
  onLoadBaseLayers,
  onFetchOverpass,
  onUploadGeoJson,
  onToggleLayer,
  onZoomToLayer,
  onRemoveLayer,
}: ControlSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sliderPct = Math.min(100, Math.max(0, (rainfallMm / 150) * 100));
  const sliderTrackColor =
    rainfallMm >= 75 ? '#b91c1c' : rainfallMm >= 35 ? '#d97706' : '#0284c7';

  const rainfallCategoryLabel =
    rainfallMm >= 100
      ? 'Tormenta extraordinaria'
      : rainfallMm >= 75
        ? 'Lluvia extrema'
        : rainfallMm >= 40
          ? 'Lluvia fuerte'
          : rainfallMm >= 15
            ? 'Lluvia moderada'
            : rainfallMm > 0
              ? 'Lluvia ligera'
              : 'Sin precipitación';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadGeoJson(file);
    }
    // Reset input so re-uploading the same file triggers onChange
    e.target.value = '';
  };

  return (
    <aside className="bg-white border-r border-slate-200 flex flex-col h-full overflow-y-auto">
      {/* Section 1: Map Layers */}
      <section className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
            01. Capas y Cauces
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {layers.filter((l) => l.visible).length}/{layers.length} activas
          </span>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onLoadBaseLayers}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <MapIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Cargar Capas Base de Ensenada</span>
          </button>

          <button
            type="button"
            onClick={onFetchOverpass}
            disabled={overpassLoading}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-sky-900 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            {overpassLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Waves className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {overpassLoading
                ? 'Descargando cauces OSM…'
                : 'Cargar Cauces de Esta Zona (OSM)'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">Cargar Polígonos/Cauces (.GeoJSON)</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {layerMessage && (
          <div
            className={`flex items-start gap-2 text-xs px-2.5 py-2 rounded-md border ${
              layerMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {layerMessage.type === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span className="leading-snug">{layerMessage.text}</span>
          </div>
        )}

        {/* Active layers list */}
        <div className="pt-1 space-y-1.5">
          {layers.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No hay capas cargadas. Presiona el botón superior para restablecer las capas base.
            </p>
          ) : (
            layers.map((layer) => (
              <div
                key={layer.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-slate-200 bg-slate-50/70"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{
                      backgroundColor: layer.fillColor ?? layer.color,
                      border: `1.5px solid ${layer.color}`,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-medium truncate ${
                        layer.visible ? 'text-slate-900' : 'text-slate-400 line-through'
                      }`}
                      title={layer.name}
                    >
                      {layer.name}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {layer.featureCount} elem. ·{' '}
                      {layer.source === 'base' ? 'Base' : 'GeoJSON'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onZoomToLayer(layer.id)}
                    title={`Acercar a ${layer.name}`}
                    aria-label={`Acercar a ${layer.name}`}
                    className="p-1.5 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded transition-colors cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleLayer(layer.id)}
                    aria-label={layer.visible ? `Ocultar ${layer.name}` : `Mostrar ${layer.name}`}
                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                  {layer.source === 'geojson' && (
                    <button
                      type="button"
                      onClick={() => onRemoveLayer(layer.id)}
                      aria-label={`Eliminar ${layer.name}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Section 2: Rainfall Simulator */}
      <section className="p-4 border-b border-slate-200 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
            02. Simulador de Lluvia
          </h2>
          <span className="text-[11px] text-slate-500">{rainfallCategoryLabel}</span>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="rainfall-slider" className="text-xs font-medium text-slate-600">
              Lluvia acumulada
            </label>
            <div className="flex items-baseline gap-1 font-mono tabular-nums">
              <span className="text-2xl font-semibold text-slate-900">
                {rainfallMm.toFixed(rainfallMm % 1 === 0 ? 0 : 1)}
              </span>
              <span className="text-xs text-slate-500">mm</span>
            </div>
          </div>

          <input
            id="rainfall-slider"
            type="range"
            min={0}
            max={150}
            step={1}
            value={Math.min(150, rainfallMm)}
            onChange={(e) => onRainfallChange(Number(e.target.value))}
            className="rain-slider"
            style={{
              background: `linear-gradient(to right, ${sliderTrackColor} 0%, ${sliderTrackColor} ${sliderPct}%, #cbd5e1 ${sliderPct}%, #cbd5e1 100%)`,
            }}
          />

          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-500 select-none">
            <span>0</span>
            <span>25</span>
            <span>50</span>
            <span>75</span>
            <span>100</span>
            <span>150</span>
          </div>

          <div className="grid grid-cols-4 gap-1 pt-0.5">
            {RAIN_PRESETS.map((preset) => {
              const active = Math.abs(rainfallMm - preset.value) < 0.5;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onRainfallChange(preset.value)}
                  className={`py-1.5 px-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onFetchRealRain}
          disabled={rainLoading}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-900 bg-white hover:bg-slate-50 border border-slate-300 rounded-md transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
        >
          {rainLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <CloudRain className="w-3.5 h-3.5 text-sky-700 shrink-0" aria-hidden="true" />
          )}
          <span className="truncate">
            {rainLoading ? 'Consultando Open-Meteo…' : 'Obtener Lluvia Real (Open-Meteo)'}
          </span>
        </button>

        {rainError && (
          <div className="flex items-start gap-2 text-xs px-2.5 py-2 rounded-md border bg-rose-50 border-rose-200 text-rose-800">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{rainError}</span>
          </div>
        )}

        {liveRain && !rainError && (
          <div className="border border-slate-200 rounded-md p-2.5 bg-white space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-500">
              <span className="font-medium text-slate-700">Observación Open-Meteo</span>
              <span className="font-mono tabular-nums text-[11px]">{liveRain.fetchedAt}</span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono tabular-nums text-[11px] text-slate-700">
              <div>
                <span className="font-sans text-slate-500 block">Acum. 24 h</span>
                <span className="font-semibold text-slate-900">
                  {liveRain.accumulated24hMm.toFixed(1)} mm
                </span>
              </div>
              <div>
                <span className="font-sans text-slate-500 block">Intensidad actual</span>
                <span className="font-semibold text-slate-900">
                  {liveRain.currentPrecipitationMmH.toFixed(1)} mm/h
                </span>
              </div>
              <div className="col-span-2 pt-1.5 mt-0.5 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="font-sans text-slate-600 font-medium">
                  Lluvia acumulada (5 días)
                </span>
                <span className="font-semibold text-slate-900">
                  {liveRain.accumulated5dMm.toFixed(1)} mm
                </span>
              </div>
              <div className="col-span-2 flex items-center justify-between gap-2">
                <span className="font-sans text-slate-600 font-medium">
                  Índice de Saturación del Suelo
                </span>
                <span
                  className={`font-sans font-bold ${
                    liveRain.saturationLevel === 'ALTO'
                      ? 'text-rose-700'
                      : liveRain.saturationLevel === 'MEDIO'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {liveRain.saturationLabel}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 pt-0.5">
              {liveRain.windowLabel}
              {liveRain.temperatureC !== null ? ` · Temp. ${liveRain.temperatureC} °C` : ''}
            </p>
          </div>
        )}
      </section>

      {/* Section 3: Alert Legend */}
      <section className="p-4 space-y-2.5">
        <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
          03. Criterios de Alerta
        </h2>
        <div className="space-y-2 text-xs text-slate-600">
          <div className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-emerald-800">Riesgo Bajo (0–35)</span>
              <p className="text-[11px] text-slate-500">
                Terreno estable, cota segura o precipitación mínima.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-amber-800">Riesgo Medio (36–65)</span>
              <p className="text-[11px] text-slate-500">
                Cercanía moderada a arroyos o pendiente media con lluvia activa.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold text-rose-800">Riesgo Crítico (66–100)</span>
              <p className="text-[11px] text-slate-500">
                Alta probabilidad de inundación súbita o deslizamiento de ladera.
              </p>
            </div>
          </div>
        </div>
        <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 leading-relaxed">
          Haz clic en cualquier punto del mapa para consultar una matriz 3×3 de 9 elevaciones
          (cada 30 m, método de Horn) en una sola petición a Open-Meteo Elevation.
        </p>
      </section>
    </aside>
  );
}
