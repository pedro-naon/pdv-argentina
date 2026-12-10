/* PDV Argentina — mapa comercial (sin dependencias de build: MapLibre por CDN).
 *
 * Datos: data/meta.json (índice) + data/d/<id>.json (PDV de cada departamento).
 * Zoom bajo: burbujas por departamento con el conteo de los rubros elegidos.
 * Zoom alto o departamento elegido: se cargan los PDV y se aplican todos los filtros.
 */
"use strict";

// ------------------------------------------------------------------ utilidades
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");
const pct = (a, b) => (b ? Math.round((100 * a) / b) + "%" : "–");
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pid = (n) => "PDV-" + String(n).padStart(7, "0");
const POINTS_ZOOM = 10;
const MAX_DEPTOS = 30;
const PAGE = 100;
const EMPTY = { type: "FeatureCollection", features: [] };

const ICON = {
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.2-1.4-2-1-1 .8a4 4 0 0 1-2.1-2.1l.8-1-1-2z"/></svg>',
  dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2 2 12l10 10 10-10z"/><path d="M9 13v-2h5m-2-2 2 2-2 2"/></svg>',
  add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/></svg>',
  chev: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
};

// Pictogramas de señal de servicio, uno por grupo de rubro (trazo blanco sobre el color del grupo).
const PICTO = {
  supermercados: '<path d="M2.5 4h2.2l2.1 10.1c.1.5.5.9 1 .9h8.9c.5 0 .9-.3 1-.8L19.5 7.5H6"/><circle cx="9" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  kioscos: '<path d="M3.5 9.5 5 4h14l1.5 5.5"/><path d="M3.5 9.5h17c0 1.6-1.4 2.5-2.8 2.5S15 11.1 15 9.5c0 1.6-1.4 2.5-3 2.5s-3-.9-3-2.5c0 1.6-1.3 2.5-2.7 2.5S3.5 11.1 3.5 9.5z"/><path d="M5 12v8h14v-8M10 20v-4.5h4V20"/>',
  alimentos: '<path d="M3.5 10h17l-1.8 9.2a1 1 0 0 1-1 .8H6.3a1 1 0 0 1-1-.8z"/><path d="m8 10 3.2-6M16 10l-3.2-6M9 14v2.5M12 14v2.5M15 14v2.5"/>',
  estaciones: '<path d="M5 20.5V5.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v15M3.5 20.5h12M7.5 7.5h4"/><path d="M14 10h2a1.5 1.5 0 0 1 1.5 1.5V16a1.2 1.2 0 0 0 2.5 0V8.5L17.5 6"/>',
  gastronomia: '<path d="M6.5 3v6.5a2 2 0 0 0 4 0V3M8.5 3v18"/><path d="M17.5 21V3c-2.2.8-3.5 3.6-3.5 7.5 0 1.4.8 2.5 2 2.5h1.5"/>',
  noche: '<path d="M4.5 4h15L12 12.5z"/><path d="M12 12.5V20M8 20.5h8M7 7h10"/>',
  entretenimiento: '<path d="M3.5 7.5h17v3a1.8 1.8 0 0 0 0 3.5v3h-17v-3a1.8 1.8 0 0 0 0-3.5z"/><path d="M14.5 7.5v1.5M14.5 11.25v1.5M14.5 15v1.5"/>',
  salud: '<path d="M9.2 3.5h5.6v5.7h5.7v5.6h-5.7v5.7H9.2v-5.7H3.5V9.2h5.7z"/>',
  deporte: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  automotor: '<path d="M4.5 11.5 6.3 6.6c.2-.6.8-1.1 1.5-1.1h8.4c.7 0 1.3.5 1.5 1.1l1.8 4.9"/><path d="M3.5 11.5h17v5h-17zM6 16.5V19M18 16.5V19"/><circle cx="7.5" cy="14" r=".6"/><circle cx="16.5" cy="14" r=".6"/>',
  finanzas: '<path d="M3 9.5 12 4l9 5.5M4.5 9.5h15M6 10v7M10 10v7M14 10v7M18 10v7M3.5 20h17"/>',
  hogar: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10M10 20v-5.5h4V20"/>',
  tiendas: '<path d="M8.5 3.5 3 6.5l2 4.2 2.5-1.1V20.5h9V9.6l2.5 1.1 2-4.2-5.5-3c0 1.9-1.6 3-3.5 3s-3.5-1.1-3.5-3z"/>',
  cuidado_personal: '<circle cx="6.5" cy="6.5" r="2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><path d="M8.6 8 20 18.5M8.6 16 20 5.5"/>',
  mascotas: '<path d="M12 12.5c-3.2 0-5.5 2.8-5.5 5 0 1.6 1.2 2.5 2.7 2.5 1.1 0 1.8-.6 2.8-.6s1.7.6 2.8.6c1.5 0 2.7-.9 2.7-2.5 0-2.2-2.3-5-5.5-5z"/><circle cx="7.6" cy="8.2" r="1.7"/><circle cx="12" cy="5.8" r="1.7"/><circle cx="16.4" cy="8.2" r="1.7"/><circle cx="4.6" cy="12.6" r="1.4"/><circle cx="19.4" cy="12.6" r="1.4"/>',
  servicios: '<path d="M14.8 4.2a4.5 4.5 0 0 0-5.7 5.7L3.5 15.5l3 3 5.6-5.6a4.5 4.5 0 0 0 5.7-5.7l-2.6 2.6-2.6-.4-.4-2.6z"/>',
  alojamiento: '<path d="M3 19V6M3 14.5h18V19M21 14.5V12a3 3 0 0 0-3-3h-7.5v5.5"/><circle cx="7" cy="11" r="1.7"/>',
  otros_comercios: '<path d="M5 8h14l-1.1 12.1a1 1 0 0 1-1 .9H7.1a1 1 0 0 1-1-.9z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
  oficinas: '<path d="M3.5 8h17v11.5h-17zM9 8V5.5h6V8M3.5 13h17M11 13v1.5h2V13"/>',
};
const pictoSVG = (slug) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PICTO[slug] || PICTO.otros_comercios}</svg>`;
/** Insignia de grupo: cuadrado del color del grupo con el pictograma en blanco. */
const badge = (m, cls = "") => `<span class="pg ${cls}" style="--c:${m?.color || "#888"}" aria-hidden="true">${pictoSVG(m?.slug)}</span>`;
const RM = matchMedia("(prefers-reduced-motion: reduce)");

/** Cuenta animada de un número (responde a un cambio de filtros, no decora). */
function tween(el, to, show) {
  const from = el.dataset.v === undefined ? to : +el.dataset.v;
  el.dataset.v = to;
  cancelAnimationFrame(el._raf);
  if (RM.matches || from === to || !isFinite(from)) { el.textContent = show(to); return; }
  const t0 = performance.now(), D = 420;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / D), e = 1 - (1 - k) ** 3;
    el.textContent = show(from + (to - from) * e);
    if (k < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

// ------------------------------------------------------------------ estado
let META, MAP, C = {};
const loaded = new Map();   // deptoId -> registros
const pending = new Map();  // deptoId -> promesa
const S = {
  cats: new Set(), tel: false, wa: false, dig: false, tipo: "todos", pot: 0, rating: 0,
  multi: false, abiertos: true, q: "", prov: "", depto: "", sort: "pot", vg: "",
  marcas: new Set(),  // nombres de cadena; si hay alguna elegida, manda sobre los rubros
  calor: false,       // capa de zonas calientes (no es un filtro: no se borra con "Limpiar")
};
// rubros que arrancan prendidos (los grupos con on=false, como Oficinas y empresas, arrancan apagados)
const defaultCats = () => new Set(META.categorias.map((c, i) => (META.macros[META.macroIdx[c.macro]]?.on === false ? -1 : i)).filter((i) => i >= 0));
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
let VIEW = [];            // PDV filtrados en la vista actual
let MODE = "deptos";      // "deptos" | "puntos"
let shown = PAGE;
let selected = null;
let myPos = null;
let ROUTE = loadRoute();
let refreshTimer = null;
let mapReady = false;

// ------------------------------------------------------------------ registros
const get = (r, k) => r[C[k]];
const catOf = (r) => META.categorias[get(r, "cat")];
const macroOf = (r) => META.macroIdx[catOf(r).macro] ?? META.macros.length;
const colorOf = (r) => (META.macros[macroOf(r)] || { color: "#888" }).color;
const groupOf = (r) => META.macros[macroOf(r)];
const deptoOf = (r) => META.deptos[r[r.length - 1]];

/** Potencial comercial 0–3 a partir de reseñas (tráfico) y rating (calidad). */
function potencial(r) {
  const n = get(r, "resenas") || 0, rt = get(r, "rating") || 0;
  if (!n) return 0;
  const v = Math.log10(n + 1) * (rt / 5);
  return v >= 2 ? 3 : v >= 1.2 ? 2 : 1;
}

// ------------------------------------------------------------------ zonas calientes
// Densidad de los PDV que pasan los filtros: con un solo rubro elegido muestra dónde se concentra.
// Hoy cada local pesa 1 (zona caliente = muchos del mismo rubro cerca). El peso por rating y
// reseñas, o los lugares de mucho tránsito (costaneras, centros comerciales), entran en heatWeight.
const heatWeight = (r) => 1;
// radio del calor en px según zoom: crece con el zoom para cubrir unas cuadras (~600 m en z10, ~150 m en z15)
const HEAT_R = [[9, 12], [11, 18], [13, 32], [15, 75], [17, 260]];
// con el calor prendido los puntos se achican: siguen ahí para tocarlos, pero manda el color de la zona
const PDV_R = ["interpolate", ["linear"], ["zoom"], 9, 2.2, 13, 4.5, 16, 7];
const PDV_R_CALOR = ["interpolate", ["linear"], ["zoom"], 9, 1.4, 13, 3, 16, 6];
const HEAT_OPACITY =["interpolate", ["linear"], ["zoom"], 15, 0.85, 17, 0.35];
const HEAT_RAMP = [
  [0, "rgba(242,183,5,0)"], [0.08, "rgba(255,232,140,.38)"], [0.25, "rgba(248,196,48,.62)"],
  [0.45, "rgba(240,146,18,.74)"], [0.65, "#DA5A1B"], [0.85, "#B3261E"], [1, "#6E0F2B"],
];
function stopsAt(stops, z) {
  if (z <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [z0, v0] = stops[i - 1], [z1, v1] = stops[i];
    if (z <= z1) return v0 + (v1 - v0) * (2 ** (z - z0) - 1) / (2 ** (z1 - z0) - 1);
  }
  return stops.at(-1)[1];
}
/** Escala el calor a lo que hay en pantalla: las zonas más densas de la vista quedan en rojo,
 *  sea un rubro con 50 locales o uno con 5.000. Cuenta locales por celda del tamaño del radio. */
function heatIntensity(feats) {
  if (!feats.length) return 1;
  const z = MAP.getZoom(), cos = Math.cos(MAP.getCenter().lat * Math.PI / 180);
  const rm = stopsAt(HEAT_R, z) * 78271.517 * cos / 2 ** z;  // radio en metros
  const dy = rm / 111320, dx = dy / cos;
  const cells = new Map();
  for (const f of feats) {
    const [x, y] = f.geometry.coordinates, k = Math.floor(x / dx) * 1e6 + Math.floor(y / dy);
    cells.set(k, (cells.get(k) || 0) + f.properties.w);
  }
  const v = [...cells.values()].sort((a, b) => a - b);
  // piso de 6 por radio: con zoom de calle, dos locales pegados no alcanzan para ser "zona caliente"
  return 3 / Math.max(v[Math.floor(0.98 * (v.length - 1))], 6);
}

function searchText(r) {
  if (r._s === undefined) r._s = norm([get(r, "nombre"), get(r, "direccion"), get(r, "localidad"), get(r, "marca"), catOf(r).nombre].join(" "));
  return r._s;
}

/** Todos los filtros menos rubros (sirve para contar cuántos hay de cada rubro). */
function passBase(r) {
  if (S.tel && !get(r, "tel")) return false;
  if (S.wa && !get(r, "wa")) return false;
  if (S.dig && !(get(r, "web") || get(r, "ig") || get(r, "fb"))) return false;
  if (S.tipo === "ind" && get(r, "marca")) return false;
  if (S.tipo === "cad" && !get(r, "marca")) return false;
  if (S.pot && potencial(r) < S.pot) return false;
  if (S.rating && (get(r, "rating") || 0) < S.rating) return false;
  if (S.multi && !(get(r, "fuentes") || "").includes(",")) return false;
  if (S.abiertos && get(r, "estado") === "cerrado_temporal") return false;
  if (S.vg !== "" && get(r, "vg") !== +S.vg) return false;
  if (S.q && !searchText(r).includes(norm(S.q))) return false;
  return true;
}
const pass = (r) => (S.marcas.size ? S.marcas.has(get(r, "marca")) : S.cats.has(get(r, "cat"))) && passBase(r);
const hasRecordFilters = () => S.tel || S.wa || S.dig || S.tipo !== "todos" || S.pot || S.rating || S.multi || S.q || S.vg !== "";

// ------------------------------------------------------------------ carga de datos
async function loadDepto(id) {
  if (loaded.has(id)) return loaded.get(id);
  if (!pending.has(id)) {
    pending.set(id, fetch(`data/d/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar el departamento ${id}`);
      return r.json();
    }).then((rows) => {
      rows.forEach((r, i) => { r.push(id); r._i = i; });
      loaded.set(id, rows);
      pending.delete(id);
      return rows;
    }));
  }
  return pending.get(id);
}

