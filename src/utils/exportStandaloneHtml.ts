import { createBaseEnsenadaLayers, ENSENADA_CENTER, ENSENADA_DEFAULT_ZOOM } from '../data/ensenadaLayers';
import type { GisLayerRecord, RadarLayerRecord } from '../types/gis';

/**
 * Exports a completely self-contained single-file HTML application
 * containing Leaflet.js, OpenStreetMap, the current GeoJSON layers,
 * optional pre-processed satellite radar layers, Open-Meteo rain & 3x3 elevation APIs,
 * and the executive risk panel.
 */
export function downloadStandaloneHtml(
  currentLayers: GisLayerRecord[],
  rainfallMm: number,
  radarLayers: RadarLayerRecord[] = []
): void {
  const layersToEmbed = currentLayers.length > 0 ? currentLayers : createBaseEnsenadaLayers();
  const serializedLayers = JSON.stringify(layersToEmbed).replace(/<\/script/gi, '<\\/script');
  const serializedRadar = JSON.stringify(radarLayers).replace(/<\/script/gi, '<\\/script');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Monitor de Riesgo Hidrometeorológico — Ensenada</title>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { height: 100%; font-family: 'Public Sans', system-ui, sans-serif; background: #f8fafc; color: #0f172a; }
    .mono { font-family: 'IBM Plex Mono', monospace; font-variant-numeric: tabular-nums; }
    .app { display: flex; flex-direction: column; height: 100vh; }
    header { height: 50px; background: #fff; border-bottom: 1px solid #e2e8f0; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; }
    header h1 { font-size: 15px; font-weight: 600; letter-spacing: -0.01em; }
    header .coords { font-size: 12px; color: #64748b; }
    main { flex: 1; display: grid; grid-template-columns: 300px 1fr 340px; min-height: 0; }
    aside { background: #fff; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
    aside.left { border-right: 1px solid #e2e8f0; }
    aside.right { border-left: 1px solid #e2e8f0; }
    .section { border-bottom: 1px solid #e2e8f0; padding-bottom: 14px; display: flex; flex-direction: column; gap: 10px; }
    .section:last-child { border-bottom: none; }
    h2 { font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #475569; }
    button, .file-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 8px 12px; font-size: 12px; font-weight: 500; border-radius: 6px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; cursor: pointer; text-align: center; }
    button.primary { background: #0369a1; border-color: #0369a1; color: #fff; }
    button.primary:hover { background: #075985; }
    button.secondary { background: #f1f5f9; }
    button:hover { background: #f8fafc; }
    input[type="range"] { width: 100%; accent-color: #0369a1; cursor: pointer; }
    .rain-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
    .rain-val { display: flex; justify-content: space-between; align-items: baseline; }
    .rain-val strong { font-size: 24px; }
    .ticks { display: flex; justify-content: space-between; font-size: 10px; color: #64748b; }
    #map { width: 100%; height: 100%; min-height: 360px; cursor: crosshair; }
    .alert-box { border-radius: 6px; padding: 12px; border: 1px solid #cbd5e1; }
    .alert-BAJO { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
    .alert-MEDIO { background: #fffbeb; border-color: #fde68a; color: #92400e; }
    .alert-CRITICO { background: #fef2f2; border-color: #fecaca; color: #991b1b; }
    .metrics { display: grid; grid-template-columns: repeat(3, 1fr); border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; }
    .metric { padding: 8px; border-right: 1px solid #e2e8f0; }
    .metric:last-child { border-right: none; }
    .metric .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; }
    .metric .val { font-size: 15px; font-weight: 600; margin-top: 2px; }
    .metric .sub { font-size: 10px; color: #64748b; }
    .msg { font-size: 11px; color: #475569; line-height: 1.45; }
    #featureTip { position: absolute; top: 0; left: 0; z-index: 1050; pointer-events: none; display: none; max-width: 244px; min-width: 160px; background: rgba(255,255,255,0.96); border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 10px; box-shadow: 0 4px 12px rgba(15,23,42,0.14); font-size: 11px; line-height: 1.35; color: #334155; }
    #featureTip strong { display: block; font-size: 12px; color: #0f172a; margin-bottom: 2px; }
    .action-item { font-size: 12px; line-height: 1.45; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
    footer.disclaimer { background: #fff; border-top: 1px solid #e2e8f0; padding: 8px 18px; font-size: 11px; line-height: 1.4; color: #475569; flex-shrink: 0; }
    footer.disclaimer strong { color: #0f172a; }
    @media (max-width: 1024px) {
      main { grid-template-columns: 1fr; overflow-y: auto; }
      #map { height: 420px; }
      aside.left, aside.right { border: none; border-top: 1px solid #e2e8f0; }
    }
  </style>
</head>
<body>
  <div class="app">
    <header>
      <h1>Monitor de Riesgo Hidrometeorológico — Ensenada</h1>
      <span class="coords mono">${ENSENADA_CENTER[0].toFixed(4)}° N, ${Math.abs(ENSENADA_CENTER[1]).toFixed(4)}° O · OpenStreetMap / Open-Meteo</span>
    </header>
    <main>
      <aside class="left">
        <div class="section">
          <h2>01. Capas y Cauces</h2>
          <button id="btnBase" class="primary">Cargar Capas Base de Ensenada</button>
          <label class="file-btn">
            Cargar Polígonos/Cauces (.GeoJSON)
            <input id="fileInput" type="file" accept=".geojson,.json" hidden />
          </label>
          <div id="layerStatus" class="msg"></div>
        </div>
        <div class="section">
          <h2>02. Simulador de Lluvia</h2>
          <div class="rain-box">
            <div class="rain-val">
              <span class="msg">Lluvia acumulada</span>
              <span><strong id="rainDisplay" class="mono">${Math.round(rainfallMm)}</strong> <span class="msg">mm</span></span>
            </div>
            <input id="rainSlider" type="range" min="0" max="150" step="1" value="${Math.min(150, Math.round(rainfallMm))}" />
            <div class="ticks mono"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span><span>150</span></div>
          </div>
          <button id="btnRain" class="secondary">Obtener Lluvia Real (Open-Meteo)</button>
          <div id="rainStatus" class="msg"></div>
        </div>
        <div class="section">
          <h2>03. Criterios de Alerta</h2>
          <p class="msg"><strong style="color:#15803d;">Bajo (0–35):</strong> Terreno estable o lluvia mínima.</p>
          <p class="msg"><strong style="color:#b45309;">Medio (36–65):</strong> Exposición moderada a arroyo o pendiente.</p>
          <p class="msg"><strong style="color:#b91c1c;">Crítico (66–100):</strong> Alto riesgo de inundación o deslave.</p>
        </div>
      </aside>
      <div style="position:relative;min-height:0;width:100%;height:100%;"><div id="map"></div><div id="featureTip"></div></div>
      <aside class="right">
        <h2>Reporte Ejecutivo</h2>
        <div id="reportContainer" class="msg">Haz clic en cualquier punto del mapa para consultar una matriz 3×3 de 9 elevaciones (cada 30 m, método de Horn) en Open-Meteo Elevation y generar el diagnóstico técnico.</div>
      </aside>
    </main>
    <footer class="disclaimer">
      <strong>Deslinde de responsabilidades:</strong> Este programa es una demostración educativa que utiliza índices heurísticos. No sirve para emitir dictámenes ni sustituye a Protección Civil, CONAGUA u otras autoridades competentes. Su uso e interpretación son responsabilidad exclusiva de quien lo aplique.
    </footer>
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const INITIAL_LAYERS = ${serializedLayers};
    const RADAR_LAYERS = ${serializedRadar};
    let activeLayers = JSON.parse(JSON.stringify(INITIAL_LAYERS));
    let lastPointSample = null;
    let rainfallMm = ${Math.round(rainfallMm)};

    const map = L.map('map').setView([${ENSENADA_CENTER[0]}, ${ENSENADA_CENTER[1]}], ${ENSENADA_DEFAULT_ZOOM});
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const dataGroup = L.layerGroup().addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    function renderLayers() {
      dataGroup.clearLayers();
      let count = 0;
      activeLayers.forEach(layer => {
        if (!layer.visible) return;
        count++;
        L.geoJSON(layer.data, {
          interactive: false,
          style: f => {
            const isLine = f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString';
            return {
              color: layer.color || '#0369a1',
              weight: isLine ? 3.5 : 1.5,
              fillColor: layer.fillColor || layer.color || '#38bdf8',
              fillOpacity: isLine ? 0 : 0.22,
              interactive: false
            };
          },
          pointToLayer: (_f, latlng) => L.circleMarker(latlng, {
            radius: 5,
            color: layer.color || '#0369a1',
            fillColor: layer.fillColor || layer.color || '#38bdf8',
            fillOpacity: 0.85,
            weight: 1.5,
            interactive: false
          })
        }).addTo(dataGroup);
      });
      RADAR_LAYERS.forEach(rl => {
        if (!rl.visible) return;
        const rc = rl.mode === 'insar_deform' ? '#ea580c' : (rl.mode === 'sar_soil_moisture' ? '#0d9488' : '#0369a1');
        L.geoJSON(rl.data, {
          interactive: false,
          style: () => ({ color: rc, weight: 1, fillOpacity: 0.4, interactive: false }),
          pointToLayer: (_f, latlng) => L.circleMarker(latlng, { radius: 4, color: rc, fillOpacity: 0.6, weight: 1, interactive: false })
        }).addTo(dataGroup);
      });
      document.getElementById('layerStatus').textContent = count + ' capas activas' + (RADAR_LAYERS.length ? ' · ' + RADAR_LAYERS.filter(r => r.visible).length + ' radar' : '') + ' en el mapa.';
    }

    const tipEl = document.getElementById('featureTip');
    function escapeHtmlStr(s) {
      return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }
    function findHoverFeature(p, tolM) {
      let bestLine = null, hitPoly = null;
      for (let li = activeLayers.length - 1; li >= 0; li--) {
        const layer = activeLayers[li];
        if (!layer.visible) continue;
        const feats = extractFeatures(layer.data);
        for (let fi = feats.length - 1; fi >= 0; fi--) {
          const f = feats[fi], g = f.geometry;
          if (!g) continue;
          const pr = f.properties || {};
          const title = pr.nombre || pr.name || layer.name;
          const desc = pr.tipo || pr.descripcion || pr.description || '';
          const checkL = coords => {
            for (let i = 0; i < coords.length - 1; i++) {
              const r = pointToSeg(p, {lat: coords[i][1], lng: coords[i][0]}, {lat: coords[i+1][1], lng: coords[i+1][0]});
              if (r.dist <= tolM && (!bestLine || r.dist < bestLine.dist)) bestLine = { dist: r.dist, title, desc };
            }
          };
          if (g.type === 'LineString') checkL(g.coordinates);
          else if (g.type === 'MultiLineString') g.coordinates.forEach(checkL);
          else if (!hitPoly && g.type === 'Polygon' && pointInRing(p, g.coordinates[0])) hitPoly = { title, desc };
          else if (!hitPoly && g.type === 'MultiPolygon') {
            for (const poly of g.coordinates) {
              if (pointInRing(p, poly[0])) { hitPoly = { title, desc }; break; }
            }
          }
        }
      }
      return bestLine || hitPoly;
    }
    map.on('movestart zoomstart mouseout', () => { tipEl.style.display = 'none'; });
    map.on('mousemove', e => {
      const mpp = 156543.03392 * Math.cos(e.latlng.lat * Math.PI / 180) / Math.pow(2, map.getZoom());
      const hit = findHoverFeature({ lat: e.latlng.lat, lng: e.latlng.lng }, Math.max(8, mpp * 9));
      if (!hit) { tipEl.style.display = 'none'; return; }
      tipEl.innerHTML = '<strong>' + escapeHtmlStr(hit.title) + '</strong>' + (hit.desc ? '<div>' + escapeHtmlStr(hit.desc) + '</div>' : '');
      tipEl.style.display = 'block';
      const sz = map.getSize();
      let tx = e.containerPoint.x + 14, ty = e.containerPoint.y - 76;
      if (tx + 250 > sz.x) tx = Math.max(8, e.containerPoint.x - 256);
      if (ty < 8) ty = Math.min(sz.y - 40, e.containerPoint.y + 16);
      tipEl.style.transform = 'translate3d(' + Math.round(tx) + 'px,' + Math.round(ty) + 'px,0)';
    });

    function haversine(a, b) {
      const R = 6371000, d2r = Math.PI / 180;
      const dLat = (b.lat - a.lat) * d2r, dLng = (b.lng - a.lng) * d2r;
      const h = Math.sin(dLat/2)**2 + Math.cos(a.lat*d2r)*Math.cos(b.lat*d2r)*Math.sin(dLng/2)**2;
      return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
    }

    function pointToSeg(p, a, b) {
      const cos = Math.cos(p.lat * Math.PI / 180);
      const ax = (a.lng - p.lng) * cos, ay = a.lat - p.lat;
      const bx = (b.lng - p.lng) * cos, by = b.lat - p.lat;
      const dx = bx - ax, dy = by - ay, l2 = dx*dx + dy*dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, -(ax*dx + ay*dy)/l2)) : 0;
      const near = { lat: a.lat + t*(b.lat - a.lat), lng: a.lng + t*(b.lng - a.lng) };
      return { point: near, dist: haversine(p, near) };
    }

    function pointInRing(p, ring) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if ((yi > p.lat) !== (yj > p.lat) && p.lng < (xj - xi) * (p.lat - yi) / ((yj - yi) || 1e-12) + xi) inside = !inside;
      }
      return inside;
    }

    function extractFeatures(obj) {
      if (obj.type === 'FeatureCollection') return obj.features || [];
      if (obj.type === 'Feature') return [obj];
      return [{ type: 'Feature', properties: {}, geometry: obj }];
    }

    function classifyWaterway(props, category, name) {
      const ww = (props && props.waterway || '').toLowerCase();
      const nat = (props && props.natural || '').toLowerCase();
      const wat = (props && props.water || '').toLowerCase();
      const nl = (name || '').toLowerCase();
      if (wat === 'reservoir' || nl.includes('presa') || nl.includes('emilio lopez zamora')) {
        return { tag: wat ? 'water=' + wat : 'natural=water', label: 'Presa / Embalse', w: 1.2, major: true };
      }
      if (ww === 'river' || wat === 'river') {
        return { tag: ww === 'river' ? 'waterway=river' : 'water=river', label: 'Río / Arroyo principal', w: 1.05, major: true };
      }
      if (category === 'floodzone') return { tag: 'zona=inundacion', label: 'Franja inundable', w: 1.0, major: true };
      if (ww === 'stream') return { tag: 'waterway=stream', label: 'Arroyo estacional', w: 0.9, major: true };
      if (nat === 'water' || wat === 'basin' || wat === 'pond' || wat === 'wastewater' || nat === 'wetland') {
        return { tag: wat ? 'water=' + wat : 'natural=' + nat, label: 'Cuerpo de agua', w: (wat === 'basin' || nat === 'water') ? 0.92 : 0.78, major: true };
      }
      if (ww === 'drain' || ww === 'canal') {
        return { tag: 'waterway=' + ww, label: ww === 'canal' ? 'Canal secundario' : 'Dren pluvial', w: 0.62, major: false };
      }
      return { tag: ww ? 'waterway=' + ww : 'cauce=local', label: 'Cauce local', w: 0.9, major: true };
    }

    function nearestWaterway(p, majorOnly) {
      let best = null;
      for (const layer of activeLayers) {
        if (!layer.visible || layer.category === 'slope') continue;
        for (const f of extractFeatures(layer.data)) {
          const g = f.geometry; if (!g) continue;
          const name = (f.properties && (f.properties.nombre || f.properties.name)) || layer.name;
          const meta = classifyWaterway(f.properties, layer.category, name);
          if (majorOnly && !meta.major) continue;
          const checkLine = coords => {
            for (let i = 0; i < coords.length - 1; i++) {
              const r = pointToSeg(p, {lat: coords[i][1], lng: coords[i][0]}, {lat: coords[i+1][1], lng: coords[i+1][0]});
              if (!best || r.dist < best.dist) best = { dist: r.dist, name, point: r.point, inside: false, tag: meta.tag, label: meta.label, w: meta.w, major: meta.major };
            }
          };
          if (g.type === 'LineString') checkLine(g.coordinates);
          else if (g.type === 'MultiLineString') g.coordinates.forEach(checkLine);
          else if (g.type === 'Polygon') {
            if (pointInRing(p, g.coordinates[0])) return { dist: 0, name, point: p, inside: true, tag: meta.tag, label: meta.label, w: meta.w, major: meta.major };
            g.coordinates.forEach(checkLine);
          } else if (g.type === 'MultiPolygon') {
            for (const poly of g.coordinates) {
              if (pointInRing(p, poly[0])) return { dist: 0, name, point: p, inside: true, tag: meta.tag, label: meta.label, w: meta.w, major: meta.major };
              poly.forEach(checkLine);
            }
          }
        }
      }
      return best;
    }

    function inSlopeZone(p) {
      for (const layer of activeLayers) {
        if (!layer.visible || layer.category !== 'slope') continue;
        for (const f of extractFeatures(layer.data)) {
          const g = f.geometry; if (!g) continue;
          const name = (f.properties && (f.properties.nombre || f.properties.name)) || layer.name;
          if (g.type === 'Polygon' && pointInRing(p, g.coordinates[0])) return name;
        }
      }
      return null;
    }

    function getSaturation(mm5d) {
      if (mm5d > 30) return { level: 'ALTO', label: 'Alto', mult: 0.6, pct: 40, color: '#b91c1c' };
      if (mm5d >= 12) return { level: 'MEDIO', label: 'Medio', mult: 0.85, pct: 15, color: '#b45309' };
      return { level: 'BAJO', label: 'Bajo', mult: 1.0, pct: 0, color: '#15803d' };
    }

    function classifyMorphology(slopeDeg, tpiM, isConcave) {
      if (slopeDeg >= 20) return 'Escarpe crítico';
      if (slopeDeg >= 12) return 'Ladera pronunciada';
      if (isConcave) return 'Depresión cóncava';
      if (slopeDeg >= 5) return 'Ladera moderada';
      if (slopeDeg >= 1.5) return 'Terreno suave';
      return 'Planicie';
    }

    function evaluateAndRender() {
      if (!lastPointSample) return;
      const { p, pts, elevs, mm5d, refElev } = lastPointSample;
      const [z1, z2, z3, z4, z5, z6, z7, z8, z9] = elevs;
      const dx = Math.max(1, haversine(pts.w, pts.e) / 2);
      const dy = Math.max(1, haversine(pts.s, pts.n) / 2);
      const dzdx = (z3 + 2*z6 + z9 - (z1 + 2*z4 + z7)) / (8 * dx);
      const dzdy = (z1 + 2*z2 + z3 - (z7 + 2*z8 + z9)) / (8 * dy);
      const slopeRatio = Math.sqrt(dzdx**2 + dzdy**2);
      const slopePct = slopeRatio * 100;
      const slopeDeg = Math.atan(slopeRatio) * 180 / Math.PI;
      const meanNeighbors = (z1 + z2 + z3 + z4 + z6 + z7 + z8 + z9) / 8;
      const tpiM = Number((z5 - meanNeighbors).toFixed(2));
      const isConcave = tpiM <= -0.3;
      const morphLabel = classifyMorphology(slopeDeg, tpiM, isConcave);
      const concBonus = isConcave ? (tpiM <= -2 ? 0.42 : tpiM <= -1 ? 0.32 : 0.22) : 0;

      const ww = nearestWaterway(p, false);
      const maj = nearestWaterway(p, true);
      const sz = inSlopeZone(p);
      const dist = ww ? ww.dist : 9999;
      const within = ww && (ww.inside || dist <= 2500);
      const hw = within ? ww.w : 0.6;
      const dropM = (maj && refElev !== null && !maj.inside && maj.dist <= 500) ? Number((refElev - z5).toFixed(1)) : 0;
      const isDownstream = dropM >= 0.5;
      const downBoost = isDownstream ? (maj.tag === 'water=reservoir' ? (dropM >= 5 ? 0.32 : 0.22) : (dropM >= 3 ? 0.22 : 0.14)) : 0;

      const sat = getSaturation(mm5d || 0);
      const effScale = Math.round(100 * sat.mult);
      const rainF = Math.min(1, rainfallMm / effScale);
      const prox = !within ? 0.08 : (ww.inside || dist <= 50 ? 1 : dist <= 150 ? 0.85 : dist <= 300 ? 0.65 : dist <= 600 ? 0.44 : dist <= 1100 ? 0.25 : 0.12);
      const wProx = Math.min(1, prox * hw);
      const low = z5 <= 8 ? 1 : z5 <= 20 ? 0.8 : z5 <= 40 ? 0.55 : z5 <= 80 ? 0.28 : 0.1;
      const flood = Math.round(Math.min(100, Math.min(1, wProx*0.66 + low*0.24 + concBonus + downBoost) * (18 + rainF*92)));
      const sl = slopePct >= 28 ? 1 : slopePct >= 18 ? 0.82 : slopePct >= 12 ? 0.6 : slopePct >= 7 ? 0.35 : slopePct >= 3 ? 0.15 : 0.04;
      const slideSus = Math.min(1, sl*0.84 + (sz ? 0.22 : 0));
      const slide = Math.round(Math.min(100, slideSus * (14 + rainF*96)));

      const hydroS = Math.round(Math.min(100, (wProx*0.78 + downBoost + (isConcave ? 0.24 : 0)) * 100));
      const topoS = Math.round(Math.min(100, Math.max(slideSus, low*0.38 + (isConcave ? 0.36 : 0)) * 100));
      const rainS = Math.round(rainF * 100);
      const satS = mm5d !== null ? Math.round(Math.min(100, (Math.max(0, mm5d) / 38) * 100)) : 0;
      const score = Math.round(Math.min(100, hydroS*0.3 + topoS*0.25 + rainS*0.3 + satS*0.15));

      const level = score >= 66 ? 'CRITICO' : score >= 36 ? 'MEDIO' : 'BAJO';
      const label = level === 'CRITICO' ? 'Riesgo Crítico' : level === 'MEDIO' ? 'Riesgo Medio' : 'Riesgo Bajo';
      const color = level === 'CRITICO' ? '#b91c1c' : level === 'MEDIO' ? '#b45309' : '#15803d';
      const dom = flood >= slide ? 'inundación' : 'deslave';

      overlayGroup.clearLayers();
      L.polygon([[pts.nw.lat, pts.nw.lng], [pts.ne.lat, pts.ne.lng], [pts.se.lat, pts.se.lng], [pts.sw.lat, pts.sw.lng]], { color: isConcave ? '#0284c7' : '#334155', weight: 1.2, dashArray: '3 3', fillColor: isConcave ? '#38bdf8' : 'transparent', fillOpacity: isConcave ? 0.12 : 0, interactive: false }).addTo(overlayGroup);
      if (ww && !ww.inside) {
        L.polyline([[p.lat, p.lng], [ww.point.lat, ww.point.lng]], { color: '#0369a1', weight: 2, dashArray: '6 4', interactive: false }).addTo(overlayGroup);
      }
      L.circleMarker([p.lat, p.lng], { radius: 8, color, fillColor: color, fillOpacity: 0.9, weight: 2, interactive: false }).addTo(overlayGroup);

      const actions = level === 'CRITICO'
        ? (dom === 'inundación'
          ? ['Cerrar preventivamente vados y cruces próximos al cauce con desviación vial.', 'Activar evacuación preventiva de viviendas en cota baja hacia refugio temporal.']
          : ['Acordonar corona y pie del talud y evacuar edificaciones sobre la ladera.', 'Desplegar inspección geotécnica urgente para detectar grietas y cortes de acceso.'])
        : level === 'MEDIO'
          ? ['Realizar patrullaje preventivo en cauces/laderas y verificar drenajes despejados.', 'Emitir aviso preventivo a residentes sobre rutas de evacuación y línea 9-1-1.']
          : ['Mantener monitoreo meteorológico ordinario y canales 9-1-1 activos.', 'Continuar recorridos rutinarios de limpieza de cunetas y alcantarillas.'];

      document.getElementById('reportContainer').innerHTML =
        '<div class="alert-box alert-' + level + '"><div style="font-size:10px;text-transform:uppercase;opacity:0.8;">Índice de Riesgo Compuesto</div><strong style="font-size:16px;">' + label + ' (' + score + '/100)</strong>' +
        '<div class="mono" style="font-size:11px;margin-top:4px;">' + p.lat.toFixed(5) + '° N, ' + p.lng.toFixed(5) + '° O · Lluvia: ' + rainfallMm + ' mm</div></div>' +
        '<div class="metrics">' +
          '<div class="metric"><div class="lbl">Altitud</div><div class="val mono">' + z5.toFixed(1) + '</div><div class="sub">msnm</div></div>' +
          '<div class="metric"><div class="lbl">Pendiente</div><div class="val mono">' + slopeDeg.toFixed(1) + '°</div><div class="sub">' + slopePct.toFixed(1) + '% Horn</div></div>' +
          '<div class="metric"><div class="lbl">Dist. cauce</div><div class="val mono">' + (ww ? (ww.inside ? '0 m' : Math.round(dist) + ' m') : '—') + '</div><div class="sub">' + (ww ? ww.tag : 'N/D') + '</div></div>' +
        '</div>' +
        (within ? '<div class="rain-box" style="gap:2px;"><div class="msg"><strong>' + ww.name + '</strong> (' + ww.label + ', peso ×' + hw.toFixed(2) + ')</div>' + (isDownstream ? '<div class="msg" style="color:#0369a1;font-weight:600;">Aguas abajo de ' + maj.name + ' (−' + dropM.toFixed(1) + ' m)</div>' : '') + '</div>' : '') +
        '<div class="rain-box" style="gap:5px;font-size:11px;">' +
          '<div style="display:flex;justify-content:space-between;"><span>Hidrografía (30%)</span><strong class="mono">' + hydroS + '/100 (+' + (hydroS*0.3).toFixed(1) + ')</strong></div>' +
          '<div style="display:flex;justify-content:space-between;"><span>Topografía / Pendiente (25%)</span><strong class="mono">' + topoS + '/100 (+' + (topoS*0.25).toFixed(1) + ')</strong></div>' +
          '<div style="display:flex;justify-content:space-between;"><span>Lluvia Actual (30%)</span><strong class="mono">' + rainS + '/100 (+' + (rainS*0.3).toFixed(1) + ')</strong></div>' +
          '<div style="display:flex;justify-content:space-between;"><span>Saturación Previa 5d (15%)</span><strong class="mono">' + satS + '/100 (+' + (satS*0.15).toFixed(1) + ')</strong></div>' +
        '</div>' +
        '<div class="rain-box" style="flex-direction:row;justify-content:space-between;align-items:center;">' +
          '<div><div class="lbl" style="font-size:10px;text-transform:uppercase;color:#475569;font-weight:600;">Morfología</div><strong>' + morphLabel + '</strong></div>' +
          '<div class="mono" style="font-size:11px;color:#475569;">Δ vecinos: ' + (tpiM > 0 ? '+' : '') + tpiM.toFixed(1) + ' m</div>' +
        '</div>' +
        '<div class="rain-box" style="flex-direction:column;gap:6px;">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><div class="lbl" style="font-size:10px;text-transform:uppercase;color:#475569;font-weight:600;">Lluvia acumulada (5 días)</div><strong class="mono">' + (mm5d !== null ? mm5d.toFixed(1) + ' mm' : 'N/D') + '</strong></div>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:6px;border-top:1px solid #e2e8f0;"><div class="lbl" style="font-size:10px;text-transform:uppercase;color:#475569;font-weight:600;">Índice de Saturación del Suelo</div><div style="text-align:right;"><strong style="color:' + sat.color + ';">' + (mm5d !== null ? sat.label : 'Sin datos') + '</strong>' + (sat.pct > 0 ? '<div class="mono" style="font-size:10px;color:#64748b;">Umbral lluvia −' + sat.pct + '%</div>' : '') + '</div></div>' +
        '</div>' +
        '<div class="action-item"><strong>01.</strong> ' + actions[0] + '</div>' +
        '<div class="action-item"><strong>02.</strong> ' + actions[1] + '</div>';
    }

    map.on('click', async e => {
      const p = { lat: e.latlng.lat, lng: e.latlng.lng };
      const dLat = 30 / 111320;
      const dLng = 30 / (111320 * Math.max(0.01, Math.cos(p.lat * Math.PI / 180)));
      const pts = {
        nw: { lat: p.lat + dLat, lng: p.lng - dLng },
        n:  { lat: p.lat + dLat, lng: p.lng },
        ne: { lat: p.lat + dLat, lng: p.lng + dLng },
        w:  { lat: p.lat,        lng: p.lng - dLng },
        c:  p,
        e:  { lat: p.lat,        lng: p.lng + dLng },
        sw: { lat: p.lat - dLat, lng: p.lng - dLng },
        s:  { lat: p.lat - dLat, lng: p.lng },
        se: { lat: p.lat - dLat, lng: p.lng + dLng }
      };
      const maj = nearestWaterway(p, true);
      const refPt = (maj && !maj.inside && maj.dist <= 500) ? maj.point : null;
      const arr = [pts.nw, pts.n, pts.ne, pts.w, pts.c, pts.e, pts.sw, pts.s, pts.se];
      if (refPt) arr.push(refPt);
      const elevUrl = 'https://api.open-meteo.com/v1/elevation?latitude=' + arr.map(x => x.lat.toFixed(6)).join(',') + '&longitude=' + arr.map(x => x.lng.toFixed(6)).join(',');
      const rainUrl = 'https://api.open-meteo.com/v1/forecast?latitude=' + p.lat.toFixed(6) + '&longitude=' + p.lng.toFixed(6) + '&current=precipitation&hourly=precipitation&past_days=5&forecast_days=1&timezone=America%2FTijuana';
      document.getElementById('reportContainer').textContent = 'Consultando matriz 3×3 y lluvia previa (5 días)…';
      try {
        const [elevData, rainData] = await Promise.all([
          fetch(elevUrl).then(r => r.json()),
          fetch(rainUrl).then(r => r.json()).catch(() => null)
        ]);
        let mm5d = null;
        if (rainData && rainData.hourly) {
          const times = rainData.hourly.time || [], vals = rainData.hourly.precipitation || [];
          let end = times.findIndex(t => t.startsWith(((rainData.current && rainData.current.time) || '').slice(0,13)));
          if (end < 0) end = Math.min(120, vals.length - 1);
          let sum = 0;
          for (let i = Math.max(0, end - 119); i <= end; i++) sum += Number(vals[i] || 0);
          mm5d = Number(sum.toFixed(1));
        }
        const elevs = elevData.elevation || [];
        const refElev = (refPt && elevs.length >= 10) ? Number(elevs[9]) : null;
        lastPointSample = { p, pts, elevs: elevs.slice(0, 9), mm5d, refElev };
        evaluateAndRender();
      } catch (err) {
        document.getElementById('reportContainer').textContent = 'Error al consultar Open-Meteo Elevation: ' + err.message;
      }
    });

    document.getElementById('rainSlider').addEventListener('input', e => {
      rainfallMm = Number(e.target.value);
      document.getElementById('rainDisplay').textContent = rainfallMm;
      evaluateAndRender();
    });

    document.getElementById('btnRain').addEventListener('click', async () => {
      const st = document.getElementById('rainStatus');
      st.textContent = 'Consultando lluvia real en Open-Meteo…';
      try {
        const url = 'https://api.open-meteo.com/v1/forecast?latitude=${ENSENADA_CENTER[0]}&longitude=${ENSENADA_CENTER[1]}&current=precipitation&hourly=precipitation&past_days=5&forecast_days=1&timezone=America%2FTijuana';
        const data = await (await fetch(url)).json();
        const times = data.hourly.time || [], vals = data.hourly.precipitation || [];
        let end = times.findIndex(t => t.startsWith((data.current.time || '').slice(0,13)));
        if (end < 0) end = Math.min(120, vals.length - 1);
        let sum24 = 0, sum5d = 0;
        for (let i = Math.max(0, end - 23); i <= end; i++) sum24 += Number(vals[i] || 0);
        for (let i = Math.max(0, end - 119); i <= end; i++) sum5d += Number(vals[i] || 0);
        const sat = getSaturation(sum5d);
        rainfallMm = Math.min(150, Math.round(sum24));
        document.getElementById('rainSlider').value = rainfallMm;
        document.getElementById('rainDisplay').textContent = sum24.toFixed(1);
        st.textContent = '24 h: ' + sum24.toFixed(1) + ' mm · 5 d: ' + sum5d.toFixed(1) + ' mm (Sat. ' + sat.label + ') · Actual: ' + (data.current.precipitation || 0).toFixed(1) + ' mm/h';
        evaluateAndRender();
      } catch (err) {
        st.textContent = 'Error al obtener lluvia real: ' + err.message;
      }
    });

    document.getElementById('btnBase').addEventListener('click', () => {
      activeLayers = JSON.parse(JSON.stringify(INITIAL_LAYERS));
      renderLayers();
      map.setView([${ENSENADA_CENTER[0]}, ${ENSENADA_CENTER[1]}], ${ENSENADA_DEFAULT_ZOOM});
      evaluateAndRender();
    });

    document.getElementById('fileInput').addEventListener('change', async e => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const json = JSON.parse(await file.text());
        activeLayers.push({ id: 'custom-' + Date.now(), name: file.name, visible: true, category: 'waterway', color: '#7c3aed', fillColor: '#a78bfa', data: json });
        renderLayers();
        const b = L.geoJSON(json).getBounds();
        if (b.isValid()) map.fitBounds(b, { padding: [30, 30] });
        evaluateAndRender();
      } catch (err) {
        document.getElementById('layerStatus').textContent = 'GeoJSON inválido: ' + err.message;
      }
    });

    renderLayers();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'monitor-riesgo-ensenada.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
