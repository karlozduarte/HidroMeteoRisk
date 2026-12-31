import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { LocateFixed, Minus, Navigation, Plus, ScanSearch, X, Waves, Loader2 } from 'lucide-react';
import {
  ENSENADA_CENTER,
  ENSENADA_DEFAULT_ZOOM,
  MAX_LOCAL_BASIN_DISTANCE_M,
} from '../data/ensenadaLayers';
import { findFeatureAtPoint, type HoveredFeatureInfo } from '../utils/geoMath';
import {
  buildRainViewerTileTemplate,
  findRadarFeatureAtPoint,
  getRadarFeatureColor,
} from '../utils/radarUtils';
import type { MapBoundsBox } from '../utils/overpass';
import type {
  BasemapType,
  GisLayerRecord,
  LatLngPoint,
  PointAnalysis,
  RadarLayerRecord,
  RainViewerMeta,
  RiskLevel,
} from '../types/gis';

interface MapViewportProps {
  layers: GisLayerRecord[];
  radarLayers: RadarLayerRecord[];
  rainViewerMeta: RainViewerMeta | null;
  rainViewerEnabled: boolean;
  rainViewerOpacity: number;
  analysis: PointAnalysis | null;
  pendingPoint: LatLngPoint | null;
  fitBoundsTrigger: number;
  zoomTargetLayer: { id: string; trigger: number } | null;
  zoomTargetRadarLayer: { id: string; trigger: number } | null;
  focusPointRequest: { lat: number; lng: number; zoom: number; trigger: number } | null;
  overpassLoading: boolean;
  gpsLocation: { lat: number; lng: number; accuracyM: number } | null;
  gpsLoading: boolean;
  onBoundsChange: (bounds: MapBoundsBox) => void;
  onFetchOverpass: () => void;
  onLocateGps: () => void;
  onMapClick: (point: LatLngPoint) => void;
}

const MIN_ZOOM = 10;
const MAX_ZOOM = 20;

const RISK_HEX: Record<RiskLevel, string> = {
  BAJO: '#15803d',
  MEDIO: '#d97706',
  CRITICO: '#b91c1c',
};

function createRiskMarkerIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'custom-risk-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `
      <div style="
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: ${color}26;
        border: 2px solid ${color};
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(15,23,42,0.28);
        pointer-events: none;
      ">
        <div style="
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: ${color};
          border: 2px solid #ffffff;
          pointer-events: none;
        "></div>
      </div>
    `,
  });
}

export function MapViewport({
  layers,
  radarLayers,
  rainViewerMeta,
  rainViewerEnabled,
  rainViewerOpacity,
  analysis,
  pendingPoint,
  fitBoundsTrigger,
  zoomTargetLayer,
  zoomTargetRadarLayer,
  focusPointRequest,
  overpassLoading,
  gpsLocation,
  gpsLoading,
  onBoundsChange,
  onFetchOverpass,
  onLocateGps,
  onMapClick,
}: MapViewportProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const rainViewerTileRef = useRef<L.TileLayer | null>(null);
  const radarLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const dataLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const boxOverlayRef = useRef<HTMLDivElement>(null);
  const boxPreviewRef = useRef<HTMLDivElement>(null);
  const boxSizeBadgeRef = useRef<HTMLDivElement>(null);
  const hoverTooltipRef = useRef<HTMLDivElement>(null);
  const hoverKeyRef = useRef<string>('');
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);
  const layersRef = useRef<GisLayerRecord[]>(layers);
  const radarLayersRef = useRef<RadarLayerRecord[]>(radarLayers);
  const leafletLayersByIdRef = useRef<Map<string, L.GeoJSON>>(new Map());
  const radarLeafletByIdRef = useRef<Map<string, L.GeoJSON>>(new Map());
  const onMapClickRef = useRef(onMapClick);
  const onBoundsChangeRef = useRef(onBoundsChange);
  const boxZoomModeRef = useRef(false);
  const pendingViewRef = useRef<{ lat: number; lng: number; zoom: number } | null>(null);
  const lastSizeRef = useRef<string>('');
  const resizeRafRef = useRef<number | null>(null);

  const [basemap, setBasemap] = useState<BasemapType>('osm');
  const [cursorCoord, setCursorCoord] = useState<LatLngPoint | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<HoveredFeatureInfo | null>(null);
  const [zoomLevel, setZoomLevel] = useState<number>(ENSENADA_DEFAULT_ZOOM);
  const [boxZoomMode, setBoxZoomMode] = useState<boolean>(false);

  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);

  useEffect(() => {
    radarLayersRef.current = radarLayers;
  }, [radarLayers]);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    onBoundsChangeRef.current = onBoundsChange;
  }, [onBoundsChange]);

  useEffect(() => {
    boxZoomModeRef.current = boxZoomMode;
    if (boxZoomMode) {
      hoverKeyRef.current = '';
      setHoveredInfo(null);
    }
    const map = mapRef.current;
    if (!map) return;

    if (boxZoomMode) {
      map.dragging.disable();
      map.doubleClickZoom.disable();
    } else {
      map.dragging.enable();
      map.doubleClickZoom.enable();
    }
  }, [boxZoomMode]);

  useEffect(() => {
    const el = hoverTooltipRef.current;
    const pos = hoverPosRef.current;
    if (!el || !pos || !hoveredInfo) return;
    el.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
  }, [hoveredInfo]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: ENSENADA_CENTER,
      zoom: ENSENADA_DEFAULT_ZOOM,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 80,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      zoomControl: false,
    });

    const osmLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxNativeZoom: 19,
      maxZoom: MAX_ZOOM,
    }).addTo(map);

    L.control.scale({ imperial: false, metric: true, position: 'bottomright' }).addTo(map);

    const radarPane = map.createPane('radarPane');
    radarPane.style.zIndex = '250';
    radarPane.style.pointerEvents = 'none';

    baseTileRef.current = osmLayer;
    radarLayerGroupRef.current = L.layerGroup().addTo(map);
    dataLayerGroupRef.current = L.layerGroup().addTo(map);
    overlayLayerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const reportBounds = () => {
      const b = map.getBounds();
      onBoundsChangeRef.current({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      });
    };
    reportBounds();

    map.on('moveend', reportBounds);
    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
      reportBounds();
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (boxZoomModeRef.current) return;
      onMapClickRef.current({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    const clearHover = () => {
      hoverKeyRef.current = '';
      hoverPosRef.current = null;
      setHoveredInfo(null);
    };

    map.on('movestart', clearHover);
    map.on('zoomstart', clearHover);

    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setCursorCoord({ lat: e.latlng.lat, lng: e.latlng.lng });
      if (boxZoomModeRef.current) {
        clearHover();
        return;
      }

      // Convert ~9 px tolerance to meters at current zoom & latitude for line/point hover
      const metersPerPx =
        (156543.03392 * Math.cos((e.latlng.lat * Math.PI) / 180)) / Math.pow(2, map.getZoom());
      const tolM = Math.max(8, metersPerPx * 9);
      const hit =
        findFeatureAtPoint({ lat: e.latlng.lat, lng: e.latlng.lng }, layersRef.current, tolM) ||
        (() => {
          const rHit = findRadarFeatureAtPoint(
            { lat: e.latlng.lat, lng: e.latlng.lng },
            radarLayersRef.current,
            tolM
          );
          return rHit ? { ...rHit, layerCategory: 'custom' as const } : null;
        })();

      if (!hit) {
        if (hoverKeyRef.current !== '') clearHover();
        return;
      }

      const size = map.getSize();
      const tipW = 248;
      const tipH = 88;
      let tx = e.containerPoint.x + 14;
      let ty = e.containerPoint.y - tipH - 10;
      if (tx + tipW > size.x - 8) tx = Math.max(8, e.containerPoint.x - tipW - 14);
      if (ty < 8) ty = Math.min(size.y - 40, e.containerPoint.y + 16);
      hoverPosRef.current = { x: Math.round(tx), y: Math.round(ty) };

      const el = hoverTooltipRef.current;
      if (el) {
        el.style.transform = `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)`;
      }

      const key = `${hit.layerCategory}|${hit.title}|${hit.typeLabel}|${hit.description}`;
      if (key !== hoverKeyRef.current) {
        hoverKeyRef.current = key;
        setHoveredInfo(hit);
      }
    });

    map.on('mouseout', () => {
      setCursorCoord(null);
      clearHover();
    });

    const handleResize = () => {
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
      }
      resizeRafRef.current = window.requestAnimationFrame(() => {
        resizeRafRef.current = null;
        const el = containerRef.current;
        if (!el || !mapRef.current) return;
        const rect = el.getBoundingClientRect();
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        const sizeKey = `${w}x${h}`;
        if (sizeKey === lastSizeRef.current) return;
        lastSizeRef.current = sizeKey;

        if (w <= 0 || h <= 0) return;

        map.invalidateSize({ animate: false });
        if (pendingViewRef.current) {
          const { lat, lng, zoom } = pendingViewRef.current;
          pendingViewRef.current = null;
          if (Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(zoom)) {
            map.setView([lat, lng], Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)), {
              animate: false,
            });
          }
        }
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    if (observer && containerRef.current) {
      observer.observe(containerRef.current);
    }

    const initTimer = window.setTimeout(handleResize, 120);

    return () => {
      window.clearTimeout(initTimer);
      if (resizeRafRef.current !== null) {
        window.cancelAnimationFrame(resizeRafRef.current);
        resizeRafRef.current = null;
      }
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Native box-zoom drag tracking (mouse + touch + trackpad, zero setPointerCapture quirks in iframes)
  useEffect(() => {
    if (!boxZoomMode) return;
    const overlay = boxOverlayRef.current;
    if (!overlay) return;

    let active = false;
    let activeMode: 'pointer' | 'mouse' | 'touch' | null = null;
    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;

    const getLocalXY = (clientX: number, clientY: number) => {
      const rect = overlay.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(rect.width, clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, clientY - rect.top)),
      };
    };

    const renderPreview = (x: number, y: number, visible: boolean) => {
      const preview = boxPreviewRef.current;
      if (!preview) return;
      if (!visible) {
        preview.style.display = 'none';
        return;
      }
      const left = Math.min(startX, x);
      const top = Math.min(startY, y);
      const width = Math.abs(x - startX);
      const height = Math.abs(y - startY);
      preview.style.display = 'block';
      preview.style.left = `${left}px`;
      preview.style.top = `${top}px`;
      preview.style.width = `${width}px`;
      preview.style.height = `${height}px`;

      const badge = boxSizeBadgeRef.current;
      if (badge) {
        const dist = Math.hypot(width, height);
        badge.style.display = dist >= 24 ? 'block' : 'none';
        badge.textContent = 'Suelta para acercar';
      }
    };

    const beginDrag = (
      mode: 'pointer' | 'mouse' | 'touch',
      clientX: number,
      clientY: number,
      pointerId: number | null
    ) => {
      const { x, y } = getLocalXY(clientX, clientY);
      active = true;
      activeMode = mode;
      activePointerId = pointerId;
      startX = x;
      startY = y;
      lastX = x;
      lastY = y;
      renderPreview(x, y, true);
    };

    const updateDrag = (clientX: number, clientY: number) => {
      if (!active) return;
      const { x, y } = getLocalXY(clientX, clientY);
      lastX = x;
      lastY = y;
      renderPreview(x, y, true);
      const map = mapRef.current;
      if (map) {
        const ll = map.containerPointToLatLng([x, y]);
        setCursorCoord({ lat: ll.lat, lng: ll.lng });
      }
    };

    const finishDrag = (applyZoom: boolean) => {
      if (!active) return;
      active = false;
      activeMode = null;
      activePointerId = null;
      renderPreview(0, 0, false);

      const distPx = Math.hypot(lastX - startX, lastY - startY);
      const map = mapRef.current;
      if (applyZoom && map && distPx >= 12) {
        const size = map.getSize();
        if (size.x > 0 && size.y > 0) {
          const nw = map.containerPointToLatLng([Math.min(startX, lastX), Math.min(startY, lastY)]);
          const se = map.containerPointToLatLng([Math.max(startX, lastX), Math.max(startY, lastY)]);
          const bounds = L.latLngBounds(nw, se);
          if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [24, 24], maxZoom: 19, animate: true });
          }
        }
        setBoxZoomMode(false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (active) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.stopPropagation();
      beginDrag('pointer', e.clientX, e.clientY, e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!active) return;
      if (activeMode !== 'pointer') return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      e.preventDefault();
      updateDrag(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!active || activeMode !== 'pointer') return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      e.preventDefault();
      updateDrag(e.clientX, e.clientY);
      finishDrag(true);
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (!active || activeMode !== 'pointer') return;
      // Ignore spurious mouse pointercancel events inside cross-origin iframes
      if (e.pointerType === 'mouse') return;
      if (activePointerId !== null && e.pointerId !== activePointerId) return;
      finishDrag(false);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || active) return;
      e.preventDefault();
      e.stopPropagation();
      beginDrag('mouse', e.clientX, e.clientY, null);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!active) return;
      if (activeMode !== 'mouse' && activeMode !== 'pointer') return;
      updateDrag(e.clientX, e.clientY);
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!active) return;
      if (activeMode !== 'mouse' && activeMode !== 'pointer') return;
      updateDrag(e.clientX, e.clientY);
      finishDrag(true);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || active) return;
      e.preventDefault();
      e.stopPropagation();
      const t = e.touches[0];
      beginDrag('touch', t.clientX, t.clientY, null);
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || e.touches.length !== 1) return;
      if (activeMode !== 'touch' && activeMode !== 'pointer') return;
      e.preventDefault();
      const t = e.touches[0];
      updateDrag(t.clientX, t.clientY);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!active) return;
      if (activeMode !== 'touch' && activeMode !== 'pointer') return;
      e.preventDefault();
      if (e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        updateDrag(t.clientX, t.clientY);
      }
      finishDrag(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishDrag(false);
        setBoxZoomMode(false);
      }
    };

    const blockClick = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };

    // Listen to all three input streams simultaneously (deduped by activeMode)
    // so drags work even when a browser or iframe drops pointer events.
    overlay.addEventListener('pointerdown', onPointerDown);
    overlay.addEventListener('mousedown', onMouseDown);
    overlay.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp, { passive: false });
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: false });
    overlay.addEventListener('click', blockClick);
    overlay.addEventListener('dragstart', blockClick);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      renderPreview(0, 0, false);
      overlay.removeEventListener('pointerdown', onPointerDown);
      overlay.removeEventListener('mousedown', onMouseDown);
      overlay.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      overlay.removeEventListener('click', blockClick);
      overlay.removeEventListener('dragstart', blockClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [boxZoomMode]);

  // Switch basemap tiles (OSM standard / OpenTopoMap) with over-zoom support up to Z20
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseTileRef.current) {
      map.removeLayer(baseTileRef.current);
    }

    const isTopo = basemap === 'topo';
    const tileUrl = isTopo
      ? 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png'
      : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution = isTopo
      ? '&copy; OpenStreetMap · &copy; OpenTopoMap'
      : '&copy; OpenStreetMap contributors';

    baseTileRef.current = L.tileLayer(tileUrl, {
      attribution,
      maxNativeZoom: isTopo ? 17 : 19,
      maxZoom: MAX_ZOOM,
    }).addTo(map);
    baseTileRef.current.bringToBack();
  }, [basemap]);

  // Render live RainViewer satellite/weather radar tile overlay
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (rainViewerTileRef.current) {
      map.removeLayer(rainViewerTileRef.current);
      rainViewerTileRef.current = null;
    }

    if (!rainViewerEnabled || !rainViewerMeta || rainViewerMeta.frames.length === 0) return;
    const frame = rainViewerMeta.frames[rainViewerMeta.selectedIndex];
    if (!frame) return;

    const tileUrl = buildRainViewerTileTemplate(rainViewerMeta.host, frame);
    rainViewerTileRef.current = L.tileLayer(tileUrl, {
      tileSize: 512,
      zoomOffset: -1,
      maxNativeZoom: 7,
      maxZoom: MAX_ZOOM,
      opacity: rainViewerOpacity,
      pane: 'radarPane',
      crossOrigin: true,
      attribution: 'Radar &copy; RainViewer',
    }).addTo(map);
  }, [rainViewerEnabled, rainViewerMeta, rainViewerOpacity]);

  // Render uploaded pre-processed satellite radar layers (non-interactive)
  useEffect(() => {
    const group = radarLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();
    radarLeafletByIdRef.current.clear();

    for (const rLayer of radarLayers) {
      if (!rLayer.visible) continue;
      const geoLayer = L.geoJSON(rLayer.data, {
        interactive: false,
        pane: 'radarPane',
        style: (feature) => {
          const col = getRadarFeatureColor(feature as GeoJSON.Feature | undefined, rLayer);
          const isLine =
            feature?.geometry?.type === 'LineString' ||
            feature?.geometry?.type === 'MultiLineString';
          return {
            color: col,
            weight: isLine ? 3 : 1,
            opacity: 0.78,
            fillColor: col,
            fillOpacity: isLine ? 0 : 0.48,
            interactive: false,
          };
        },
        pointToLayer: (feature, latlng) => {
          const col = getRadarFeatureColor(feature as GeoJSON.Feature | undefined, rLayer);
          return L.circleMarker(latlng, {
            radius: rLayer.featureCount > 600 ? 4 : 6,
            color: col,
            fillColor: col,
            fillOpacity: 0.68,
            weight: 1,
            pane: 'radarPane',
            interactive: false,
          });
        },
      });
      geoLayer.addTo(group);
      radarLeafletByIdRef.current.set(rLayer.id, geoLayer);
    }
  }, [radarLayers]);

  // Zoom to a specific pre-processed radar layer when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoomTargetRadarLayer) return;
    const gl = radarLeafletByIdRef.current.get(zoomTargetRadarLayer.id);
    if (gl) {
      const b = gl.getBounds();
      if (b.isValid()) {
        const size = map.getSize();
        if (size.x > 0 && size.y > 0) {
          map.fitBounds(b, { padding: [44, 44], maxZoom: 16, animate: true });
        }
      }
    }
  }, [zoomTargetRadarLayer, radarLayers]);

  // Render GeoJSON layers
  useEffect(() => {
    const group = dataLayerGroupRef.current;
    if (!group) return;

    group.clearLayers();
    leafletLayersByIdRef.current.clear();

    for (const layer of layers) {
      if (!layer.visible) continue;

      const geoLayer = L.geoJSON(layer.data, {
        interactive: false,
        style: (feature) => {
          const isLine =
            feature?.geometry?.type === 'LineString' ||
            feature?.geometry?.type === 'MultiLineString';

          if (layer.category === 'waterway') {
            return {
              color: layer.color,
              weight: isLine ? 3.5 : 2,
              opacity: 0.92,
              fillColor: layer.fillColor ?? '#38bdf8',
              fillOpacity: isLine ? 0 : 0.32,
              interactive: false,
            };
          }
          if (layer.category === 'floodzone') {
            return {
              color: layer.color,
              weight: 1.5,
              dashArray: '5 4',
              opacity: 0.85,
              fillColor: layer.fillColor ?? '#38bdf8',
              fillOpacity: 0.22,
              interactive: false,
            };
          }
          if (layer.category === 'slope') {
            return {
              color: layer.color,
              weight: isLine ? 3 : 1.5,
              opacity: 0.9,
              dashArray: isLine ? '4 3' : undefined,
              fillColor: layer.fillColor ?? '#fb923c',
              fillOpacity: isLine ? 0 : 0.24,
              interactive: false,
            };
          }
          return {
            color: layer.color,
            weight: isLine ? 3 : 2,
            opacity: 0.9,
            fillColor: layer.fillColor ?? layer.color,
            fillOpacity: 0.2,
            interactive: false,
          };
        },
        pointToLayer: (_feature, latlng) =>
          L.circleMarker(latlng, {
            radius: 5,
            color: layer.color,
            fillColor: layer.fillColor ?? layer.color,
            fillOpacity: 0.85,
            weight: 1.5,
            interactive: false,
          }),
      });

      geoLayer.addTo(group);
      leafletLayersByIdRef.current.set(layer.id, geoLayer);
    }
  }, [layers]);

  // Fit bounds when base layers reloaded
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitBoundsTrigger === 0) return;

    const bounds = L.latLngBounds([]);
    leafletLayersByIdRef.current.forEach((gl) => {
      const b = gl.getBounds();
      if (b.isValid()) bounds.extend(b);
    });

    const size = map.getSize();
    const canAnimate = size.x > 0 && size.y > 0;
    if (bounds.isValid() && canAnimate) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 15 });
    } else if (bounds.isValid()) {
      const c = bounds.getCenter();
      pendingViewRef.current = { lat: c.lat, lng: c.lng, zoom: ENSENADA_DEFAULT_ZOOM };
    } else {
      map.setView(ENSENADA_CENTER, ENSENADA_DEFAULT_ZOOM, { animate: false });
    }
  }, [fitBoundsTrigger]);

  // Zoom directly to a specific layer when requested (custom upload or focus button)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !zoomTargetLayer) return;
    const gl = leafletLayersByIdRef.current.get(zoomTargetLayer.id);
    if (gl) {
      const b = gl.getBounds();
      if (b.isValid()) {
        const size = map.getSize();
        if (size.x > 0 && size.y > 0) {
          map.fitBounds(b, { padding: [44, 44], maxZoom: 17, animate: true });
        } else {
          const c = b.getCenter();
          pendingViewRef.current = { lat: c.lat, lng: c.lng, zoom: 14 };
        }
      }
    }
  }, [zoomTargetLayer, layers]);

  // Safe zoom/pan to a specific coordinate (quick landmarks / history)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPointRequest) return;
    const { lat, lng, zoom } = focusPointRequest;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(zoom)) return;
    const safeZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

    const size = map.getSize();
    if (size.x > 0 && size.y > 0) {
      pendingViewRef.current = null;
      map.setView([lat, lng], safeZoom, { animate: true });
    } else {
      pendingViewRef.current = { lat, lng, zoom: safeZoom };
    }
  }, [focusPointRequest]);

  // Render active point marker, 50m N/S/E/W sampling cross, and nearest waterway connector
  useEffect(() => {
    const group = overlayLayerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (gpsLocation && Number.isFinite(gpsLocation.lat) && Number.isFinite(gpsLocation.lng)) {
      const radiusM = Math.min(2000, Math.max(8, gpsLocation.accuracyM || 25));
      L.circle([gpsLocation.lat, gpsLocation.lng], {
        radius: radiusM,
        color: '#0284c7',
        weight: 1.5,
        dashArray: '4 4',
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(group);
    }

    if (pendingPoint && !analysis) {
      L.circleMarker([pendingPoint.lat, pendingPoint.lng], {
        radius: 6,
        color: '#0369a1',
        fillColor: '#ffffff',
        fillOpacity: 1,
        weight: 2,
        interactive: false,
      }).addTo(group);
      return;
    }

    if (!analysis) return;

    const color = RISK_HEX[analysis.risk.level];
    const { north, south, east, west, center } = analysis.sample;

    // 50 m sampling cross axes
    const { grid } = analysis.sample;

    // 3x3 elevation sampling grid frame (~60 x 60 m, 30 m spacing)
    L.polygon(
      [
        [grid.nw.lat, grid.nw.lng],
        [grid.ne.lat, grid.ne.lng],
        [grid.se.lat, grid.se.lng],
        [grid.sw.lat, grid.sw.lng],
      ],
      {
        color: analysis.sample.isConcaveDepression ? '#0284c7' : '#334155',
        weight: 1.25,
        dashArray: '3 3',
        fillColor: analysis.sample.isConcaveDepression ? '#38bdf8' : 'transparent',
        fillOpacity: analysis.sample.isConcaveDepression ? 0.12 : 0,
        opacity: 0.85,
        interactive: false,
      }
    ).addTo(group);

    L.polyline(
      [
        [south.lat, south.lng],
        [north.lat, north.lng],
      ],
      { color: '#475569', weight: 1, dashArray: '2 3', opacity: 0.75, interactive: false }
    ).addTo(group);

    L.polyline(
      [
        [west.lat, west.lng],
        [east.lat, east.lng],
      ],
      { color: '#475569', weight: 1, dashArray: '2 3', opacity: 0.75, interactive: false }
    ).addTo(group);

    // The 8 surrounding elevation sample nodes of the 3x3 matrix
    [
      { p: grid.nw, lbl: `NO: ${grid.nw.elev.toFixed(1)} m` },
      { p: grid.n, lbl: `N: ${grid.n.elev.toFixed(1)} m` },
      { p: grid.ne, lbl: `NE: ${grid.ne.elev.toFixed(1)} m` },
      { p: grid.w, lbl: `O: ${grid.w.elev.toFixed(1)} m` },
      { p: grid.e, lbl: `E: ${grid.e.elev.toFixed(1)} m` },
      { p: grid.sw, lbl: `SO: ${grid.sw.elev.toFixed(1)} m` },
      { p: grid.s, lbl: `S: ${grid.s.elev.toFixed(1)} m` },
      { p: grid.se, lbl: `SE: ${grid.se.elev.toFixed(1)} m` },
    ].forEach(({ p }) => {
      L.circleMarker([p.lat, p.lng], {
        radius: 3.2,
        color: '#0f172a',
        fillColor: '#ffffff',
        fillOpacity: 1,
        weight: 1.5,
        interactive: false,
      }).addTo(group);
    });

    // Dashed connector line to nearest waterway ONLY if within local sub-basin (<= 2.5 km)
    if (
      analysis.waterway &&
      !analysis.waterway.insideChannel &&
      analysis.waterway.distanceM <= MAX_LOCAL_BASIN_DISTANCE_M
    ) {
      const np = analysis.waterway.nearestPoint;
      const distText =
        analysis.waterway.distanceM >= 1000
          ? `${(analysis.waterway.distanceM / 1000).toFixed(2)} km`
          : `${Math.round(analysis.waterway.distanceM)} m`;

      L.polyline(
        [
          [center.lat, center.lng],
          [np.lat, np.lng],
        ],
        {
          color: '#0369a1',
          weight: 2,
          dashArray: '6 5',
          opacity: 0.9,
          interactive: false,
        }
      )
        .bindTooltip(distText, {
          permanent: true,
          direction: 'center',
          className: 'distance-badge-tooltip',
        })
        .addTo(group);

      L.circleMarker([np.lat, np.lng], {
        radius: 4,
        color: '#0369a1',
        fillColor: '#38bdf8',
        fillOpacity: 1,
        weight: 1.5,
        interactive: false,
      }).addTo(group);
    }

    // Center analyzed marker (draggable so user can move it freely with mouse or touch)
    const centerMarker = L.marker([center.lat, center.lng], {
      icon: createRiskMarkerIcon(color),
      draggable: true,
      autoPan: true,
      zIndexOffset: 500,
    })
      .bindTooltip('Arrastra para mover el punto', {
        direction: 'bottom',
        offset: [0, 14],
      })
      .bindPopup(
        `<div>
          <div style="font-weight:700;color:${color};margin-bottom:2px;">Índice compuesto: ${analysis.risk.score}/100 · ${analysis.risk.label}</div>
          <div style="font-family:'IBM Plex Mono',monospace;font-size:11px;color:#334155;">
            Altitud: ${center.elev.toFixed(1)} msnm<br/>
            Pendiente: ${analysis.sample.slopeDeg.toFixed(1)}° (${analysis.sample.slopePct.toFixed(1)}%)<br/>
            Morfología: ${analysis.sample.morphologyLabel}${
              analysis.risk.downstreamExposure?.isDownstream
                ? `<br/>Aguas abajo: −${analysis.risk.downstreamExposure.dropM.toFixed(1)} m`
                : ''
            }
          </div>
          <div style="font-size:10px;color:#64748b;margin-top:4px;">Matriz 3×3 (Horn) · Arrastra para reubicar.</div>
        </div>`
      );

    centerMarker.on('dragstart', () => {
      centerMarker.closeTooltip();
      centerMarker.closePopup();
    });

    centerMarker.on('dragend', () => {
      const next = centerMarker.getLatLng();
      if (Number.isFinite(next.lat) && Number.isFinite(next.lng)) {
        onMapClickRef.current({ lat: next.lat, lng: next.lng });
      }
    });

    centerMarker.addTo(group);
  }, [analysis, pendingPoint, gpsLocation]);

  const handleZoomIn = () => mapRef.current?.zoomIn(1);
  const handleZoomOut = () => mapRef.current?.zoomOut(1);
  const handleRecenter = () => {
    setBoxZoomMode(false);
    const map = mapRef.current;
    if (!map) return;
    const size = map.getSize();
    if (size.x > 0 && size.y > 0) {
      map.setView(ENSENADA_CENTER, ENSENADA_DEFAULT_ZOOM, { animate: true });
    } else {
      pendingViewRef.current = {
        lat: ENSENADA_CENTER[0],
        lng: ENSENADA_CENTER[1],
        zoom: ENSENADA_DEFAULT_ZOOM,
      };
    }
  };

  return (
    <div
      className={`gis-map-container isolate relative flex-1 min-h-[380px] h-full w-full bg-slate-200 ${
        boxZoomMode ? 'select-none' : ''
      }`}
    >
      <div ref={containerRef} className="absolute inset-0 z-0" />

      {/* Non-interactive floating hover card for vector features (never blocks clicks) */}
      {hoveredInfo && !boxZoomMode && (
        <div
          ref={hoverTooltipRef}
          aria-hidden="true"
          className="absolute top-0 left-0 z-[1050] pointer-events-none max-w-[244px] min-w-[165px] rounded-md bg-white/95 backdrop-blur-xs border border-slate-300 shadow-md px-2.5 py-2 text-left will-change-transform"
        >
          <div className="font-bold text-xs text-slate-900 leading-snug">{hoveredInfo.title}</div>
          {hoveredInfo.typeLabel && (
            <div className="text-[11px] text-slate-600 mt-0.5 leading-snug">
              {hoveredInfo.typeLabel}
            </div>
          )}
          {hoveredInfo.tags.length > 0 && (
            <div className="text-[10px] text-sky-700 font-medium mt-0.5">
              {hoveredInfo.tags.join(' · ')}
            </div>
          )}
          {hoveredInfo.description && (
            <div className="text-[11px] text-slate-700 mt-1 leading-snug">
              {hoveredInfo.description}
            </div>
          )}
        </div>
      )}

      {/* Dedicated native drag overlay for box-zoom (above Leaflet panes, below HUD controls) */}
      {boxZoomMode && (
        <div
          ref={boxOverlayRef}
          role="application"
          aria-label="Arrastra un recuadro para acercar una zona del mapa"
          className="absolute inset-0 z-[1100] cursor-crosshair touch-none select-none bg-sky-950/10"
        >
          <div
            ref={boxPreviewRef}
            style={{ display: 'none' }}
            className="absolute border-2 border-dashed border-sky-700 bg-sky-400/25 pointer-events-none"
          >
            <div
              ref={boxSizeBadgeRef}
              style={{ display: 'none' }}
              className="absolute -top-6 left-0 px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-medium whitespace-nowrap shadow-xs pointer-events-none"
            />
          </div>
        </div>
      )}

      {/* Precision Zoom Control Stack (top-left) */}
      <div className="absolute top-3 left-3 z-[1200] flex flex-col items-start gap-2">
        <div className="flex flex-col bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs overflow-hidden divide-y divide-slate-200">
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={zoomLevel >= MAX_ZOOM}
            title="Acercar mapa (+)"
            aria-label="Acercar mapa"
            className="w-8 h-8 flex items-center justify-center text-slate-800 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-white transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
          </button>

          <div
            title={`Nivel de zoom actual (${zoomLevel.toFixed(1)} de ${MAX_ZOOM})`}
            className="w-8 py-1 text-center font-mono tabular-nums text-[10px] font-semibold text-slate-600 bg-slate-50 select-none"
          >
            Z{Number.isInteger(zoomLevel) ? zoomLevel : zoomLevel.toFixed(1)}
          </div>

          <button
            type="button"
            onClick={handleZoomOut}
            disabled={zoomLevel <= MIN_ZOOM}
            title="Alejar mapa (−)"
            aria-label="Alejar mapa"
            className="w-8 h-8 flex items-center justify-center text-slate-800 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-white transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setBoxZoomMode((v) => !v)}
          onDragStart={(e) => e.preventDefault()}
          aria-pressed={boxZoomMode}
          title="Activar modo para dibujar un recuadro sobre el mapa y acercar esa zona"
          aria-label={boxZoomMode ? 'Cancelar zoom por recuadro' : 'Activar zoom por recuadro'}
          className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border shadow-xs text-[11px] font-medium transition-colors cursor-pointer select-none whitespace-nowrap ${
            boxZoomMode
              ? 'bg-sky-700 border-sky-800 text-white hover:bg-sky-800'
              : 'bg-white/95 backdrop-blur-xs border-slate-300 text-slate-800 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ScanSearch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{boxZoomMode ? 'Cancelar recuadro' : 'Zoom recuadro'}</span>
        </button>
      </div>

      {/* Active Box-Zoom Instruction Bar */}
      {boxZoomMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1200] flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white text-xs rounded-md shadow-md whitespace-nowrap">
          <ScanSearch className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
          <span>Haz clic y arrastra sobre el mapa para dibujar el recuadro</span>
          <button
            type="button"
            onClick={() => setBoxZoomMode(false)}
            aria-label="Cancelar zoom por recuadro"
            className="ml-1 p-0.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Basemap segmented control */}
      <div className="absolute top-3 right-3 z-[1200] flex items-center gap-1 p-1 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs">
        <button
          type="button"
          onClick={() => setBasemap('osm')}
          className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
            basemap === 'osm'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          OSM
        </button>
        <button
          type="button"
          onClick={() => setBasemap('topo')}
          className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
            basemap === 'topo'
              ? 'bg-slate-900 text-white'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          Topográfico
        </button>
      </div>

      {/* Center button + Overpass loader + live coordinates HUD */}
      <div className="absolute bottom-3 left-3 z-[1200] flex items-center gap-2">
        <button
          type="button"
          onClick={handleRecenter}
          title="Centrar en Ensenada, B.C."
          aria-label="Centrar en Ensenada"
          className="h-8 px-2.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs text-slate-700 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
        >
          <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Ensenada</span>
        </button>

        <button
          type="button"
          onClick={onLocateGps}
          disabled={gpsLoading}
          title="Obtener ubicación actual por GPS y evaluar este punto"
          aria-label="Usar mi ubicación GPS"
          className="h-8 px-2.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs text-slate-800 hover:text-sky-900 hover:bg-sky-50 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-wait whitespace-nowrap"
        >
          {gpsLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-sky-700" aria-hidden="true" />
          ) : (
            <Navigation className="w-3.5 h-3.5 shrink-0 text-sky-700" aria-hidden="true" />
          )}
          <span>{gpsLoading ? 'Ubicando…' : 'Mi GPS'}</span>
        </button>

        <button
          type="button"
          onClick={onFetchOverpass}
          disabled={overpassLoading}
          title="Descargar cauces reales de OpenStreetMap (Overpass) dentro de esta vista"
          className="h-8 px-2.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs text-sky-800 hover:text-sky-950 hover:bg-sky-50 inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-wait whitespace-nowrap"
        >
          {overpassLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Waves className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {overpassLoading ? 'Cargando…' : 'Cargar cauces OSM'}
          </span>
        </button>

        {cursorCoord && (
          <div className="hidden md:flex items-center h-8 px-2.5 bg-white/95 backdrop-blur-xs border border-slate-300 rounded-md shadow-xs font-mono tabular-nums text-[11px] text-slate-700">
            {cursorCoord.lat.toFixed(5)}° N, {cursorCoord.lng.toFixed(5)}° O
          </div>
        )}
      </div>
    </div>
  );
}
