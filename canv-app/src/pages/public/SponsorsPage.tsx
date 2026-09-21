import { useState, useEffect } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { ExternalLink, Trophy } from '../../icons';
import './SponsorsPage.css';

const TIER_CONFIG = {
  oro: { label: 'Patrocinadores Oficiales', color: '#eab308', icon: '🥇' },
  plata: { label: 'Sponsors', color: '#94a3b8', icon: '🥈' },
  bronce: { label: 'Colaboradores', color: '#d97706', icon: '🥉' },
};

interface Sponsor {
  id: string;
  name: string;
  logo_url: string;
  website_url?: string;
  tier: 'oro' | 'plata' | 'bronce';
  is_active: boolean;
  sort_order: number;
}

export default function SponsorsPage() {
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSponsors = async () => {
      const { data } = await supabase
        .from('sponsors')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (data) setSponsors(data as Sponsor[]);
      setLoading(false);
    };
    fetchSponsors();
  }, []);

  const grouped = sponsors.reduce<Record<string, Sponsor[]>>((acc, s) => {
    if (!acc[s.tier]) acc[s.tier] = [];
    acc[s.tier].push(s);
    return acc;
  }, {});

  return (
    <div>
      <div className="page-header-banner">
        <img
          src="https://images.unsplash.com/photo-1553729459-afe8f2e8ed85?w=1400&q=80"
          alt="Sponsors"
          className="page-header-bg"
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Institucional
          </div>
          <h1 className="page-header-title">Sponsors</h1>
          <p className="page-header-subtitle">
            Las marcas que hacen posible el deporte en Nueva Vizcaya
          </p>
        </div>
      </div>

      <section className="section bg-white">
        <div className="container" style={{ maxWidth: 900, margin: '0 auto' }}>
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div className="section-label" style={{ justifyContent: 'center' }}>
                <span /> Agradecimientos
              </div>
              <h2 className="section-title">Gracias a Nuestros Sponsors</h2>
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : sponsors.length === 0 ? (
            <div className="admin-empty">
              <div className="admin-empty-icon" style={{ fontSize: '3rem' }}>
                🤝
              </div>
              <p className="admin-empty-text">Pronto estaremos anunciando nuestros sponsors.</p>
            </div>
          ) : (
            Object.entries(grouped).map(([tier, items]) => {
              const config = TIER_CONFIG[tier as keyof typeof TIER_CONFIG];
              return (
                <div key={tier} className="sponsors-tier-section">
                  <div className="sponsors-tier-header">
                    <span className="sponsors-tier-icon">{config.icon}</span>
                    <h3 className="sponsors-tier-title" style={{ color: config.color }}>
                      {config.label}
                    </h3>
                    <span className="sponsors-tier-count">{items.length}</span>
                  </div>
                  <div className="sponsors-tier-grid">
                    {items.map((sponsor) => (
                      <a
                        key={sponsor.id}
                        href={sponsor.website_url || '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sponsor-card"
                      >
                        <div className="sponsor-card-img">
                          <img src={sponsor.logo_url} alt={sponsor.name} />
                        </div>
                        <div className="sponsor-card-body">
                          <h4 className="sponsor-card-name">{sponsor.name}</h4>
                          {sponsor.website_url && (
                            <span className="sponsor-card-link">
                              Visitar sitio <ExternalLink size={12} />
                            </span>
                          )}
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })
          )}

          <div
            className="sponsors-cta"
            style={{ textAlign: 'center', marginTop: 'var(--space-16)' }}
          >
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: 'var(--color-primary-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto var(--space-4)',
                fontSize: '1.75rem',
              }}
            >
              <Trophy size={28} />
            </div>
            <h3
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 'var(--text-xl)',
                fontWeight: 800,
                marginBottom: 'var(--space-3)',
              }}
            >
              ¿Querés ser Sponsor?
            </h3>
            <p
              style={{
                color: 'var(--color-text-muted)',
                maxWidth: 480,
                margin: '0 auto var(--space-6)',
                lineHeight: 1.7,
              }}
            >
              Tu marca puede formar parte del C.A.N.V. Contactanos para conocer nuestros planes de
              patrocinio y beneficios.
            </p>
            <a href="mailto:sponsors@canv.com.ar" className="btn btn-primary">
              Contactar <ExternalLink size={16} />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
