import { db } from './db';

export interface VisitorGeoInfo {
  city: string;
  region: string;
  country: string;
  countryCode?: string;
}

export interface SiteAnalyticsData {
  totalVisits: number;
  uniqueVisitors: number;
  todayVisits: number;
  lastUpdated: string;
  pageViews: Record<string, number>;
  dailyHistory: Record<string, number>; // YYYY-MM-DD -> count
  locations: Record<string, number>; // "Ciudad, Provincia" -> count
  countries: Record<string, number>; // "País" -> count
}

const SETTINGS_KEY = 'site_visits_analytics_v3';
const LOCAL_STORAGE_KEY = 'canv_site_analytics_v3';
const VISITOR_ID_KEY = 'canv_visitor_uuid_v3';
const VISITOR_GEO_KEY = 'canv_visitor_geo_v3';
const GEO_RECORDED_KEY = 'canv_geo_recorded_v3';
export const VISITOR_CANONICAL_LOC_KEY = 'canv_visitor_canonical_loc_v3';
export const GPS_GRANTED_KEY = 'canv_gps_granted_v1';
export const PROMPT_DISMISSED_KEY = 'canv_location_prompt_dismissed_v1';

function getTodayStr(): string {
  return new Date().toISOString().split('T')[0];
}

function getVisitorId(): { id: string; isNew: boolean } {
  try {
    let id = localStorage.getItem(VISITOR_ID_KEY);
    if (!id) {
      id = 'v_' + Math.random().toString(36).substring(2, 9) + '_' + Date.now().toString(36);
      localStorage.setItem(VISITOR_ID_KEY, id);
      return { id, isNew: true };
    }
    return { id, isNew: false };
  } catch {
    return { id: 'fallback_' + Date.now(), isNew: false };
  }
}

// Mapa de códigos de provincias argentinas (ISO 3166-2:AR)
const ARGENTINA_PROVINCES: Record<string, string> = {
  B: 'Buenos Aires',
  C: 'CABA',
  E: 'Entre Ríos',
  X: 'Córdoba',
  S: 'Santa Fe',
  M: 'Mendoza',
  T: 'Tucumán',
  W: 'Corrientes',
  N: 'Misiones',
  H: 'Chaco',
  P: 'Formosa',
  A: 'Salta',
  Y: 'Jujuy',
  K: 'Catamarca',
  F: 'La Rioja',
  J: 'San Juan',
  D: 'San Luis',
  L: 'La Pampa',
  Q: 'Neuquén',
  R: 'Río Negro',
  U: 'Chubut',
  Z: 'Santa Cruz',
  V: 'Tierra del Fuego',
  G: 'Santiago del Estero',
};

/**
 * Obtener la geolocalización aproximada (por IP) de forma transparente y sin pedir permisos invasivos
 */
export async function fetchVisitorGeo(): Promise<VisitorGeoInfo | null> {
  try {
    const cached = localStorage.getItem(VISITOR_GEO_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed.city === 'string') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  // 1. Intentar endpoint nativo de Vercel (/api/geo) con base de datos MaxMind en el edge
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    const res = await fetch('/api/geo', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && (data.city || data.region || data.country)) {
        const info: VisitorGeoInfo = {
          city: data.city || 'Desconocida',
          region: data.region || '',
          country: data.country || 'Argentina',
          countryCode: data.countryCode || 'AR',
        };
        try {
          localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(info));
        } catch {
          // ignore
        }
        return info;
      }
    }
  } catch {
    // Fallback silencioso (útil para desarrollo local sin Vercel Functions corriendo)
  }

  // 2. Fallback: ipwho.is (rápido, sin auth, datos precisos de Ciudad y Provincia)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false && (data.city || data.country)) {
        let regionName = data.region ? String(data.region).replace(/\s+Province$/i, '').trim() : '';
        const regionCode = data.region_code ? String(data.region_code).toUpperCase() : '';
        if (data.country_code === 'AR' && regionCode && ARGENTINA_PROVINCES[regionCode]) {
          regionName = ARGENTINA_PROVINCES[regionCode];
        }

        const info: VisitorGeoInfo = {
          city: data.city || 'Desconocida',
          region: regionName,
          country: data.country || 'Argentina',
          countryCode: data.country_code || 'AR',
        };
        try {
          localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(info));
        } catch {
          // ignore
        }
        return info;
      }
    }
  } catch {
    // Fallback silencioso
  }

  // 3. Fallback secundario: freeipapi.com
  try {
    const controller2 = new AbortController();
    const timer2 = setTimeout(() => controller2.abort(), 2500);
    const res2 = await fetch('https://freeipapi.com/api/json', { signal: controller2.signal });
    clearTimeout(timer2);
    if (res2.ok) {
      const data2 = await res2.json();
      if (data2 && (data2.cityName || data2.countryName)) {
        const info: VisitorGeoInfo = {
          city: data2.cityName || 'Desconocida',
          region: data2.regionName || '',
          country: data2.countryName || 'Argentina',
          countryCode: data2.countryCode || 'AR',
        };
        try {
          localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(info));
        } catch {
          // ignore
        }
        return info;
      }
    }
  } catch {
    // ignore
  }

  return null;
}

