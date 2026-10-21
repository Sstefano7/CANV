import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { db } from '../../lib/db';
import { sanitizeArticleHtml } from '../../lib/sanitizeArticleHtml';
import { Calendar, ArrowLeft, Newspaper } from '../../icons';
import ShareArticleButton from '../../components/news/ShareArticleButton';
import { formatDate } from '../../utils/dateUtils';
import type { NewsArticle } from '../../types';

import { mockNews } from '../../data/mockData';

export default function NewsDetailPage() {
  const { slug } = useParams();
  const [article, setArticle] = useState<NewsArticle | null>(
    () => mockNews.find((n) => n.slug === slug) || null,
  );
  const [related] = useState<NewsArticle[]>(() =>
    mockNews.filter((n) => n.slug !== slug).slice(0, 3),
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchArticle = async () => {
      try {
        const { data } = await db
          .from('noticias')
          .select('*, autor:profiles(full_name)')
          .eq('slug', slug)
          .eq('is_published', true)
          .maybeSingle();

        if (!active) return;
        if (data) {
          setArticle(data as NewsArticle);
        } else {
          // Fallback to mock data by slug or id
          const fallback = mockNews.find((n) => n.slug === slug || n.id === slug);
          if (fallback) setArticle(fallback);
        }
      } catch {
        const fallback = mockNews.find((n) => n.slug === slug || n.id === slug);
        if (fallback) setArticle(fallback);
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchArticle();
    return () => {
      active = false;
    };
  }, [slug]);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="page">
        <div className="section container">
          <div className="empty-state">
            <div className="empty-state-icon" style={{ display: 'flex', justifyContent: 'center' }}>
              <Newspaper size={36} />
            </div>
            <p className="empty-state-title">Noticia no encontrada</p>
            <Link
              to="/noticias"
              className="btn btn-primary"
              style={{ marginTop: 'var(--space-4)' }}
            >
              Volver a Noticias
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const articleUrl = `${window.location.origin}/noticias/${article.slug || article.id}`;

  return (
    <div>
      {/* Encabezado */}
      <div
        className="page-header-banner"
        style={{
          background: 'linear-gradient(135deg, var(--color-primary-deeper), var(--color-primary))',
        }}
      >
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <Link
            to="/noticias"
            className="breadcrumb"
            style={{
              color: 'rgba(255,255,255,0.7)',
              marginBottom: 'var(--space-4)',
            }}
          >
            <ArrowLeft size={14} /> Volver a Noticias
          </Link>
          <span className="badge badge-primary" style={{ marginBottom: 'var(--space-3)' }}>
            {article.category}
          </span>
          <h1
            className="page-header-title"
            style={{
              textTransform: 'none',
              fontSize: 'clamp(1.5rem,3.5vw,2.25rem)',
              lineHeight: 1.2,
              maxWidth: '800px',
            }}
          >
            {article.title}
          </h1>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-4)',
              marginTop: 'var(--space-4)',
            }}
          >
            <span
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-2)',
                fontSize: 'var(--text-sm)',
                color: 'rgba(255,255,255,0.7)',
              }}
            >
              <Calendar size={14} /> {formatDate(article.published_at || '')}
            </span>
            <ShareArticleButton title={article.title} url={articleUrl} />
          </div>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container container-md">
          {/* Imagen destacada (contenida, no a pantalla completa) */}
          {article.image_url && (
            <figure style={{ margin: 0, marginBottom: 'var(--space-8)' }}>
              <img
                src={article.image_url}
                alt={article.title}
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                  borderRadius: 'var(--radius-2xl)',
                  boxShadow: 'var(--shadow-lg)',
                }}
              />
            </figure>
          )}

          {/* Article Content */}
          <div
            style={{
              background: 'var(--color-surface)',
              borderRadius: 'var(--radius-2xl)',
              padding: 'var(--space-10)',
              border: '1px solid var(--color-border)',
              marginBottom: 'var(--space-10)',
            }}
          >
            <div
              style={{
                fontFamily: 'var(--font-body)',
                fontSize: 'var(--text-lg)',
                lineHeight: 1.8,
                color: 'var(--color-text-primary)',
              }}
              dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(article.content) }}
            />
          </div>

          {/* Related News */}
          {related.length > 0 && (
            <div>
              <h3
                style={{
                  fontFamily: 'var(--font-heading)',
                  fontWeight: 700,
                  marginBottom: 'var(--space-6)',
                  fontSize: 'var(--text-xl)',
                }}
              >
                También te puede interesar
              </h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3,1fr)',
                  gap: 'var(--space-5)',
                }}
              >
                {related.map((r) => (
                  <Link
                    key={r.id}
                    to={`/noticias/${r.slug}`}
                    style={{
                      textDecoration: 'none',
                      borderRadius: 'var(--radius-xl)',
                      overflow: 'hidden',
                      border: '1px solid var(--color-border)',
                      transition: 'all var(--transition-base)',
                      display: 'block',
                    }}
                    className="card"
                  >
                    <img src={r.image_url} alt={r.title} className="card-image" />
                    <div className="card-body-sm">
                      <span
                        className="badge badge-outline"
                        style={{ marginBottom: 'var(--space-2)' }}
                      >
                        {r.category}
                      </span>
                      <p
                        style={{
                          fontFamily: 'var(--font-heading)',
                          fontWeight: 700,
                          fontSize: 'var(--text-sm)',
                          lineHeight: 1.35,
                          color: 'var(--color-text-primary)',
                        }}
                      >
                        {r.title}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
