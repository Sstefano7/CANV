import { db } from './db';

export interface SiteAnalyticsData {
  totalVisits: number;
  uniqueVisitors: number;
  todayVisits: number;
  lastUpdated: string;
  pageViews: Record<string, number>;
  dailyHistory: Record<string, number>; // YYYY-MM-DD -> count
}

const SETTINGS_KEY = 'site_visits_analytics_v3';
const LOCAL_STORAGE_KEY = 'canv_site_analytics_v3';
const VISITOR_ID_KEY = 'canv_visitor_uuid_v3';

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

const DEFAULT_ANALYTICS: SiteAnalyticsData = {
  totalVisits: 0,
  uniqueVisitors: 0,
  todayVisits: 0,
  lastUpdated: new Date().toISOString(),
  pageViews: {},
  dailyHistory: {},
};

function getLocalCache(): SiteAnalyticsData {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.totalVisits === 'number') {
        const today = getTodayStr();
        parsed.todayVisits = parsed.dailyHistory?.[today] || 0;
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
  };
  setLocalCache(fresh);
  try {
    localStorage.removeItem(VISITOR_ID_KEY);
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
