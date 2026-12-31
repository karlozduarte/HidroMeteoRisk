import { useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  CloudRain,
  Eye,
  EyeOff,
  Loader2,
  Radar,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Waves,
  ZoomIn,
} from 'lucide-react';
import { RADAR_MODE_LABELS } from '../utils/radarUtils';
import type {
  GisLayerRecord,
  LiveRainfallData,
  RadarLayerRecord,
  RadarMode,
  RainViewerMeta,
} from '../types/gis';

interface ControlSidebarProps {
  layers: GisLayerRecord[];
  rainfallMm: number;
  liveRain: LiveRainfallData | null;
  rainLoading: boolean;
  rainError: string | null;
  layerMessage: { type: 'success' | 'error'; text: string } | null;
  overpassLoading: boolean;
  radarLayers: RadarLayerRecord[];
  radarMessage: { type: 'success' | 'error'; text: string } | null;
  rainViewerEnabled: boolean;
  rainViewerLoading: boolean;
  rainViewerError: string | null;
  rainViewerMeta: RainViewerMeta | null;
  rainViewerOpacity: number;
  onRainfallChange: (value: number) => void;
  onFetchRealRain: () => void;
  onLoadBaseLayers: () => void;
  onFetchOverpass: () => void;
  onUploadGeoJson: (file: File) => void;
  onToggleLayer: (id: string) => void;
  onZoomToLayer: (id: string) => void;
  onRemoveLayer: (id: string) => void;
  onToggleRainViewer: () => void;
  onRefreshRainViewer: () => void;
  onRainViewerOpacityChange: (value: number) => void;
  onUploadRadarFile: (file: File) => void;
  onToggleRadarLayer: (id: string) => void;
  onZoomToRadarLayer: (id: string) => void;
  onRemoveRadarLayer: (id: string) => void;
  onUpdateRadarLayerConfig: (id: string, mode: RadarMode, valueField: string) => void;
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
  radarLayers,
  radarMessage,
  rainViewerEnabled,
  rainViewerLoading,
  rainViewerError,
  rainViewerMeta,
  rainViewerOpacity,
  onRainfallChange,
  onFetchRealRain,
  onLoadBaseLayers,
  onFetchOverpass,
  onUploadGeoJson,
  onToggleLayer,
  onZoomToLayer,
  onRemoveLayer,
  onToggleRainViewer,
  onRefreshRainViewer,
  onRainViewerOpacityChange,
  onUploadRadarFile,
  onToggleRadarLayer,
  onZoomToRadarLayer,
  onRemoveRadarLayer,
  onUpdateRadarLayerConfig,
}: ControlSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const radarInputRef = useRef<HTMLInputElement>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);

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

  const handleRadarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadRadarFile(file);
    }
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

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onLoadBaseLayers}
              title="Restablecer capas base de Ensenada y reencuadrar el mapa"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:text-sky-800 hover:bg-sky-50 rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
            >
              <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Restablecer capas base</span>
            </button>
          </div>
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
              No hay capas cargadas. Usa «Restablecer capas base» para volver a cargarlas.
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
              {liveRain.soilMoistureSurfaceM3 !== null && (
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <span className="font-sans text-slate-600 font-medium">
                    Humedad del suelo (0–9 cm)
                  </span>
                  <span className="font-semibold text-slate-900">
                    {liveRain.soilMoistureSurfaceM3.toFixed(3)} m³/m³
                  </span>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-500 pt-0.5">
              {liveRain.windowLabel}
              {liveRain.temperatureC !== null ? ` · Temp. ${liveRain.temperatureC} °C` : ''}
            </p>
          </div>
        )}
      </section>

      {/* Section 3: Satellite Radar */}
      <section className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
            03. Radar Satelital
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            {(rainViewerEnabled ? 1 : 0) + radarLayers.filter((l) => l.visible).length} activas
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleRainViewer}
              disabled={rainViewerLoading}
              aria-pressed={rainViewerEnabled}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                rainViewerEnabled
                  ? 'bg-sky-700 border-sky-800 text-white hover:bg-sky-800'
                  : 'bg-sky-50 border-sky-200 text-sky-900 hover:bg-sky-100'
              }`}
            >
              {rainViewerLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Radar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate">
                {rainViewerLoading
                  ? 'Cargando radar…'
                  : rainViewerEnabled
                    ? 'Radar en Vivo Activo'
                    : 'Activar Radar en Vivo'}
              </span>
            </button>

            {rainViewerEnabled && (
              <button
                type="button"
                onClick={onRefreshRainViewer}
                disabled={rainViewerLoading}
                title="Actualizar cuadro de radar RainViewer"
                aria-label="Actualizar cuadro de radar RainViewer"
                className="p-2 text-slate-600 hover:text-sky-800 hover:bg-sky-50 border border-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${rainViewerLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            )}
          </div>

          {rainViewerError && (
            <div className="flex items-start gap-2 text-xs px-2.5 py-2 rounded-md border bg-rose-50 border-rose-200 text-rose-800">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-snug">{rainViewerError}</span>
            </div>
          )}

          {rainViewerEnabled && rainViewerMeta && !rainViewerError && (
            <div className="border border-sky-200 bg-sky-50/40 rounded-md p-2.5 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2 text-slate-700">
                <span className="font-medium truncate">RainViewer · Radar compuesto</span>
                <span className="font-mono tabular-nums text-[10px] text-sky-900 font-semibold shrink-0">
                  {rainViewerMeta.frames[rainViewerMeta.selectedIndex]?.label || ''} hrs
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-slate-600">
                  <label htmlFor="radar-opacity-slider">Opacidad de capa</label>
                  <span className="font-mono tabular-nums">{Math.round(rainViewerOpacity * 100)}%</span>
                </div>
                <input
                  id="radar-opacity-slider"
                  type="range"
                  min={0.2}
                  max={0.95}
                  step={0.05}
                  value={rainViewerOpacity}
                  onChange={(e) => onRainViewerOpacityChange(Number(e.target.value))}
                  className="w-full accent-sky-700 cursor-pointer"
                />
              </div>

              {/* Universal Blue dBZ scale */}
              <div className="space-y-1 pt-0.5">
                <div className="h-2 w-full rounded-xs overflow-hidden grid grid-cols-5">
                  <div className="bg-[#00a3e0]" />
                  <div className="bg-[#005588]" />
                  <div className="bg-[#ffee00]" />
                  <div className="bg-[#ff4400]" />
                  <div className="bg-[#ff77ff]" />
                </div>
                <div className="flex justify-between font-mono tabular-nums text-[9px] text-slate-500">
                  <span>15 dBZ</span>
                  <span>30</span>
                  <span>35</span>
                  <span>45</span>
                  <span>55+</span>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Unified collapsible Advanced Options: custom GeoJSON + pre-processed radar */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setAdvancedOpen((prev) => !prev)}
            aria-expanded={advancedOpen}
            className="w-full flex items-center justify-between gap-2 py-1 text-left text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 rounded"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <span>Opciones Avanzadas</span>
              {radarLayers.length > 0 && (
                <span className="text-[10px] font-mono tabular-nums text-sky-800 bg-sky-50 border border-sky-200 px-1.5 py-0.2 rounded">
                  {radarLayers.length}
                </span>
              )}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                advancedOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {advancedOpen && (
            <div className="mt-2.5 space-y-2.5">
              <div className="space-y-1.5">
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
                <p className="text-[10px] text-slate-500 leading-snug">
                  Agrega cartografía propia (drenes, laderas o atlas municipal). Se suma al cálculo
                  de riesgo mientras esté visible en la sección 01.
                </p>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => radarInputRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Cargar Radar Procesado (.GeoJSON / .CSV)</span>
                </button>
                <input
                  ref={radarInputRef}
                  type="file"
                  accept=".geojson,.json,.csv,application/geo+json,application/json,text/csv"
                  onChange={handleRadarFileChange}
                  className="hidden"
                />
                <p className="text-[10px] text-slate-500 leading-snug">
                  Opcional para análisis fino (10–20 m). Compatible con Sentinel-1 SAR (agua en dB o
                  humedad del suelo en ΔdB, % o m³/m³), InSAR (mm/año) y GPM IMERG (mm/h).
                </p>
              </div>

              {radarMessage && (
                <div
                  className={`flex items-start gap-2 text-xs px-2.5 py-2 rounded-md border ${
                    radarMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {radarMessage.type === 'success' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span className="leading-snug">{radarMessage.text}</span>
                </div>
              )}

              {radarLayers.length > 0 && (
                <div className="space-y-2 pt-0.5">
                  {radarLayers.map((rl) => (
                    <div
                      key={rl.id}
                      className="rounded-md border border-slate-200 bg-slate-50/70 p-2 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-medium truncate ${
                              rl.visible ? 'text-slate-900' : 'text-slate-400 line-through'
                            }`}
                            title={rl.name}
                          >
                            {rl.name}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                            {rl.featureCount} elem. · radio{' '}
                            {rl.captureRadiusM >= 1000
                              ? `${(rl.captureRadiusM / 1000).toFixed(1)} km`
                              : `${rl.captureRadiusM} m`}
                          </p>
                        </div>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onZoomToRadarLayer(rl.id)}
                            title={`Acercar a ${rl.name}`}
                            aria-label={`Acercar a ${rl.name}`}
                            className="p-1 text-slate-500 hover:text-sky-700 hover:bg-sky-50 rounded transition-colors cursor-pointer"
                          >
                            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleRadarLayer(rl.id)}
                            aria-label={rl.visible ? `Ocultar ${rl.name}` : `Mostrar ${rl.name}`}
                            className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                          >
                            {rl.visible ? (
                              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveRadarLayer(rl.id)}
                            aria-label={`Eliminar ${rl.name}`}
                            className="p-1 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5">
                        <select
                          value={rl.mode}
                          aria-label={`Tipo de dato radar para ${rl.name}`}
                          onChange={(e) =>
                            onUpdateRadarLayerConfig(rl.id, e.target.value as RadarMode, rl.valueField)
                          }
                          className="w-full text-[11px] bg-white border border-slate-200 rounded px-2 py-1 text-slate-800 focus:outline-none focus:border-sky-500"
                        >
                          {(Object.keys(RADAR_MODE_LABELS) as RadarMode[]).map((m) => (
                            <option key={m} value={m}>
                              {RADAR_MODE_LABELS[m]}
                            </option>
                          ))}
                        </select>

                        {rl.availableNumericFields.length > 0 && (
                          <select
                            value={rl.valueField}
                            aria-label={`Variable numérica para ${rl.name}`}
                            onChange={(e) =>
                              onUpdateRadarLayerConfig(rl.id, rl.mode, e.target.value)
                            }
                            className="w-full text-[11px] font-mono bg-white border border-slate-200 rounded px-2 py-1 text-slate-700 focus:outline-none focus:border-sky-500"
                          >
                            {rl.availableNumericFields.map((field) => (
                              <option key={field} value={field}>
                                {field} ({rl.unit})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Section 4: Alert Legend */}
      <section className="p-4 space-y-2.5">
        <h2 className="text-xs font-semibold tracking-wider text-slate-700 uppercase">
          04. Criterios de Alerta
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
