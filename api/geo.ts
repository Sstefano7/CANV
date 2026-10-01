/* eslint-disable @typescript-eslint/no-explicit-any -- serverless handler uses generic req/res */

// Mapa de códigos de provincias argentinas (ISO 3166-2:AR) a nombres legibles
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

const COUNTRY_NAMES: Record<string, string> = {
  AR: 'Argentina',
  UY: 'Uruguay',
  BR: 'Brasil',
  CL: 'Chile',
  PY: 'Paraguay',
  ES: 'España',
  US: 'Estados Unidos',
  IT: 'Italia',
};

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    // Encabezados nativos de geolocalización inyectados por Vercel Edge / MaxMind
    const rawCity = req.headers['x-vercel-ip-city'];
    const rawRegion = req.headers['x-vercel-ip-country-region'];
    const rawCountry = req.headers['x-vercel-ip-country'];
    const clientIp =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.headers['x-real-ip'] ||
      req.socket?.remoteAddress;

    let city = rawCity ? decodeURIComponent(String(rawCity)).trim() : '';
    const countryCode = rawCountry ? String(rawCountry).toUpperCase().trim() : 'AR';
    const regionCode = rawRegion ? String(rawRegion).toUpperCase().trim() : '';

    let region = '';
    if (countryCode === 'AR' && regionCode && ARGENTINA_PROVINCES[regionCode]) {
      region = ARGENTINA_PROVINCES[regionCode];
    } else if (regionCode) {
      region = regionCode;
    }

    const country = COUNTRY_NAMES[countryCode] || countryCode;

    // Si Vercel no proveyó encabezados (ej: pruebas en localhost), indicar que use fallback
    if (!city && !region && !rawCountry) {
      return res.status(200).json({
        success: false,
        isLocal: true,
        message: 'No Vercel geolocation headers available',
      });
    }

    const rawLat = req.headers['x-vercel-ip-latitude'];
    const rawLon = req.headers['x-vercel-ip-longitude'];
    const latitude = rawLat ? parseFloat(String(rawLat)) : undefined;
    const longitude = rawLon ? parseFloat(String(rawLon)) : undefined;

    return res.status(200).json({
      success: true,
      city: city || 'Desconocida',
      region: region || '',
      regionCode,
      country,
      countryCode,
      latitude,
      longitude,
      ip: clientIp || '',
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      error: error?.message || 'Error processing geolocation',
    });
  }
}
