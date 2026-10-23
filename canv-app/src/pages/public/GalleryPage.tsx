import { useState, useEffect } from 'react';
import { X, Calendar } from '../../icons';
import { db } from '../../lib/db';
import type { GalleryImage } from '../../types';
import { mockGallery } from '../../data/mockData';
import './GalleryPage.css';

const PREDEFINED_TABS = [
  { id: 'Todos', label: 'Todas las fotos' },
  { id: 'Primera División', label: 'Primera División' },
  { id: 'Reserva Sub-25', label: 'Reserva Sub-25' },
  { id: 'Fútbol Femenino', label: 'Fútbol Femenino' },
  { id: 'Pre-Veteranos', label: 'Pre-Veteranos' },
  { id: 'Fotos Históricas', label: '📜 Fotos Históricas' },
  { id: 'Institucional', label: 'Institucional' },
];

export default function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>(mockGallery);
  const [selected, setSelected] = useState<GalleryImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('Todos');

  useEffect(() => {
    const fetchImages = async () => {
      try {
        const { data } = await db
          .from('galeria')
          .select('*, disciplina:disciplinas(name)')
          .order('created_at', { ascending: false });

        if (data && data.length > 0) {
          const formatted = data.map(
            (d: GalleryImage & { disciplina?: { name: string } | null }) => {
              const cat = d.category || d.event_name || d.disciplina?.name || 'General';
              return {
                ...d,
                category: cat,
                event_name: d.event_name || cat,
              };
            },
          );
          setImages(formatted as GalleryImage[]);
        }
      } catch {
        // Fallback a mockGallery
      } finally {
        setLoading(false);
      }
    };
    fetchImages();
  }, []);

  // Extraer todas las categorías disponibles
  const availableCategories: string[] = Array.from(
    new Set(images.map((g) => g.category || g.event_name).filter((c): c is string => Boolean(c))),
  );

  // Tabs a mostrar: predefinidos + los que existan en BD
  const displayTabs: { id: string; label: string }[] = [
    ...PREDEFINED_TABS,
    ...availableCategories
      .filter((cat) => !PREDEFINED_TABS.some((t) => t.id === cat))
      .map((cat) => ({ id: cat, label: cat })),
  ];

  const filtered =
    activeTab === 'Todos'
      ? images
      : images.filter((g) => {
          const cat = g.category || g.event_name;
          return cat === activeTab;
        });

  const isHistoricalTab = activeTab === 'Fotos Históricas';

  return (
    <div>
      <div className="page-header-banner">
        <img src="/images/club/reserva.jpg" alt="Galería" className="page-header-bg" />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Galería Oficial
          </div>
          <h1 className="page-header-title">Galería del Club</h1>
          <p className="page-header-subtitle">
            Primera División, Reserva, Fútbol Femenino y el Archivo Histórico de nuestra pasión
          </p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          {/* Navegación por pestañas */}
          <div style={{ marginBottom: 'var(--space-8)' }}>
            <div className="tabs" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {displayTabs.map((tab) => {
                const count =
                  tab.id === 'Todos'
                    ? images.length
                    : images.filter((g) => (g.category || g.event_name) === tab.id).length;

                return (
                  <button
                    key={tab.id}
                    className={`tab ${activeTab === tab.id ? 'active' : ''}`}
                    onClick={() => setActiveTab(tab.id)}
                    style={
                      tab.id === 'Fotos Históricas' && activeTab === tab.id
                        ? { background: '#78350f', color: '#fff', borderColor: '#78350f' }
                        : {}
                    }
                  >
                    {tab.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Banner especial para Fotos Históricas */}
          {isHistoricalTab && (
            <div
              style={{
                marginBottom: 'var(--space-8)',
                padding: 'var(--space-6)',
                borderRadius: 'var(--radius-xl)',
                background: 'linear-gradient(135deg, #451a03 0%, #78350f 50%, #92400e 100%)',
                color: '#fff',
                boxShadow: 'var(--shadow-md)',
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--space-6)',
                flexWrap: 'wrap',
              }}
            >
              <div
                style={{
                  fontSize: '44px',
                  background: 'rgba(255,255,255,0.15)',
                  width: '72px',
                  height: '72px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                📜
              </div>
              <div style={{ flex: 1, minWidth: '260px' }}>
                <h3
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: 'var(--text-xl)',
                    fontWeight: 700,
                    margin: 0,
                    marginBottom: 'var(--space-1)',
                    color: '#fef3c7',
                  }}
                >
                  Archivo Histórico y Memoria Rojinegra
                </h3>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-sm)',
                    color: '#fde68a',
                    lineHeight: 1.5,
                  }}
                >
                  Un recorrido fotográfico por los momentos fundacionales, antiguos planteles,
                  campeonatos memorables y figuras que construyeron la rica historia del Club
                  Atlético Nueva Vizcaya.
                </p>
              </div>
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : filtered.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: 'var(--space-12)',
                color: 'var(--color-text-muted)',
              }}
            >
              No hay fotos cargadas en la categoría "{activeTab}".
            </div>
          ) : (
            <div
              className="gallery-grid"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                gap: 'var(--space-5)',
              }}
            >
              {filtered.map((img) => {
                const isHist = (img.category || img.event_name) === 'Fotos Históricas';

                return (
                  <button
                    key={img.id}
                    onClick={() => setSelected(img)}
                    style={{
                      padding: 0,
                      border: isHist ? '2px solid #b45309' : '1px solid var(--color-border)',
                      background: 'var(--color-surface)',
                      cursor: 'pointer',
                      borderRadius: 'var(--radius-xl)',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      position: 'relative',
                      textAlign: 'left',
                      boxShadow: 'var(--shadow-sm)',
                      transition: 'transform 0.25s ease, box-shadow 0.25s ease',
                    }}
                      className="card gallery-card"
                    >
                    <div className="gallery-card-media">
                      <img
                        src={img.image_url}
                        alt={img.title || ''}
                        loading="lazy"
                        className="gallery-card-image"
                        style={{
                          filter: isHist ? 'sepia(0.15)' : 'none',
                        }}
                      />

                      {/* Badge de Categoría */}
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          background: isHist ? 'rgba(120, 53, 15, 0.9)' : 'rgba(15, 23, 42, 0.8)',
                          color: '#fff',
                          fontSize: '11px',
                          fontWeight: 600,
                          padding: '3px 10px',
                          borderRadius: '12px',
                          backdropFilter: 'blur(4px)',
                        }}
                      >
                        {isHist ? '📜 Histórica' : img.category || img.event_name || 'General'}
                      </span>

                      {/* Badge de Año si aplica */}
                      {img.year && (
                        <span
                          style={{
                            position: 'absolute',
                            top: 10,
                            right: 10,
                            background: '#fef3c7',
                            color: '#92400e',
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: '8px',
                            border: '1px solid #fde68a',
                          }}
                        >
                          {img.year}
                        </span>
                      )}
                    </div>

                    {img.title && (
                      <div style={{ padding: 'var(--space-3) var(--space-4)' }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 'var(--text-sm)',
                            color: 'var(--color-text)',
                            lineHeight: 1.4,
                          }}
                        >
                          {img.title}
                        </div>
                        {img.event_name && img.event_name !== img.category && (
                          <div
                            style={{
                              fontSize: '12px',
                              color: 'var(--color-text-muted)',
                              marginTop: '2px',
                            }}
                          >
                            {img.event_name}
                          </div>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox / Modal de Foto */}
      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <div
            style={{ maxWidth: '900px', width: '100%', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelected(null)}
              aria-label="Cerrar modal"
              style={{
                position: 'absolute',
                top: '-48px',
                right: 0,
                background: 'rgba(255,255,255,0.15)',
                border: 'none',
                color: 'white',
                borderRadius: '50%',
                width: '36px',
                height: '36px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
            <img
              src={selected.image_url}
              alt={selected.title || ''}
              style={{
                width: '100%',
                borderRadius: 'var(--radius-2xl)',
                maxHeight: '80vh',
                objectFit: 'contain',
                background: '#000',
              }}
            />
            <div
              style={{
                textAlign: 'center',
                marginTop: 'var(--space-4)',
                color: 'white',
              }}
            >
              {selected.title && (
                <div
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: 'var(--text-xl)',
                    fontWeight: 600,
                  }}
                >
                  {selected.title}
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 'var(--space-3)',
                  marginTop: 'var(--space-2)',
                }}
              >
                <span
                  style={{
                    background: 'rgba(255,255,255,0.2)',
                    fontSize: 'var(--text-xs)',
                    padding: '2px 10px',
                    borderRadius: '12px',
                  }}
                >
                  {selected.category || selected.event_name || 'General'}
                </span>
                {selected.year && (
                  <span
                    style={{
                      background: '#fef3c7',
                      color: '#92400e',
                      fontSize: 'var(--text-xs)',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '8px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Calendar size={12} /> {selected.year}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