function deptosInView() {
  if (S.depto !== "") return [META.deptos[+S.depto]];
  const b = MAP.getBounds();
  const [w, s, e, n] = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  return META.deptos.filter((d) =>
    d.bbox[0] <= e && d.bbox[2] >= w && d.bbox[1] <= n && d.bbox[3] >= s &&
    (!S.prov || d.provincia === S.prov) && (S.depto === "" || d.id === +S.depto));
}

function setLoading(on) { $("#loading").classList.toggle("on", on); }

// ------------------------------------------------------------------ mapa
function initMap() {
  MAP = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/positron",
    center: [-63.6, -38.4], zoom: 3.4, minZoom: 2.5, maxZoom: 19,
    attributionControl: {
      compact: true,
      customAttribution: 'PDV: © colaboradores de <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> (ODbL), Overture Maps Foundation, Secretaría de Energía, límites: IGN',
    },
    hash: false,
  });
  MAP.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
  const geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false });
  MAP.addControl(geo, "bottom-right");
  geo.on("geolocate", (e) => { myPos = [e.coords.longitude, e.coords.latitude]; scheduleRefresh(); });

  MAP.on("load", async () => {
    styleBasemap();
    MAP.addSource("deptos", { type: "geojson", data: EMPTY, generateId: true });
    MAP.addSource("pdv", { type: "geojson", data: EMPTY });
    MAP.addSource("ruta", { type: "geojson", data: EMPTY });
    MAP.addSource("sel", { type: "geojson", data: EMPTY });

    // burbujas sólidas del azul de las señales; las chicas arriba para que ninguna quede tapada
    MAP.addLayer({
      id: "deptos-c", type: "circle", source: "deptos",
      layout: { "circle-sort-key": ["-", 0, ["coalesce", ["get", "n"], 0]] },
      paint: {
        // a escala país se achican un poco para que las provincias del centro no se tapen entre sí
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 3.5, ["*", 0.8, ["interpolate", ["linear"], ["sqrt", ["coalesce", ["get", "n"], 0]], 0, 0, 1, 9, 30, 15, 100, 24, 250, 34, 600, 46]], 5.5, ["interpolate", ["linear"], ["sqrt", ["coalesce", ["get", "n"], 0]], 0, 0, 1, 9, 30, 15, 100, 24, 250, 34, 600, 46]],
        "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], "#143A73", "#1F4E9A"],
        "circle-opacity": 0.92,
        "circle-stroke-color": ["case", ["boolean", ["feature-state", "hover"], false], "#F2B705", "#FFFFFF"],
        "circle-stroke-width": ["case", ["boolean", ["feature-state", "hover"], false], 3, 2],
      },
    });
    MAP.addLayer({
      id: "deptos-t", type: "symbol", source: "deptos",
      layout: {
        "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"],
        "text-size": ["interpolate", ["linear"], ["sqrt", ["coalesce", ["get", "n"], 0]], 1, 10, 100, 12, 400, 14],
        "symbol-sort-key": ["-", 0, ["coalesce", ["get", "n"], 0]], "text-allow-overlap": false, "text-padding": 1,
      },
      paint: { "text-color": "#FFFFFF" },
    });
    MAP.addLayer({
      id: "pdv-c", type: "circle", source: "pdv", maxzoom: 16,
      paint: {
        "circle-radius": PDV_R,
        "circle-color": ["get", "c"],
        "circle-stroke-color": "#FFFFFF",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 9, 0.4, 14, 1.4],
      },
    });
    const tr = { duration: RM.matches ? 0 : 380, delay: 0 };
    MAP.addLayer({
      id: "heat", type: "heatmap", source: "pdv",
      layout: { visibility: S.calor ? "visible" : "none" },
      paint: {
        "heatmap-weight": ["coalesce", ["get", "w"], 1],
        "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], ...HEAT_R.flat()],
        "heatmap-intensity": 1, "heatmap-intensity-transition": tr,
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], ...HEAT_RAMP.flat()],
        "heatmap-opacity": S.calor ? HEAT_OPACITY : 0, "heatmap-opacity-transition": tr,
      },
    }, "pdv-c");
    MAP.setPaintProperty("pdv-c", "circle-opacity-transition", tr);
    MAP.setPaintProperty("pdv-c", "circle-stroke-opacity-transition", tr);
    MAP.setPaintProperty("pdv-c", "circle-radius-transition", tr);
    applyHeat();
    // con zoom de calle cada PDV es una señal de servicio con su pictograma
    await addPictoImages();
    MAP.addLayer({
      id: "pdv-i", type: "symbol", source: "pdv", minzoom: 16,
      layout: {
        "icon-image": ["concat", "g-", ["get", "g"]], "icon-allow-overlap": true, "icon-ignore-placement": true,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 16, 0.74, 18, 1],
      },
    });
    MAP.addLayer({
      id: "ruta-c", type: "circle", source: "ruta",
      paint: { "circle-radius": 11, "circle-color": "#F2B705", "circle-stroke-color": "#1C2830", "circle-stroke-width": 1.5 },
    });
    MAP.addLayer({
      id: "ruta-t", type: "symbol", source: "ruta",
      layout: { "text-field": ["get", "n"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-allow-overlap": true },
      paint: { "text-color": "#1C2830" },
    });
    MAP.addLayer({
      id: "sel-c", type: "circle", source: "sel",
      paint: { "circle-radius": 16, "circle-color": "rgba(242,183,5,.22)", "circle-stroke-color": "#F2B705", "circle-stroke-width": 3 },
    });
    MAP.moveLayer("sel-c", "pdv-i");

    let hoverId = null;
    MAP.on("mousemove", "deptos-c", (e) => {
      const id = e.features[0]?.id;
      if (id === hoverId) return;
      if (hoverId !== null) MAP.setFeatureState({ source: "deptos", id: hoverId }, { hover: false });
      hoverId = id;
      if (id !== undefined) MAP.setFeatureState({ source: "deptos", id }, { hover: true });
    });
    MAP.on("mouseleave", "deptos-c", () => {
      if (hoverId !== null) MAP.setFeatureState({ source: "deptos", id: hoverId }, { hover: false });
      hoverId = null;
    });

    for (const id of ["pdv-c", "pdv-i", "deptos-c", "ruta-c"]) {
      MAP.on("mouseenter", id, () => (MAP.getCanvas().style.cursor = "pointer"));
      MAP.on("mouseleave", id, () => (MAP.getCanvas().style.cursor = ""));
    }
    MAP.on("click", "pdv-c", (e) => openFicha(findRecord(e.features[0].properties.k)));
    MAP.on("click", "pdv-i", (e) => openFicha(findRecord(e.features[0].properties.k)));
    MAP.on("click", "ruta-c", (e) => {
      openFicha(ROUTE[e.features[0].properties.i].rec);
    });
    MAP.on("click", "deptos-c", (e) => {
      const pr = e.features[0].properties;
      if (pr.prov) {
        S.prov = pr.prov; S.depto = ""; syncUI();
        return MAP.fitBounds(META.provincias.find((x) => x.nombre === pr.prov).bbox, { padding: 30 });
      }
      MAP.fitBounds(META.deptos[pr.id].bbox, { padding: 40, maxZoom: 13 });
    });
    MAP.on("moveend", scheduleRefresh);
    mapReady = true;
    // la atribución arranca plegada (se abre con el ícono ⓘ) para no tapar el mapa en el celular
    document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    renderRoute();
    applyHashView();
    hideBoot();  // el mapa base ya está; los PDV siguen con la barra de carga
    refresh();
  });
  MAP.on("error", (e) => { if (!mapReady) { hideBoot(); console.warn(e.error || e); } });
}

function hideBoot() {
  const b = $("#boot");
  if (!b || b.classList.contains("done")) return;
  b.classList.add("done");
  setTimeout(() => b.remove(), 600);
}

/** Etiquetas del mapa base en castellano (Islas Malvinas, Brasil, Asunción...) y tono del papel. */
function styleBasemap() {
  for (const l of MAP.getStyle().layers) {
    if (l.type === "symbol" && l.layout?.["text-field"] && JSON.stringify(l.layout["text-field"]).includes("name")) {
      MAP.setLayoutProperty(l.id, "text-field", ["coalesce", ["get", "name:es"], ["get", "name"]]);
    }
  }
  const paint = (id, prop, v) => { if (MAP.getLayer(id)) try { MAP.setPaintProperty(id, prop, v); } catch { /* capa con otro tipo */ } };
  paint("background", "background-color", "#EEF1EE");
  paint("water", "fill-color", "#CBD8E0");
}

async function addPictoImages() {
  await Promise.all(META.macros.map(async (m) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 28 28">
      <rect x="2" y="2" width="24" height="24" rx="6" fill="${m.color}" stroke="#fff" stroke-width="2.2"/>
      <g transform="translate(6.2 6.2) scale(.65)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${PICTO[m.slug] || PICTO.otros_comercios}</g></svg>`;
    const img = new Image(56, 56);
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    try { await img.decode(); MAP.addImage("g-" + m.slug, img, { pixelRatio: 2 }); } catch { /* sin pictograma: queda el círculo */ }
  }));
}