// Mapeo exhaustivo para normalización de provincias argentinas
const PROVINCES_MAP: Record<string, string> = {
  'buenos aires': 'Buenos Aires',
  'caba': 'CABA',
  'ciudad autonoma de buenos aires': 'CABA',
  'ciudad de buenos aires': 'CABA',
  'distrito federal': 'CABA',
  'entre rios': 'Entre Ríos',
  'cordoba': 'Córdoba',
  'santa fe': 'Santa Fe',
  'mendoza': 'Mendoza',
  'tucuman': 'Tucumán',
  'corrientes': 'Corrientes',
  'misiones': 'Misiones',
  'chaco': 'Chaco',
  'formosa': 'Formosa',
  'salta': 'Salta',
  'jujuy': 'Jujuy',
  'catamarca': 'Catamarca',
  'la rioja': 'La Rioja',
  'san juan': 'San Juan',
  'san luis': 'San Luis',
  'la pampa': 'La Pampa',
  'neuquen': 'Neuquén',
  'rio negro': 'Río Negro',
  'chubut': 'Chubut',
  'santa cruz': 'Santa Cruz',
  'tierra del fuego': 'Tierra del Fuego',
  'santiago del estero': 'Santiago del Estero',
};

// Mapeo exhaustivo para normalización de ciudades argentinas con sus acentos correctos
const CITIES_MAP: Record<string, string> = {
  'parana': 'Paraná',
  'zarate': 'Zárate',
  'campana': 'Campana',
  'rosario': 'Rosario',
  'gualeguaychu': 'Gualeguaychú',
  'gualeguay': 'Gualeguay',
  'concordia': 'Concordia',
  'colon': 'Colón',
  'federal': 'Federal',
  'nueva vizcaya': 'Nueva Vizcaya',
  'chajari': 'Chajarí',
  'villaguay': 'Villaguay',
  'victoria': 'Victoria',
  'la paz': 'La Paz',
  'nogoya': 'Nogoyá',
  'diamante': 'Diamante',
  'san salvador': 'San Salvador',
  'benavidez': 'Benavídez',
  'general pacheco': 'General Pacheco',
  'pacheco': 'General Pacheco',
  'tigre': 'Tigre',
  'san nicolas': 'San Nicolás',
  'pergamino': 'Pergamino',
  'mar del plata': 'Mar del Plata',
  'bahia blanca': 'Bahía Blanca',
  'la plata': 'La Plata',
  'avellaneda': 'Avellaneda',
  'quilmes': 'Quilmes',
  'lanus': 'Lanús',
  'san martin': 'San Martín',
  'vicente lopez': 'Vicente López',
  'san isidro': 'San Isidro',
};

