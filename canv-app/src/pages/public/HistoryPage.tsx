import { Link } from 'react-router-dom';
import { ArrowRight, Trophy, Star, Users, Calendar, Award, FileText, CheckCircle } from '../../icons';
import './HistoryPage.css';

interface Milestone {
  year: string;
  title: string;
  desc: string;
  icon: React.ReactNode;
}

const MILESTONES: Milestone[] = [
  {
    year: '1958',
    title: 'Fundación',
    desc: 'Un grupo de vecinos de Nueva Vizcaya funda el Club Atlético Nueva Vizcaya en una histórica asamblea popular.',
    icon: <Star size={18} />,
  },
  {
    year: '1962',
    title: 'Primera Cancha',
    desc: 'Se inaugura la primera cancha de fútbol en terrenos cedidos por la comunidad, dando inicio a la actividad deportiva.',
    icon: <Calendar size={18} />,
  },
  {
    year: '1975',
    title: 'Afiliación Oficial',
    desc: 'El club se afilia oficialmente a la liga regional, comenzando su participación en torneos oficiales.',
    icon: <FileText size={18} />,
  },
  {
    year: '1985',
    title: 'Primer Título',
    desc: 'La primera división de fútbol obtiene el campeonato anual, el primero de muchos títulos que llegarían.',
    icon: <Trophy size={18} />,
  },
  {
    year: '1998',
    title: 'Crecimiento Institucional',
    desc: 'Consolidación de las divisiones Reserva y la posterior incorporación histórica del Fútbol Femenino.',
    icon: <Users size={18} />,
  },
  {
    year: '2005',
    title: 'Nuevas Instalaciones',
    desc: 'Inauguración de obras en el predio, vestuarios y mejoras en el campo de juego principal.',
    icon: <Award size={18} />,
  },
  {
    year: '2015',
    title: 'Reconocimiento Regional',
    desc: 'El C.A.N.V. es reconocido como uno de los clubes más importantes de la región, con cientos de socios activos.',
    icon: <Star size={18} />,
  },
  {
    year: '2026',
    title: 'Era Digital',
    desc: 'Lanzamiento de la plataforma digital del club, modernizando la gestión y acercando el club a cada socio.',
    icon: <CheckCircle size={18} />,
  },
];

export default function HistoryPage() {
  return (
    <div>
      <div className="page-header-banner">
        <img
          src="/images/club/primera-2.jpg"
          alt="Historia del Club"
          className="page-header-bg"
        />
        <div className="page-header-overlay" />
        <div className="container page-header-content">
          <div className="section-label" style={{ color: 'rgba(255,255,255,0.6)' }}>
            <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Institucional
          </div>
          <h1 className="page-header-title">Nuestra Historia</h1>
          <p className="page-header-subtitle">Pasión rojinegra con historia, identidad y gloria</p>
        </div>
      </div>

      <section className="section bg-white">
        <div className="container" style={{ maxWidth: 800, margin: '0 auto' }}>
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div className="section-label" style={{ justifyContent: 'center' }}>
                <span /> Orígenes
              </div>
              <h2 className="section-title">Los Inicios del Club</h2>
            </div>
          </div>

          <div className="history-intro">
            <div className="history-crest">
              <img src="/escudo.png" alt="C.A.N.V." />
            </div>
            <div className="history-intro-text">
              <p>
                El <strong>Club Atlético Nueva Vizcaya</strong> nació en 1958 del sueño de un grupo de
                vecinos que querían un espacio de encuentro, deporte y comunidad para su pueblo. Lo
                que comenzó como una pequeña cancha de fútbol se convirtió en el corazón deportivo y
                social de Nueva Vizcaya, Entre Ríos.
              </p>
              <p>
                A lo largo de más de seis décadas, el club creció junto a su comunidad, sumando
                disciplinas, generaciones de deportistas y una familia de socios que día a día
                mantienen vivo el espíritu del club. Hoy, el C.A.N.V. es mucho más que un club: es
                el orgullo de un pueblo.
              </p>
              <div className="history-stats">
                <div className="history-stat">
                  <Trophy size={20} />
                  <span>
                    <strong>65+</strong> Años
                  </span>
                </div>
                <div className="history-stat">
                  <Star size={20} />
                  <span>
                    <strong>12+</strong> Títulos
                  </span>
                </div>
                <div className="history-stat">
                  <Users size={20} />
                  <span>
                    <strong>320+</strong> Socios
                  </span>
                </div>
                <div className="history-stat">
                  <Calendar size={20} />
                  <span>
                    <strong>3</strong> Categorías
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section timeline-section">
        <div className="container" style={{ maxWidth: 800, margin: '0 auto' }}>
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div
                className="section-label"
                style={{ justifyContent: 'center', color: 'rgba(255,255,255,0.6)' }}
              >
                <span style={{ background: 'rgba(255,255,255,0.4)' }} /> Trayectoria
              </div>
              <h2 className="section-title section-title-on-dark">Línea de Tiempo</h2>
            </div>
          </div>

          <div className="timeline">
            {MILESTONES.map((m, i) => (
              <div key={m.year} className={`timeline-item ${i % 2 === 0 ? 'left' : 'right'}`}>
                <div className="timeline-marker">
                  <span className="timeline-icon">{m.icon}</span>
                </div>
                <div className="timeline-card">
                  <div className="timeline-year">{m.year}</div>
                  <h3 className="timeline-title">{m.title}</h3>
                  <p className="timeline-desc">{m.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-white">
        <div className="container" style={{ maxWidth: 800, margin: '0 auto', textAlign: 'center' }}>
          <div className="section-header" style={{ textAlign: 'center', justifyContent: 'center' }}>
            <div>
              <div className="section-label" style={{ justifyContent: 'center' }}>
                <span /> Futuro
              </div>
              <h2 className="section-title">Sé Parte de la Historia</h2>
            </div>
          </div>
          <p
            style={{
              fontSize: 'var(--text-lg)',
              color: 'var(--color-text-light)',
              lineHeight: 1.7,
              maxWidth: 600,
              margin: '0 auto var(--space-8)',
            }}
          >
            Cada nuevo socio es un capítulo más en la historia del C.A.N.V. Sumate y formá parte de
            esta gran familia rojinegra.
          </p>
          <Link to="/asociarse" className="btn btn-primary btn-lg">
            <Star size={18} /> Hacete Socio <ArrowRight size={18} />
          </Link>
        </div>
      </section>
    </div>
  );
}