/** Pulso amarillo sobre el PDV elegido: confirma qué punto del mapa es. */
function pulseSel() {
  if (RM.matches || !MAP.getLayer("sel-c")) return;
  const t0 = performance.now(), D = 520;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / D), e = 1 - (1 - k) ** 3;
    MAP.setPaintProperty("sel-c", "circle-radius", 34 - 18 * e);
    MAP.setPaintProperty("sel-c", "circle-stroke-opacity", 0.3 + 0.7 * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function findRecord(k) {
  const [d, i] = String(k).split(":").map(Number);
  return loaded.get(d)?.[i];
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(refresh, 120);
}

async function refresh() {
  if (!mapReady) return;
  let ds = deptosInView();
  const forcePoints = S.depto !== "";
  const pointsMode = forcePoints || (MAP.getZoom() >= POINTS_ZOOM && ds.length <= MAX_DEPTOS);
  MODE = pointsMode ? "puntos" : "deptos";

  if (pointsMode) {
    if (ds.some((d) => !loaded.has(d.id)) && !VIEW.length) showSkeleton();
    setLoading(true);
    try { await Promise.all(ds.map((d) => loadDepto(d.id))); }
    catch (err) { toast(err.message); }
    setLoading(false);
    const b = MAP.getBounds();
    const inView = (r) => forcePoints || b.contains([get(r, "lon"), get(r, "lat")]);
    VIEW = [];
    const feats = [];
    for (const d of ds) {
      const rows = loaded.get(d.id) || [];
      rows.forEach((r, i) => {
        if (!pass(r) || !inView(r)) return;
        VIEW.push(r);
        feats.push({ type: "Feature", geometry: { type: "Point", coordinates: [get(r, "lon"), get(r, "lat")] }, properties: { k: `${d.id}:${i}`, c: colorOf(r), g: groupOf(r)?.slug || "otros_comercios", w: heatWeight(r) } });
      });
    }
    MAP.getSource("pdv").setData({ type: "FeatureCollection", features: feats });
    MAP.setPaintProperty("heat", "heatmap-intensity", heatIntensity(feats));
    MAP.getSource("deptos").setData(EMPTY);
  } else {
    VIEW = [];
    if (!S.prov && !S.depto) ds = META.deptos;
    let feats;
    if (!S.prov && S.depto === "" && MAP.getZoom() < 5) {
      // país entero: un círculo por provincia (por departamento se pisan)
      feats = META.provincias.map((p) => {
        let n = 0, x = 0, y = 0;
        for (const i of p.deptos) { const d = META.deptos[i], c = deptoCount(d); n += c; x += d.c[0] * c; y += d.c[1] * c; }
        return { type: "Feature", geometry: { type: "Point", coordinates: n ? [x / n, y / n] : META.deptos[p.deptos[0]].c }, properties: { prov: p.nombre, n, label: n ? compact(n) : "" } };
      });
    } else {
      feats = ds.map((d) => {
        const n = deptoCount(d);
        return { type: "Feature", geometry: { type: "Point", coordinates: d.c }, properties: { id: d.id, n, label: n ? compact(n) : "" } };
      });
    }
    feats = feats.filter((f) => f.properties.n > 0);
    MAP.getSource("deptos").setData({ type: "FeatureCollection", features: feats });
    MAP.getSource("pdv").setData(EMPTY);
  }
  shown = PAGE;
  renderNote(ds);
  renderKPIs(ds);
  renderCatCounts(ds);
  renderList();
  renderActive();
  renderHeat();
  writeHash();
}

/** Prende o apaga la capa con un fundido; con el calor prendido los puntos quedan atenuados. */
function applyHeat() {
  if (!MAP?.getLayer("heat")) return;
  clearTimeout(applyHeat.t);
  if (S.calor) {
    MAP.setLayoutProperty("heat", "visibility", "visible");
    requestAnimationFrame(() => MAP.setPaintProperty("heat", "heatmap-opacity", HEAT_OPACITY));
  } else {
    MAP.setPaintProperty("heat", "heatmap-opacity", 0);
    applyHeat.t = setTimeout(() => { if (!S.calor) MAP.setLayoutProperty("heat", "visibility", "none"); }, 400);
  }
  MAP.setPaintProperty("pdv-c", "circle-opacity", S.calor ? 0.45 : 1);
  MAP.setPaintProperty("pdv-c", "circle-stroke-opacity", S.calor ? 0.3 : 1);
  MAP.setPaintProperty("pdv-c", "circle-radius", S.calor ? PDV_R_CALOR : PDV_R);
}

function toggleHeat(on = !S.calor) {
  S.calor = on;
  if (on && isMobile()) togglePanel("leyenda", false);  // en el celular no entran las dos tarjetas
  applyHeat();
  renderHeat();
  writeHash();
}

/** Tarjeta bajo el botón: qué se está midiendo, la escala de color y qué falta para verlo. */
function renderHeat() {
  const b = $("#tg-calor");
  b.setAttribute("aria-pressed", S.calor);
  b.title = `${S.calor ? "Ocultar" : "Ver"} zonas calientes (Z)`;
  const card = $("#heat-card");
  card.hidden = !S.calor;
  if (!S.calor) return;
  let que, hint = "";
  if (S.marcas.size) que = S.marcas.size === 1 ? [...S.marcas][0] : `${S.marcas.size} cadenas juntas`;
  else {
    const cs = [...S.cats].map((i) => META.categorias[i]);
    const macros = new Set(cs.map((c) => c.macro));
    const entero = macros.size === 1 && META.categorias.every((c) => c.macro !== cs[0].macro || S.cats.has(META.categorias.indexOf(c)));
    if (!cs.length) que = "Ningún rubro elegido";
    else if (cs.length === 1) que = cs[0].nombre;
    else if (entero && cs.length > 1) que = META.macros[META.macroIdx[cs[0].macro]].nombre;
    else if (macros.size === 1 && cs.length <= 3) que = cs.map((c) => c.nombre).join(" + ");
    else que = `${fmt(cs.length)} rubros juntos`;
    // dentro de un mismo grupo (kiosco + maxikiosco) el calor sigue siendo de "lo mismo"
    if (macros.size > 1) hint = "Elegí un solo rubro para ver dónde se concentra.";
  }
  if (MODE === "deptos") hint = "Acercá el mapa a una ciudad para ver las zonas.";
  card.classList.toggle("idle", MODE === "deptos");
  card.innerHTML = `<span class="hc-que">${esc(que)}</span><span class="hc-sub">Según cuántos locales hay cerca</span>
    <span class="hc-ramp" aria-hidden="true"></span><span class="hc-lbl"><span>Pocos</span><span>Muchos</span></span>${hint ? `<span class="hc-hint">${hint}</span>` : ""}`;
}

function showSkeleton() {
  $("#plist").innerHTML = Array.from({ length: 7 }, () => '<li class="sk" aria-hidden="true"><i></i><i></i><i></i></li>').join("");
  $("#more").hidden = true;
}

const compact = (n) => (n >= 10000 ? Math.round(n / 1000) + " mil" : n >= 1000 ? (n / 1000).toFixed(1).replace(".", ",") + " mil" : String(n));

function deptoCount(d) {
  let n = 0;
  if (S.marcas.size) {
    for (const m of S.marcas) n += (d.m || {})[META.marcaIdx[m]] || 0;
    return n;
  }
  for (const [ci, v] of Object.entries(d.cats)) if (S.cats.has(+ci)) n += v;
  return n;
}

function renderNote(ds) {
  const note = $("#map-note");
  if (MODE === "deptos") {
    note.hidden = false;
    note.textContent = hasRecordFilters()
      ? "Acercá el mapa o elegí un departamento para aplicar los filtros de contacto, tipo y potencial."
      : !S.prov && S.depto === "" && MAP.getZoom() < 5
        ? "Cada círculo es una provincia. Tocalo para ver sus departamentos."
        : "Cada círculo es un departamento. Tocalo o acercá el mapa para ver cada comercio.";
  } else if (MAP.getZoom() >= POINTS_ZOOM && ds.length > MAX_DEPTOS) {
    note.hidden = false;
    note.textContent = "Acercá un poco más para ver los comercios.";
  } else {
    note.hidden = true;
  }
}

// ------------------------------------------------------------------ KPIs y resumen de zona
function stats(ds) {
  if (MODE === "puntos") {
    let tel = 0, wa = 0, ind = 0;
    const byCat = new Map();
    for (const r of VIEW) {
      if (get(r, "tel")) tel++;
      if (get(r, "wa")) wa++;
      if (!get(r, "marca")) ind++;
      byCat.set(get(r, "cat"), (byCat.get(get(r, "cat")) || 0) + 1);
    }
    return { total: VIEW.length, tel, wa, ind, byCat, exact: true };
  }
  const src = !S.prov && !S.depto ? META.deptos : ds;
  let total = 0, tel = 0, wa = 0, all = 0;
  const byCat = new Map();
  for (const d of src) {
    const n = deptoCount(d);
    total += n; all += d.n; tel += d.tel; wa += d.wa;
    if (S.marcas.size) {
      for (const m of S.marcas) { const k = META.marcaIdx[m], v = (d.m || {})[k]; if (v) { const ci = META.marcas[k][2]; byCat.set(ci, (byCat.get(ci) || 0) + v); } }
    } else {
      for (const [ci, v] of Object.entries(d.cats)) if (S.cats.has(+ci)) byCat.set(+ci, (byCat.get(+ci) || 0) + v);
    }
  }
  // teléfono/WhatsApp se conocen por departamento (todos los rubros): se prorratean
  const f = all ? total / all : 0;
  return { total, tel: Math.round(tel * f), wa: Math.round(wa * f), ind: null, byCat, exact: false };
}

function zoneName(ds) {
  if (S.depto !== "") { const d = META.deptos[+S.depto]; return [d.nombre, d.provincia]; }
  if (S.prov) return [S.prov, `${META.provincias.find((p) => p.nombre === S.prov)?.deptos.length || ""} departamentos`];
  if (MODE === "puntos" && ds.length) {
    const provs = [...new Set(ds.map((d) => d.provincia))];
    return ["Zona del mapa", ds.length <= 3 ? ds.map((d) => d.nombre).join(", ") + " · " + provs.join(", ") : `${ds.length} departamentos de ${provs.join(", ")}`];
  }
  return ["Argentina", "Todo el país"];
}

function renderKPIs(ds) {
  const st = stats(ds);
  const pc = (v) => Math.round(v) + "%";
  tween($("#k-total"), st.total, (v) => compact(Math.round(v)));
  if (st.total) { tween($("#k-tel"), (100 * st.tel) / st.total, pc); tween($("#k-wa"), (100 * st.wa) / st.total, pc); }
  else { $("#k-tel").textContent = $("#k-wa").textContent = "–"; delete $("#k-tel").dataset.v; delete $("#k-wa").dataset.v; }

  const [title, sub] = zoneName(ds);
  const top = [...st.byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const max = top[0]?.[1] || 1;
  $("#zona").innerHTML = `
    <h2>${esc(title)}</h2>
    <p>${esc(sub)}</p>
    <div class="stats3">
      <div><b>${fmt(st.total)}</b><span>PDV</span></div>
      <div><b>${pct(st.tel, st.total)}</b><span>con teléfono</span></div>
      <div><b>${st.ind == null ? pct(st.wa, st.total) : pct(st.ind, st.total)}</b><span>${st.ind == null ? "con WhatsApp" : "independientes"}</span></div>
    </div>
    ${top.length ? `<ul class="bars" aria-label="Rubros con más PDV">${top.map(([ci, n]) => {
      const c = META.categorias[ci];
      const col = META.macros[META.macroIdx[c.macro]]?.color || "#888";
      return `<li data-cat="${ci}" title="Ver solo ${esc(c.nombre)}"><span>${esc(c.nombre)}</span><b>${fmt(n)}</b><span class="bar"><i style="width:${(100 * n) / max}%;background:${col}"></i></span></li>`;
    }).join("")}</ul>` : ""}`;
  $$("#zona .bars li").forEach((li) => li.addEventListener("click", () => {
    S.cats = new Set([+li.dataset.cat]); S.marcas.clear();
    syncCatInputs(); syncMarcas(); scheduleRefresh();
  }));
}

// ------------------------------------------------------------------ lista
function sortedView() {
  const v = VIEW.slice();
  const d2 = (r) => { const dx = (get(r, "lon") - myPos[0]) * Math.cos((myPos[1] * Math.PI) / 180), dy = get(r, "lat") - myPos[1]; return dx * dx + dy * dy; };
  const by = {
    pot: (a, b) => potencial(b) - potencial(a) || (get(b, "resenas") || 0) - (get(a, "resenas") || 0) || get(b, "score") - get(a, "score"),
    rating: (a, b) => (get(b, "rating") || 0) - (get(a, "rating") || 0) || (get(b, "resenas") || 0) - (get(a, "resenas") || 0),
    nombre: (a, b) => (get(a, "nombre") || "").localeCompare(get(b, "nombre") || "", "es"),
    dato: (a, b) => get(b, "score") - get(a, "score"),
    dist: myPos ? (a, b) => d2(a) - d2(b) : null,
  }[S.sort];
  return by ? v.sort(by) : v;
}

function distTxt(r) {
  if (!myPos) return "";
  const R = 6371, toR = Math.PI / 180;
  const dLat = (get(r, "lat") - myPos[1]) * toR, dLon = (get(r, "lon") - myPos[0]) * toR;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(myPos[1] * toR) * Math.cos(get(r, "lat") * toR) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(a));
  return km < 1 ? Math.round(km * 1000) + " m" : km.toFixed(1).replace(".", ",") + " km";
}

function potHTML(p) {
  const lbl = ["Sin datos de reseñas", "Potencial bajo", "Potencial medio", "Potencial alto"][p];
  return `<span class="pot p${p}" title="${lbl}" aria-label="${lbl}"><i></i><i></i><i></i></span>`;
}

function renderList() {
  const ul = $("#plist");
  if (MODE !== "puntos") {
    ul.innerHTML = `<li class="empty"><svg viewBox="0 0 40 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2h34v22c0 9.5-7.5 15-17 18C10.5 39 3 33.5 3 24z"/></svg><b>Elegí una zona</b>Acercá el mapa, tocá un círculo o buscá un barrio, partido o localidad en los filtros para ver la lista de comercios.</li>`;
    $("#more").hidden = true;
    return;
  }
  if (!VIEW.length) {
    ul.innerHTML = `<li class="empty"><svg viewBox="0 0 40 44" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2h34v22c0 9.5-7.5 15-17 18C10.5 39 3 33.5 3 24z"/></svg><b>No hay PDV con estos filtros</b>Sumá rubros, sacá filtros de contacto o mové el mapa.</li>`;
    $("#more").hidden = true;
    return;
  }
  const v = sortedView().slice(0, shown);
  ul.innerHTML = v.map((r) => {
    const c = catOf(r);
    const rt = get(r, "rating");
    const k = r[r.length - 1] + ":" + r._i;
    return `<li><button class="pitem" type="button" data-k="${k}" ${selected === r ? 'aria-current="true"' : ""}>
      ${badge(groupOf(r))}
      <span class="nm">${esc(get(r, "nombre"))}</span>
      <span class="sub">${esc(c.nombre)}${get(r, "direccion") ? " · " + esc(get(r, "direccion")) : ""}${get(r, "localidad") ? ", " + esc(get(r, "localidad")) : ""}</span>
      <span class="right">
        ${rt ? `<span class="stars">★ ${rt.toFixed(1).replace(".", ",")}${get(r, "resenas") ? ` <span style="color:var(--muted);font-weight:400">(${fmt(get(r, "resenas"))})</span>` : ""}</span>` : `<span>${distTxt(r)}</span>`}
        <span class="icons">${potHTML(potencial(r))}<span class="${get(r, "tel") ? "on" : ""}" title="${get(r, "tel") ? "Tiene teléfono" : "Sin teléfono"}">${ICON.tel}</span><span class="${get(r, "wa") ? "on" : ""}" title="${get(r, "wa") ? "Tiene WhatsApp" : "Sin WhatsApp"}">${ICON.wa}</span></span>
      </span></button></li>`;
  }).join("");
  $("#more").hidden = shown >= VIEW.length;
  $("#more").textContent = `Mostrar ${Math.min(PAGE, VIEW.length - shown)} más (de ${fmt(VIEW.length)})`;
  $$(".pitem", ul).forEach((b) => b.addEventListener("click", () => {
    const r = findRecord(b.dataset.k);
    openFicha(r, true);
  }));
}

// ------------------------------------------------------------------ ficha
function telHref(t) { return "tel:" + t.replace(/[^\d+]/g, ""); }
function gmapsUrl(r) {
  const p = get(r, "gmaps");
  if (p && p.startsWith("ChIJ")) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(get(r, "nombre"))}&query_place_id=${p}`;
  return `https://www.google.com/maps/search/?api=1&query=${get(r, "lat")},${get(r, "lon")}`;
}
const dirUrl = (r) => `https://www.google.com/maps/dir/?api=1&destination=${get(r, "lat")},${get(r, "lon")}`;
const waUrl = (r) => `https://wa.me/${get(r, "wa")}?text=${encodeURIComponent(`Hola, ¿cómo están? Me comunico con ${get(r, "nombre")}.`)}`;
/** Muestra el WhatsApp con el formato del teléfono si es el mismo número. */
const waLabel = (r) => (get(r, "tel") && get(r, "tel").replace(/\D/g, "") === get(r, "wa") ? get(r, "tel") : "+" + get(r, "wa"));
const keyOf = (r) => get(r, "id");  // ID interno: identifica la parada en la ruta