function removeDiacritics(str: string): string {
  return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Convierte cualquier texto de ubicación (con o sin tildes, con sufijos como 'Province')
 * en su forma canónica limpia y oficial.
 * Ej: 'Parana, Entre Rios' -> 'Paraná, Entre Ríos'
 */
export function canonicalizeLocation(rawKey: string): string {
  if (!rawKey) return 'Desconocida';
  const clean = rawKey
    .trim()
    .replace(/\s+Province$/i, '')
    .replace(/\s+Department$/i, '');

  if (clean.includes(',')) {
    const parts = clean.split(',').map((p) => p.trim());
    const cityRaw = parts[0];
    const regionRaw = parts.slice(1).join(', ').trim();

    const cityNormKey = removeDiacritics(cityRaw).toLowerCase();
    const regionNormKey = removeDiacritics(regionRaw).toLowerCase();

    const canonicalCity = CITIES_MAP[cityNormKey] || cityRaw;
    const canonicalRegion = PROVINCES_MAP[regionNormKey] || regionRaw;

    if (canonicalCity.toLowerCase() === canonicalRegion.toLowerCase()) {
      return canonicalCity;
    }
    if (canonicalCity.toLowerCase() === 'buenos aires' && canonicalRegion === 'CABA') {
      return 'CABA';
    }
    return `${canonicalCity}, ${canonicalRegion}`;
  }

  const normKey = removeDiacritics(clean).toLowerCase();
  return CITIES_MAP[normKey] || PROVINCES_MAP[normKey] || clean;
}

const IGNORED_BOT_LOCATIONS_REGEX =
  /,\s*(ca|ia|bc|ny|fl|tx|wa|or|il|ga|oh|va|nc|pa|az|mi|co|md|mn|mo|wi|tn|in|ma|sc|al|la|ky|ok|ct|ut|nv)\b|san jose|council bluffs|burnaby|mountain view|ashburn|santa clara/i;

/**
 * Fusión de ubicaciones para unificar registros duplicados por acentos o formatos,
 * y descartar localidades provenientes de datacenters/bots fuera del país.
 */
export function mergeLocations(rawLocations: Record<string, number> = {}): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [key, count] of Object.entries(rawLocations)) {
    if (!key || typeof count !== 'number' || count <= 0) continue;
    if (IGNORED_BOT_LOCATIONS_REGEX.test(key)) continue;
    const canonical = canonicalizeLocation(key);
    merged[canonical] = (merged[canonical] || 0) + count;
  }
  return merged;
}

export function formatLocationName(geo: VisitorGeoInfo): string {
  const city = geo.city && geo.city !== 'Desconocida' ? geo.city.trim() : '';
  const region = geo.region && geo.region !== 'Desconocida' ? geo.region.trim() : '';

  let raw = '';
  if (city && region) {
    raw = `${city}, ${region}`;
  } else {
    raw = city || region || geo.country || 'Desconocida';
  }
  return canonicalizeLocation(raw);
}

const DEFAULT_ANALYTICS: SiteAnalyticsData = {
  totalVisits: 0,
  uniqueVisitors: 0,
  todayVisits: 0,
  lastUpdated: new Date().toISOString(),
  pageViews: {},
  dailyHistory: {},
  locations: {},
  countries: {},
};

function getLocalCache(): SiteAnalyticsData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.totalVisits === 'number') {
        const today = getTodayStr();
        parsed.todayVisits = parsed.dailyHistory?.[today] || 0;
        parsed.locations = mergeLocations(parsed.locations || {});
        parsed.countries = parsed.countries || {};
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_ANALYTICS;
}

