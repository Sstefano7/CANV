import { useState, useEffect } from 'react';
import { X } from '../../icons';
import { supabase } from '../../lib/supabaseClient';
import type { GalleryImage } from '../../types';
import { mockGallery } from '../../data/mockData';

export default function GalleryPage() {
  const [images, setImages] = useState<GalleryImage[]>(mockGallery);
  const [selected, setSelected] = useState<GalleryImage | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchImages = async () => {
      try {
        const { data } = await supabase
          .from('galeria')
          .select('*, disciplina:disciplinas(name)')
          .order('created_at', { ascending: false });

        if (data && data.length > 0) {
          const formatted = data.map(
            (d: GalleryImage & { disciplina?: { name: string } | null }) => ({
              ...d,
              event_name: d.event_name || d.disciplina?.name || 'General',
            }),
          );
          setImages(formatted as GalleryImage[]);
        }
      } catch {
        // Fallback to mockGallery already initialized
      } finally {
        setLoading(false);
      }
    };
    fetchImages();
  }, []);

  const events = ['Todos', ...Array.from(new Set(images.map((g) => g.event_name).filter(Boolean)))];
  const [activeEvent, setActiveEvent] = useState('Todos');

  const filtered =
    activeEvent === 'Todos' ? images : images.filter((g) => g.event_name === activeEvent);

  return (
    <div>
      <div className="page-header-banner">
        <img
          src="/images/club/reserva.jpg"
          alt="Galería"
          className="page-header-bg"
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Fotos
          </div>
          <h1 className="page-header-title">Galería</h1>
          <p className="page-header-subtitle">Los mejores momentos de la familia rojinegra</p>
        </div>
      </div>

      <div className="section bg-white">
        <div className="container">
          <div style={{ marginBottom: 'var(--space-8)' }}>
            <div className="tabs">
              {(events as string[]).map((e) => (
                <button
                  key={e}
                  className={`tab ${activeEvent === e ? 'active' : ''}`}
                  onClick={() => setActiveEvent(e)}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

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
              No hay fotos en esta categoría.
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4,1fr)',
                gap: 'var(--space-4)',
              }}
            >
              {filtered.map((img) => (
                <button
                  key={img.id}
                  onClick={() => setSelected(img)}
                  style={{
                    padding: 0,
                    border: 'none',
                    background: 'none',
                    cursor: 'pointer',
                    borderRadius: 'var(--radius-xl)',
                    overflow: 'hidden',
                    display: 'block',
                    aspectRatio: '1',
                    position: 'relative',
                  }}
                  className="card"
                >
                  <img
                    src={img.image_url}
                    alt={img.title || ''}
                    loading="lazy"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      transition: 'transform 0.4s ease',
                    }}
                  />
                  {img.title && (
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        padding: 'var(--space-3)',
                        background: 'linear-gradient(to top,rgba(0,0,0,0.7),transparent)',
                        opacity: 0,
                        transition: 'opacity 0.25s ease',
                      }}
                    ></div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Lightbox */}
      {selected && (
        <div className="overlay" onClick={() => setSelected(null)}>
          <div
            style={{ maxWidth: '900px', width: '100%', position: 'relative' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelected(null)}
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
              }}
            />
            {selected.title && (
              <div
                style={{
                  textAlign: 'center',
                  marginTop: 'var(--space-4)',
                  color: 'white',
                  fontFamily: 'var(--font-heading)',
                  fontSize: 'var(--text-lg)',
                  fontWeight: 600,
                }}
              >
                {selected.title}
                {selected.event_name && (
                  <div
                    style={{
                      fontSize: 'var(--text-sm)',
                      opacity: 0.6,
                      fontWeight: 400,
                      marginTop: 'var(--space-1)',
                    }}
                  >
                    {selected.event_name}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