function openFicha(r, fly = false) {
  if (!r) return;
  const swapping = selected && selected !== r && !$("#ficha").hidden;
  const fresh = selected !== r;
  selected = r;
  const c = catOf(r), d = deptoOf(r);
  const macro = META.macros[macroOf(r)];
  const rt = get(r, "rating"), rs = get(r, "resenas");
  const inRoute = ROUTE.some((x) => x.k === keyOf(r));
  const p = potencial(r);
  const fuentes = (get(r, "fuentes") || "").split(",").filter(Boolean);
  const fuenteNombre = { overture: "Overture Maps", osm: "OpenStreetMap", energia: "Sec. de Energía", gmaps: "Google Maps", manual: "Carga manual" };
  const row = (dt, dd) => (dd ? `<div><dt>${dt}</dt><dd>${dd}</dd></div>` : "");
  const link = (u, t) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
  const estado = get(r, "estado") === "cerrado_temporal" ? '<span class="chip warn">Cerrado temporalmente</span>' : get(r, "estado") === "abierto" ? '<span class="chip ok">Operativo</span>' : "";

  const f = $("#ficha");
  f.innerHTML = `
    <div class="ficha-scroll">
      <div class="sign">
        <button class="close" type="button" aria-label="Cerrar ficha">${ICON.close}</button>
        <div class="sign-top">
          <span class="sign-pg" style="--c:${macro?.color || "#1F4E9A"}" aria-hidden="true">${pictoSVG(macro?.slug)}</span>
          <p class="sign-cat">${esc(c.nombre)}${macro ? `<small>${esc(macro.nombre)}</small>` : ""}</p>
        </div>
        <h2>${esc(get(r, "nombre"))}</h2>
        <p class="sign-brand">${get(r, "marca") ? "Cadena: " + esc(get(r, "marca")) : "Comercio independiente"}</p>
        <p class="sign-addr">${esc(get(r, "direccion") || "Dirección sin dato")}<br>${esc(placeLine(r))}</p>
        <button class="sign-id" type="button" id="f-id" title="Copiar el ID (sirve para pedir correcciones)">${pid(get(r, "id"))}${ICON.copy}</button>
      </div>
      <div class="actions">
        <a class="act" ${get(r, "tel") ? `href="${telHref(get(r, "tel"))}"` : 'aria-disabled="true"'}>${ICON.tel}Llamar</a>
        <a class="act wa" ${get(r, "wa") ? `href="${waUrl(r)}" target="_blank" rel="noopener"` : 'aria-disabled="true"'}>${ICON.wa}WhatsApp</a>
        <a class="act" href="${dirUrl(r)}" target="_blank" rel="noopener">${ICON.dir}Cómo llegar</a>
        <button class="act ${inRoute ? "added" : ""}" type="button" id="f-add">${inRoute ? ICON.ok + "En la ruta" : ICON.add + "A mi ruta"}</button>
      </div>
      <dl class="dl">
        ${row("Teléfono", get(r, "tel") ? `<a href="${telHref(get(r, "tel"))}">${esc(get(r, "tel"))}</a>${get(r, "tel2") ? `<br><a href="${telHref(get(r, "tel2"))}">${esc(get(r, "tel2"))}</a>` : ""}` : '<span class="muted">Sin dato</span>')}
        ${row("WhatsApp", get(r, "wa") ? link(waUrl(r), waLabel(r)) : "")}
        ${row("Email", get(r, "email") ? `<a href="mailto:${esc(get(r, "email"))}">${esc(get(r, "email"))}</a>` : "")}
        ${row("Web", get(r, "web") ? link(get(r, "web"), get(r, "web").replace(/^https?:\/\/(www\.)?/, "")) : "")}
        ${row("Instagram", get(r, "ig") ? link("https://www.instagram.com/" + get(r, "ig"), "@" + get(r, "ig")) : "")}
        ${row("Facebook", get(r, "fb") ? link("https://www.facebook.com/" + get(r, "fb"), /^\d+$/.test(get(r, "fb")) ? "Ver página" : get(r, "fb")) : "")}
        ${row("Rating Google", rt ? `<span class="stars">★ ${rt.toFixed(1).replace(".", ",")}</span> ${rs ? `· ${fmt(rs)} reseñas` : ""}` : "")}
        ${row("Potencial", `${potHTML(p)} ${["Sin datos de reseñas", "Bajo", "Medio", "Alto"][p]}`)}
        ${row("Horario", get(r, "horarios") ? esc(get(r, "horarios")) : "")}
        ${row("Estado", estado)}
        ${row("Google Maps", get(r, "vg") === 1 ? '<span class="chip ok">Confirmado en Google Maps</span>'
          : get(r, "vg") === 0 ? '<span class="chip warn">No encontrado en el último chequeo</span>'
          : '<span class="muted">Zona todavía sin chequear</span>')}
        ${row("Código postal", esc(get(r, "cp") || ""))}
        ${row("Departamento", esc(d.nombre))}
        ${row("Provincia", esc(d.provincia))}
        ${row("Coordenadas", `<button class="linkbtn" type="button" id="f-coords">${get(r, "lat").toFixed(6)}, ${get(r, "lon").toFixed(6)}</button>`)}
        ${row("Fuentes", fuentes.map((s) => `<span class="chip">${esc(fuenteNombre[s] || s)}</span>`).join(""))}
        ${row("Calidad del dato", `${Math.round(get(r, "score") * 100)} / 100 <span class="muted">· clasificación ${Math.round(get(r, "conf") * 100)}%</span>`)}
      </dl>
    </div>
    <div class="ficha-foot">
      <a class="btn" href="${gmapsUrl(r)}" target="_blank" rel="noopener">Ver en Google Maps</a>
      <button class="btn" type="button" id="f-copy">Copiar datos</button>
    </div>`;
  f.classList.remove("closing");
  f.hidden = false;
  if (swapping && !RM.matches) $(".ficha-scroll", f).classList.add("swap");
  $(".close", f).addEventListener("click", closeFicha);
  $(".close", f).focus({ preventScroll: true });
  $("#f-add").addEventListener("click", () => { toggleRoute(r); openFicha(r); });
  $("#f-copy").addEventListener("click", () => copy(fichaText(r), "Datos copiados"));
  $("#f-id").addEventListener("click", () => copy(pid(get(r, "id")), `ID ${pid(get(r, "id"))} copiado`));
  $("#f-coords")?.addEventListener("click", () => copy(`${get(r, "lat")}, ${get(r, "lon")}`, "Coordenadas copiadas"));

  MAP.getSource("sel")?.setData({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Point", coordinates: [get(r, "lon"), get(r, "lat")] }, properties: {} }] });
  if (fresh) pulseSel();
  if (fly) MAP.flyTo({ center: [get(r, "lon"), get(r, "lat")], zoom: Math.max(MAP.getZoom(), 15), speed: 1.4 });
  $$(".pitem").forEach((b) => b.setAttribute("aria-current", findRecord(b.dataset.k) === r ? "true" : "false"));
}

/** "Localidad, Departamento, Provincia" sin repetir (p.ej. "Buenos Aires" dentro de CABA). */
function placeLine(r) {
  const d = deptoOf(r), loc = get(r, "localidad");
  const parts = [];
  if (loc && !norm(d.provincia).includes(norm(loc)) && norm(loc) !== norm(d.nombre)) parts.push(loc);
  if (norm(d.nombre) !== norm(d.provincia)) parts.push(d.nombre);
  parts.push(d.provincia);
  return parts.join(", ");
}

function closeFicha() {
  const f = $("#ficha");
  if (!f.hidden && !RM.matches) {
    f.classList.add("closing");
    setTimeout(() => { if (f.classList.contains("closing")) { f.hidden = true; f.classList.remove("closing"); } }, 180);
  } else f.hidden = true;
  selected = null;
  MAP.getSource("sel")?.setData(EMPTY);
}

function fichaText(r) {
  const d = deptoOf(r);
  return [
    get(r, "nombre"), catOf(r).nombre + (get(r, "marca") ? " · " + get(r, "marca") : ""),
    [get(r, "direccion"), get(r, "localidad"), d.nombre, d.provincia].filter(Boolean).join(", "),
    get(r, "tel") && "Tel: " + get(r, "tel"), get(r, "wa") && "WhatsApp: +" + get(r, "wa"),
    get(r, "email") && "Email: " + get(r, "email"), get(r, "web"),
    get(r, "ig") && "Instagram: @" + get(r, "ig"), get(r, "horarios") && "Horario: " + get(r, "horarios"),
    gmapsUrl(r), pid(get(r, "id")),
  ].filter(Boolean).join("\n");
}

// ------------------------------------------------------------------ ruta de visitas
function loadRoute() { try { return JSON.parse(localStorage.getItem("pdv-ruta") || "[]"); } catch { return []; } }
function saveRoute() { localStorage.setItem("pdv-ruta", JSON.stringify(ROUTE)); renderRoute(); }

function routeItem(r) {
  const d = deptoOf(r);
  return {
    k: keyOf(r), rec: r.slice(), nombre: get(r, "nombre"), cat: catOf(r).nombre,
    dir: [get(r, "direccion"), get(r, "localidad") || d.nombre].filter(Boolean).join(", "),
    lat: get(r, "lat"), lon: get(r, "lon"), tel: get(r, "tel"), wa: get(r, "wa"),
  };
}
function toggleRoute(r) {
  const i = ROUTE.findIndex((x) => x.k === keyOf(r));
  if (i >= 0) { ROUTE.splice(i, 1); toast("Quitado de tu ruta"); }
  else { ROUTE.push(routeItem(r)); toast(`Agregado a tu ruta (${ROUTE.length})`); }
  saveRoute();
}

function renderRoute() {
  const n = ROUTE.length;
  const rb = $("#ruta-n");
  if (+rb.textContent !== n && n) { rb.classList.remove("bump"); void rb.offsetWidth; rb.classList.add("bump"); }
  rb.hidden = !n;
  rb.textContent = n;
  $("#ruta-sub").textContent = n ? `${n} ${n === 1 ? "parada" : "paradas"}. Se guardan en este dispositivo.` : "Agregá PDV desde su ficha para armar el recorrido del día.";
  $$(".ruta-actions .btn").forEach((b) => (b.disabled = !n));
  $("#rlist").innerHTML = ROUTE.map((x, i) => `
    <li>
      <div><div class="nm" data-i="${i}" role="button" tabindex="0">${esc(x.nombre)}</div><div class="sub">${esc(x.cat)} · ${esc(x.dir)}</div></div>
      <div></div>
      <div class="ctl">
        <button type="button" data-up="${i}" aria-label="Subir ${esc(x.nombre)}" ${i ? "" : "disabled"}>↑</button>
        <button type="button" data-down="${i}" aria-label="Bajar ${esc(x.nombre)}" ${i < n - 1 ? "" : "disabled"}>↓</button>
        <button type="button" data-del="${i}" aria-label="Quitar ${esc(x.nombre)}">✕</button>
      </div>
    </li>`).join("") || `<li class="empty" style="display:block"><b>Tu ruta está vacía</b>Abrí la ficha de un comercio y tocá "A mi ruta".</li>`;
  $$("#rlist [data-up]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.up; [ROUTE[i - 1], ROUTE[i]] = [ROUTE[i], ROUTE[i - 1]]; saveRoute(); }));
  $$("#rlist [data-down]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.down; [ROUTE[i + 1], ROUTE[i]] = [ROUTE[i], ROUTE[i + 1]]; saveRoute(); }));
  $$("#rlist [data-del]").forEach((b) => b.addEventListener("click", () => { ROUTE.splice(+b.dataset.del, 1); saveRoute(); }));
  $$("#rlist .nm").forEach((el) => {
    const open = () => { const x = ROUTE[+el.dataset.i]; MAP.flyTo({ center: [x.lon, x.lat], zoom: 16 }); openFicha(x.rec); };
    el.addEventListener("click", open);
    el.addEventListener("keydown", (e) => e.key === "Enter" && open());
  });
  MAP?.getSource("ruta")?.setData({
    type: "FeatureCollection",
    features: ROUTE.map((x, i) => ({ type: "Feature", geometry: { type: "Point", coordinates: [x.lon, x.lat] }, properties: { n: String(i + 1), i } })),
  });
}

/** Vecino más cercano desde mi ubicación (o desde la primera parada). */
function optimizeRoute() {
  if (ROUTE.length < 3 && !myPos) return toast("Agregá más paradas o activá tu ubicación");
  let cur = myPos || [ROUTE[0].lon, ROUTE[0].lat];
  const rest = ROUTE.slice(), out = [];
  while (rest.length) {
    let bi = 0, bd = Infinity;
    rest.forEach((x, i) => { const dx = (x.lon - cur[0]) * Math.cos((cur[1] * Math.PI) / 180), dy = x.lat - cur[1], dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; bi = i; } });
    const [x] = rest.splice(bi, 1);
    out.push(x); cur = [x.lon, x.lat];
  }
  ROUTE = out; saveRoute(); toast(myPos ? "Ordenada desde tu ubicación" : "Ordenada desde la primera parada");
}

/** Google Maps admite ~10 paradas por link: se parte en tramos encadenados. */
function routeLinks() {
  const pts = ROUTE.map((x) => `${x.lat},${x.lon}`);
  const links = [];
  for (let i = 0; i < pts.length; i += 9) {
    const seg = pts.slice(i, i + 10);
    const origin = i === 0 && myPos ? `${myPos[1]},${myPos[0]}` : seg.shift();
    if (!seg.length) break;
    const dest = seg.pop();
    links.push(`https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${dest}${seg.length ? "&waypoints=" + encodeURIComponent(seg.join("|")) : ""}&travelmode=driving`);
  }
  return links;
}

// ------------------------------------------------------------------ exportar
const CSV_COLS = [
  ["ID", (r) => pid(get(r, "id"))], ["Nombre", (r) => get(r, "nombre")], ["Rubro", (r) => catOf(r).nombre],
  ["Grupo", (r) => META.macros[macroOf(r)]?.nombre], ["Marca", (r) => get(r, "marca")],
  ["Dirección", (r) => get(r, "direccion")], ["Localidad", (r) => get(r, "localidad")],
  ["Departamento", (r) => deptoOf(r).nombre], ["Provincia", (r) => deptoOf(r).provincia], ["CP", (r) => get(r, "cp")],
  ["Latitud", (r) => get(r, "lat")], ["Longitud", (r) => get(r, "lon")],
  ["Teléfono", (r) => get(r, "tel")], ["Teléfono 2", (r) => get(r, "tel2")], ["WhatsApp", (r) => get(r, "wa") && "+" + get(r, "wa")],
  ["Email", (r) => get(r, "email")], ["Web", (r) => get(r, "web")],
  ["Instagram", (r) => get(r, "ig") && "@" + get(r, "ig")], ["Facebook", (r) => get(r, "fb")],
  ["Rating", (r) => get(r, "rating")], ["Reseñas", (r) => get(r, "resenas")],
  ["Potencial", (r) => ["", "Bajo", "Medio", "Alto"][potencial(r)]], ["Horario", (r) => get(r, "horarios")],
  ["Estado", (r) => get(r, "estado")], ["Google Maps", (r) => gmapsUrl(r)], ["Chequeo Google", (r) => ({ 1: "Confirmado", 0: "No encontrado" }[get(r, "vg")] || "Sin chequear")],
  ["Fuentes", (r) => get(r, "fuentes")],
];

function toCSV(rows) {
  const cell = (v) => { if (v == null) return ""; const s = String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + [CSV_COLS.map((c) => c[0]).join(";"), ...rows.map((r) => CSV_COLS.map(([, f]) => cell(f(r))).join(";"))].join("\r\n");
}
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportView() {
  if (MODE !== "puntos" || !VIEW.length) return toast("Elegí una zona con comercios para exportar (acercá el mapa o elegí un departamento)");
  const [title] = zoneName(deptosInView());
  download(`pdv_${norm(title).replace(/[^a-z0-9]+/g, "_")}_${new Date().toISOString().slice(0, 10)}.csv`, toCSV(sortedView()));
  toast(`Descargados ${fmt(VIEW.length)} PDV`);
}

// ------------------------------------------------------------------ filtros (UI)
function buildFilters() {
  // zona
  const fp = $("#f-prov");
  fp.innerHTML = `<option value="">Todo el país</option>` + META.provincias.map((p) => `<option value="${esc(p.nombre)}">${esc(p.nombre)} (${compact(p.n)})</option>`).join("");
  fp.addEventListener("change", () => {
    closeFicha();
    S.prov = fp.value; S.depto = "";
    fillDeptos();
    const p = META.provincias.find((x) => x.nombre === S.prov);
    if (p) MAP.fitBounds(p.bbox, { padding: 30 }); else MAP.flyTo({ center: [-63.6, -38.4], zoom: 3.4 });
    scheduleRefresh();
  });
  $("#f-depto").addEventListener("change", (e) => {
    closeFicha();
    S.depto = e.target.value;
    if (S.depto !== "") MAP.fitBounds(META.deptos[+S.depto].bbox, { padding: 30, maxZoom: 15 });
    scheduleRefresh();
  });

  // rubros agrupados por macro
  const byMacro = new Map(META.macros.map((m) => [m.slug, []]));
  META.categorias.forEach((c, i) => { if (!byMacro.has(c.macro)) byMacro.set(c.macro, []); byMacro.get(c.macro).push(i); });
  $("#f-cats").innerHTML = [...byMacro.entries()].filter(([, cs]) => cs.length).map(([m, cs]) => {
    const mm = META.macros[META.macroIdx[m]] || { nombre: "Otros", color: "#888" };
    cs.sort((a, b) => META.categorias[a].nombre.localeCompare(META.categorias[b].nombre, "es"));
    return `<div class="macro" data-macro="${m}">
      <div class="macro-head">
        <label class="check"><input type="checkbox" data-m="${m}">${badge({ ...mm, slug: m }, "sm")}<span class="lbl">${esc(mm.nombre)}</span><span class="n" data-mn="${m}"></span></label>
        <button class="expand" type="button" aria-expanded="false" aria-label="Ver rubros de ${esc(mm.nombre)}">${ICON.chev}</button>
      </div>
      <div class="macro-cats" hidden>${cs.map((i) => `<label class="check" data-ci="${i}"><input type="checkbox" data-c="${i}"><span class="cn">${esc(META.categorias[i].nombre)}</span><span class="n" data-cn="${i}"></span></label>`).join("")}</div>
    </div>`;
  }).join("");
  $$("#f-cats .expand").forEach((b) => b.addEventListener("click", () => {
    const open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", open);
    b.closest(".macro").querySelector(".macro-cats").hidden = !open;
  }));
  $$("#f-cats input[data-c]").forEach((inp) => inp.addEventListener("change", () => {
    const i = +inp.dataset.c; inp.checked ? S.cats.add(i) : S.cats.delete(i);
    syncCatInputs(); scheduleRefresh();
  }));
  $$("#f-cats input[data-m]").forEach((inp) => inp.addEventListener("change", () => {
    META.categorias.forEach((c, i) => { if (c.macro === inp.dataset.m) inp.checked ? S.cats.add(i) : S.cats.delete(i); });
    syncCatInputs(); scheduleRefresh();
  }));
  buildCatSearch();
  buildZonaSearch();
  buildMarcas();
  $("#cats-all").addEventListener("click", () => { S.cats = new Set(META.categorias.map((_, i) => i)); syncCatInputs(); scheduleRefresh(); });
  $("#cats-none").addEventListener("click", () => { S.cats = new Set(); syncCatInputs(); scheduleRefresh(); });

  // contacto, calidad
  for (const [id, key] of [["f-tel", "tel"], ["f-wa", "wa"], ["f-dig", "dig"], ["f-multi", "multi"], ["f-abiertos", "abiertos"]]) {
    $("#" + id).addEventListener("change", (e) => { S[key] = e.target.checked; scheduleRefresh(); });
  }
  for (const [id, key, cast] of [["f-tipo", "tipo", String], ["f-pot", "pot", Number], ["f-vg", "vg", String]]) {
    $$(`#${id} button`).forEach((b) => b.addEventListener("click", () => {
      S[key] = cast(b.dataset.v);
      $$(`#${id} button`).forEach((x) => x.setAttribute("aria-pressed", x === b));
      scheduleRefresh();
    }));
  }
  const rating = $("#f-rating");
  rating.addEventListener("input", () => { S.rating = +rating.value; $("#f-rating-out").textContent = S.rating ? S.rating.toFixed(1).replace(".", ",") + "★" : "–"; scheduleRefresh(); });
  $("#f-reset").addEventListener("click", resetFilters);
  $("#f-reset-top").addEventListener("click", resetFilters);
  $("#btn-cerca").addEventListener("click", locateMe);
}

// buscador de rubros: filtra las casillas por nombre, grupo o sinónimo (como lo llama Google Maps)
function buildCatSearch() {
  const q = $("#f-cats-q"), box = $("#f-cats-match");
  const hay = META.categorias.map((c) => norm(`${c.nombre} ${c.alias || ""} ${c.slug.replace(/_/g, " ")}`));
  const mname = Object.fromEntries(META.macros.map((m) => [m.slug, norm(m.nombre)]));
  let matches = [];
  const hl = (txt, v) => {
    const i = norm(txt).indexOf(v);  // norm conserva el largo (minúsculas y sin acentos)
    return i < 0 ? esc(txt) : esc(txt.slice(0, i)) + `<mark class="hl">${esc(txt.slice(i, i + v.length))}</mark>` + esc(txt.slice(i + v.length));
  };
  const apply = () => {
    const v = norm(q.value.trim());
    const idxWhere = (f) => META.categorias.map((c, i) => (f(c, i) ? i : -1)).filter((i) => i >= 0);
    matches = !v ? [] : idxWhere((c, i) => hay[i].includes(v));
    if (v && !matches.length) matches = idxWhere((c) => (mname[c.macro] || "").includes(v));
    const set = new Set(matches);
    $$("#f-cats .macro").forEach((m) => {
      let any = false;
      $$(".macro-cats .check", m).forEach((l) => {
        const i = +l.dataset.ci, ok = !v || set.has(i);
        l.hidden = !ok; any = any || ok;
        $(".cn", l).innerHTML = v && ok ? hl(META.categorias[i].nombre, v) : esc(META.categorias[i].nombre);
      });
      const exp = $(".expand", m);
      m.hidden = !!v && !any;
      const open = v ? any : exp.dataset.user === "true";
      $(".macro-cats", m).hidden = !open; exp.setAttribute("aria-expanded", open);
    });
    box.hidden = !v;
    $("#f-cats-match-txt").textContent = !v ? "" : matches.length
      ? `${matches.length} ${matches.length === 1 ? "rubro coincide" : "rubros coinciden"}`
      : "Ningún rubro coincide. Probá con otra palabra.";
    $("#f-cats-only").hidden = !matches.length;
  };
  const only = () => {
    if (!matches.length) return;
    S.cats = new Set(matches); syncCatInputs(); scheduleRefresh();
    toast(`Mostrando solo: ${matches.map((i) => META.categorias[i].nombre).slice(0, 4).join(", ")}${matches.length > 4 ? "…" : ""}`);
  };
  q.addEventListener("input", apply);
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); only(); } else if (e.key === "Escape") { q.value = ""; apply(); } });
  $("#f-cats-only").addEventListener("click", only);
  // recordar qué grupos abrió el usuario a mano, para restaurarlos al borrar la búsqueda
  $$("#f-cats .expand").forEach((b) => b.addEventListener("click", () => { if (!q.value) b.dataset.user = b.getAttribute("aria-expanded"); }));
}

