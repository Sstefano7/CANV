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

export function formatLocationName(geo: VisitorGeoInfo): string {
  const city = geo.city && geo.city !== 'Desconocida' ? geo.city.trim() : '';
  const region = geo.region && geo.region !== 'Desconocida' ? geo.region.trim() : '';

  if (city && region) {
    if (city.toLowerCase() === region.toLowerCase()) {
      return city;
    }
    return `${city}, ${region}`;
  }
  return city || region || geo.country || 'Desconocida';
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
        parsed.locations = parsed.locations || {};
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
      val.locations = val.locations || {};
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
    const newLocations = { ...(current.locations || {}) };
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
