import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoJsonObject } from 'geojson';
import { ControlSidebar } from './components/ControlSidebar';
import { ExecutivePanel } from './components/ExecutivePanel';
import { MapViewport } from './components/MapViewport';
import { TopBar } from './components/TopBar';
import { createBaseEnsenadaLayers, USER_GEOJSON_COUNTS } from './data/ensenadaLayers';
import type {
  GisLayerRecord,
  LatLngPoint,
  LiveRainfallData,
  PointAnalysis,
  RadarLayerRecord,
  RadarMode,
  RainViewerMeta,
} from './types/gis';
import { downloadStandaloneHtml } from './utils/exportStandaloneHtml';
import {
  checkInsideSlopeZone,
  classifyUploadedGeoJsonCategory,
  countGeoJsonFeatures,
  minDistanceToCliffs,
  minDistanceToWaterways,
} from './utils/geoMath';
import {
  fetchAntecedentRainfallAtPoint,
  fetchElevationCrossWithRef,
  fetchRealRainfallEnsenada,
} from './utils/openMeteo';
import { fetchOsmWaterwaysInBounds, type MapBoundsBox } from './utils/overpass';
import {
  fetchRainViewerMeta,
  parseRadarFile,
  recalcRadarLayerStats,
  sampleRadarLayersAtPoint,
  sampleRainViewerAtPoint,
  selectPrimaryRadarReading,
} from './utils/radarUtils';
import { evaluateHydroRisk } from './utils/riskEngine';

type MobileTab = 'mapa' | 'controles' | 'reporte';