// marcas y cadenas: buscador + las más grandes de los rubros elegidos + chips de las elegidas
let marcasMax = 8;
function buildMarcas() {
  const q = $("#f-marca-q");
  q.addEventListener("input", () => { marcasMax = 8; renderMarcas(); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); const first = $("#f-marcas input[data-mk]"); if (first && !first.checked) first.click(); }
    else if (e.key === "Escape") { q.value = ""; renderMarcas(); }
  });
  $("#f-marcas-more").addEventListener("click", () => { marcasMax += 20; renderMarcas(); });
  renderMarcas();
}
function toggleMarca(nombre, on) {
  on ? S.marcas.add(nombre) : S.marcas.delete(nombre);
  syncMarcas(); scheduleRefresh();
}
function syncMarcas() {
  $("#f-marcas-sel").innerHTML = [...S.marcas].map((m) =>
    `<button class="chip-x" type="button" data-rm="${esc(m)}" aria-label="Quitar ${esc(m)}">${esc(m)}<span aria-hidden="true">×</span></button>`).join("");
  $$("#f-marcas-sel [data-rm]").forEach((b) => b.addEventListener("click", () => toggleMarca(b.dataset.rm, false)));
  const off = $("#rubros-off");
  if (off) off.hidden = !S.marcas.size;
  renderMarcas();
}
function renderMarcas() {
  const v = norm($("#f-marca-q").value.trim());
  const allCats = S.cats.size === META.categorias.length;
  let list = META.marcas.map((m, i) => i).filter((i) => !S.marcas.has(META.marcas[i][0]));
  list = v ? list.filter((i) => norm(META.marcas[i][0]).includes(v))
    : list.filter((i) => allCats || S.cats.has(META.marcas[i][2]));
  const shown = list.slice(0, marcasMax);
  $("#f-marcas").innerHTML = shown.length ? shown.map((i) => {
    const [nombre, n, ci] = META.marcas[i];
    return `<label class="check marca-row"><input type="checkbox" data-mk="${i}"><span class="nm">${esc(nombre)}</span><span class="sub">${esc(META.categorias[ci].nombre)}</span><span class="n">${compact(n)}</span></label>`;
  }).join("") : (v ? '<p class="hint">Ninguna cadena coincide. Las cadenas chicas (menos de 5 locales) se buscan con el buscador de arriba.</p>' : "");
  $$("#f-marcas input[data-mk]").forEach((inp) => inp.addEventListener("change", () => {
    toggleMarca(META.marcas[+inp.dataset.mk][0], inp.checked);
    $("#f-marca-q").value = "";
    renderMarcas();
  }));
  $("#f-marcas-more").hidden = list.length <= marcasMax;
}

