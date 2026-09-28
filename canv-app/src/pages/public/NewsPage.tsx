import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { Search, ArrowRight, Calendar, Newspaper } from '../../icons';
import { formatRelativeDate } from '../../utils/dateUtils';
import type { NewsArticle } from '../../types';
import { mockNews } from '../../data/mockData';
import './NewsPage.css';

export default function NewsPage() {
  const [news, setNews] = useState<NewsArticle[]>(mockNews);
  const [categories, setCategories] = useState<string[]>(['Todas', 'Fútbol', 'Institucional']);
  const [activeCategory, setActiveCategory] = useState('Todas');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchNews = async () => {
      try {
        const { data } = await supabase
          .from('noticias')
          .select('*, autor:profiles(full_name)')
          .eq('is_published', true)
          .order('published_at', { ascending: false });

        if (data && data.length > 0) {
          setNews(data as NewsArticle[]);
          const cats = [
            'Todas',
            ...Array.from(new Set((data as NewsArticle[]).map((n) => n.category).filter(Boolean))),
          ];
          setCategories(cats);
        } else {
          setNews(mockNews);
          setCategories(['Todas', 'Fútbol', 'Institucional']);
        }
      } catch {
        setNews(mockNews);
        setCategories(['Todas', 'Fútbol', 'Institucional']);
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  const filtered = news.filter((item) => {
    const matchCat = activeCategory === 'Todas' || item.category === activeCategory;
    const matchSearch =
      !search ||
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      (item.excerpt ?? item.content)?.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div>
      <div className="page-header">
        <div className="container">
          <div className="badge badge-primary">Prensa y Comunicación</div>
          <h1>Noticias del C.A.N.V.</h1>
          <p>Toda la actualidad deportiva e institucional de la entidad rojinegra.</p>
        </div>
      </div>

      <div className="section">
        <div className="container">
          {/* Controls */}
          <div className="news-controls">
            <div className="tabs">
              {categories.map((c) => (
                <button
                  key={c}
                  className={`tab ${activeCategory === c ? 'active' : ''}`}
                  onClick={() => setActiveCategory(c)}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="news-search-box">
              <Search size={16} color="var(--color-text-muted)" />
              <input
                type="text"
                placeholder="Buscar noticias..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="news-search-input"
              />
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-16)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : filtered.length > 0 ? (
            <div className="news-grid">
              {filtered.map((item) => (
                <Link to={`/noticias/${item.slug || item.id}`} key={item.id} className="news-card">
                  <div className="news-card-image-wrap">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.title}
                        className="news-card-image"
                        loading="lazy"
                      />
                    ) : (
                      <div className="news-card-placeholder">
                        <img
                          src="/escudo.png"
                          alt="CANV"
                          style={{ width: 60, height: 60, opacity: 0.6 }}
                        />
                      </div>
                    )}
                    {item.category && <span className="news-card-badge">{item.category}</span>}
                  </div>
                  <div className="news-card-body">
                    <div className="news-card-meta">
                      <span className="news-card-date">
                        <Calendar size={13} />
                        {formatRelativeDate(item.published_at || item.created_at)}
                      </span>
                      {item.author?.full_name && (
                        <span className="news-card-author">{item.author.full_name}</span>
                      )}
                    </div>
                    <h3 className="news-card-title">{item.title}</h3>
                    {(item.excerpt || item.content) && (
                      <p className="news-card-summary">
                        {item.excerpt || item.content.slice(0, 120) + '...'}
                      </p>
                    )}
                    <span className="news-card-link">
                      Leer noticia completa <ArrowRight size={14} />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div
                className="empty-state-icon"
                style={{ display: 'flex', justifyContent: 'center' }}
              >
                <Newspaper size={36} />
              </div>
              <p className="empty-state-title">No se encontraron noticias</p>
              <p className="empty-state-text">Intentá con otra categoría o término de búsqueda.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
