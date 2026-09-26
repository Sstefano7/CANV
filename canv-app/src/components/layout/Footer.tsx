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
    href: 'https://www.instagram.com/canuevavizcaya/',
  },
  {
    icon: <Facebook size={20} />,
    label: 'Facebook',
    href: 'https://www.facebook.com/canvoficial/',
  },
  {
    icon: <Youtube size={20} />,
    label: 'YouTube',
    href: 'https://www.youtube.com/@canuevavizcaya',
  },
];

import { mockDisciplines } from '../../data/mockData';

function toSlug(s: string) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '-').replace(/-+/g, '-');
}

export default function Footer() {
  const currentYear = new Date().getFullYear();
  const [sections, setSections] = useState<{ label: string; href: string }[]>(() =>
    mockDisciplines.map((d) => ({
      label: d.category,
      href: `/plantel?c=${toSlug(d.category)}`,
    })).concat([{ label: 'Fixture & Resultados', href: '/fixture' }])
  );

  useEffect(() => {
    const fetchDisciplines = async () => {
      try {
        const { data } = await supabase
          .from('disciplinas')
          .select('id, name, category')
          .eq('is_active', true)
          .order('sort_order');
        if (!data || data.length === 0) return;
        const futbolDiscs = data.filter((d) => d.name.toLowerCase().includes('fútbol') || d.name.toLowerCase().includes('futbol'));
        const list = futbolDiscs.length > 0 ? futbolDiscs : data;
        const seenHrefs = new Set<string>();
        const items: { label: string; href: string }[] = [];
        for (const d of list) {
          const href = `/plantel?c=${toSlug(d.category)}`;
          if (!seenHrefs.has(href)) {
            seenHrefs.add(href);
            items.push({ label: d.category, href });
          }
        }
        items.push({ label: 'Fixture & Resultados', href: '/fixture' });
        setSections(items);
      } catch {
        // Fallback already in place
      }
    };
    fetchDisciplines();
  }, []);

  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="container">
          <div className="footer-grid">
            <div className="footer-brand">
              <Link to="/" className="footer-logo">
                <img src="/escudo.png" alt="Escudo C.A.N.V." className="footer-logo-img" />
                <div className="footer-logo-text">
                  <span className="footer-logo-name">C.A.N.V.</span>
                  <span className="footer-logo-sub">Club Atlético Nueva Vizcaya</span>
                </div>
              </Link>
              <p className="footer-tagline">
                Más que un club. Una pasión rojinegra con historia, identidad y gloria deportiva.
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
              <h4 className="footer-col-title">Fútbol</h4>
              <ul className="footer-link-list">
                {sections.map((s) => (
                  <li key={s.href}>
                    <Link to={s.href} className="footer-link">
                      {s.label}
                    </Link>
                  </li>
                ))}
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
                  <span>Nueva Vizcaya, Entre Ríos</span>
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
