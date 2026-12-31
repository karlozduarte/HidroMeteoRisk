# Monitor de Riesgo Hidrometeorológico — Ensenada

Aplicación GIS interactiva para la evaluación puntual de riesgo por **inundación pluvial/fluvial** y **deslizamiento de ladera** en Ensenada, Baja California, orientada a tareas de análisis territorial y Protección Civil.

Combina cartografía real de cauces, presas y acantilados, topografía de alta precisión (matriz 3×3 por el método de Horn), lluvia y **humedad volumétrica real del suelo** desde Open-Meteo, radar meteorológico en vivo de RainViewer y carga opcional de capas satelitales procesadas.

---

## Características principales

- **Evaluación puntual en cualquier coordenada:** haz clic en el mapa, arrastra el marcador, elige un punto de referencia rápido o usa tu ubicación GPS para obtener un diagnóstico ejecutivo al instante.
- **Topografía Horn 3×3 en vivo:** cada consulta obtiene 9 elevaciones reales (malla de ~30 m) en una sola petición a Open-Meteo Elevation para calcular pendiente (° y %), orientación, **índice de posición topográfica (TPI)** y detección de depresiones cóncavas propensas a encharcamiento urbano.
- **Capas hidrográficas reales y dinámicas (`01. Capas y Cauces`):**
  - Carga automática al iniciar del GeoJSON base de Ensenada (75 elementos reales: arroyos, drenes, cuerpos de agua, presas y acantilados) más cauces locales y polígonos de referencia (El Sauzal / Cuatro Milpas).
  - Enlace discreto **Restablecer capas base** para recuperar visibilidad y encuadre inicial.
  - Descarga en vivo de cauces adicionales de **OpenStreetMap (Overpass API)** para cualquier zona visible del mapa.
- **Simulador de lluvia y datos reales (`02. Simulador de Lluvia`):**
  - Deslizador interactivo (0–150 mm) con escenarios rápidos (*Seco, Moderada, Fuerte, Extrema*) que recalcula el riesgo sin repetir consultas de elevación.
  - Consulta real a **Open-Meteo Forecast (`past_days=5`)** por coordenada: acumulado de 24 h, intensidad actual, lluvia previa de 5 días y **humedad volumétrica del suelo (`0–9 cm` y `9–27 cm` en `m³/m³`)**.
  - **Modulación topográfica de humedad:** ajusta la humedad base según la pendiente y concavidad local (mayor retención en depresiones cóncavas y cota baja; mayor drenaje en laderas inclinadas).
- **Radar satelital (`03. Radar Satelital`):**
  - **Radar en vivo (RainViewer):** mosaico en escala *Universal Blue* (dBZ) con muestreo de píxel exacto y estimación `dBZ → mm/h` mediante la relación Marshall-Palmer.
- **Opciones Avanzadas (sección colapsable):**
  - **Cargar Polígonos/Cauces (`.GeoJSON`):** integra cartografía propia (drenes pluviales, zonificación municipal, atlas de riesgo) que afecta el cálculo mientras esté visible.
  - **Cargar Radar Procesado (`.GeoJSON` / `.CSV`):** soporte opcional para capas de alta resolución (10–20 m), con autodetección de modo y campo numérico:
    - `SAR · Inundación / Agua` (Sentinel-1 `VV` en `dB` negativo, reflexión especular).
    - `SAR · Humedad del suelo` (`ΔVV` positivo en `ΔdB`, volumétrica `m³/m³` o `%` tipo Copernicus SSM).
    - `InSAR · Deformación` (velocidad LOS en `mm/año`).
    - `GPM IMERG · Precipitación` (`mm/h` o `dBZ`).
- **Herramientas de mapa y exportación:**
  - Tooltips geométricos no bloqueantes (todos los polígonos dejan pasar el clic para evaluar cualquier punto en su interior).
  - Herramienta de **zoom de recuadro**, selector de mapa base (OSM / Topográfico) e historial de puntos analizados.
  - **Exportar HTML:** genera un único archivo `.html` autónomo con las capas activas y el mismo motor de riesgo para compartir o abrir sin servidor.

---

## Modelo de evaluación de riesgo

El índice compuesto (0–100) se clasifica en **Bajo (0–35)**, **Medio (36–65)** y **Crítico (66–100)** y se pondera de forma dinámica:

