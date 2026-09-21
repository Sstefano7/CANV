import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { Instagram, Facebook, Youtube, MapPin, Phone, Mail } from '../../icons';
import type { Discipline } from '../../types';
import './Footer.css';

type DeporteSection =
  | { type: 'link'; label: string; href: string }
  | { type: 'group'; name: string; children: { label: string; href: string }[] };

const staticLinks = {
  club: [
    { label: 'Historia', href: '/historia' },
    { label: 'Logros', href: '/logros' },
    { label: 'Galería', href: '/galeria' },
    { label: 'Sponsors', href: '/sponsors' },
  ],
  socios: [
    { label: 'Hacete Socio', href: '/registro' },
    { label: 'Panel del Socio', href: '/mi-cuenta' },
    { label: 'Estado de Cuota', href: '/mi-cuenta/cuotas' },
    { label: 'Carnet Digital', href: '/mi-cuenta/carnet' },
  ],
};

const socialLinks = [
  {
    icon: <Instagram size={20} />,
    label: 'Instagram',
    href: 'https://www.instagram.com/caoroverde',
  },
  {
    icon: <Facebook size={20} />,
    label: 'Facebook',
    href: 'https://www.facebook.com/canvoficial/',
  },
  {
    icon: <Youtube size={20} />,
    label: 'YouTube',
    href: 'https://www.youtube.com/@clubatleticooroverde6575',
  },
];

function toSlug(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const [sections, setSections] = useState<DeporteSection[]>([]);

  useEffect(() => {
    supabase
      .from('disciplinas')
      .select('*')
      .eq('is_active', true)
      .order('sort_order')
      .then(({ data }) => {
        if (!data) return;
        const grouped = new Map<string, Discipline[]>();
        for (const d of data) {
          const list = grouped.get(d.name) ?? [];
          list.push(d);
          grouped.set(d.name, list);
        }
        const result: DeporteSection[] = [];
        for (const [name, disciplines] of grouped) {
          const nameSlug = toSlug(name);
          if (disciplines.length === 1) {
            result.push({
              type: 'link',
              label: `Plantel ${name}`,
              href: `/plantel?d=${nameSlug}`,
            });
          } else {
            result.push({
              type: 'group',
              name,
              children: disciplines.map((d) => ({
                label: d.category,
                href: `/plantel?d=${nameSlug}&c=${toSlug(d.category)}`,
              })),
            });
          }
        }
        result.push({ type: 'link', label: 'Fixture & Resultados', href: '/fixture' });
        setSections(result);
      });
  }, []);

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <Link to="/" className="footer-logo">
                <img src="/escudo.jpg" alt="Escudo C.A.N.V." className="footer-logo-img" />
                <div className="footer-logo-text">
                  <span className="footer-logo-name">C.A.N.V.</span>
                  <span className="footer-logo-sub">Club Atlético Nueva Vizcaya</span>
                </div>
              </Link>
              <p className="footer-tagline">
                Más que un club. Una familia verde y blanca con historia, pasión y orgullo desde
                1961.
              </p>
              <div className="footer-social">
                {socialLinks.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="social-btn"
                    aria-label={s.label}
                    title={s.label}
                  >
                    {s.icon}
                  </a>
                ))}
              </div>
            </div>

            <div className="footer-links-col">
              <h4 className="footer-col-title">El Club</h4>
              <ul className="footer-link-list">
                {staticLinks.club.map((l) => (
                  <li key={l.href}>
                    <Link to={l.href} className="footer-link">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="footer-links-col">
              <h4 className="footer-col-title">Deportes</h4>
              <ul className="footer-link-list">
                {sections.length > 0
                  ? sections.map((s) =>
                      s.type === 'link' ? (
                        <li key={s.href}>
                          <Link to={s.href} className="footer-link">
                            {s.label}
                          </Link>
                        </li>
                      ) : (
                        <li key={s.name} className="footer-group">
                          <span className="footer-group-label">{s.name}</span>
                          <ul className="footer-sub-list">
                            {s.children.map((c) => (
                              <li key={c.href}>
                                <Link to={c.href} className="footer-link">
                                  {c.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </li>
                      ),
                    )
                  : null}
              </ul>
            </div>

            <div className="footer-links-col">
              <h4 className="footer-col-title">Socios</h4>
              <ul className="footer-link-list">
                {staticLinks.socios.map((l) => (
                  <li key={l.href}>
                    <Link to={l.href} className="footer-link">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="footer-links-col">
              <h4 className="footer-col-title">Contacto</h4>
              <ul className="footer-contact-list">
                <li>
                  <MapPin size={14} />
                  <span>Los Jacarandaes 54, Nueva Vizcaya, Entre Ríos</span>
                </li>
                <li>
                  <Phone size={14} />
                  <span>(0343) 4XXX-XXXX</span>
                </li>
                <li>
                  <Mail size={14} />
                  <a href="mailto:info@canv.com.ar" className="footer-link">
                    info@canv.com.ar
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container">
          <div className="footer-bottom-inner">
            <p className="footer-copyright">
              &copy; {currentYear} Club Atlético Nueva Vizcaya. Todos los derechos reservados.
            </p>
            <div className="footer-legal">
              <a href="#" className="footer-link-sm">
                Política de Privacidad
              </a>
              <span className="dot-separator" />
              <a href="#" className="footer-link-sm">
                Términos de Uso
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