// buscador de zona: provincias, partidos/departamentos y comunas
function buildZonaSearch() {
  const q = $("#f-zona-q"), ul = $("#f-zona-sg");
  let items = [], active = -1;
  const barriosDe = {};
  for (const [t, kind, did] of META.lugares || []) if (kind === "Barrio") (barriosDe[did] ||= []).push(t);
  const all = [
    ...META.provincias.map((p) => ({ t: p.nombre, sub: `${compact(p.n)} PDV`, kind: "Provincia", go: () => { S.prov = p.nombre; S.depto = ""; MAP.fitBounds(p.bbox, { padding: 30 }); } })),
    ...META.deptos.map((d) => ({ t: d.nombre, sub: `${barriosDe[d.id] ? barriosDe[d.id].join(", ") : d.provincia} · ${compact(d.n)} PDV`, kind: d.provincia.startsWith("Ciudad") ? "Comuna" : "Partido", go: () => { S.prov = d.provincia; S.depto = String(d.id); MAP.fitBounds(d.bbox, { padding: 30, maxZoom: 15 }); } })),
    // barrios y localidades: se elige su partido/comuna y el mapa va a la zona
    ...(META.lugares || []).map(([t, kind, did, bbox]) => {
      const d = META.deptos[did];
      return { t, sub: `${d.nombre}, ${d.provincia}`, kind, go: () => { S.prov = d.provincia; S.depto = String(did); MAP.fitBounds(bbox, { padding: 30, maxZoom: 16 }); } };
    }),
  ].map((x) => ({ ...x, n: norm(x.t) }));
  const RANK = { Provincia: 0, Comuna: 1, Partido: 1, Barrio: 2, Localidad: 3 };
  const close = () => { ul.hidden = true; q.parentElement.setAttribute("aria-expanded", "false"); active = -1; };
  const render = () => {
    const v = norm(q.value.trim());
    if (!v) return close();
    items = all.filter((x) => x.n.includes(v))
      .sort((a, b) => (a.n.startsWith(v) ? 0 : 1) - (b.n.startsWith(v) ? 0 : 1)
        || RANK[a.kind] - RANK[b.kind] || a.n.localeCompare(b.n))
      .slice(0, 12);
    ul.innerHTML = items.length
      ? items.map((x, i) => `<li role="option" aria-selected="${i === active}" data-i="${i}"><span>${esc(x.t)}<br><small style="color:var(--muted)">${esc(x.sub)}</small></span><span class="kind">${x.kind}</span></li>`).join("")
      : `<li aria-disabled="true"><span style="color:var(--muted)">Ninguna zona coincide</span></li>`;
    ul.hidden = false; q.parentElement.setAttribute("aria-expanded", "true");
    $$("li[data-i]", ul).forEach((li) => li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(+li.dataset.i); }));
  };
  const pick = (i) => { const it = items[i]; if (!it) return; close(); q.value = ""; q.blur(); closeFicha(); it.go(); syncUI(); scheduleRefresh(); };
  q.addEventListener("input", () => { active = -1; render(); });
  q.addEventListener("focus", render);
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { active = Math.min(active + 1, items.length - 1); render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
    else if (e.key === "Enter") { e.preventDefault(); pick(active >= 0 ? active : 0); }
    else if (e.key === "Escape") { q.value = ""; close(); }
  });
  q.addEventListener("blur", () => setTimeout(close, 150));
}