| Sub-factor | Sin señal radar | Con señal radar activa |
| --- | :---: | :---: |
| **Hidrografía** (distancia, tipo de cauce y exposición aguas abajo) | 30% | 25% |
| **Lluvia Actual / Simulada** (frente al umbral efectivo) | 30% | 25% |
| **Topografía / Pendiente** (Horn 3×3, cota, laderas, acantilados, TPI) | 25% | 20% |
| **Saturación / Humedad del Suelo** (lluvia 5 d + `m³/m³` ajustada) | 15% | 10% |
| **Radar Satelital** (RainViewer ≥ 10 dBZ o capa procesada) | — | 20% |
| **Total** | **100%** | **100%** |

> El **Índice de Saturación del Suelo** toma el mayor nivel de riesgo entre la lluvia acumulada de 5 días (`< 12 mm` Bajo, `12–30 mm` Medio −15%, `> 30 mm` Alto −40%) y la humedad volumétrica ajustada por relieve, reduciendo en consecuencia el umbral de lluvia que dispara las alertas.

---

## Fuentes de datos (gratuitas, sin API key)

- **[OpenStreetMap](https://www.openstreetmap.org/) / Overpass API:** cauces, cuerpos de agua, presas y acantilados.
- **[Open-Meteo Elevation](https://open-meteo.com/en/docs/elevation-api):** malla de elevación Copernicus DEM (matriz 3×3).
- **[Open-Meteo Forecast](https://open-meteo.com/en/docs):** precipitación histórica (`past_days=5`), intensidad actual y capas de humedad del suelo (`0_to_1cm`, `1_to_3cm`, `3_to_9cm`, `9_to_27cm`).
- **[RainViewer Weather Maps API](https://www.rainviewer.com/api.html):** mosaicos de radar meteorológico compuesto en vivo.

---

## Tecnologías

- **React 19** + **TypeScript** + **Vite 8**
- **Tailwind CSS v4** (`@tailwindcss/vite`)
- **Leaflet 1.9** para cartografía interactiva y renderizado vectorial/mosaicos
- **Lucide React** para iconografía

---

## Estructura del proyecto

```text
├── public/
├── src/
│   ├── components/
│   │   ├── ControlSidebar.tsx      # Capas, lluvia, radar y Opciones Avanzadas
│   │   ├── ErrorBoundary.tsx       # Manejo de errores de renderizado
│   │   ├── ExecutivePanel.tsx      # Reporte ejecutivo, historial y modal Info
│   │   ├── MapViewport.tsx         # Mapa Leaflet, tooltip geométrico y zoom de recuadro
│   │   └── TopBar.tsx              # Barra superior, GPS, puntos rápidos y exportación HTML
│   ├── data/
│   │   ├── arroyosEnsenada.json    # GeoJSON base real de Ensenada (75 elementos)
│   │   └── ensenadaLayers.ts       # Capas base, cauces locales y puntos de referencia
│   ├── types/
│   │   └── gis.ts                  # Tipos compartidos de capas, lluvia, radar y riesgo
│   ├── utils/
│   │   ├── exportStandaloneHtml.ts # Exportación autónoma a un solo archivo HTML
│   │   ├── geoMath.ts              # Distancias, hit-testing geométrico y cálculo Horn 3×3
│   │   ├── openMeteo.ts            # Clientes de elevación, lluvia previa y humedad del suelo
│   │   ├── overpass.ts             # Descarga en vivo de cauces desde OpenStreetMap
│   │   ├── radarUtils.ts           # RainViewer LUT, parser GeoJSON/CSV y modos SAR/InSAR/GPM
│   │   └── riskEngine.ts           # Motor de susceptibilidad, saturación y riesgo compuesto
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── metadata.json
├── package.json
└── vite.config.ts
```

---

## Desarrollo local

No se requieren claves API ni variables de entorno privadas para ejecutar la aplicación.

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor de desarrollo (puerto 3000)
npm run dev

# 3. Verificar tipos TypeScript
npm run lint

# 4. Compilar para producción
npm run build

# 5. Previsualizar compilación
npm run preview
```

---

## Notas y alcance

- El motor combina modelos meteorológicos globales (resolución de varios kilómetros) con topografía local de ~30 m y cartografía vectorial de OpenStreetMap; para análisis prediales o periciales tras eventos extremos se recomienda complementar con capas satelitales procesadas de alta resolución (Sentinel-1 / InSAR) en **Opciones Avanzadas**.

## Deslinde de responsabilidades

Este programa es una **demostración educativa** que utiliza **índices heurísticos**. No sirve para emitir dictámenes ni sustituye a **Protección Civil**, **CONAGUA** u otras autoridades competentes. Su uso e interpretación son **responsabilidad exclusiva de quien lo aplique**.
