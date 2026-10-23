import { describe, expect, it } from 'vitest';
import { injectNewsMeta, type SharedArticle } from '../server/news-share';

const shell = `<!doctype html><html><head>
  <meta name="description" content="Sitio oficial" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Sitio oficial" />
  <meta property="og:description" content="Sitio oficial" />
  <meta property="og:image" content="/escudo.png" />
  <meta name="twitter:title" content="Sitio oficial" />
  <meta name="twitter:description" content="Sitio oficial" />
  <meta name="twitter:image" content="/escudo.png" />
  <title>Sitio oficial</title>
</head><body><div id="root"></div></body></html>`;

const article: SharedArticle = {
  title: 'Victoria rojinegra <histórica>',
  slug: 'victoria-rojinegra',
  excerpt: 'El equipo consiguió un triunfo importante.',
  content: '<p>Contenido de respaldo.</p>',
  image_url: '/images/noticias/victoria.jpg',
};

describe('injectNewsMeta', () => {
  it('reemplaza los metadatos genéricos por los de la noticia y su imagen absoluta', () => {
    const html = injectNewsMeta(shell, article, article.slug);

    expect(html).toContain('<meta property="og:type" content="article" />');
    expect(html).toContain('content="Victoria rojinegra &lt;histórica&gt;"');
    expect(html).toContain('content="https://clubnuevavizcaya.com.ar/images/noticias/victoria.jpg"');
    expect(html).toContain('content="https://clubnuevavizcaya.com.ar/noticias/victoria-rojinegra"');
  });

  it('mantiene los metadatos institucionales cuando la noticia no existe', () => {
    const html = injectNewsMeta(shell, null, 'inexistente');

    expect(html).toContain('Club Atlético Nueva Vizcaya — Sitio Oficial');
    expect(html).toContain('content="https://clubnuevavizcaya.com.ar/escudo.png"');
  });
});
