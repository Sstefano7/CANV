import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { sql, type ApiRequest, type ApiResponse } from '../server/api-shared.js';

const SITE_ORIGIN = 'https://clubnuevavizcaya.com.ar';
const DEFAULT_TITLE = 'Club Atlético Nueva Vizcaya — Sitio Oficial';
const DEFAULT_DESCRIPTION =
  'Toda la información del C.A.N.V.: noticias, fixture, plantel, socios y más.';

export type SharedArticle = {
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  image_url: string | null;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;',
    };
    return entities[character];
  });
}

function toAbsoluteUrl(value: string): string {
  try {
    const url = new URL(value, SITE_ORIGIN);
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : `${SITE_ORIGIN}/escudo.png`;
  } catch {
    return `${SITE_ORIGIN}/escudo.png`;
  }
}

function articleDescription(article: SharedArticle): string {
  const source = article.excerpt || article.content;
  const text = source.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.slice(0, 200) || DEFAULT_DESCRIPTION;
}

async function readAppShell(): Promise<string> {
  const candidates = [path.join(process.cwd(), 'dist', 'index.html'), path.join(process.cwd(), 'index.html')];

  for (const filePath of candidates) {
    try {
      return await readFile(filePath, 'utf8');
    } catch {
      // Intentar el siguiente candidato: desarrollo usa index.html y Vercel usa dist/index.html.
    }
  }

  throw new Error('No se encontró el HTML de la aplicación.');
}

export function injectNewsMeta(html: string, article: SharedArticle | null, slug: string): string {
  const title = article ? article.title : DEFAULT_TITLE;
  const description = article ? articleDescription(article) : DEFAULT_DESCRIPTION;
  const url = `${SITE_ORIGIN}/noticias/${encodeURIComponent(article?.slug || slug)}`;
  const image = toAbsoluteUrl(article?.image_url || '/escudo.png');
  const type = article ? 'article' : 'website';

  const replacements: Array<[RegExp, string]> = [
    [/<title>[^<]*<\/title>/i, `<title>${escapeHtml(title)}</title>`],
    [
      /<meta name="description" content="[^"]*"\s*\/>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`,
    ],
    [/<meta property="og:type" content="[^"]*"\s*\/>/i, `<meta property="og:type" content="${type}" />`],
    [
      /<meta property="og:title" content="[^"]*"\s*\/>/i,
      `<meta property="og:title" content="${escapeHtml(title)}" />`,
    ],
    [
      /<meta property="og:description" content="[^"]*"\s*\/>/i,
      `<meta property="og:description" content="${escapeHtml(description)}" />`,
    ],
    [/<meta property="og:image" content="[^"]*"\s*\/>/i, `<meta property="og:image" content="${image}" />`],
    [
      /<meta name="twitter:title" content="[^"]*"\s*\/>/i,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    ],
    [
      /<meta name="twitter:description" content="[^"]*"\s*\/>/i,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    ],
    [/<meta name="twitter:image" content="[^"]*"\s*\/>/i, `<meta name="twitter:image" content="${image}" />`],
  ];

  const withUpdatedTags = replacements.reduce(
    (result, [pattern, replacement]) => result.replace(pattern, replacement),
    html,
  );

  return withUpdatedTags.replace(
    '</head>',
    `    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="Club Atlético Nueva Vizcaya" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta name="twitter:url" content="${url}" />
  </head>`,
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Método no permitido.' });
  }

  const rawSlug = req.query?.slug;
  const slug = Array.isArray(rawSlug) ? rawSlug[0] : rawSlug;
  const safeSlug = typeof slug === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : '';

  let article: SharedArticle | null = null;
  if (safeSlug) {
    try {
      const database = sql();
      const rows = await database`
        SELECT title, slug, excerpt, content, image_url
        FROM noticias
        WHERE slug = ${safeSlug} AND is_published = true
        LIMIT 1
      `;
      article = (rows[0] as SharedArticle | undefined) ?? null;
    } catch (error) {
      console.error('[news-share] No se pudieron cargar los metadatos de la noticia.', error);
    }
  }

  try {
    const html = injectNewsMeta(await readAppShell(), article, safeSlug || 'noticias');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=86400');
    return res.status(200).end(req.method === 'HEAD' ? '' : html);
  } catch (error) {
    console.error('[news-share] No se pudo renderizar el HTML compartible.', error);
    return res.status(500).json({ error: 'No se pudo preparar el enlace compartible.' });
  }
}