function fillDeptos() {
  const fd = $("#f-depto");
  const p = META.provincias.find((x) => x.nombre === S.prov);
  fd.disabled = !p;
  fd.innerHTML = `<option value="">Todos los departamentos</option>` + (p ? p.deptos.map((i) => META.deptos[i]).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .map((d) => `<option value="${d.id}">${esc(d.nombre)} (${compact(d.n)})</option>`).join("") : "");
  fd.value = S.depto;
}

function syncCatInputs() {
  $$("#f-cats input[data-c]").forEach((inp) => (inp.checked = S.cats.has(+inp.dataset.c)));
  $$("#f-cats input[data-m]").forEach((inp) => {
    const idx = META.categorias.map((c, i) => (c.macro === inp.dataset.m ? i : -1)).filter((i) => i >= 0);
    const on = idx.filter((i) => S.cats.has(i)).length;
    inp.checked = on === idx.length; inp.indeterminate = on > 0 && on < idx.length;
  });
  if (META.marcaIdx) renderMarcas();
}

function renderCatCounts(ds) {
  const counts = new Map();
  if (MODE === "puntos") {
    for (const d of ds) for (const r of loaded.get(d.id) || []) if (passBase(r)) counts.set(get(r, "cat"), (counts.get(get(r, "cat")) || 0) + 1);
  } else {
    for (const d of !S.prov && !S.depto ? META.deptos : ds) for (const [ci, v] of Object.entries(d.cats)) counts.set(+ci, (counts.get(+ci) || 0) + v);
  }
  $$("#f-cats [data-cn]").forEach((el) => (el.textContent = compact(counts.get(+el.dataset.cn) || 0)));
  $$("#f-cats [data-mn]").forEach((el) => {
    let n = 0; META.categorias.forEach((c, i) => { if (c.macro === el.dataset.mn) n += counts.get(i) || 0; });
    el.textContent = compact(n);
  });
}

/** Resumen de filtros activos: arriba de la columna, en los títulos de sección y en la pestaña del celular. */
function renderActive() {
  const sec = {
    zona: !!S.prov || S.depto !== "",
    rubros: !sameSet(S.cats, defaultCats()),
    marcas: S.marcas.size > 0,
    contacto: S.tel || S.wa || S.dig,
    tipo: S.tipo !== "todos",
    pot: !!S.pot || !!S.rating,
    calidad: S.multi || S.vg !== "" || !S.abiertos,
  };
  const n = Object.values(sec).filter(Boolean).length + (S.q ? 1 : 0);
  const el = $("#f-active");
  el.textContent = n ? `${n} ${n === 1 ? "filtro activo" : "filtros activos"}` : "Sin filtros";
  el.classList.toggle("on", !!n);
  $("#f-reset-top").hidden = !n;
  const tn = $("#tg-filtros-n");
  tn.textContent = n; tn.hidden = !n;
  tn.title = n ? `${n} ${n === 1 ? "filtro activo" : "filtros activos"}` : "";
  for (const [k, on] of Object.entries(sec)) { const d = $(`[data-dot="${k}"]`); if (d) d.hidden = !on; }
  $("#t-filtros").textContent = n ? `Filtros (${n})` : "Filtros";
  $$("#legend [data-lg]").forEach((b) => {
    const idx = META.categorias.map((c, i) => (c.macro === b.dataset.lg ? i : -1)).filter((i) => i >= 0);
    b.setAttribute("aria-pressed", idx.some((i) => S.cats.has(i)));
  });
}

function resetFilters() {
  Object.assign(S, { tel: false, wa: false, dig: false, tipo: "todos", pot: 0, rating: 0, multi: false, abiertos: true, q: "", prov: "", depto: "", vg: "" });
  S.cats = defaultCats(); S.marcas = new Set();
  syncUI(); scheduleRefresh();
}

function syncUI() {
  $("#f-tel").checked = S.tel; $("#f-wa").checked = S.wa; $("#f-dig").checked = S.dig;
  $("#f-multi").checked = S.multi; $("#f-abiertos").checked = S.abiertos;
  $$("#f-tipo button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.tipo));
  $$("#f-pot button").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.v === S.pot));
  $$("#f-vg button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === S.vg));
  $("#f-rating").value = S.rating; $("#f-rating-out").textContent = S.rating ? String(S.rating).replace(".", ",") + "★" : "–";
  $("#f-prov").value = S.prov; fillDeptos();
  $("#q").value = S.q; $("#sort").value = S.sort;
  syncCatInputs(); syncMarcas();
}

function locateMe() {
  if (!navigator.geolocation) return toast("Tu navegador no permite obtener la ubicación");
  toast("Buscando tu ubicación…");
  navigator.geolocation.getCurrentPosition((p) => {
    myPos = [p.coords.longitude, p.coords.latitude];
    S.prov = ""; S.depto = ""; syncUI();
    S.sort = "dist"; $("#sort").value = "dist";
    MAP.flyTo({ center: myPos, zoom: 15 });
  }, () => toast("No pudimos obtener tu ubicación. Revisá los permisos del navegador."), { enableHighAccuracy: true, timeout: 10000 });
}

// ------------------------------------------------------------------ búsqueda
function buildSearch() {
  const q = $("#q"), ul = $("#suggest");
  let items = [], active = -1;
  const places = [
    ...META.provincias.map((p) => ({ t: p.nombre, kind: "Provincia", go: () => { S.prov = p.nombre; S.depto = ""; syncUI(); MAP.fitBounds(p.bbox, { padding: 30 }); } })),
    ...META.deptos.map((d) => ({ t: d.nombre, sub: d.provincia, kind: "Departamento", go: () => { S.prov = d.provincia; S.depto = String(d.id); syncUI(); MAP.fitBounds(d.bbox, { padding: 30, maxZoom: 15 }); } })),
  ].map((x) => ({ ...x, n: norm(x.t) }));

  const close = () => { ul.hidden = true; q.parentElement.setAttribute("aria-expanded", "false"); active = -1; };
  const render = () => {
    const v = norm(q.value.trim());
    if (v.length < 2) return close();
    const pl = places.filter((p) => p.n.includes(v)).sort((a, b) => a.n.indexOf(v) - b.n.indexOf(v)).slice(0, 6);
    const pdvs = MODE === "puntos" ? VIEW.filter((r) => searchText(r).includes(v)).slice(0, 6).map((r) => ({
      t: get(r, "nombre"), sub: catOf(r).nombre + (get(r, "direccion") ? " · " + get(r, "direccion") : ""), kind: "Comercio", go: () => openFicha(r, true),
    })) : [];
    // un ID (PDV-0012345, pdv 12345 o 12345) se busca en todo lo que ya está cargado, no solo en pantalla
    const idm = v.match(/^(pdv[- ]?)?0*(\d{1,7})$/);
    const porId = [];
    if (idm && (idm[1] || idm[2].length >= 4)) {
      const n = +idm[2];
      for (const rows of loaded.values()) {
        const r = rows.find((x) => get(x, "id") === n);
        if (r) { porId.push({ t: get(r, "nombre"), sub: `${pid(n)} · ${catOf(r).nombre}`, kind: "ID", go: () => openFicha(r, true) }); break; }
      }
      if (!porId.length && idm[1]) porId.push({ t: `${pid(n)} no está en la zona cargada`, sub: "Acercá el mapa a la zona del comercio y buscalo de nuevo", kind: "ID", go: () => {} });
    }
    const mk = META.marcas.filter((m) => norm(m[0]).includes(v)).slice(0, 3).map((m) => ({
      t: m[0], sub: `${META.categorias[m[2]].nombre} · ${fmt(m[1])} locales en el país`, kind: "Marca",
      go: () => { S.marcas = new Set([m[0]]); syncMarcas(); },
    }));
    items = [...porId, ...mk, ...pdvs, ...pl, { t: `Filtrar la lista por "${q.value.trim()}"`, kind: "Texto", go: () => { S.q = q.value.trim(); scheduleRefresh(); } }];
    ul.innerHTML = items.map((x, i) => `<li role="option" id="sg-${i}" aria-selected="${i === active}" data-i="${i}"><span>${esc(x.t)}${x.sub ? `<br><small style="color:var(--muted)">${esc(x.sub)}</small>` : ""}</span><span class="kind">${x.kind}</span></li>`).join("");
    ul.hidden = false; q.parentElement.setAttribute("aria-expanded", "true");
    $$("li", ul).forEach((li) => li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(+li.dataset.i); }));
  };
  const pick = (i) => { const it = items[i]; if (!it) return; close(); if (it.kind !== "Texto") { q.value = ""; S.q = ""; } it.go(); scheduleRefresh(); };
  q.addEventListener("input", () => { active = -1; render(); if (!q.value) { S.q = ""; scheduleRefresh(); } });
  q.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { active = Math.min(active + 1, items.length - 1); render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
    // preventDefault: si no, el mismo Enter "toca" el botón Cerrar de la ficha que se acaba de abrir
    else if (e.key === "Enter") { e.preventDefault(); pick(active >= 0 ? active : items.length - 1); }
    else if (e.key === "Escape") close();
  });
  q.addEventListener("blur", () => setTimeout(close, 150));
}

// ------------------------------------------------------------------ URL compartible
function writeHash() {
  if (!MAP) return;
  const c = MAP.getCenter();
  const p = new URLSearchParams();
  p.set("v", `${c.lat.toFixed(5)},${c.lng.toFixed(5)},${MAP.getZoom().toFixed(2)}`);
  if (!sameSet(S.cats, defaultCats())) p.set("r", [...S.cats].map((i) => META.categorias[i].slug).join("."));
  if (S.marcas.size) p.set("marca", [...S.marcas].join("|"));
  for (const k of ["tel", "wa", "dig", "multi"]) if (S[k]) p.set(k, "1");
  if (!S.abiertos) p.set("cerrados", "1");
  if (S.tipo !== "todos") p.set("tipo", S.tipo);
  if (S.pot) p.set("pot", S.pot);
  if (S.rating) p.set("rating", S.rating);
  if (S.prov) p.set("prov", S.prov);
  if (S.depto !== "") p.set("depto", S.depto);
  if (S.q) p.set("q", S.q);
  if (S.vg !== "") p.set("google", S.vg === "1" ? "confirmados" : "no_encontrados");
  if (S.sort !== "pot") p.set("orden", S.sort);
  if (S.calor) p.set("calor", "1");
  history.replaceState(null, "", "#" + p.toString());
}

function readHash() {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.has("r")) { const want = new Set(p.get("r").split(".")); S.cats = new Set(META.categorias.map((c, i) => (want.has(c.slug) ? i : -1)).filter((i) => i >= 0)); }
  for (const k of ["tel", "wa", "dig", "multi"]) S[k] = p.get(k) === "1";
  S.abiertos = p.get("cerrados") !== "1";
  S.tipo = p.get("tipo") || "todos";
  S.pot = +(p.get("pot") || 0);
  S.rating = +(p.get("rating") || 0);
  S.prov = p.get("prov") || "";
  S.depto = p.get("depto") || "";
  S.q = p.get("q") || "";
  S.marcas = new Set((p.get("marca") || "").split("|").filter((m) => m in META.marcaIdx));
  S.vg = { confirmados: "1", no_encontrados: "0" }[p.get("google")] || "";
  S.sort = p.get("orden") || "pot";
  S.calor = p.get("calor") === "1";
  return p.get("v");
}
let HASH_VIEW = null;
function applyHashView() {
  if (!HASH_VIEW) return;
  const [lat, lon, z] = HASH_VIEW.split(",").map(Number);
  if (isFinite(lat) && isFinite(lon) && isFinite(z)) MAP.jumpTo({ center: [lon, lat], zoom: z });
}