export default function App() {
  const [layers, setLayers] = useState<GisLayerRecord[]>(() => createBaseEnsenadaLayers());
  const [rainfallMm, setRainfallMm] = useState<number>(35);
  const [liveRain, setLiveRain] = useState<LiveRainfallData | null>(null);
  const [rainLoading, setRainLoading] = useState<boolean>(false);
  const [rainError, setRainError] = useState<string | null>(null);
  const [layerMessage, setLayerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [overpassLoading, setOverpassLoading] = useState<boolean>(false);
  const mapBoundsRef = useRef<MapBoundsBox | null>(null);

  const [analysis, setAnalysis] = useState<PointAnalysis | null>(null);
  const [history, setHistory] = useState<PointAnalysis[]>([]);
  const [pendingPoint, setPendingPoint] = useState<LatLngPoint | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [gpsLocation, setGpsLocation] = useState<{
    lat: number;
    lng: number;
    accuracyM: number;
  } | null>(null);
  const [gpsLoading, setGpsLoading] = useState<boolean>(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [fitBoundsTrigger, setFitBoundsTrigger] = useState<number>(0);
  const [zoomTargetLayer, setZoomTargetLayer] = useState<{
    id: string;
    trigger: number;
  } | null>(null);
  const [zoomTargetRadarLayer, setZoomTargetRadarLayer] = useState<{
    id: string;
    trigger: number;
  } | null>(null);
  const [focusPointRequest, setFocusPointRequest] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    trigger: number;
  } | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('mapa');

  const [radarLayers, setRadarLayers] = useState<RadarLayerRecord[]>([]);
  const [radarMessage, setRadarMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [rainViewerEnabled, setRainViewerEnabled] = useState<boolean>(false);
  const [rainViewerLoading, setRainViewerLoading] = useState<boolean>(false);
  const [rainViewerError, setRainViewerError] = useState<string | null>(null);
  const [rainViewerMeta, setRainViewerMeta] = useState<RainViewerMeta | null>(null);
  const [rainViewerOpacity, setRainViewerOpacity] = useState<number>(0.65);

  const recomputeAnalysis = useCallback(
    (
      base: PointAnalysis,
      nextRainfall: number,
      nextLayers: GisLayerRecord[],
      nextRadarLayers: RadarLayerRecord[],
      nextRainViewerActive: boolean
    ): PointAnalysis => {
      const point = { lat: base.lat, lng: base.lng };
      const waterway = minDistanceToWaterways(point, nextLayers);
      const majorRef = minDistanceToWaterways(point, nextLayers, { majorOnly: true });
      const keepMajorRef =
        majorRef && base.majorWaterwayRef && majorRef.nearestName === base.majorWaterwayRef.nearestName
          ? base.majorWaterwayElevM
          : null;
      const cliffDistance = minDistanceToCliffs(point, nextLayers);
      const inSlopeZone = checkInsideSlopeZone(point, nextLayers);
      const preprocessedRadarSample = sampleRadarLayersAtPoint(point, nextRadarLayers);
      const liveRadarSample = nextRainViewerActive ? base.liveRadarSample : null;
      const radarReading = selectPrimaryRadarReading(preprocessedRadarSample, liveRadarSample);
      const risk = evaluateHydroRisk({
        rainfallMm: nextRainfall,
        antecedent5dMm: base.antecedentRain?.accumulated5dMm ?? null,
        soilMoistureSurfaceM3: base.antecedentRain?.soilMoistureSurfaceM3 ?? null,
        soilMoistureRootM3: base.antecedentRain?.soilMoistureRootM3 ?? null,
        sample: base.sample,
        waterway,
        majorWaterwayRef: majorRef,
        majorWaterwayElevM: keepMajorRef,
        cliffDistance,
        inSlopeZone,
        radarReading,
      });
      return {
        ...base,
        waterway,
        majorWaterwayRef: majorRef,
        majorWaterwayElevM: keepMajorRef,
        cliffDistance,
        inSlopeZone,
        rainfallMmUsed: nextRainfall,
        preprocessedRadarSample,
        liveRadarSample,
        radarReading,
        risk,
      };
    },
    []
  );

  // Immediately re-evaluate risk when rainfall slider, visible layers, or radar layers change
  useEffect(() => {
    setAnalysis((prev) =>
      prev ? recomputeAnalysis(prev, rainfallMm, layers, radarLayers, rainViewerEnabled) : null
    );
    setHistory((prev) =>
      prev.length
        ? prev.map((item) =>
            recomputeAnalysis(item, rainfallMm, layers, radarLayers, rainViewerEnabled)
          )
        : prev
    );
  }, [rainfallMm, layers, radarLayers, rainViewerEnabled, recomputeAnalysis]);

  const handleAnalyzePoint = useCallback(
    async (point: LatLngPoint, options?: { fromGps?: boolean }) => {
      if (!options?.fromGps) {
        setGpsLocation(null);
      }
      setPendingPoint(point);
      setAnalysisLoading(true);
      setAnalysisError(null);
      setMobileTab('reporte');

      try {
        const waterway = minDistanceToWaterways(point, layers);
        const majorWaterwayRef = minDistanceToWaterways(point, layers, { majorOnly: true });
        const refPointForDownstream =
          majorWaterwayRef && !majorWaterwayRef.insideChannel && majorWaterwayRef.distanceM <= 500
            ? majorWaterwayRef.nearestPoint
            : null;
        const cliffDistance = minDistanceToCliffs(point, layers);
        const inSlopeZone = checkInsideSlopeZone(point, layers);

        const activeFrame =
          rainViewerEnabled && rainViewerMeta
            ? rainViewerMeta.frames[rainViewerMeta.selectedIndex]
            : null;
        const preprocessedRadarSample = sampleRadarLayersAtPoint(point, radarLayers);

        const [{ sample, hydraulicRefElevM }, antecedentRain, liveRadarSample] = await Promise.all([
          fetchElevationCrossWithRef(point, refPointForDownstream),
          fetchAntecedentRainfallAtPoint(point).catch(() => null),
          activeFrame && rainViewerMeta
            ? sampleRainViewerAtPoint(point, rainViewerMeta.host, activeFrame).catch(() => null)
            : Promise.resolve(null),
        ]);

        const radarReading = selectPrimaryRadarReading(preprocessedRadarSample, liveRadarSample);

        const risk = evaluateHydroRisk({
          rainfallMm,
          antecedent5dMm: antecedentRain?.accumulated5dMm ?? null,
          soilMoistureSurfaceM3: antecedentRain?.soilMoistureSurfaceM3 ?? null,
          soilMoistureRootM3: antecedentRain?.soilMoistureRootM3 ?? null,
          sample,
          waterway,
          majorWaterwayRef,
          majorWaterwayElevM: hydraulicRefElevM,
          cliffDistance,
          inSlopeZone,
          radarReading,
        });

        const nextAnalysis: PointAnalysis = {
          id: `pt-${Date.now()}`,
          timestamp: new Date().toLocaleTimeString('es-MX', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          lat: point.lat,
          lng: point.lng,
          sample,
          waterway,
          majorWaterwayRef,
          majorWaterwayElevM: hydraulicRefElevM,
          cliffDistance,
          inSlopeZone,
          rainfallMmUsed: rainfallMm,
          antecedentRain,
          radarReading,
          liveRadarSample,
          preprocessedRadarSample,
          risk,
        };

        setAnalysis(nextAnalysis);
        setHistory((prev) => [nextAnalysis, ...prev].slice(0, 8));
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'No fue posible consultar el servicio Open-Meteo Elevation.';
        setAnalysisError(msg);
      } finally {
        setAnalysisLoading(false);
        setPendingPoint(null);
      }
    },
    [layers, rainfallMm, radarLayers, rainViewerEnabled, rainViewerMeta]
  );

  const handleFetchRealRain = useCallback(async () => {
    setRainLoading(true);
    setRainError(null);
    try {
      const data = await fetchRealRainfallEnsenada();
      setLiveRain(data);
      setRainfallMm(Math.min(150, data.accumulated24hMm));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No fue posible obtener datos meteorológicos en vivo.';
      setRainError(msg);
    } finally {
      setRainLoading(false);
    }
  }, []);

  // Load initial 5-day rainfall & soil saturation context without altering the simulation slider
  useEffect(() => {
    let active = true;
    fetchRealRainfallEnsenada()
      .then((data) => {
        if (active) setLiveRain(data);
      })
      .catch(() => {
        // Silent fallback on startup; user can retry via "Obtener Lluvia Real"
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLoadBaseLayers = useCallback(() => {
    const baseLayers = createBaseEnsenadaLayers();
    setLayers((prev) => {
      const customOnly = prev.filter((l) => l.source === 'geojson');
      return [...baseLayers, ...customOnly];
    });
    setZoomTargetLayer(null);
    setFitBoundsTrigger((n) => n + 1);
    setLayerMessage({
      type: 'success',
      text: `Capas base cargadas (${USER_GEOJSON_COUNTS.total} elementos del GeoJSON de Ensenada: ${USER_GEOJSON_COUNTS.waterways} cauces/drenes, ${USER_GEOJSON_COUNTS.waterbodies} cuerpos de agua y ${USER_GEOJSON_COUNTS.cliffs} acantilados; más cauces locales de El Sauzal / Cuatro Milpas).`,
    });
    setMobileTab('mapa');
  }, []);

  const handleBoundsChange = useCallback((bounds: MapBoundsBox) => {
    mapBoundsRef.current = bounds;
  }, []);

  const handleFetchOverpass = useCallback(async () => {
    const bounds = mapBoundsRef.current;
    if (!bounds) return;

    setOverpassLoading(true);
    setLayerMessage(null);
    try {
      const { featureCollection, namedCount } = await fetchOsmWaterwaysInBounds(bounds);
      const id = `osm-live-${Date.now()}`;
      const centerLat = ((bounds.south + bounds.north) / 2).toFixed(3);
      const centerLng = Math.abs((bounds.west + bounds.east) / 2).toFixed(3);
      const name = `Cauces OSM (${centerLat}°, ${centerLng}°)`;

      const newLayer: GisLayerRecord = {
        id,
        name,
        source: 'geojson',
        category: 'waterway',
        visible: true,
        featureCount: featureCollection.features.length,
        data: featureCollection,
        color: '#0284c7',
      };

      setLayers((prev) => [...prev, newLayer]);
      setLayerMessage({
        type: 'success',
        text: `Se descargaron ${featureCollection.features.length} cauces reales de OpenStreetMap (${namedCount} con nombre) para esta vista.`,
      });
      setMobileTab('mapa');
    } catch (err) {
      setLayerMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No fue posible descargar cauces desde Overpass API.',
      });
    } finally {
      setOverpassLoading(false);
    }
  }, []);

  const handleUploadGeoJson = useCallback(async (file: File) => {
    setLayerMessage(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as GeoJsonObject;
      if (!parsed || typeof parsed !== 'object' || !('type' in parsed)) {
        throw new Error('El archivo no contiene un objeto GeoJSON válido.');
      }

      const featureCount = countGeoJsonFeatures(parsed);
      if (featureCount === 0) {
        throw new Error('El GeoJSON no contiene geometrías para dibujar.');
      }

      const category = classifyUploadedGeoJsonCategory(parsed);
      const id = `geojson-${Date.now()}`;
      const palette =
        category === 'slope'
          ? { color: '#b45309', fillColor: '#f59e0b' }
          : category === 'waterway'
            ? { color: '#6d28d9', fillColor: '#a78bfa' }
            : { color: '#0f766e', fillColor: '#2dd4bf' };

      const cleanName = file.name.replace(/\.(geo)?json$/i, '');
      const newLayer: GisLayerRecord = {
        id,
        name: cleanName,
        source: 'geojson',
        category,
        visible: true,
        featureCount,
        data: parsed,
        color: palette.color,
        fillColor: palette.fillColor,
      };

      setLayers((prev) => [...prev, newLayer]);
      setZoomTargetLayer({ id, trigger: Date.now() });
      setLayerMessage({
        type: 'success',
        text: `Capa "${cleanName}" cargada con ${featureCount} elementos.`,
      });
      setMobileTab('mapa');
    } catch (err) {
      setLayerMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo GeoJSON seleccionado.',
      });
    }
  }, []);

  const handleToggleLayer = useCallback((id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  }, []);

  const handleRemoveLayer = useCallback((id: string) => {
    setLayers((prev) => prev.filter((l) => l.id !== id));
    setLayerMessage(null);
  }, []);

  const handleZoomToLayer = useCallback((id: string) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: true } : l)));
    setZoomTargetLayer({ id, trigger: Date.now() });
    setMobileTab('mapa');
  }, []);

  const handleFocusPoint = useCallback((lat: number, lng: number, zoom = 17) => {
    setFocusPointRequest({ lat, lng, zoom, trigger: Date.now() });
    setMobileTab('mapa');
  }, []);

  const handleLocateGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        'Este navegador o dispositivo no ofrece geolocalización GPS. Puedes hacer clic directamente en el mapa.'
      );
      setMobileTab('reporte');
      return;
    }

    setGpsLoading(true);
    setGpsError(null);
    setAnalysisError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude, accuracy } = position.coords;
        setGpsLoading(false);

        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          setGpsError('El dispositivo devolvió coordenadas no válidas.');
          setMobileTab('reporte');
          return;
        }

        const safeAccuracy = Number.isFinite(accuracy) ? accuracy : 25;
        setGpsLocation({ lat: latitude, lng: longitude, accuracyM: safeAccuracy });
        setFocusPointRequest({
          lat: latitude,
          lng: longitude,
          zoom: 16.5,
          trigger: Date.now(),
        });
        handleAnalyzePoint({ lat: latitude, lng: longitude }, { fromGps: true });
      },
      (err) => {
        setGpsLoading(false);
        let msg = 'No fue posible obtener tu ubicación GPS.';
        if (err.code === err.PERMISSION_DENIED) {
          msg =
            'Permiso de ubicación denegado. Habilita el acceso a GPS en tu navegador o selecciona el punto directamente en el mapa.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'La señal de ubicación no está disponible en este momento.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Se agotó el tiempo de espera al obtener la señal GPS. Intenta nuevamente.';
        }
        setGpsError(msg);
        setMobileTab('reporte');
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 30000,
      }
    );
  }, [handleAnalyzePoint]);

  const handleSelectHistory = useCallback((item: PointAnalysis) => {
    setAnalysis(item);
    setAnalysisError(null);
    setFocusPointRequest({ lat: item.lat, lng: item.lng, zoom: 16.5, trigger: Date.now() });
  }, []);

  const handleRefreshRainViewer = useCallback(async () => {
    setRainViewerLoading(true);
    setRainViewerError(null);
    try {
      const meta = await fetchRainViewerMeta();
      setRainViewerMeta(meta);
      setRainViewerEnabled(true);
      const frame = meta.frames[meta.selectedIndex];
      if (analysis && frame) {
        const liveSample = await sampleRainViewerAtPoint(
          { lat: analysis.lat, lng: analysis.lng },
          meta.host,
          frame
        ).catch(() => null);
        setAnalysis((prev) => {
          if (!prev) return null;
          const radarReading = selectPrimaryRadarReading(prev.preprocessedRadarSample, liveSample);
          const risk = evaluateHydroRisk({
            rainfallMm,
            antecedent5dMm: prev.antecedentRain?.accumulated5dMm ?? null,
            soilMoistureSurfaceM3: prev.antecedentRain?.soilMoistureSurfaceM3 ?? null,
            soilMoistureRootM3: prev.antecedentRain?.soilMoistureRootM3 ?? null,
            sample: prev.sample,
            waterway: prev.waterway,
            majorWaterwayRef: prev.majorWaterwayRef,
            majorWaterwayElevM: prev.majorWaterwayElevM,
            cliffDistance: prev.cliffDistance,
            inSlopeZone: prev.inSlopeZone,
            radarReading,
          });
          return { ...prev, liveRadarSample: liveSample, radarReading, risk };
        });
      }
    } catch (err) {
      setRainViewerError(
        err instanceof Error ? err.message : 'No fue posible obtener el radar en vivo.'
      );
    } finally {
      setRainViewerLoading(false);
    }
  }, [analysis, rainfallMm]);

  const handleToggleRainViewer = useCallback(async () => {
    if (rainViewerEnabled) {
      setRainViewerEnabled(false);
      setRainViewerError(null);
      return;
    }
    await handleRefreshRainViewer();
  }, [rainViewerEnabled, handleRefreshRainViewer]);

  const handleUploadRadarFile = useCallback(async (file: File) => {
    setRadarMessage(null);
    try {
      const record = await parseRadarFile(file);
      setRadarLayers((prev) => [...prev, record]);
      setZoomTargetRadarLayer({ id: record.id, trigger: Date.now() });
      setRadarMessage({
        type: 'success',
        text: `Capa radar "${record.name}" cargada (${record.featureCount} elem.${record.valueField ? `, variable: ${record.valueField}` : ''}).`,
      });
      setMobileTab('mapa');
    } catch (err) {
      setRadarMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo procesar el archivo de radar satelital.',
      });
    }
  }, []);

  const handleToggleRadarLayer = useCallback((id: string) => {
    setRadarLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  }, []);

  const handleRemoveRadarLayer = useCallback((id: string) => {
    setRadarLayers((prev) => prev.filter((l) => l.id !== id));
    setRadarMessage(null);
  }, []);

  const handleZoomToRadarLayer = useCallback((id: string) => {
    setRadarLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: true } : l)));
    setZoomTargetRadarLayer({ id, trigger: Date.now() });
    setMobileTab('mapa');
  }, []);

  const handleUpdateRadarLayerConfig = useCallback(
    (id: string, mode: RadarMode, valueField: string) => {
      setRadarLayers((prev) =>
        prev.map((l) => (l.id === id ? recalcRadarLayerStats(l, mode, valueField) : l))
      );
    },
    []
  );

  const handleExportHtml = useCallback(() => {
    downloadStandaloneHtml(layers, rainfallMm, radarLayers);
  }, [layers, rainfallMm, radarLayers]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <TopBar onExportHtml={handleExportHtml} />

      {/* Mobile view switcher (< lg) */}
      <nav
        aria-label="Vistas del monitor"
        className="lg:hidden grid grid-cols-3 bg-white border-b border-slate-200 shrink-0"
      >
        {(
          [
            { id: 'controles', label: 'Controles' },
            { id: 'mapa', label: 'Mapa' },
            { id: 'reporte', label: 'Reporte' },
          ] as { id: MobileTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              mobileTab === tab.id
                ? 'border-sky-700 text-sky-800 bg-sky-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Main 3-column GIS workspace */}
      <main className="flex-1 min-h-0 flex lg:grid lg:grid-cols-[312px_1fr_360px] relative">
        <div
          className={`w-full lg:w-auto h-full min-h-0 ${
            mobileTab === 'controles' ? 'block' : 'hidden lg:block'
          }`}
        >
          <ControlSidebar
            layers={layers}
            rainfallMm={rainfallMm}
            liveRain={liveRain}
            rainLoading={rainLoading}
            rainError={rainError}
            layerMessage={layerMessage}
            overpassLoading={overpassLoading}
            radarLayers={radarLayers}
            radarMessage={radarMessage}
            rainViewerEnabled={rainViewerEnabled}
            rainViewerLoading={rainViewerLoading}
            rainViewerError={rainViewerError}
            rainViewerMeta={rainViewerMeta}
            rainViewerOpacity={rainViewerOpacity}
            onRainfallChange={setRainfallMm}
            onFetchRealRain={handleFetchRealRain}
            onLoadBaseLayers={handleLoadBaseLayers}
            onFetchOverpass={handleFetchOverpass}
            onUploadGeoJson={handleUploadGeoJson}
            onToggleLayer={handleToggleLayer}
            onZoomToLayer={handleZoomToLayer}
            onRemoveLayer={handleRemoveLayer}
            onToggleRainViewer={handleToggleRainViewer}
            onRefreshRainViewer={handleRefreshRainViewer}
            onRainViewerOpacityChange={setRainViewerOpacity}
            onUploadRadarFile={handleUploadRadarFile}
            onToggleRadarLayer={handleToggleRadarLayer}
            onZoomToRadarLayer={handleZoomToRadarLayer}
            onRemoveRadarLayer={handleRemoveRadarLayer}
            onUpdateRadarLayerConfig={handleUpdateRadarLayerConfig}
          />
        </div>

        <div
          className={`w-full lg:w-auto h-full min-h-0 ${
            mobileTab === 'mapa' ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'
          }`}
        >
          <MapViewport
            layers={layers}
            radarLayers={radarLayers}
            rainViewerMeta={rainViewerMeta}
            rainViewerEnabled={rainViewerEnabled}
            rainViewerOpacity={rainViewerOpacity}
            analysis={analysis}
            pendingPoint={pendingPoint}
            fitBoundsTrigger={fitBoundsTrigger}
            zoomTargetLayer={zoomTargetLayer}
            zoomTargetRadarLayer={zoomTargetRadarLayer}
            focusPointRequest={focusPointRequest}
            overpassLoading={overpassLoading}
            gpsLocation={gpsLocation}
            gpsLoading={gpsLoading}
            onBoundsChange={handleBoundsChange}
            onFetchOverpass={handleFetchOverpass}
            onLocateGps={handleLocateGps}
            onMapClick={handleAnalyzePoint}
          />
        </div>

        <div
          className={`w-full lg:w-auto h-full min-h-0 ${
            mobileTab === 'reporte' ? 'block' : 'hidden lg:block'
          }`}
        >
          <ExecutivePanel
            analysis={analysis}
            history={history}
            liveRain={liveRain}
            loading={analysisLoading}
            error={analysisError}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            onQuickAnalyze={(lat, lng) => {
              setFocusPointRequest({ lat, lng, zoom: 16.5, trigger: Date.now() });
              handleAnalyzePoint({ lat, lng });
            }}
            onLocateGps={handleLocateGps}
            onSelectHistory={handleSelectHistory}
            onFocusPoint={(lat, lng) => handleFocusPoint(lat, lng, 17.5)}
          />
        </div>
      </main>
    </div>
  );
}
