import { createBaseEnsenadaLayers, ENSENADA_CENTER, ENSENADA_DEFAULT_ZOOM } from '../data/ensenadaLayers';
import type { GisLayerRecord } from '../types/gis';

/**
 * Exports a completely self-contained single-file HTML application
 * containing Leaflet.js, OpenStreetMap, the current GeoJSON layers,
 * Open-Meteo rain & 5-point elevation APIs, and the executive risk panel.
 */
export function downloadStandaloneHtml(currentLayers: GisLayerRecord[], rainfallMm: number): void {
  const layersToEmbed = currentLayers.length > 0 ? currentLayers : createBaseEnsenadaLayers();
  const serializedLayers = JSON.stringify(layersToEmbed).replace(/<\/script/gi, '<\\/script');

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
    .action-item { font-size: 12px; line-height: 1.45; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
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
      <div id="map"></div>
      <aside class="right">
        <h2>Reporte Ejecutivo</h2>
        <div id="reportContainer" class="msg">Haz clic en cualquier punto del mapa para consultar 5 elevaciones (centro y ±50 m N/S/E/O) en Open-Meteo Elevation y generar el diagnóstico técnico.</div>
      </aside>
    </main>
  </div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const INITIAL_LAYERS = ${serializedLayers};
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
          style: f => {
            const isLine = f.geometry.type === 'LineString' || f.geometry.type === 'MultiLineString';
            return {
              color: layer.color || '#0369a1',
              weight: isLine ? 3.5 : 1.5,
              fillColor: layer.fillColor || layer.color || '#38bdf8',
              fillOpacity: isLine ? 0 : 0.22
            };
          },
          onEachFeature: (f, fl) => {
            const p = f.properties || {};
            fl.bindPopup('<strong>' + (p.nombre || p.name || layer.name) + '</strong><br/>' + (p.descripcion || p.tipo || ''));
          }
        }).addTo(dataGroup);
      });
      document.getElementById('layerStatus').textContent = count + ' capas activas en el mapa.';
    }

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

    function nearestWaterway(p) {
      let best = null;
      for (const layer of activeLayers) {
        if (!layer.visible || layer.category === 'slope') continue;
        for (const f of extractFeatures(layer.data)) {
          const g = f.geometry; if (!g) continue;
          const name = (f.properties && (f.properties.nombre || f.properties.name)) || layer.name;
          const checkLine = coords => {
            for (let i = 0; i < coords.length - 1; i++) {
              const r = pointToSeg(p, {lat: coords[i][1], lng: coords[i][0]}, {lat: coords[i+1][1], lng: coords[i+1][0]});
              if (!best || r.dist < best.dist) best = { dist: r.dist, name, point: r.point, inside: false };
            }
          };
          if (g.type === 'LineString') checkLine(g.coordinates);
          else if (g.type === 'MultiLineString') g.coordinates.forEach(checkLine);
          else if (g.type === 'Polygon') {
            if (pointInRing(p, g.coordinates[0])) return { dist: 0, name, point: p, inside: true };
            g.coordinates.forEach(checkLine);
          } else if (g.type === 'MultiPolygon') {
            for (const poly of g.coordinates) {
              if (pointInRing(p, poly[0])) return { dist: 0, name, point: p, inside: true };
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

    function evaluateAndRender() {
      if (!lastPointSample) return;
      const { p, pts, elevs } = lastPointSample;
      const [zC, zN, zS, zE, zW] = elevs;
      const spanNS = Math.max(1, haversine(pts.south, pts.north));
      const spanEW = Math.max(1, haversine(pts.west, pts.east));
      const slopePct = Math.sqrt(((zE - zW) / spanEW)**2 + ((zN - zS) / spanNS)**2) * 100;
      const slopeDeg = Math.atan(slopePct / 100) * 180 / Math.PI;
      const ww = nearestWaterway(p);
      const sz = inSlopeZone(p);
      const dist = ww ? ww.dist : 9999;
      const rainF = Math.min(1, rainfallMm / 100);
      const prox = (ww && ww.inside) || dist <= 50 ? 1 : dist <= 150 ? 0.85 : dist <= 300 ? 0.65 : dist <= 600 ? 0.4 : dist <= 1000 ? 0.2 : 0.05;
      const low = zC <= 8 ? 1 : zC <= 20 ? 0.8 : zC <= 40 ? 0.55 : zC <= 80 ? 0.28 : 0.1;
      const flood = Math.round(Math.min(100, (prox*0.68 + low*0.32) * (18 + rainF*92)));
      const sl = slopePct >= 28 ? 1 : slopePct >= 18 ? 0.82 : slopePct >= 12 ? 0.6 : slopePct >= 7 ? 0.35 : slopePct >= 3 ? 0.15 : 0.04;
      const slide = Math.round(Math.min(100, Math.min(1, sl*0.88 + (sz ? 0.22 : 0)) * (14 + rainF*96)));
      const score = Math.round(Math.min(100, Math.max(flood, slide) + (flood >= 45 && slide >= 45 ? 10 : 0)));
      const level = score >= 66 ? 'CRITICO' : score >= 36 ? 'MEDIO' : 'BAJO';
      const label = level === 'CRITICO' ? 'Riesgo Crítico' : level === 'MEDIO' ? 'Riesgo Medio' : 'Riesgo Bajo';
      const color = level === 'CRITICO' ? '#b91c1c' : level === 'MEDIO' ? '#b45309' : '#15803d';
      const dom = flood >= slide ? 'inundación' : 'deslave';

      overlayGroup.clearLayers();
      L.polyline([[pts.south.lat, pts.south.lng], [pts.north.lat, pts.north.lng]], { color: '#334155', weight: 1.2, dashArray: '3 3' }).addTo(overlayGroup);
      L.polyline([[pts.west.lat, pts.west.lng], [pts.east.lat, pts.east.lng]], { color: '#334155', weight: 1.2, dashArray: '3 3' }).addTo(overlayGroup);
      if (ww && !ww.inside) {
        L.polyline([[p.lat, p.lng], [ww.point.lat, ww.point.lng]], { color: '#0369a1', weight: 2, dashArray: '6 4' }).addTo(overlayGroup);
      }
      L.circleMarker([p.lat, p.lng], { radius: 8, color, fillColor: color, fillOpacity: 0.9, weight: 2 }).addTo(overlayGroup);

      const actions = level === 'CRITICO'
        ? (dom === 'inundación'
          ? ['Cerrar preventivamente vados y cruces próximos al cauce con desviación vial.', 'Activar evacuación preventiva de viviendas en cota baja hacia refugio temporal.']
          : ['Acordonar corona y pie del talud y evacuar edificaciones sobre la ladera.', 'Desplegar inspección geotécnica urgente para detectar grietas y cortes de acceso.'])
        : level === 'MEDIO'
          ? ['Realizar patrullaje preventivo en cauces/laderas y verificar drenajes despejados.', 'Emitir aviso preventivo a residentes sobre rutas de evacuación y línea 9-1-1.']
          : ['Mantener monitoreo meteorológico ordinario y canales 9-1-1 activos.', 'Continuar recorridos rutinarios de limpieza de cunetas y alcantarillas.'];

      document.getElementById('reportContainer').innerHTML =
        '<div class="alert-box alert-' + level + '"><strong style="font-size:15px;">' + label + ' (' + score + '/100)</strong>' +
        '<div class="mono" style="font-size:11px;margin-top:4px;">' + p.lat.toFixed(5) + '° N, ' + p.lng.toFixed(5) + '° O · Lluvia: ' + rainfallMm + ' mm</div></div>' +
        '<div class="metrics">' +
          '<div class="metric"><div class="lbl">Altitud</div><div class="val mono">' + zC.toFixed(1) + '</div><div class="sub">msnm</div></div>' +
          '<div class="metric"><div class="lbl">Pendiente</div><div class="val mono">' + slopePct.toFixed(1) + '%</div><div class="sub">' + slopeDeg.toFixed(1) + '°</div></div>' +
          '<div class="metric"><div class="lbl">Dist. cauce</div><div class="val mono">' + (ww ? (ww.inside ? '0 m' : Math.round(dist) + ' m') : '—') + '</div><div class="sub">' + (ww ? ww.name.slice(0,18) : 'N/D') + '</div></div>' +
        '</div>' +
        '<p class="msg"><strong>Diagnóstico técnico:</strong> Con ' + rainfallMm + ' mm acumulados, punto a ' + zC.toFixed(1) + ' msnm y pendiente de ' + slopePct.toFixed(1) + '%, factor dominante por ' + dom + (sz ? ' dentro de ' + sz : '') + '.</p>' +
        '<div class="action-item"><strong>01.</strong> ' + actions[0] + '</div>' +
        '<div class="action-item"><strong>02.</strong> ' + actions[1] + '</div>';
    }

    map.on('click', async e => {
      const p = { lat: e.latlng.lat, lng: e.latlng.lng };
      const dLat = 50 / 111320;
      const dLng = 50 / (111320 * Math.max(0.01, Math.cos(p.lat * Math.PI / 180)));
      const pts = {
        center: p,
        north: { lat: p.lat + dLat, lng: p.lng },
        south: { lat: p.lat - dLat, lng: p.lng },
        east: { lat: p.lat, lng: p.lng + dLng },
        west: { lat: p.lat, lng: p.lng - dLng }
      };
      const arr = [pts.center, pts.north, pts.south, pts.east, pts.west];
      const url = 'https://api.open-meteo.com/v1/elevation?latitude=' + arr.map(x => x.lat.toFixed(6)).join(',') + '&longitude=' + arr.map(x => x.lng.toFixed(6)).join(',');
      document.getElementById('reportContainer').textContent = 'Consultando Open-Meteo Elevation (5 puntos)…';
      try {
        const res = await fetch(url);
        const data = await res.json();
        lastPointSample = { p, pts, elevs: data.elevation };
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
        const url = 'https://api.open-meteo.com/v1/forecast?latitude=${ENSENADA_CENTER[0]}&longitude=${ENSENADA_CENTER[1]}&current=precipitation&hourly=precipitation&past_days=1&forecast_days=1&timezone=America%2FTijuana';
        const data = await (await fetch(url)).json();
        const times = data.hourly.time || [], vals = data.hourly.precipitation || [];
        let end = times.findIndex(t => t.startsWith((data.current.time || '').slice(0,13)));
        if (end < 0) end = Math.min(23, vals.length - 1);
        let sum = 0;
        for (let i = Math.max(0, end - 23); i <= end; i++) sum += Number(vals[i] || 0);
        rainfallMm = Math.min(150, Math.round(sum));
        document.getElementById('rainSlider').value = rainfallMm;
        document.getElementById('rainDisplay').textContent = sum.toFixed(1);
        st.textContent = 'Acumulado real 24 h: ' + sum.toFixed(1) + ' mm · Actual: ' + (data.current.precipitation || 0).toFixed(1) + ' mm/h';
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