// ------------------------------------------------------------------ panel / pestañas / celular
function setTab(name) {
  for (const t of ["lista", "filtros", "ruta"]) {
    $("#t-" + t).setAttribute("aria-selected", t === name);
    $("#p-" + t).hidden = t !== name;
  }
  const side = $("#side");
  if (isMobile() && side.dataset.state === "peek") side.dataset.state = "half";
}
const isMobile = () => matchMedia("(max-width: 899px)").matches;

function placeFilters() {
  const f = $("#filters");
  const target = isMobile() ? $("#p-filtros") : $("#filters-home");
  if (f.parentElement !== target) target.appendChild(f);
  if (!isMobile() && $("#t-filtros").getAttribute("aria-selected") === "true") setTab("lista");
}

function initPanel() {
  $("#t-lista").addEventListener("click", () => setTab("lista"));
  $("#t-filtros").addEventListener("click", () => setTab("filtros"));
  $("#t-ruta").addEventListener("click", () => setTab("ruta"));
  $("#grabber").addEventListener("click", () => {
    if (sheetDragged) return;
    const s = $("#side");
    s.dataset.state = { peek: "half", half: "full", full: "peek" }[s.dataset.state] || "half";
  });
  initSheetDrag();
  $("#sort").addEventListener("change", (e) => {
    S.sort = e.target.value;
    if (S.sort === "dist" && !myPos) { locateMe(); }
    shown = PAGE; renderList(); writeHash();
  });
  $("#more").addEventListener("click", () => { shown += PAGE; renderList(); });
  $("#btn-export").addEventListener("click", exportView);
  $("#r-gmaps").addEventListener("click", () => {
    const links = routeLinks();
    if (links.length > 1) toast(`La ruta se abrió en ${links.length} tramos (Google Maps admite 10 paradas por tramo)`);
    links.forEach((u) => window.open(u, "_blank", "noopener"));
  });
  $("#r-opt").addEventListener("click", optimizeRoute);
  $("#r-clear").addEventListener("click", () => { if (confirm("¿Vaciar la ruta de visitas?")) { ROUTE = []; saveRoute(); } });
  $("#r-csv").addEventListener("click", () => {
    const rows = ROUTE.map((x) => x.rec);
    download(`ruta_${new Date().toISOString().slice(0, 10)}.csv`, toCSV(rows));
  });
  $("#r-wa").addEventListener("click", () => {
    const txt = "Ruta de visitas\n\n" + ROUTE.map((x, i) => `${i + 1}. ${x.nombre} (${x.cat})\n${x.dir}${x.tel ? "\nTel: " + x.tel : ""}\nhttps://maps.google.com/?q=${x.lat},${x.lon}`).join("\n\n");
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener");
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#ficha").hidden) closeFicha(); });
  matchMedia("(max-width: 899px)").addEventListener("change", placeFilters);
  placeFilters();
  if (isMobile()) $("#side").dataset.state = "peek";
}

/** En el celular el panel se arrastra con el dedo y se acomoda en la altura más cercana. */
let sheetDragged = false;
function initSheetDrag() {
  const side = $("#side");
  let y0 = 0, h0 = 0, drag = false, last = 0, vel = 0, tPrev = 0;
  const H = () => ({ peek: 116, half: innerHeight * 0.46, full: innerHeight - side.getBoundingClientRect().top + side.getBoundingClientRect().height - 64 });
  const start = (e) => {
    if (!isMobile() || (e.target.closest(".tabs button") && e.pointerType === "mouse")) return;
    drag = true; sheetDragged = false; y0 = last = e.clientY; tPrev = performance.now(); vel = 0;
    h0 = side.getBoundingClientRect().height;
  };
  const move = (e) => {
    if (!drag) return;
    const dy = y0 - e.clientY;
    if (!sheetDragged && Math.abs(dy) < 6) return;
    if (!sheetDragged) { sheetDragged = true; side.classList.add("dragging"); }
    const now = performance.now();
    vel = (last - e.clientY) / Math.max(1, now - tPrev); last = e.clientY; tPrev = now;
    const full = innerHeight - 64;
    side.style.height = Math.max(80, Math.min(full, h0 + dy)) + "px";
  };
  const end = () => {
    if (!drag) return;
    drag = false;
    if (!sheetDragged) return;
    side.classList.remove("dragging");
    const h = side.getBoundingClientRect().height, hs = { peek: 116, half: innerHeight * 0.46, full: innerHeight - 64 };
    let to = Object.entries(hs).sort((a, b) => Math.abs(a[1] - h) - Math.abs(b[1] - h))[0][0];
    if (Math.abs(vel) > 0.6) to = vel > 0 ? (h < hs.half ? "half" : "full") : (h > hs.half ? "half" : "peek");  // gesto rápido
    side.style.height = "";
    side.dataset.state = to;
    setTimeout(() => (sheetDragged = false), 50);
  };
  for (const el of [$("#grabber"), $(".tabs")]) el.addEventListener("pointerdown", start);
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);
  // un arrastre no debe contar como toque en una pestaña
  $(".tabs").addEventListener("click", (e) => { if (sheetDragged) { e.stopPropagation(); e.preventDefault(); } }, true);
}

function renderLegend() {
  $("#legend").innerHTML = `<div class="legend-top"><b>Rubros en el mapa</b><span>Tocá para mostrar u ocultar</span><button type="button" class="legend-min" aria-label="Ocultar referencias" title="Ocultar referencias"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg></button></div>
    <div class="legend-grid">${META.macros.map((m) => `<button type="button" data-lg="${m.slug}" aria-pressed="true">${badge(m, "xs")}<span>${esc(m.nombre)}</span></button>`).join("")}</div>`;
  $$("#legend [data-lg]").forEach((b) => b.addEventListener("click", () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    META.categorias.forEach((c, i) => { if (c.macro === b.dataset.lg) on ? S.cats.add(i) : S.cats.delete(i); });
    S.marcas.clear(); syncMarcas(); syncCatInputs(); scheduleRefresh();
  }));
  $("#legend .legend-min").addEventListener("click", () => togglePanel("leyenda", false));
}

// ------------------------------------------------------------------ paneles plegables
// Filtros (F), lista (L) y referencias (R) se ocultan por separado; M deja solo el mapa.
// En la compu se recuerda la elección entre visitas.
const PANELS_KEY = "pdv.paneles";
const PANELS = { filtros: true, lista: true, leyenda: true };
let panelsBefore = null;

function initPanels() {
  if (!isMobile()) try { Object.assign(PANELS, JSON.parse(localStorage.getItem(PANELS_KEY)) || {}); } catch { /* sin storage */ }
  else PANELS.leyenda = false;
  $("#tg-filtros").addEventListener("click", () => togglePanel("filtros"));
  $("#tg-lista").addEventListener("click", () => togglePanel("lista"));
  $("#tg-mapa").addEventListener("click", toggleMapOnly);
  $("#legend-btn").addEventListener("click", () => togglePanel("leyenda"));
  $("#tg-calor").addEventListener("click", () => toggleHeat());
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const k = e.key.toLowerCase();
    if (k === "m") { e.preventDefault(); toggleMapOnly(); return; }
    if (k === "z") { e.preventDefault(); toggleHeat(); return; }
    const p = { f: "filtros", l: "lista", r: "leyenda" }[k];
    if (p && !(isMobile() && p !== "leyenda")) { e.preventDefault(); togglePanel(p); }
  });
  applyPanels(false);
}

function togglePanel(k, on = !PANELS[k]) {
  PANELS[k] = on;
  panelsBefore = null;
  applyPanels();
}

function toggleMapOnly() {
  const any = PANELS.filtros || PANELS.lista || PANELS.leyenda;
  if (any) { panelsBefore = { ...PANELS }; Object.assign(PANELS, { filtros: false, lista: false, leyenda: false }); }
  else { Object.assign(PANELS, panelsBefore || { filtros: true, lista: true, leyenda: true }); panelsBefore = null; }
  applyPanels();
}

function applyPanels(save = true) {
  const app = $(".app");
  const was = [app.classList.contains("no-filtros"), app.classList.contains("no-lista")];
  app.classList.toggle("no-filtros", !PANELS.filtros);
  app.classList.toggle("no-lista", !PANELS.lista);
  for (const [sel, k, nombre, key] of [["#tg-filtros", "filtros", "los filtros", "F"], ["#tg-lista", "lista", "la lista", "L"]]) {
    const b = $(sel);
    b.setAttribute("aria-expanded", PANELS[k]);
    b.title = `${PANELS[k] ? "Ocultar" : "Mostrar"} ${nombre} (${key})`;
    b.setAttribute("aria-label", b.title);
  }
  $("#legend").classList.toggle("collapsed", !PANELS.leyenda);
  const lb = $("#legend-btn");
  lb.classList.toggle("show", !PANELS.leyenda);
  lb.setAttribute("aria-expanded", PANELS.leyenda);
  lb.textContent = PANELS.leyenda ? "Ocultar referencias" : "Referencias";
  lb.title = `${lb.textContent} (R)`;
  const solo = !PANELS.filtros && !PANELS.lista && !PANELS.leyenda;
  const m = $("#tg-mapa");
  m.setAttribute("aria-pressed", solo);
  m.title = solo ? "Volver a mostrar los paneles (M)" : "Ver solo el mapa (M)";
  m.setAttribute("aria-label", m.title);
  if (save && !isMobile()) try { localStorage.setItem(PANELS_KEY, JSON.stringify(PANELS)); } catch { /* sin storage */ }
  // el mapa cambia de tamaño: al terminar la animación se recalcula lo que entra en pantalla
  if (was[0] !== !PANELS.filtros || was[1] !== !PANELS.lista) {
    clearTimeout(applyPanels.t);
    applyPanels.t = setTimeout(() => { if (MAP) { MAP.resize(); if (mapReady) scheduleRefresh(); } }, 380);
  }
}

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2600);
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("No se pudo copiar"); }
}

// ------------------------------------------------------------------ arranque
(async function main() {
  try {
    META = await (await fetch("data/meta.json")).json();
  } catch {
    document.body.innerHTML = '<p class="empty"><b>No se encontraron los datos</b>Generá el sitio con <code>pdv site</code> y abrilo desde un servidor (no como archivo local).</p>';
    return;
  }
  META.cols.forEach((c, i) => (C[c] = i));
  META.macroIdx = Object.fromEntries(META.macros.map((m, i) => [m.slug, i]));
  META.marcas = META.marcas || [];
  META.marcaIdx = Object.fromEntries(META.marcas.map((m, i) => [m[0], i]));
  S.cats = defaultCats();
  HASH_VIEW = readHash();
  if (META.generado) $("#updated").textContent = `Datos al ${META.generado.split("-").reverse().join("/")}`;
  buildFilters();
  syncUI();
  buildSearch();
  initPanel();
  renderLegend();
  initPanels();
  renderHeat();
  initMap();
  setTimeout(hideBoot, 2500);  // si el mapa base tarda, la interfaz no espera: sigue la barra de carga
})();
