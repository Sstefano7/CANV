import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import AdminModal from '../../components/admin/AdminModal';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import ImageUpload from '../../components/admin/ImageUpload';
import { formatMatchDate } from '../../utils/dateUtils';
import { Calendar, Edit, Trash2, Trophy, Check, Clock, Plus, Shield, Target } from '../../icons';
import { useAuth } from '../../context/AuthContext';
import { logAuditEvent } from '../../lib/auditService';
import {
  parseMatchScorers,
  serializeMatchScorers,
  fetchStandings,
  persistStandings,
  fetchScorers,
  persistScorers,
  DEFAULT_STANDINGS,
  DEFAULT_SCORERS,
  type MatchGoal,
  type StandingRow,
  type ScorerRow,
} from '../../lib/tournamentService';
import './Admin.css';

interface MatchRow {
  id: string;
  disciplina_id: string;
  opponent_name: string;
  opponent_logo_url?: string;
  match_date: string | Date;
  location: 'local' | 'visitante';
  venue_name?: string;
  result: string;
  home_score?: number | null;
  away_score?: number | null;
  competition?: string;
  notes?: string;
  is_featured?: boolean;
  disciplina?: { name: string; category?: string };
}

interface DisciplineItem {
  id: string;
  name: string;
  category?: string;
}

interface PlayerItem {
  id: string;
  full_name: string;
  disciplina_id: string;
}

// Rivales habituales de la Liga Federalense para sugerir con 1 clic
const PRESET_OPPONENTS = [
  { name: 'Atlético Crespo', logo: 'https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&auto=format&fit=crop&q=80' },
  { name: 'Sportivo Belgrano', logo: 'https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=100&auto=format&fit=crop&q=80' },
  { name: 'Defensores del Norte', logo: 'https://images.unsplash.com/photo-1551958219-acbc608c6377?w=100&auto=format&fit=crop&q=80' },
  { name: 'Unión Federalense', logo: 'https://images.unsplash.com/photo-1489944440615-453fc2b6a9a9?w=100&auto=format&fit=crop&q=80' },
  { name: 'Deportivo Federal', logo: 'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=100&auto=format&fit=crop&q=80' },
  { name: 'Atlético Feliciano', logo: 'https://images.unsplash.com/photo-1511886929837-354d827aae26?w=100&auto=format&fit=crop&q=80' },
  { name: 'Talleres Federal', logo: 'https://images.unsplash.com/photo-1543326727-cf6c39e8f84c?w=100&auto=format&fit=crop&q=80' },
];

