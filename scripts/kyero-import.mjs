// SelloCasa – importador de feeds XML Kyero v3
// Lee los enlaces de feeds.json, convierte cada inmueble al formato de SelloCasa
// y escribe data/listings.json. Los inmuebles que desaparecen del feed
// (vendidos o retirados por la agencia) desaparecen también de SelloCasa.
//
// Uso:  node scripts/kyero-import.mjs [feeds.json] [salida.json]

import { readFile, writeFile } from "node:fs/promises";
import { XMLParser } from "fast-xml-parser";

const FEEDS_FILE = process.argv[2] || "feeds.json";
const OUT_FILE = process.argv[3] || "data/listings.json";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  trimValues: true,
  isArray: (name) => ["property", "image", "feature"].includes(name),
});

const txt = (v) => {
  if (v == null) return "";
  if (typeof v === "object") return String(v["#text"] ?? "").trim();
  return String(v).trim();
};
const num = (v) => {
  const n = parseFloat(txt(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const bool = (v) => ["1", "true", "yes", "si", "sí"].includes(txt(v).toLowerCase());

// Texto en el idioma preferido (es primero), Kyero usa <desc><es>..</es><en>..</en></desc>
function lang(obj) {
  if (!obj || typeof obj !== "object") return { es: txt(obj) };
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (!k.startsWith("@_")) out[k] = txt(v);
  return out;
}

// Palabras clave → filtros de SelloCasa (en español e inglés, como suelen venir)
const FEATURE_RULES = {
  garaje: /garaj|garage|parking|aparcamiento|plaza de garaje/i,
  terraza: /terraz|terrace|balc/i,
  ascensor: /ascensor|lift|elevator/i,
  amueblado: /amueblad|furnished/i,
  jardin: /jard[ií]n|garden|patio/i,
  piscina: /piscina|pool/i,
  mascotas: /mascota|pets? allowed/i,
  aire: /aire acondicionado|air ?con/i,
  trastero: /trastero|storage/i,
};

function mapType(t) {
  const s = t.toLowerCase();
  if (/piso|apartment|flat|apartamento|penthouse|[aá]tico|duplex|d[uú]plex|studio|estudio/.test(s)) return "piso";
  if (/casa|chalet|villa|house|adosad|town ?house|bungalow|cortijo|finca|country/.test(s)) return "casa";
  if (/local|commercial|oficina|office|nave/.test(s)) return "local";
  if (/garaj|garage|parking/.test(s)) return "garaje";
  if (/terreno|solar|plot|land/.test(s)) return "terreno";
  return "otro";
}

function convert(p, agency) {
  const desc = lang(p.desc);
  const featureList = (p.features?.feature || []).map(txt).filter(Boolean);
  const haystack = [...featureList, desc.es || "", desc.en || ""].join(" | ");

  const flags = {};
  for (const [key, re] of Object.entries(FEATURE_RULES)) flags[key] = re.test(haystack);
  if (bool(p.pool)) flags.piscina = true;

  const priceFreq = txt(p.price_freq).toLowerCase() || "sale";
  const images = (p.images?.image || [])
    .map((img) => ({ id: Number(img["@_id"]) || 0, url: txt(img.url) }))
    .filter((i) => /^https?:\/\//.test(i.url))
    .sort((a, b) => a.id - b.id)
    .map((i) => i.url);

  return {
    id: `${agency.id}-${txt(p.id)}`,
    agencia: { id: agency.id, nombre: agency.nombre, email: agency.email || "", telefono: agency.telefono || "" },
    ref: txt(p.ref),
    operacion: priceFreq === "sale" ? "venta" : "alquiler",
    precio: num(p.price),
    moneda: txt(p.currency) || "EUR",
    periodo: priceFreq === "sale" ? null : priceFreq === "week" ? "semana" : "mes",
    tipo: mapType(txt(p.type)),
    tipoOriginal: txt(p.type),
    obraNueva: bool(p.new_build),
    ciudad: txt(p.town),
    provincia: txt(p.province),
    zona: txt(p.location_detail),
    habitaciones: num(p.beds),
    banos: num(p.baths),
    m2: num(p.surface_area?.built),
    m2Parcela: num(p.surface_area?.plot),
    certificadoEnergia: txt(p.energy_rating?.consumption) || null,
    lat: num(p.location?.latitude),
    lng: num(p.location?.longitude),
    ...flags,
    caracteristicas: featureList,
    descripcion: desc,
    fotos: images,
    urlAgencia: lang(p.url).es || Object.values(lang(p.url))[0] || "",
    actualizado: txt(p.date) || null,
  };
}

async function fetchFeed(agency) {
  const res = await fetch(agency.feedUrl, { headers: { "User-Agent": "SelloCasa-feed/1.0 (+https://sellocasa.es)" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const doc = parser.parse(xml);
  const root = doc.root || doc;
  const props = root.property || [];
  return props.map((p) => convert(p, agency)).filter((l) => l.precio && l.fotos.length);
}

async function main() {
  const feeds = JSON.parse(await readFile(FEEDS_FILE, "utf8")).filter((f) => f.activo !== false);

  let previous = { listings: [] };
  try { previous = JSON.parse(await readFile(OUT_FILE, "utf8")); } catch {}

  const all = [];
  const report = [];
  for (const agency of feeds) {
    try {
      const items = await fetchFeed(agency);
      all.push(...items);
      report.push({ agencia: agency.nombre, inmuebles: items.length, ok: true });
    } catch (err) {
      // Si un feed falla, se mantienen sus anuncios anteriores para no vaciar la agencia
      const kept = previous.listings.filter((l) => l.agencia.id === agency.id);
      all.push(...kept);
      report.push({ agencia: agency.nombre, inmuebles: kept.length, ok: false, error: String(err.message || err) });
    }
  }

  const out = { generado: new Date().toISOString(), total: all.length, informe: report, listings: all };
  await writeFile(OUT_FILE, JSON.stringify(out));
  console.table(report);
  console.log(`Total: ${all.length} inmuebles → ${OUT_FILE}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
