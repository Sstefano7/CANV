import { useState, useEffect } from 'react';
import { Trophy } from '../../icons';
import { supabase } from '../../lib/supabaseClient';
import { mockPalmares } from '../../data/mockData';

interface Logro {
  id: string;
  year: number;
  title: string;
  competition: string;
  disciplina?: { name: string } | null;
}

export default function PalmaresPage() {
  const [active, setActive] = useState('Todos');
  const [logros, setLogros] = useState<Logro[]>(mockPalmares as unknown as Logro[]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchLogros = async () => {
      try {
        const { data } = await supabase
          .from('logros')
          .select('*, disciplina:disciplinas(name)')
          .order('year', { ascending: false });
        if (data && data.length > 0) setLogros(data as unknown as Logro[]);
      } catch {
        setLogros(mockPalmares as unknown as Logro[]);
      } finally {
        setLoading(false);
      }
    };
    fetchLogros();
  }, []);

  const disciplinas = [
    'Todos',
    ...Array.from(new Set(logros.map((l) => l.disciplina?.name).filter(Boolean))),
  ];

  const filtered =
    active === 'Todos' ? logros : logros.filter((l) => l.disciplina?.name === active);

  return (
    <div>
      <div className="page-header">
        <div className="container">
          <div className="badge badge-primary">Orgullo Rojinegro</div>
          <h1>Palmarés y Títulos</h1>
          <p>La gloria del Club Atlético Nueva Vizcaya a lo largo de su historia.</p>
        </div>
      </div>

      <div className="section">
        <div className="container">
          {disciplinas.length > 2 && (
            <div className="tabs" style={{ marginBottom: 'var(--space-8)' }}>
              {disciplinas.map((d) => (
                <button
                  key={d as string}
                  className={`tab ${active === d ? 'active' : ''}`}
                  onClick={() => setActive(d as string)}
                >
                  {d as string}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <div style={{ textAlign: 'center', padding: 'var(--space-16)' }}>
              <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4,1fr)',
                gap: 'var(--space-5)',
              }}
            >
              {filtered.map((trophy) => (
                <div key={trophy.id} className="trophy-card" style={{ textDecoration: 'none' }}>
                  <div
                    className="trophy-icon"
                    style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}
                  >
                    <Trophy size={32} />
                  </div>
                  <div
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: 'var(--text-3xl)',
                      fontWeight: 900,
                      color: 'var(--color-primary)',
                    }}
                  >
                    {trophy.year}
                  </div>
                  <h4
                    style={{
                      fontFamily: 'var(--font-heading)',
                      fontSize: 'var(--text-base)',
                      fontWeight: 700,
                      textAlign: 'center',
                      lineHeight: 1.3,
                    }}
                  >
                    {trophy.title}
                  </h4>
                  <p
                    style={{
                      fontSize: 'var(--text-sm)',
                      color: 'var(--color-text-muted)',
                      textAlign: 'center',
                    }}
                  >
                    {trophy.competition}
                  </p>
                  {trophy.disciplina && (
                    <span className="badge badge-outline">{trophy.disciplina.name}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {filtered.length === 0 && (
            <div className="empty-state">
              <div
                className="empty-state-icon"
                style={{ display: 'flex', justifyContent: 'center' }}
              >
                <Trophy size={36} />
              </div>
              <p className="empty-state-title">No hay títulos registrados para esta disciplina</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