function toDatetimeLocal(val: any): string {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export default function FixtureAdminPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'partidos' | 'posiciones' | 'goleadores'>('partidos');

  // Partidos
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [disciplines, setDisciplines] = useState<DisciplineItem[]>([]);
  const [players, setPlayers] = useState<PlayerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const { toast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  // Formulario Partido
  const [form, setForm] = useState({
    disciplina_id: '',
    opponent_name: '',
    opponent_logo_url: '',
    match_date: '',
    location: 'local' as 'local' | 'visitante',
    venue_name: '',
    result: 'Pendiente',
    competition: 'Liga Federalense de Fútbol',
    canv_goals: [] as MatchGoal[],
    opponent_goals: [] as MatchGoal[],
    match_notes: '',
  });

  // Goles temporales en el formulario
  const [goalPlayer, setGoalPlayer] = useState('');
  const [goalMinute, setGoalMinute] = useState('');
  const [oppGoalPlayer, setOppGoalPlayer] = useState('');
  const [oppGoalMinute, setOppGoalMinute] = useState('');

  // Posiciones y Goleadores
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [scorers, setScorers] = useState<ScorerRow[]>([]);
  const [standingsCategory, setStandingsCategory] = useState('Primera División');
  const [scorersCategory, setScorersCategory] = useState('Primera División');
  const [savingTournament, setSavingTournament] = useState(false);

  // Carga inicial
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: mData, error: mError },
        { data: dData, error: dError },
        { data: pData },
        standingsData,
        scorersData,
      ] = await Promise.all([
        db
          .from('partidos')
          .select('*, disciplina:disciplinas(name, category)')
          .order('match_date', { ascending: false }),
        db
          .from('disciplinas')
          .select('id, name, category')
          .eq('is_active', true)
          .order('sort_order'),
        db
          .from('jugadores')
          .select('id, full_name, disciplina_id')
          .eq('is_archived', false)
          .order('full_name'),
        fetchStandings(),
        fetchScorers(),
      ]);

      if (mError) logAdminError('cargar partidos', mError);
      if (dError) logAdminError('cargar disciplinas', dError);
      if (mData) setMatches(mData);
      if (dData) setDisciplines(dData);
      if (pData) setPlayers(pData);
      if (standingsData) setStandings(standingsData);
      if (scorersData) setScorers(scorersData);
    } catch (err) {
      logAdminError('fetchData fixture', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Jugadores filtrados para la disciplina seleccionada en el formulario
  const activeDisciplinePlayers = players.filter(
    (p) => !form.disciplina_id || p.disciplina_id === form.disciplina_id,
  );

  const openCreate = () => {
    const defaultDiscId = disciplines[0]?.id || '';
    setForm({
      disciplina_id: defaultDiscId,
      opponent_name: '',
      opponent_logo_url: '',
      match_date: toDatetimeLocal(new Date(Date.now() + 86400000 * 3)),
      location: 'local',
      venue_name: 'Estadio C.A.N.V.',
      result: 'Pendiente',
      competition: 'Liga Federalense de Fútbol',
      canv_goals: [],
      opponent_goals: [],
      match_notes: '',
    });
    setGoalPlayer('');
    setGoalMinute('');
    setOppGoalPlayer('');
    setOppGoalMinute('');
    setEditing(null);
    setShowForm(true);
  };

  const openEdit = (m: MatchRow, forceResultFocus = false) => {
    const parsedScorers = parseMatchScorers(m.notes);
    setForm({
      disciplina_id: m.disciplina_id || disciplines[0]?.id || '',
      opponent_name: m.opponent_name || '',
      opponent_logo_url: m.opponent_logo_url || '',
      match_date: toDatetimeLocal(m.match_date),
      location: m.location || 'local',
      venue_name: m.venue_name || '',
      result: m.result || 'Pendiente',
      competition: m.competition || 'Liga Federalense de Fútbol',
      canv_goals: parsedScorers.canv_goals || [],
      opponent_goals: parsedScorers.opponent_goals || [],
      match_notes: parsedScorers.notes || '',
    });
    setGoalPlayer('');
    setGoalMinute('');
    setOppGoalPlayer('');
    setOppGoalMinute('');
    setEditing(m.id);
    setShowForm(true);

    if (forceResultFocus) {
      setTimeout(() => {
        const el = document.getElementById('match-result-input');
        if (el) el.focus();
      }, 150);
    }
  };

  // Agregar gol a CANV
  const handleAddCanvGoal = () => {
    const name = goalPlayer.trim();
    if (!name) {
      toast('Ingresá o seleccioná el nombre del jugador.', 'info');
      return;
    }
    const minute = goalMinute.trim() ? `${goalMinute.replace(/'/g, '')}'` : '';
    setForm((f) => ({
      ...f,
      canv_goals: [...f.canv_goals, { player: name, minute, is_canv: true }],
    }));
    setGoalPlayer('');
    setGoalMinute('');
  };

  // Quitar gol de CANV
  const handleRemoveCanvGoal = (index: number) => {
    setForm((f) => ({
      ...f,
      canv_goals: f.canv_goals.filter((_, i) => i !== index),
    }));
  };

  // Agregar gol a Rival
  const handleAddOppGoal = () => {
    const name = oppGoalPlayer.trim();
    if (!name) {
      toast('Ingresá el nombre del autor del gol rival.', 'info');
      return;
    }
    const minute = oppGoalMinute.trim() ? `${oppGoalMinute.replace(/'/g, '')}'` : '';
    setForm((f) => ({
      ...f,
      opponent_goals: [...f.opponent_goals, { player: name, minute, is_canv: false }],
    }));
    setOppGoalPlayer('');
    setOppGoalMinute('');
  };

  // Quitar gol de Rival
  const handleRemoveOppGoal = (index: number) => {
    setForm((f) => ({
      ...f,
      opponent_goals: f.opponent_goals.filter((_, i) => i !== index),
    }));
  };

  const handleSave = async () => {
    const discId = form.disciplina_id || disciplines[0]?.id;
    if (!discId) {
      toast('Por favor seleccioná una disciplina.', 'error');
      return;
    }
    if (!form.opponent_name.trim()) {
      toast('El nombre del rival es obligatorio.', 'error');
      return;
    }
    if (!form.match_date) {
      toast('La fecha y hora del partido son obligatorias.', 'error');
      return;
    }

    const d = new Date(form.match_date);
    if (isNaN(d.getTime())) {
      toast('La fecha y hora ingresadas no son válidas.', 'error');
      return;
    }

    setSaving('save');

    // Extraer goles si el resultado tiene formato "2-1" o "2 - 1"
    let homeScore: number | null = null;
    let awayScore: number | null = null;
    const scoreMatch = form.result.trim().match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (scoreMatch) {
      homeScore = parseInt(scoreMatch[1], 10);
      awayScore = parseInt(scoreMatch[2], 10);
    }

    // Serializar goleadores en el campo notes
    const serializedNotes = serializeMatchScorers({
      canv_goals: form.canv_goals,
      opponent_goals: form.opponent_goals,
      notes: form.match_notes,
    });

    const payload: Record<string, any> = {
      disciplina_id: discId,
      opponent_name: form.opponent_name.trim(),
      opponent_logo_url: form.opponent_logo_url.trim() || null,
      match_date: d.toISOString(),
      location: form.location,
      venue_name: form.venue_name.trim() || (form.location === 'local' ? 'Estadio C.A.N.V.' : null),
      result: form.result.trim() || 'Pendiente',
      home_score: homeScore,
      away_score: awayScore,
      competition: form.competition.trim() || 'Liga Federalense de Fútbol',
      notes: serializedNotes,
      updated_at: new Date().toISOString(),
    };

    try {
      if (editing) {
        const { error } = await db.from('partidos').update(payload).eq('id', editing);
        if (error) {
          toast('Error al actualizar: ' + (error.message || error), 'error');
          setSaving(null);
          return;
        }
        await logAuditEvent({
          action: 'ACTUALIZAR_PARTIDO',
          entity: 'partidos',
          entity_id: editing,
          details: {
            rival: payload.opponent_name,
            resultado: payload.result,
            goles_canv: form.canv_goals.length,
          },
          user: user ? { id: user.id, email: user.email } : null,
        });
      } else {
        const { data, error } = await db.from('partidos').insert(payload);
        if (error) {
          toast('Error al guardar: ' + (error.message || error), 'error');
          setSaving(null);
          return;
        }
        const createdId = Array.isArray(data) ? data[0]?.id : data?.id;
        await logAuditEvent({
          action: 'CREAR_PARTIDO',
          entity: 'partidos',
          entity_id: createdId || 'nuevo',
          details: {
            rival: payload.opponent_name,
            resultado: payload.result,
          },
          user: user ? { id: user.id, email: user.email } : null,
        });
      }

      toast(
        editing
          ? 'Partido y autores de goles actualizados con éxito.'
          : 'Partido oficial registrado con éxito.',
        'success',
      );
      await fetchData();
      setShowForm(false);
    } catch (err: any) {
      toast('Error al guardar: ' + (err?.message || err), 'error');
    } finally {
      setSaving(null);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      setSaving(`delete_${id}`);
      const { error } = await db.from('partidos').delete().eq('id', id);
      if (error) {
        toast('Error al eliminar: ' + (error.message || error), 'error');
      } else {
        toast('Partido eliminado con éxito.', 'success');
        await logAuditEvent({
          action: 'ELIMINAR_PARTIDO',
          entity: 'partidos',
          entity_id: id,
          user: user ? { id: user.id, email: user.email } : null,
        });
        await fetchData();
      }
    } catch (err: any) {
      toast('Error al eliminar: ' + (err?.message || err), 'error');
    } finally {
      setSaving(null);
      setConfirmDelete(null);
    }
  };

  // Cargar fixture de muestra inicial
  const handleSeedSampleMatches = async () => {
    if (disciplines.length === 0) {
      toast('Primero debe existir al menos una disciplina activa.', 'error');
      return;
    }
    setSeeding(true);

    const dPrimera =
      disciplines.find((d) => d.category?.includes('Primera'))?.id || disciplines[0].id;
    const dReserva =
      disciplines.find((d) => d.category?.includes('Reserva'))?.id || disciplines[0].id;
    const dFemenino =
      disciplines.find((d) => d.category?.includes('Femenino'))?.id || disciplines[0].id;

    const sampleMatches = [
      {
        disciplina_id: dPrimera,
        opponent_name: 'Atlético Crespo',
        opponent_logo_url: PRESET_OPPONENTS[0].logo,
        match_date: new Date(Date.now() + 86400000 * 3).toISOString(),
        location: 'local',
        venue_name: 'Estadio C.A.N.V.',
        result: 'Pendiente',
        competition: 'Liga Federalense de Fútbol',
        is_featured: true,
      },
      {
        disciplina_id: dReserva,
        opponent_name: 'Sportivo Belgrano',
        opponent_logo_url: PRESET_OPPONENTS[1].logo,
        match_date: new Date(Date.now() + 86400000 * 5).toISOString(),
        location: 'visitante',
        venue_name: 'Cancha Sportivo Belgrano',
        result: 'Pendiente',
        competition: 'Torneo Oficial Reserva Sub-25',
      },
      {
        disciplina_id: dFemenino,
        opponent_name: 'Unión Federalense',
        opponent_logo_url: PRESET_OPPONENTS[3].logo,
        match_date: new Date(Date.now() - 86400000 * 4).toISOString(),
        location: 'local',
        venue_name: 'Estadio C.A.N.V.',
        result: '3-1',
        home_score: 3,
        away_score: 1,
        competition: 'Torneo Apertura Femenino 2026',
        notes: serializeMatchScorers({
          canv_goals: [
            { player: 'Florencia Acosta', minute: "14'", is_canv: true },
            { player: 'Milagros Vega', minute: "52'", is_canv: true },
            { player: 'Florencia Acosta', minute: "81'", is_canv: true },
          ],
          opponent_goals: [{ player: 'Camila Villalba', minute: "38'", is_canv: false }],
          notes: 'Gran victoria con doblete de Florencia Acosta.',
        }),
      },
      {
        disciplina_id: dPrimera,
        opponent_name: 'Defensores del Norte',
        opponent_logo_url: PRESET_OPPONENTS[2].logo,
        match_date: new Date(Date.now() - 86400000 * 8).toISOString(),
        location: 'visitante',
        venue_name: 'Estadio Defensores',
        result: '2-1',
        home_score: 1,
        away_score: 2,
        competition: 'Liga Federalense de Fútbol',
        notes: serializeMatchScorers({
          canv_goals: [
            { player: 'Matías Benítez', minute: "29'", is_canv: true },
            { player: 'Juan Gómez', minute: "76'", is_canv: true },
          ],
          opponent_goals: [{ player: 'Rodrigo Sosa', minute: "60'", is_canv: false }],
          notes: 'Triunfo clave de visitante con gol agónico de Gómez.',
        }),
      },
    ];

    try {
      const { error } = await db.from('partidos').insert(sampleMatches);
      if (error) {
        toast('Error al cargar partidos de muestra: ' + (error.message || error), 'error');
      } else {
        toast('Fixture inicial cargado con escudos y autores de goles.', 'success');
        await fetchData();
      }
    } catch (err: any) {
      toast('Error al importar fixture: ' + (err?.message || err), 'error');
    } finally {
      setSeeding(false);
    }
  };

  // Sincronizar estadísticas de CANV en la tabla de posiciones desde los partidos jugados
  const handleSyncCanvStandings = async () => {
    const finishedMatches = matches.filter((m) => {
      const cat = m.disciplina?.category || 'Primera División';
      return cat === standingsCategory && m.result !== 'Pendiente';
    });

    if (finishedMatches.length === 0) {
      toast('No hay partidos finalizados con marcador en esta categoría.', 'info');
      return;
    }

    let pj = 0, pg = 0, pe = 0, pp = 0, gf = 0, gc = 0;
    finishedMatches.forEach((m) => {
      pj++;
      const isHome = m.location === 'local';
      // Buscar goles en home_score o away_score
      const gh = m.home_score !== null && m.home_score !== undefined ? m.home_score : 0;
      const ga = m.away_score !== null && m.away_score !== undefined ? m.away_score : 0;
      const cGoals = isHome ? gh : ga;
      const oGoals = isHome ? ga : gh;
      gf += cGoals;
      gc += oGoals;
      if (cGoals > oGoals) pg++;
      else if (cGoals === oGoals) pe++;
      else pp++;
    });

    const dg = gf - gc;
    const pts = pg * 3 + pe;

    const updated = standings.map((s) => {
      if (s.categoria === standingsCategory && s.es_canv) {
        return { ...s, pj, pg, pe, pp, gf, gc, dg, pts };
      }
      return s;
    });

    // Reordenar por puntos desc, luego dg desc, luego gf desc
    const inCat = updated
      .filter((s) => s.categoria === standingsCategory)
      .sort((a, b) => (b.pts !== a.pts ? b.pts - a.pts : b.dg !== a.dg ? b.dg - a.dg : b.gf - a.gf))
      .map((s, idx) => ({ ...s, posicion: idx + 1 }));

    const finalStandings = [
      ...updated.filter((s) => s.categoria !== standingsCategory),
      ...inCat,
    ];

    setStandings(finalStandings);
    setSavingTournament(true);
    const ok = await persistStandings(finalStandings);
    setSavingTournament(false);
    if (ok) {
      toast(`C.A.N.V. actualizado: ${pts} pts (${pg}G - ${pe}E - ${pp}P en ${pj} PJ)`, 'success');
    }
  };

  // Sincronizar autores de goles desde los reportes de partidos
  const handleSyncCanvScorers = async () => {
    const goalsByPlayer: Record<string, number> = {};

    matches.forEach((m) => {
      const cat = m.disciplina?.category || 'Primera División';
      if (cat !== scorersCategory || m.result === 'Pendiente') return;

      const data = parseMatchScorers(m.notes);
      data.canv_goals.forEach((g) => {
        const name = g.player.trim();
        if (name) {
          goalsByPlayer[name] = (goalsByPlayer[name] || 0) + 1;
        }
      });
    });

    const entries = Object.entries(goalsByPlayer);
    if (entries.length === 0) {
      toast('No hay autores de goles cargados en los partidos de esta categoría.', 'info');
      return;
    }

    let updatedScorers = [...scorers];
    entries.forEach(([name, count]) => {
      const idx = updatedScorers.findIndex(
        (s) => s.categoria === scorersCategory && s.jugador_nombre.toLowerCase() === name.toLowerCase(),
      );
      if (idx >= 0) {
        updatedScorers[idx] = {
          ...updatedScorers[idx],
          goles: count,
          es_canv: true,
        };
      } else {
        updatedScorers.push({
          id: `sc-canv-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          posicion: 99,
          jugador_nombre: name,
          equipo: 'C.A. Nueva Vizcaya',
          equipo_logo_url: '/escudo.png',
          goles: count,
          partidos: 1,
          es_canv: true,
          categoria: scorersCategory,
          torneo: 'Liga Federalense de Fútbol 2026',
        });
      }
    });

    // Reordenar por goles desc
    const inCat = updatedScorers
      .filter((s) => s.categoria === scorersCategory)
      .sort((a, b) => b.goles - a.goles)
      .map((s, i) => ({ ...s, posicion: i + 1 }));

    const finalScorers = [
      ...updatedScorers.filter((s) => s.categoria !== scorersCategory),
      ...inCat,
    ];

    setScorers(finalScorers);
    setSavingTournament(true);
    const ok = await persistScorers(finalScorers);
    setSavingTournament(false);
    if (ok) {
      toast(`Goleadores de C.A.N.V. sincronizados desde los partidos.`, 'success');
    }
  };

  // Guardar cambios manuales en tabla de posiciones
  const handleSaveStandings = async () => {
    setSavingTournament(true);
    const ok = await persistStandings(standings);
    setSavingTournament(false);
    if (ok) {
      toast('Tabla de posiciones guardada con éxito.', 'success');
    } else {
      toast('Error al guardar la tabla de posiciones.', 'error');
    }
  };

  // Guardar cambios manuales en tabla de goleadores
  const handleSaveScorers = async () => {
    setSavingTournament(true);
    const ok = await persistScorers(scorers);
    setSavingTournament(false);
    if (ok) {
      toast('Tabla de goleadores guardada con éxito.', 'success');
    } else {
      toast('Error al guardar la tabla de goleadores.', 'error');
    }
  };

  // Actualizar un campo de un equipo en posiciones
  const updateStandingField = (id: string, field: keyof StandingRow, value: any) => {
    setStandings((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const updated = { ...row, [field]: value };
        if (['pg', 'pe', 'pp', 'gf', 'gc'].includes(field as string)) {
          updated.pj = Number(updated.pg) + Number(updated.pe) + Number(updated.pp);
          updated.dg = Number(updated.gf) - Number(updated.gc);
          updated.pts = Number(updated.pg) * 3 + Number(updated.pe);
        }
        return updated;
      }),
    );
  };

  // Actualizar un campo de un goleador
  const updateScorerField = (id: string, field: keyof ScorerRow, value: any) => {
    setScorers((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)),
    );
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <div className="admin-spinner" />
        <p className="admin-loading-text">Cargando fixture y estadísticas...</p>
      </div>
    );
  }

  const filteredStandings = standings
    .filter((s) => s.categoria === standingsCategory)
    .sort((a, b) => a.posicion - b.posicion);

  const filteredScorers = scorers
    .filter((s) => s.categoria === scorersCategory)
    .sort((a, b) => a.posicion - b.posicion);

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Fixture, Torneo y Estadísticas</h1>
          <p className="admin-page-subtitle">
            Administrá partidos, escudos rivales, autores de goles, tabla de posiciones y goleadores
          </p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          {activeTab === 'partidos' && (
            <>
              {matches.length === 0 && (
                <button
                  className="btn btn-outline"
                  onClick={handleSeedSampleMatches}
                  disabled={seeding}
                  title="Cargar encuentros de muestra con escudos y goleadores"
                >
                  <Trophy size={16} /> {seeding ? 'Cargando...' : 'Cargar Partidos de Muestra'}
                </button>
              )}
              <button className="btn btn-primary" onClick={openCreate}>
                + Cargar Partido
              </button>
            </>
          )}

          {activeTab === 'posiciones' && (
            <button
              className="btn btn-primary"
              onClick={handleSaveStandings}
              disabled={savingTournament}
            >
              <Check size={16} /> {savingTournament ? 'Guardando...' : 'Guardar Posiciones'}
            </button>
          )}

          {activeTab === 'goleadores' && (
            <button
              className="btn btn-primary"
              onClick={handleSaveScorers}
              disabled={savingTournament}
            >
              <Check size={16} /> {savingTournament ? 'Guardando...' : 'Guardar Goleadores'}
            </button>
          )}
        </div>
      </div>

      {/* Pestañas de Navegación del Módulo */}
      <div
        style={{
          display: 'flex',
          gap: 'var(--space-2)',
          borderBottom: '1px solid var(--color-border)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <button
          className={`tab ${activeTab === 'partidos' ? 'active' : ''}`}
          onClick={() => setActiveTab('partidos')}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Calendar size={16} /> Partidos y Fixture ({matches.length})
        </button>
        <button
          className={`tab ${activeTab === 'posiciones' ? 'active' : ''}`}
          onClick={() => setActiveTab('posiciones')}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Trophy size={16} /> Tabla de Posiciones
        </button>
        <button
          className={`tab ${activeTab === 'goleadores' ? 'active' : ''}`}
          onClick={() => setActiveTab('goleadores')}
          style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
        >
          <Target size={16} /> Tabla de Goleadores
        </button>
      </div>

      <ConfirmDialog
        isOpen={confirmDelete !== null}
        title="Eliminar Partido"
        message="¿Estás seguro de que querés eliminar este partido? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
        onConfirm={() => {
          if (confirmDelete) handleDelete(confirmDelete);
        }}
        onCancel={() => setConfirmDelete(null)}
      />

      {/* ========================================================
          PESTAÑA 1: LISTADO DE PARTIDOS
          ======================================================== */}
      {activeTab === 'partidos' && (
        <div className="admin-card">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Fecha y Hora</th>
                  <th>Categoría</th>
                  <th>Rival y Escudo</th>
                  <th>Condición / Estadio</th>
                  <th>Torneo</th>
                  <th>Resultado & Goles</th>
                  <th style={{ width: 140, textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {matches.map((m) => {
                  const scorersData = parseMatchScorers(m.notes);
                  const hasScorers = scorersData.canv_goals.length > 0;

                  return (
                    <tr key={m.id}>
                      <td>
                        <strong>{formatMatchDate(String(m.match_date))}</strong>
                      </td>
                      <td>
                        <span
                          className="status-badge"
                          style={{ background: '#f1f5f9', color: '#1e293b', fontWeight: 600 }}
                        >
                          {m.disciplina?.category || m.disciplina?.name || 'Fútbol'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {m.opponent_logo_url ? (
                            <img
                              src={m.opponent_logo_url}
                              alt={m.opponent_name}
                              style={{
                                width: 28,
                                height: 28,
                                objectFit: 'contain',
                                borderRadius: '50%',
                                border: '1px solid rgba(0,0,0,0.1)',
                                background: '#fff',
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: '50%',
                                background: 'var(--color-primary-muted)',
                                color: 'var(--color-primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 800,
                                fontSize: '0.8rem',
                              }}
                            >
                              {m.opponent_name.charAt(0)}
                            </div>
                          )}
                          <strong style={{ fontSize: '0.95rem' }}>{m.opponent_name}</strong>
                        </div>
                      </td>
                      <td>
                        <span className="admin-cell-muted">
                          {m.location === 'local' ? '🏠 Local' : '✈️ Visitante'}
                          {m.venue_name ? ` (${m.venue_name})` : ''}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                          {m.competition || 'Liga Federalense'}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <span
                            className={`status-badge status-badge--${
                              m.result === 'Pendiente' ? 'pendiente' : 'aprobado'
                            }`}
                            style={{ fontWeight: 700, width: 'fit-content' }}
                          >
                            {m.result}
                          </span>
                          {hasScorers && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                color: 'var(--color-text-muted)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                              }}
                              title={scorersData.canv_goals
                                .map((g) => `${g.player} ${g.minute}`)
                                .join(', ')}
                            >
                              ⚽{' '}
                              {scorersData.canv_goals
                                .map((g) => `${g.player.split(' ')[0]} ${g.minute}`)
                                .slice(0, 2)
                                .join(', ')}
                              {scorersData.canv_goals.length > 2 && '...'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div
                          className="admin-action-btns"
                          style={{ justifyContent: 'center', gap: '6px' }}
                        >
                          <button
                            className="btn btn-ghost btn-xs"
                            onClick={() => openEdit(m, true)}
                            title="Cargar resultado y autores de goles"
                            style={{
                              padding: '4px 6px',
                              fontSize: '0.75rem',
                              color: 'var(--color-primary)',
                              border: '1px solid var(--color-primary-light)',
                            }}
                          >
                            ⚽ Goles
                          </button>
                          <button
                            className="btn-edit"
                            onClick={() => openEdit(m)}
                            aria-label="Editar partido completo"
                            title="Editar partido completo"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            className="btn-reject"
                            onClick={() => setConfirmDelete(m.id)}
                            disabled={saving === `delete_${m.id}`}
                            aria-label="Eliminar partido"
                            title="Eliminar partido"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {matches.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <div className="admin-empty">
                        <div className="admin-empty-icon">
                          <Calendar size={42} />
                        </div>
                        <p
                          className="admin-empty-text"
                          style={{ fontWeight: 700, fontSize: '1.05rem' }}
                        >
                          No hay partidos registrados en la base de datos
                        </p>
                        <p
                          className="admin-empty-sub"
                          style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}
                        >
                          Podés crear tu primer encuentro con el botón "+ Cargar Partido" o cargar partidos de muestra con escudos y goles.
                        </p>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={handleSeedSampleMatches}
                          disabled={seeding}
                        >
                          <Trophy size={16} /> Cargar Partidos de Muestra
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          PESTAÑA 2: TABLA DE POSICIONES DEL TORNEO
          ======================================================== */}
      {activeTab === 'posiciones' && (
        <div className="admin-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-5)',
            }}
          >
            {/* Selector de Categoría */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                Categoría:
              </span>
              {['Primera División', 'Reserva (Sub 25)', 'Primera División Femenino'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`btn btn-xs ${
                    standingsCategory === cat ? 'btn-primary' : 'btn-outline'
                  }`}
                  onClick={() => setStandingsCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Acciones Rápidas */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSyncCanvStandings}
                title="Calcula automáticamente PJ, PG, PE, PP, GF, GC y Puntos de CANV según los partidos cargados"
              >
                ⚡ Sincronizar CANV desde Partidos
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveStandings}
                disabled={savingTournament}
              >
                <Check size={14} /> Guardar Cambios
              </button>
            </div>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table" style={{ fontSize: '0.9rem' }}>
              <thead>
                <tr>
                  <th style={{ width: 45, textAlign: 'center' }}>#</th>
                  <th>Equipo</th>
                  <th style={{ width: 60, textAlign: 'center' }}>PJ</th>
                  <th style={{ width: 60, textAlign: 'center' }}>PG</th>
                  <th style={{ width: 60, textAlign: 'center' }}>PE</th>
                  <th style={{ width: 60, textAlign: 'center' }}>PP</th>
                  <th style={{ width: 60, textAlign: 'center' }}>GF</th>
                  <th style={{ width: 60, textAlign: 'center' }}>GC</th>
                  <th style={{ width: 60, textAlign: 'center' }}>DG</th>
                  <th style={{ width: 75, textAlign: 'center' }}>PTS</th>
                </tr>
              </thead>
              <tbody>
                {filteredStandings.map((s, idx) => (
                  <tr
                    key={s.id}
                    style={
                      s.es_canv
                        ? {
                            background: 'rgba(229, 37, 33, 0.05)',
                            fontWeight: 700,
                            borderLeft: '4px solid var(--color-primary)',
                          }
                        : {}
                    }
                  >
                    <td style={{ textAlign: 'center' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 24,
                          height: 24,
                          borderRadius: '50%',
                          background: idx === 0 ? '#fef08a' : idx < 4 ? '#e2e8f0' : 'transparent',
                          color: idx === 0 ? '#854d0e' : '#334155',
                          fontWeight: 800,
                          fontSize: '0.8rem',
                        }}
                      >
                        {idx + 1}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {s.logo_url && (
                          <img
                            src={s.logo_url}
                            alt=""
                            style={{ width: 22, height: 22, objectFit: 'contain' }}
                          />
                        )}
                        <input
                          type="text"
                          className="admin-input"
                          value={s.equipo}
                          onChange={(e) => updateStandingField(s.id, 'equipo', e.target.value)}
                          style={{
                            padding: '4px 8px',
                            fontSize: '0.88rem',
                            fontWeight: s.es_canv ? 800 : 600,
                            maxWidth: 220,
                          }}
                        />
                        {s.es_canv && (
                          <span
                            className="status-badge"
                            style={{
                              background: 'var(--color-primary)',
                              color: '#fff',
                              fontSize: '0.68rem',
                            }}
                          >
                            CANV
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.pj}
                        onChange={(e) => updateStandingField(s.id, 'pj', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.pg}
                        onChange={(e) => updateStandingField(s.id, 'pg', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.pe}
                        onChange={(e) => updateStandingField(s.id, 'pe', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.pp}
                        onChange={(e) => updateStandingField(s.id, 'pp', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.gf}
                        onChange={(e) => updateStandingField(s.id, 'gf', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.gc}
                        onChange={(e) => updateStandingField(s.id, 'gc', Number(e.target.value))}
                        style={{ width: 50, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 700 }}>
                      <span
                        style={{
                          color: s.dg > 0 ? '#16a34a' : s.dg < 0 ? '#dc2626' : 'inherit',
                        }}
                      >
                        {s.dg > 0 ? `+${s.dg}` : s.dg}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={s.pts}
                        onChange={(e) => updateStandingField(s.id, 'pts', Number(e.target.value))}
                        style={{
                          width: 58,
                          textAlign: 'center',
                          padding: '4px',
                          fontWeight: 900,
                          fontSize: '0.95rem',
                          background: '#f8fafc',
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          PESTAÑA 3: TABLA DE GOLEADORES
          ======================================================== */}
      {activeTab === 'goleadores' && (
        <div className="admin-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-5)',
            }}
          >
            {/* Selector de Categoría */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-muted)' }}>
                Categoría:
              </span>
              {['Primera División', 'Reserva (Sub 25)', 'Primera División Femenino'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`btn btn-xs ${
                    scorersCategory === cat ? 'btn-primary' : 'btn-outline'
                  }`}
                  onClick={() => setScorersCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Acciones */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSyncCanvScorers}
                title="Suma automáticamente los goles anotados por jugadores de CANV en los partidos"
              >
                ⚡ Sincronizar desde Partidos
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveScorers}
                disabled={savingTournament}
              >
                <Check size={14} /> Guardar Cambios
              </button>
            </div>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 45, textAlign: 'center' }}>#</th>
                  <th>Jugador / Goleador</th>
                  <th>Equipo</th>
                  <th style={{ width: 85, textAlign: 'center' }}>Goles</th>
                  <th style={{ width: 85, textAlign: 'center' }}>Partidos</th>
                  <th style={{ width: 60, textAlign: 'center' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredScorers.map((sc, idx) => (
                  <tr
                    key={sc.id}
                    style={
                      sc.es_canv
                        ? {
                            background: 'rgba(229, 37, 33, 0.05)',
                            borderLeft: '4px solid var(--color-primary)',
                          }
                        : {}
                    }
                  >
                    <td style={{ textAlign: 'center', fontWeight: 800 }}>{idx + 1}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <input
                          type="text"
                          className="admin-input"
                          value={sc.jugador_nombre}
                          onChange={(e) =>
                            updateScorerField(sc.id, 'jugador_nombre', e.target.value)
                          }
                          style={{
                            padding: '4px 8px',
                            fontSize: '0.9rem',
                            fontWeight: 700,
                            maxWidth: 240,
                          }}
                        />
                        {sc.es_canv && (
                          <span
                            className="status-badge"
                            style={{
                              background: 'var(--color-primary)',
                              color: '#fff',
                              fontSize: '0.68rem',
                            }}
                          >
                            CANV
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="admin-input"
                        value={sc.equipo}
                        onChange={(e) => updateScorerField(sc.id, 'equipo', e.target.value)}
                        style={{ padding: '4px 8px', fontSize: '0.85rem', maxWidth: 200 }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={sc.goles}
                        onChange={(e) =>
                          updateScorerField(sc.id, 'goles', Number(e.target.value))
                        }
                        style={{
                          width: 60,
                          textAlign: 'center',
                          padding: '4px',
                          fontWeight: 900,
                          fontSize: '1rem',
                          color: 'var(--color-primary)',
                        }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <input
                        type="number"
                        className="admin-input"
                        value={sc.partidos}
                        onChange={(e) =>
                          updateScorerField(sc.id, 'partidos', Number(e.target.value))
                        }
                        style={{ width: 60, textAlign: 'center', padding: '4px' }}
                      />
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn-reject"
                        onClick={() =>
                          setScorers((prev) => prev.filter((item) => item.id !== sc.id))
                        }
                        title="Eliminar goleador de la tabla"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL CREAR / EDITAR PARTIDO CON ESCUDO Y GOLEADORES
          ======================================================== */}
      <AdminModal
        isOpen={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Editar Partido y Goleadores' : 'Nuevo Partido Oficial'}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* Categoría / Disciplina */}
          <div className="admin-field">
            <label className="admin-label">Disciplina / Categoría *</label>
            <select
              className="admin-input"
              value={form.disciplina_id}
              onChange={(e) => setForm((f) => ({ ...f, disciplina_id: e.target.value }))}
            >
              {disciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.category ? `— ${d.category}` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Equipo Rival y Presets */}
          <div className="admin-field">
            <label className="admin-label">Equipo Rival *</label>
            <input
              className="admin-input"
              value={form.opponent_name}
              onChange={(e) => setForm((f) => ({ ...f, opponent_name: e.target.value }))}
              placeholder="Ej: Club Atlético Pilar, Sportivo Belgrano, etc."
            />

            {/* Presets rápidos de rivales */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', alignSelf: 'center' }}>
                Sugeridos:
              </span>
              {PRESET_OPPONENTS.map((opp) => (
                <button
                  key={opp.name}
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      opponent_name: opp.name,
                      opponent_logo_url: opp.logo || f.opponent_logo_url,
                    }))
                  }
                >
                  {opp.name}
                </button>
              ))}
            </div>
          </div>

          {/* Escudo / Logo del Rival */}
          <div className="admin-field">
            <label className="admin-label">Escudo / Logo del Rival</label>
            <ImageUpload
              bucket="sponsors"
              value={form.opponent_logo_url}
              onChange={(url) => setForm((f) => ({ ...f, opponent_logo_url: url }))}
              label=""
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Podés subir una imagen o pegar una URL directa. Se verá en la tabla y en el fixture.
            </p>
          </div>

          {/* Fecha y Hora */}
          <div className="admin-field">
            <label className="admin-label">Fecha y Hora del Encuentro *</label>
            <input
              type="datetime-local"
              className="admin-input"
              value={form.match_date}
              onChange={(e) => setForm((f) => ({ ...f, match_date: e.target.value }))}
            />
          </div>

          {/* Condición y Estadio */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div className="admin-field">
              <label className="admin-label">Condición</label>
              <select
                className="admin-input"
                value={form.location}
                onChange={(e) => {
                  const loc = e.target.value as 'local' | 'visitante';
                  setForm((f) => ({
                    ...f,
                    location: loc,
                    venue_name:
                      loc === 'local' && (!f.venue_name || f.venue_name === '')
                        ? 'Estadio C.A.N.V.'
                        : f.venue_name,
                  }));
                }}
              >
                <option value="local">🏠 Local</option>
                <option value="visitante">✈️ Visitante</option>
              </select>
            </div>
            <div className="admin-field">
              <label className="admin-label">Cancha / Estadio</label>
              <input
                className="admin-input"
                value={form.venue_name}
                onChange={(e) => setForm((f) => ({ ...f, venue_name: e.target.value }))}
                placeholder="Ej: Estadio C.A.N.V."
              />
            </div>
          </div>

          {/* Torneo */}
          <div className="admin-field">
            <label className="admin-label">Torneo / Competición</label>
            <input
              className="admin-input"
              value={form.competition}
              onChange={(e) => setForm((f) => ({ ...f, competition: e.target.value }))}
              placeholder="Ej: Liga Federalense de Fútbol, Torneo Apertura 2026"
            />
          </div>

          {/* Resultado */}
          <div className="admin-field">
            <label className="admin-label">Resultado del Partido</label>
            <input
              id="match-result-input"
              className="admin-input"
              value={form.result}
              onChange={(e) => setForm((f) => ({ ...f, result: e.target.value }))}
              placeholder="Ej: Pendiente, 2-1, 0-0, 3-0"
            />
            {/* Botones rápidos de resultado */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              {['Pendiente', '1-0', '2-1', '2-0', '3-0', '1-1', '0-0', '0-1', 'Suspendido'].map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{
                      fontSize: '0.72rem',
                      padding: '2px 8px',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                    onClick={() => setForm((f) => ({ ...f, result: preset }))}
                  >
                    {preset}
                  </button>
                ),
              )}
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Dejá <strong>"Pendiente"</strong> si aún no se jugó. Para partidos finalizados, poné el marcador en formato <strong>Local - Visitante</strong> (ej: 2-1).
            </p>
          </div>

          {/* ========================================================
              SECCIÓN: AUTORES DE GOLES (CANV Y RIVAL)
              ======================================================== */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 'var(--radius-lg)',
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '1.1rem' }}>⚽</span>
              <strong style={{ fontSize: '0.95rem', color: '#1e293b' }}>
                Registro de Goleadores del Partido
              </strong>
            </div>

            {/* Goles de C.A.N.V. */}
            <div>
              <label
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--color-primary)',
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                Goles de C.A.N.V.:
              </label>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {activeDisciplinePlayers.length > 0 ? (
                  <select
                    className="admin-input"
                    value={goalPlayer}
                    onChange={(e) => setGoalPlayer(e.target.value)}
                    style={{ flex: 2, minWidth: 150 }}
                  >
                    <option value="">Seleccionar jugador de CANV...</option>
                    {activeDisciplinePlayers.map((p) => (
                      <option key={p.id} value={p.full_name}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="admin-input"
                    value={goalPlayer}
                    onChange={(e) => setGoalPlayer(e.target.value)}
                    placeholder="Nombre del jugador de CANV"
                    style={{ flex: 2, minWidth: 150 }}
                  />
                )}

                <input
                  className="admin-input"
                  value={goalMinute}
                  onChange={(e) => setGoalMinute(e.target.value)}
                  placeholder="Minuto (ej: 34')"
                  style={{ width: 100 }}
                />

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAddCanvGoal}
                >
                  <Plus size={14} /> Sumar Gol
                </button>
              </div>

              {/* Lista de goles CANV sumados */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                {form.canv_goals.map((g, idx) => (
                  <span
                    key={idx}
                    style={{
                      background: 'rgba(229, 37, 33, 0.1)',
                      color: 'var(--color-primary)',
                      border: '1px solid rgba(229, 37, 33, 0.25)',
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    ⚽ {g.player} {g.minute && `(${g.minute})`}
                    <button
                      type="button"
                      onClick={() => handleRemoveCanvGoal(idx)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        padding: 0,
                        fontWeight: 900,
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Goles del Rival */}
            <div style={{ marginTop: 'var(--space-2)' }}>
              <label
                style={{
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: 'var(--color-text-muted)',
                  display: 'block',
                  marginBottom: '4px',
                }}
              >
                Goles del Rival ({form.opponent_name || 'Rival'}):
              </label>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <input
                  className="admin-input"
                  value={oppGoalPlayer}
                  onChange={(e) => setOppGoalPlayer(e.target.value)}
                  placeholder="Autor gol rival (opcional)"
                  style={{ flex: 2, minWidth: 150 }}
                />
                <input
                  className="admin-input"
                  value={oppGoalMinute}
                  onChange={(e) => setOppGoalMinute(e.target.value)}
                  placeholder="Minuto (ej: 58')"
                  style={{ width: 100 }}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleAddOppGoal}
                >
                  <Plus size={14} /> Gol Rival
                </button>
              </div>

              {/* Lista de goles Rival */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                {form.opponent_goals.map((g, idx) => (
                  <span
                    key={idx}
                    style={{
                      background: '#f1f5f9',
                      color: '#475569',
                      border: '1px solid #cbd5e1',
                      padding: '3px 8px',
                      borderRadius: 'var(--radius-full)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    ⚽ {g.player} {g.minute && `(${g.minute})`}
                    <button
                      type="button"
                      onClick={() => handleRemoveOppGoal(idx)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'inherit',
                        cursor: 'pointer',
                        padding: 0,
                        fontWeight: 900,
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Observaciones adicionales */}
            <div style={{ marginTop: 'var(--space-2)' }}>
              <label
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  color: 'var(--color-text-muted)',
                  display: 'block',
                  marginBottom: '2px',
                }}
              >
                Observaciones / Resumen del partido:
              </label>
              <textarea
                className="admin-input"
                rows={2}
                value={form.match_notes}
                onChange={(e) => setForm((f) => ({ ...f, match_notes: e.target.value }))}
                placeholder="Ej: Definición agónica en el segundo tiempo con gran marco de público."
                style={{ fontSize: '0.85rem' }}
              />
            </div>
          </div>

          {/* Botones Acciones Modal */}
          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-4)',
            }}
          >
            <button className="btn btn-outline" onClick={() => setShowForm(false)}>
              Cancelar
            </button>
            <button
              className="btn btn-primary"
              onClick={handleSave}
              disabled={saving === 'save'}
            >
              {saving === 'save' ? 'Guardando...' : editing ? 'Guardar Cambios' : 'Crear Partido'}
            </button>
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
