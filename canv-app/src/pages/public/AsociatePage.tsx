import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { db } from '../../lib/db';
import {
  Star,
  Users,
  ArrowRight,
  Check,
  CreditCard,
  ShoppingBag,
  Ticket,
  Newspaper,
  User,
  Award,
  ChevronDown,
} from '../../icons';
import './AsociatePage.css';

interface CuotaConfig {
  tipo: string;
  monto: number;
  descripcion?: string;
}

interface BenefitItem {
  icon: React.ReactNode;
  title: string;
  desc: string;
}

const BENEFITS: BenefitItem[] = [
  {
    icon: <CreditCard size={28} />,
    title: 'Carnet Digital',
    desc: 'Accedé a tu carnet virtual desde cualquier dispositivo.',
  },
  {
    icon: <ShoppingBag size={28} />,
    title: 'Descuentos en Tienda',
    desc: 'Beneficios exclusivos en indumentaria oficial del club.',
  },
  {
    icon: <Ticket size={28} />,
    title: 'Eventos Exclusivos',
    desc: 'Participación en sorteos, fiestas y eventos especiales.',
  },
  {
    icon: <Newspaper size={28} />,
    title: 'Información Privilegiada',
    desc: 'Noticias y novedades del club antes que nadie.',
  },
];

interface TierItem {
  key: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}

const TIERS: TierItem[] = [
  { key: 'cadete', icon: <User size={26} />, title: 'Cadete', subtitle: 'De 5 a 17 años' },
  { key: 'activo', icon: <Users size={26} />, title: 'Socio Activo', subtitle: 'Desde 18 años' },
  { key: 'vitalicio', icon: <Award size={26} />, title: 'Socio Vitalicio', subtitle: 'Honorario & permanente' },
];