function setLocalCache(data: SiteAnalyticsData) {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

/**
 * Obtener estadísticas actuales de visitas
 */
export async function getSiteAnalytics(): Promise<SiteAnalyticsData> {
  try {
    const { data, error } = await db
      .from('system_settings')
      .select('value')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (!error && data?.value && typeof data.value === 'object') {
      const val = data.value as unknown as SiteAnalyticsData;
      const today = getTodayStr();
      val.todayVisits = val.dailyHistory?.[today] || 0;
      val.locations = mergeLocations(val.locations || {});
      val.countries = val.countries || {};
      setLocalCache(val);
      return val;
    }
  } catch (err) {
    console.warn('Analytics: error reading from db, using cache', err);
  }
  return getLocalCache();
}

/**
 * Detectar si el visitante es un bot, rastreador o navegador automatizado (Googlebot, Lighthouse, etc.)
 */
function isBotVisitor(): boolean {
  if (typeof navigator === 'undefined') return true;
  if (navigator.webdriver) return true;
  const ua = (navigator.userAgent || '').toLowerCase();
  return /googlebot|bingbot|yandex|baiduspider|slurp|duckduckbot|facebookexternalhit|whatsapp|telegrambot|twitterbot|pinterest|linkedinbot|crawler|spider|bot|headlesschrome|lighthouse|inspect|bytespider/i.test(
    ua
  );
}

/**
 * Registrar una vista de página
 */
let isRecording = false;
let lastRecordedPath = '';
let lastRecordedTime = 0;

export async function recordPageView(pathname: string): Promise<SiteAnalyticsData> {
  // Ignorar bots y rastreadores para no falsear las estadísticas
  if (isBotVisitor()) {
    return getLocalCache();
  }

  // Ignorar absolutamente cualquier navegación dentro del panel de administración
  if (!pathname || pathname.startsWith('/admin')) {
    return getLocalCache();
  }

  const now = Date.now();
  // Evitar duplicaciones rápidas (ej. re-renders en < 1.5s de la misma ruta)
  if (lastRecordedPath === pathname && now - lastRecordedTime < 1500) {
    return getLocalCache();
  }
  lastRecordedPath = pathname;
  lastRecordedTime = now;

  if (isRecording) {
    return getLocalCache();
  }
  isRecording = true;

  try {
    const current = await getSiteAnalytics();
    const today = getTodayStr();
    const { isNew } = getVisitorId();

    const normalizedPath = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

    // Registrar ubicación geográfica para nuevos visitantes o si aún no se registró en este navegador
    const isGeoAlreadyRecorded = localStorage.getItem(GEO_RECORDED_KEY) === 'true';
    const newLocations = mergeLocations(current.locations || {});
    const newCountries = { ...(current.countries || {}) };

    if (!isGeoAlreadyRecorded) {
      const geo = await fetchVisitorGeo();
      if (geo) {
        const countryCode = (geo.countryCode || '').toUpperCase();
        const countryName = geo.country || 'Argentina';

        // Solo contabilizar en las estadísticas si proviene de Argentina
        if (countryCode === 'AR' || countryName.toLowerCase() === 'argentina') {
          const locName = formatLocationName(geo);
          newLocations[locName] = (newLocations[locName] || 0) + 1;
          newCountries[countryName] = (newCountries[countryName] || 0) + 1;
          try {
            localStorage.setItem(GEO_RECORDED_KEY, 'true');
            localStorage.setItem(VISITOR_CANONICAL_LOC_KEY, locName);
          } catch {
            // ignore
          }
        }
      }
    }

    // Solo incrementar visitas si es una nueva página o sesión
    const updated: SiteAnalyticsData = {
      ...current,
      totalVisits: (current.totalVisits || 0) + 1,
      uniqueVisitors: (current.uniqueVisitors || 0) + (isNew ? 1 : 0),
      todayVisits: (current.dailyHistory?.[today] || 0) + 1,
      lastUpdated: new Date().toISOString(),
      pageViews: {
        ...(current.pageViews || {}),
        [normalizedPath]: ((current.pageViews || {})[normalizedPath] || 0) + 1,
      },
      dailyHistory: {
        ...(current.dailyHistory || {}),
        [today]: ((current.dailyHistory || {})[today] || 0) + 1,
      },
      locations: newLocations,
      countries: newCountries,
    };

    setLocalCache(updated);

    // Persistir en Neon en background
    const nowIso = new Date().toISOString();
    const { data: existing } = await db
      .from('system_settings')
      .select('key')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (existing) {
      await db
        .from('system_settings')
        .update({ value: updated, updated_at: nowIso })
        .eq('key', SETTINGS_KEY);
    } else {
      await db
        .from('system_settings')
        .insert({ key: SETTINGS_KEY, value: updated, updated_at: nowIso });
    }

    return updated;
  } catch (err) {
    console.warn('Analytics: could not record visit', err);
    return getLocalCache();
  } finally {
    isRecording = false;
  }
}

/**
 * Reiniciar métricas a cero absoluto
 */
export async function resetSiteAnalytics(): Promise<SiteAnalyticsData> {
  const fresh: SiteAnalyticsData = {
    totalVisits: 0,
    uniqueVisitors: 0,
    todayVisits: 0,
    lastUpdated: new Date().toISOString(),
    pageViews: {},
    dailyHistory: {},
    locations: {},
    countries: {},
  };
  setLocalCache(fresh);
  try {
    localStorage.removeItem(VISITOR_ID_KEY);
    localStorage.removeItem(GEO_RECORDED_KEY);
    localStorage.removeItem(VISITOR_GEO_KEY);
    localStorage.removeItem(VISITOR_CANONICAL_LOC_KEY);
    localStorage.removeItem(GPS_GRANTED_KEY);
    localStorage.removeItem(PROMPT_DISMISSED_KEY);
    localStorage.removeItem('canv_visitor_uuid');
    localStorage.removeItem('canv_site_analytics_v2');
    localStorage.removeItem('canv_site_analytics');
  } catch {
    // ignore
  }
  try {
    const nowIso = new Date().toISOString();
    const { data: existing } = await db
      .from('system_settings')
      .select('key')
      .eq('key', SETTINGS_KEY)
      .maybeSingle();

    if (existing) {
      await db
        .from('system_settings')
        .update({ value: fresh, updated_at: nowIso })
        .eq('key', SETTINGS_KEY);
    } else {
      await db
        .from('system_settings')
        .insert({ key: SETTINGS_KEY, value: fresh, updated_at: nowIso });
    }
  } catch (err) {
    console.warn('Analytics: could not reset db', err);
  }
  return fresh;
}

// Puntos de referencia conocidos en Entre Ríos para resolución instantánea y sin latencia
const ENTRE_RIOS_TOWNS: Array<{
  city: string;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}> = [
  { city: 'Nueva Vizcaya', minLat: -31.18, maxLat: -30.96, minLon: -58.74, maxLon: -58.54 },
  { city: 'Federal', minLat: -31.06, maxLat: -30.84, minLon: -58.90, maxLon: -58.68 },
  { city: 'Conscripto Bernardi', minLat: -31.32, maxLat: -31.08, minLon: -59.18, maxLon: -58.92 },
  { city: 'Sauce de Luna', minLat: -31.62, maxLat: -31.38, minLon: -59.32, maxLon: -59.08 },
  { city: 'Concordia', minLat: -31.50, maxLat: -31.28, minLon: -58.14, maxLon: -57.90 },
  { city: 'Paraná', minLat: -31.84, maxLat: -31.64, minLon: -60.62, maxLon: -60.42 },
  { city: 'Chajarí', minLat: -30.85, maxLat: -30.65, minLon: -58.08, maxLon: -57.88 },
  { city: 'Villaguay', minLat: -31.96, maxLat: -31.76, minLon: -59.15, maxLon: -58.92 },
  { city: 'San José de Feliciano', minLat: -30.48, maxLat: -30.28, minLon: -58.85, maxLon: -58.65 },
  { city: 'Bovril', minLat: -31.44, maxLat: -31.24, minLon: -59.54, maxLon: -59.32 },
  { city: 'La Paz', minLat: -30.84, maxLat: -30.64, minLon: -59.74, maxLon: -59.54 },
];

/**
 * Traduce coordenadas aproximadas al nombre real del pueblo/ciudad y provincia.
 * SEGURIDAD Y PRIVACIDAD:
 * Las coordenadas se anonimizan y truncan a 2 decimales (~1.1 km de área)
 * antes de cualquier consulta externa. Nunca se procesan coordenadas exactas.
 */
export async function reverseGeocodeCoords(rawLat: number, rawLon: number): Promise<VisitorGeoInfo | null> {
  // Anonimización estricta por truncado: área de ~1.1 km²
  const safeLat = Math.round(rawLat * 100) / 100;
  const safeLon = Math.round(rawLon * 100) / 100;

  // 1. Detección instantánea local para Entre Ríos (sin llamadas externas ni posibilidad de timeout)
  for (const t of ENTRE_RIOS_TOWNS) {
    if (safeLat >= t.minLat && safeLat <= t.maxLat && safeLon >= t.minLon && safeLon <= t.maxLon) {
      return {
        city: t.city,
        region: 'Entre Ríos',
        country: 'Argentina',
        countryCode: 'AR',
      };
    }
  }

  // 2. Consulta segura a BigDataCloud (solo recibe coordenadas difuminadas a 1km)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${safeLat}&longitude=${safeLon}&localityLanguage=es`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      const rawCity = data.locality || data.city || '';
      const rawRegion = data.principalSubdivision || '';
      const country = data.countryName || 'Argentina';
      if (rawCity || rawRegion) {
        return {
          city: rawCity.replace(/^Departamento\s+/i, '').replace(/^Distrito\s+/i, '').trim() || 'Desconocida',
          region: rawRegion.replace(/^Provincia de\s+/i, '').trim(),
          country,
          countryCode: data.countryCode || 'AR',
        };
      }
    }
  } catch {
    // fallback
  }

  // 3. Fallback Nominatim (OpenStreetMap, coordenadas difuminadas)
  try {
    const controller2 = new AbortController();
    const timer2 = setTimeout(() => controller2.abort(), 6000);
    const res2 = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${safeLat}&lon=${safeLon}&format=json`,
      { headers: { 'Accept-Language': 'es' }, signal: controller2.signal }
    );
    clearTimeout(timer2);
    if (res2.ok) {
      const data2 = await res2.json();
      const addr = data2.address || {};
      const rawTown =
        addr.town ||
        addr.village ||
        addr.city ||
        addr.municipality ||
        addr.county ||
        addr.state_district ||
        '';
      const cleanCity = rawTown
        .replace(/^Junta de Gobierno de\s+/i, '')
        .replace(/^Distrito\s+/i, '')
        .replace(/^Departamento\s+/i, '')
        .trim();
      const region = (addr.state || '').replace(/^Provincia de\s+/i, '').trim();
      return {
        city: cleanCity || 'Desconocida',
        region: region || '',
        country: addr.country || 'Argentina',
        countryCode: (addr.country_code || 'AR').toUpperCase(),
      };
    }
  } catch {
    // fallback
  }

  return null;
}

/**
 * Consulta de respaldo por IP/red cuando el sensor GPS del navegador no está disponible,
 * está en una PC de escritorio sin Wi-Fi/GPS, o el tiempo de espera del satélite se agotó.
 * Es instantáneo, no requiere permisos invasivos y detecta la ciudad/provincia con precisión.
 */
async function getFallbackIpGeo(): Promise<VisitorGeoInfo | null> {
  // 1. ipwho.is (provee latitud, longitud, ciudad y provincia)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch('https://ipwho.is/', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false) {
        if (data.latitude && data.longitude) {
          const refined = await reverseGeocodeCoords(data.latitude, data.longitude);
          if (refined) return refined;
        }
        let regionName = data.region ? String(data.region).replace(/\s+Province$/i, '').trim() : '';
        const regionCode = data.region_code ? String(data.region_code).toUpperCase() : '';
        if (data.country_code === 'AR' && regionCode && ARGENTINA_PROVINCES[regionCode]) {
          regionName = ARGENTINA_PROVINCES[regionCode];
        }
        return {
          city: data.city || 'Desconocida',
          region: regionName,
          country: data.country || 'Argentina',
          countryCode: data.country_code || 'AR',
        };
      }
    }
  } catch {
    // fallback
  }

  // 2. /api/geo (endpoint de Vercel/Cloudflare)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('/api/geo', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && data.success && (data.city || data.region)) {
        if (data.latitude && data.longitude) {
          const refined = await reverseGeocodeCoords(data.latitude, data.longitude);
          if (refined) return refined;
        }
        return {
          city: data.city || 'Desconocida',
          region: data.region || '',
          country: data.country || 'Argentina',
          countryCode: data.countryCode || 'AR',
        };
      }
    }
  } catch {
    // fallback
  }

  // 3. freeipapi.com
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch('https://freeipapi.com/api/json', { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      if (data && (data.cityName || data.countryName)) {
        if (data.latitude && data.longitude) {
          const refined = await reverseGeocodeCoords(data.latitude, data.longitude);
          if (refined) return refined;
        }
        return {
          city: data.cityName || 'Desconocida',
          region: data.regionName || '',
          country: data.countryName || 'Argentina',
          countryCode: data.countryCode || 'AR',
        };
      }
    }
  } catch {
    // fallback
  }

  return null;
}

/**
 * Obtiene la posición del dispositivo de manera tolerante a fallos.
 * SEGURIDAD Y PRIVACIDAD:
 * 1. Usa watchPosition + getCurrentPosition para capturar inmediatamente la posición de red o caché.
 * 2. Si falla en el navegador (ej: PC de escritorio sin GPS), no traba la aplicación y permite el fallback IP.
 * 3. En cuanto se obtiene la posición, se redondea a 2 decimales (área de ~1.1 km).
 */
async function getSafeCoarsePosition(): Promise<{ lat: number; lon: number }> {
  const queryBrowser = (enableHighAccuracy: boolean, timeout: number) => {
    return new Promise<GeolocationPosition>((resolve, reject) => {
      let isDone = false;
      let watchId: number | null = null;

      const timer = setTimeout(() => {
        if (!isDone) {
          isDone = true;
          if (watchId !== null) {
            try {
              navigator.geolocation.clearWatch(watchId);
            } catch {
              // ignore
            }
          }
          reject({ code: 3, message: 'Timeout' });
        }
      }, timeout);

      const onSuccess = (pos: GeolocationPosition) => {
        if (!isDone) {
          isDone = true;
          clearTimeout(timer);
          if (watchId !== null) {
            try {
              navigator.geolocation.clearWatch(watchId);
            } catch {
              // ignore
            }
          }
          resolve(pos);
        }
      };

      const onError = (err: GeolocationPositionError) => {
        if (!isDone && err.code === 1) {
          // Permiso denegado activamente por el usuario
          isDone = true;
          clearTimeout(timer);
          if (watchId !== null) {
            try {
              navigator.geolocation.clearWatch(watchId);
            } catch {
              // ignore
            }
          }
          reject(err);
        }
      };

      // 1. watchPosition responde inmediatamente con la caché o red en Chrome/Android
      try {
        watchId = navigator.geolocation.watchPosition(onSuccess, onError, {
          enableHighAccuracy,
          timeout,
          maximumAge: 600000,
        });
      } catch {
        // ignore
      }

      // 2. getCurrentPosition en paralelo por compatibilidad
      try {
        navigator.geolocation.getCurrentPosition(onSuccess, onError, {
          enableHighAccuracy,
          timeout,
          maximumAge: 600000,
        });
      } catch {
        // ignore
      }
    });
  };

  let pos: GeolocationPosition;
  try {
    // Fase 1: Rápida por red/Wi-Fi (máx 6s)
    pos = await queryBrowser(false, 6000);
  } catch (err: any) {
    if (err?.code === 1) throw err;
    // Fase 2: GPS asistido (máx 6s)
    try {
      pos = await queryBrowser(true, 6000);
    } catch (err2: any) {
      throw err2;
    }
  }

  // Difuminado estricto a 2 decimales (~1.1 km de radio)
  const safeLat = Math.round(pos.coords.latitude * 100) / 100;
  const safeLon = Math.round(pos.coords.longitude * 100) / 100;

  return { lat: safeLat, lon: safeLon };
}

/**
 * Solicita geolocalización al usuario de forma segura y anónima para registrar su ciudad/pueblo real.
 * Cuenta con fallback automático por red IP en caso de timeout de satélite o dispositivo sin GPS.
 */
export async function requestGpsLocationUpgrade(): Promise<{
  success: boolean;
  location?: string;
  error?: string;
}> {
  let geoInfo: VisitorGeoInfo | null = null;

  // 1. Intentar por GPS / Sensor del navegador
  if (typeof window !== 'undefined' && navigator.geolocation) {
    try {
      const { lat, lon } = await getSafeCoarsePosition();
      geoInfo = await reverseGeocodeCoords(lat, lon);
    } catch (sensorErr: any) {
      if (sensorErr?.code === 1) {
        console.info('Permiso GPS no concedido, utilizando fallback de red IP...');
      } else {
        console.info('GPS no disponible o tiempo agotado, utilizando fallback de red IP...');
      }
    }
  }

  // 2. Fallback automático transparente por IP / Red (evita errores de tiempo agotado)
  if (!geoInfo) {
    try {
      geoInfo = await getFallbackIpGeo();
    } catch {
      // fallback failed
    }
  }

  if (!geoInfo) {
    return {
      success: false,
      error: 'No se pudo determinar tu localidad en este momento.',
    };
  }

  const newLoc = formatLocationName(geoInfo);
  const oldLoc = localStorage.getItem(VISITOR_CANONICAL_LOC_KEY);

  // Guardar localidad de forma segura
  localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(geoInfo));
  localStorage.setItem(VISITOR_CANONICAL_LOC_KEY, newLoc);
  localStorage.setItem(GEO_RECORDED_KEY, 'true');
  localStorage.setItem(GPS_GRANTED_KEY, 'true');

  // Actualizar en Neon DB (restando la ubicación errónea previa y sumando la real)
  try {
    const current = await getSiteAnalytics();
    const updatedLocations = { ...(current.locations || {}) };

    if (oldLoc && oldLoc !== newLoc && updatedLocations[oldLoc]) {
      updatedLocations[oldLoc] -= 1;
      if (updatedLocations[oldLoc] <= 0) {
        delete updatedLocations[oldLoc];
      }
    }

    updatedLocations[newLoc] = (updatedLocations[newLoc] || 0) + 1;
    const finalMerged = mergeLocations(updatedLocations);

    const updated: SiteAnalyticsData = {
      ...current,
      locations: finalMerged,
      lastUpdated: new Date().toISOString(),
    };

    setLocalCache(updated);

    await db
      .from('system_settings')
      .update({ value: updated, updated_at: new Date().toISOString() })
      .eq('key', SETTINGS_KEY);
  } catch (dbErr) {
    console.warn('Analytics: error actualizando ubicación en DB', dbErr);
  }

  return { success: true, location: newLoc };
}

/**
 * Permite registrar la localidad de forma 100% manual, privada y segura,
 * sin necesidad de activar GPS ni conceder permisos al navegador.
 */
export async function registerManualLocation(
  cityName: string,
  regionName: string = 'Entre Ríos'
): Promise<{ success: boolean; location: string }> {
  const cleanCity = cityName.trim();
  const cleanRegion = regionName.trim();
  const newLoc = `${cleanCity}, ${cleanRegion}`;
  const oldLoc = localStorage.getItem(VISITOR_CANONICAL_LOC_KEY);

  const geoInfo: VisitorGeoInfo = {
    city: cleanCity,
    region: cleanRegion,
    country: 'Argentina',
    countryCode: 'AR',
  };

  localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(geoInfo));
  localStorage.setItem(VISITOR_CANONICAL_LOC_KEY, newLoc);
  localStorage.setItem(GEO_RECORDED_KEY, 'true');
  localStorage.setItem(GPS_GRANTED_KEY, 'true');

  try {
    const current = await getSiteAnalytics();
    const updatedLocations = { ...(current.locations || {}) };

    if (oldLoc && oldLoc !== newLoc && updatedLocations[oldLoc]) {
      updatedLocations[oldLoc] -= 1;
      if (updatedLocations[oldLoc] <= 0) {
        delete updatedLocations[oldLoc];
      }
    }

    updatedLocations[newLoc] = (updatedLocations[newLoc] || 0) + 1;
    const finalMerged = mergeLocations(updatedLocations);

    const updated: SiteAnalyticsData = {
      ...current,
      locations: finalMerged,
      lastUpdated: new Date().toISOString(),
    };

    setLocalCache(updated);

    await db
      .from('system_settings')
      .update({ value: updated, updated_at: new Date().toISOString() })
      .eq('key', SETTINGS_KEY);
  } catch (err) {
    console.warn('Analytics: error registrando ubicación manual en DB', err);
  }

  return { success: true, location: newLoc };
}

