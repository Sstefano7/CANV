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

/**
 * Fusión de ubicaciones para unificar registros duplicados por acentos o formatos
 */
export function mergeLocations(rawLocations: Record<string, number> = {}): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [key, count] of Object.entries(rawLocations)) {
    if (!key || typeof count !== 'number' || count <= 0) continue;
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
 * Registrar una vista de página
 */
let isRecording = false;
let lastRecordedPath = '';
let lastRecordedTime = 0;

export async function recordPageView(pathname: string): Promise<SiteAnalyticsData> {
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
        const locName = formatLocationName(geo);
        const countryName = geo.country || 'Argentina';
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

/**
 * Traduce coordenadas de GPS (latitud y longitud) al nombre real del pueblo/ciudad y provincia
 */
export async function reverseGeocodeCoords(lat: number, lon: number): Promise<VisitorGeoInfo | null> {
  // 1. Intentar BigDataCloud (sin API key, rápido y específico en español)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=es`,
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

  // 2. Fallback Nominatim (OpenStreetMap)
  try {
    const controller2 = new AbortController();
    const timer2 = setTimeout(() => controller2.abort(), 3500);
    const res2 = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`,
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
 * Solicita geolocalización GPS al usuario para registrar su ciudad/pueblo real con máxima precisión.
 * Si ya se había registrado una IP errónea (ej. Benavídez por 4G), la descuenta y suma la localidad correcta.
 */
export async function requestGpsLocationUpgrade(): Promise<{
  success: boolean;
  location?: string;
  error?: string;
}> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return { success: false, error: 'Tu dispositivo o navegador no soporta geolocalización.' };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const geoInfo = await reverseGeocodeCoords(latitude, longitude);
          if (!geoInfo) {
            resolve({ success: false, error: 'No se pudo determinar el nombre de la localidad.' });
            return;
          }

          const newLoc = formatLocationName(geoInfo);
          const oldLoc = localStorage.getItem(VISITOR_CANONICAL_LOC_KEY);

          localStorage.setItem(VISITOR_GEO_KEY, JSON.stringify(geoInfo));
          localStorage.setItem(VISITOR_CANONICAL_LOC_KEY, newLoc);
          localStorage.setItem(GEO_RECORDED_KEY, 'true');
          localStorage.setItem(GPS_GRANTED_KEY, 'true');

          // Actualizar en la base de datos Neon (reemplazando la ubicación previa por la del GPS)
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
            console.warn('Analytics: error actualizando ubicación GPS en DB', dbErr);
          }

          resolve({ success: true, location: newLoc });
        } catch (err: any) {
          resolve({ success: false, error: err?.message || 'Error procesando coordenadas GPS.' });
        }
      },
      (err) => {
        let msg = 'No se pudo obtener la ubicación.';
        if (err.code === 1) {
          msg = 'Permiso denegado por el usuario.';
        } else if (err.code === 2) {
          msg = 'La señal de ubicación no está disponible.';
        } else if (err.code === 3) {
          msg = 'El tiempo de espera para el GPS se agotó.';
        }
        resolve({ success: false, error: msg });
      },
      { timeout: 9000, enableHighAccuracy: true, maximumAge: 30000 }
    );
  });
}