export default function AsociatePage() {
  const [cuotas, setCuotas] = useState<CuotaConfig[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCuotas = async () => {
      const { data } = await db
        .from('cuotas_config')
        .select('tipo, monto, descripcion')
        .order('tipo', { ascending: true });

      if (data) setCuotas(data as CuotaConfig[]);
      setLoading(false);
    };
    fetchCuotas();
  }, []);

  const getMonto = (key: string) => cuotas.find((c) => c.tipo === key)?.monto ?? 0;
  const getDescripcion = (key: string) => cuotas.find((c) => c.tipo === key)?.descripcion;

  return (
    <div>
      <div className="page-header-banner">
        <img
          src="/images/club/femenino.jpg"
          alt="Asociate al C.A.N.V."
          className="page-header-bg"
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Comunidad
          </div>
          <h1 className="page-header-title">Hacete Socio</h1>
          <p className="page-header-subtitle">Formá parte de la familia rojinegra</p>
        </div>
      </div>

      <section className="section bg-white">
        <div className="container">
          <div className="asociate-intro">
            <div className="asociate-intro-text">
              <div className="section-label">
                <span /> Ser parte del club
              </div>
              <h2 className="section-title" style={{ marginTop: 'var(--space-3)' }}>
                Más que un socio,
                <br />
                parte de la historia
              </h2>
              <p>
                Asociarte al C.A.N.V. es mucho más que pagar una cuota. Es apoyar el deporte de tu
                comunidad, mantener vivas las instalaciones del club y garantizar que las futuras
                generaciones tengan un lugar donde crecer, jugar y soñar.
              </p>
              <p>
                Con tu aporte mensual, ayudás a sostener los planteles de fútbol en todas sus
                categorías, las instalaciones del predio y los proyectos del club. Además, accedés a
                beneficios exclusivos que solo nuestros socios tienen.
              </p>
              <Link
                to="/registro"
                className="btn btn-primary btn-lg"
                style={{ marginTop: 'var(--space-4)' }}
              >
                <Star size={18} /> Quiero Asociarme <ArrowRight size={18} />
              </Link>
            </div>
            <div className="asociate-intro-stats">
              {[
                { value: '320+', label: 'Socios Activos' },
                { value: '3', label: 'Planteles Oficiales' },
                { value: '65+', label: 'Años de Historia' },
              ].map((s) => (
                <div key={s.label} className="asociate-stat-card">
                  <div className="asociate-stat-value">{s.value}</div>
                  <div className="asociate-stat-label">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section planes-section">
        <div className="container">
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div
                className="section-label"
                style={{ justifyContent: 'center', color: 'rgba(255,255,255,0.6)' }}
              >
                <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Planes
              </div>
              <h2 className="section-title section-title-on-dark">Elegí tu Plan</h2>
              <p className="section-subtitle-on-dark">
                Todos los planes incluyen carnet digital, descuentos en tienda y acceso a eventos.
              </p>
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : (
            <div className="planes-grid">
              {TIERS.map((t) => (
                <div key={t.key} className="plan-card">
                  <div className="plan-icon">{t.icon}</div>
                  <h3 className="plan-title">{t.title}</h3>
                  <p className="plan-subtitle">{t.subtitle}</p>
                  <div className="plan-price">
                    {t.key === 'vitalicio' ? (
                      <>
                        <span className="plan-price-amount" style={{ fontSize: 'var(--text-3xl)' }}>
                          Sin cuota
                        </span>
                        <span className="plan-price-period">vitalicia</span>
                      </>
                    ) : (
                      <>
                        <span className="plan-price-amount">
                          ${getMonto(t.key).toLocaleString('es-AR')}
                        </span>
                        <span className="plan-price-period">/mes</span>
                      </>
                    )}
                  </div>
                  {getDescripcion(t.key) && <p className="plan-desc">{getDescripcion(t.key)}</p>}
                  <ul className="plan-features">
                    <li>
                      <Check size={14} /> Carnet digital oficial
                    </li>
                    <li>
                      <Check size={14} /> Descuentos en tienda
                    </li>
                    <li>
                      <Check size={14} /> Acceso a eventos y sede
                    </li>
                    {t.key === 'vitalicio' && (
                      <li>
                        <Check size={14} /> Exento de pago mensual
                      </li>
                    )}
                    {t.key === 'cadete' && (
                      <li>
                        <Check size={14} /> Participación en disciplina
                      </li>
                    )}
                  </ul>
                  <Link
                    to={`/registro?tipo=${t.key}`}
                    className="btn btn-primary"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 'auto' }}
                  >
                    Elegir Plan <ArrowRight size={14} />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section bg-white">
        <div className="container">
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div className="section-label" style={{ justifyContent: 'center' }}>
                <span /> Beneficios
              </div>
              <h2 className="section-title">Ventajas de ser Socio</h2>
            </div>
          </div>

          <div className="benefits-grid">
            {BENEFITS.map((b) => (
              <div key={b.title} className="benefit-card">
                <div className="benefit-icon">{b.icon}</div>
                <h3 className="benefit-title">{b.title}</h3>
                <p className="benefit-desc">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section faq-section">
        <div className="container" style={{ maxWidth: 700, margin: '0 auto' }}>
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div className="section-label" style={{ justifyContent: 'center' }}>
                <span /> FAQ
              </div>
              <h2 className="section-title">Preguntas Frecuentes</h2>
            </div>
          </div>

          <div className="faq-list">
            {[
              {
                q: '¿Cómo me registro?',
                a: 'Completá el formulario de registro con tus datos personales. La administración del club revisará tu solicitud y te aprobará.',
              },
              {
                q: '¿Qué métodos de pago aceptan?',
                a: 'Actualmente trabajamos con transferencia bancaria y pago en efectivo en la secretaría del club. Pronto implementaremos débito automático.',
              },
              {
                q: '¿Puedo ser socio y jugador?',
                a: 'Sí. Si formás parte de alguna disciplina, el sistema te reconocerá como jugador y socio activo simultáneamente.',
              },
              {
                q: '¿Cómo obtengo mi carnet digital?',
                a: 'Una vez aprobada tu solicitud, podrás descargar tu carnet digital desde tu panel de socio en la web.',
              },
              {
                q: '¿Puedo cancelar mi membresía?',
                a: 'Sí. Podés solicitar la baja contactando a la administración del club.',
              },
            ].map((faq, i) => (
              <details key={i} className="faq-item">
                <summary className="faq-question">
                  <span>{faq.q}</span>
                  <ChevronDown size={18} className="faq-chevron" />
                </summary>
                <p className="faq-answer">{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-white">
        <div className="container" style={{ textAlign: 'center' }}>
          <div
            style={{
              background: 'var(--color-primary-muted)',
              borderRadius: 'var(--radius-2xl)',
              padding: 'var(--space-12) var(--space-6)',
              maxWidth: 640,
              margin: '0 auto',
            }}
          >
            <div
              style={{ marginBottom: 'var(--space-4)', display: 'flex', justifyContent: 'center' }}
            >
              <img
                src="/escudo.png"
                alt="C.A.N.V."
                style={{ width: 64, height: 64, objectFit: 'contain' }}
              />
            </div>
            <h2
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: 'var(--text-2xl)',
                fontWeight: 900,
                marginBottom: 'var(--space-3)',
              }}
            >
              ¿Listo para ser parte?
            </h2>
            <p
              style={{
                color: 'var(--color-text-light)',
                marginBottom: 'var(--space-6)',
                lineHeight: 1.7,
              }}
            >
              Completá el registro en menos de 2 minutos y unite a la familia rojinegra.
            </p>
            <Link to="/registro" className="btn btn-primary btn-lg">
              <Users size={18} /> Crear Cuenta <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
