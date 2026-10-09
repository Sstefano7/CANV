import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../../lib/db';
import { logAdminError } from '../../lib/adminUtils';
import AdminModal from '../../components/admin/AdminModal';
import { useToast } from '../../components/admin/AdminToast';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import ImageUpload from '../../components/admin/ImageUpload';
import { formatMatchDate } from '../../utils/dateUtils';
import { Calendar, Edit, Trash2, Trophy, Check, Plus, Target } from '../../icons';
import { useAuth } from '../../context/AuthContext';
import { logAuditEvent } from '../../lib/auditService';
import {
  parseMatchScorers,
  serializeMatchScorers,
  fetchTournaments,
  persistTournaments,
  fetchScorers,
  persistScorers,
  createNewTournament,
  syncTournamentWithMatches,
  STANDARD_REGIONAL_CLUBS,
  INITIAL_TOURNAMENTS,
  TOURNAMENT_CATEGORIES,
  FORMAT_PRESETS,
  SCORERS_DISPLAY_OPTIONS,
  type TournamentFormat,
  isSameCategory,
  type MatchGoal,
  type ScorerRow,
  type Tournament,
  type TournamentTeam,
} from '../../lib/tournamentService';
import TarjetasAdminTab from '../../components/admin/TarjetasAdminTab';
import FixtureBulkImportModal from '../../components/admin/FixtureBulkImportModal';
import { primeraDivision2026Standings } from '../../data/primeraDivision2026Standings';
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

// Rivales habituales de la Liga Federalense para sugerir con 1 clic (con sus escudos)
const PRESET_OPPONENTS = [
  { name: '4 Hachazos', logo: '/images/escudos/4-hachazos.png' },
  { name: 'Ateneo', logo: '/images/escudos/Ateneo.png' },
  { name: 'Defensores', logo: '/images/escudos/Defensores.png' },
  { name: 'Dieguito', logo: '/images/escudos/Dieguito.png' },
  { name: 'El Silbido', logo: '/images/escudos/el-silbido.png' },
  { name: 'Itatí', logo: '/images/escudos/Itati.png' },
  { name: 'Las Delicias', logo: '/images/escudos/las-delicias.png' },
  { name: 'Las Flores', logo: '/images/escudos/las-flores.png' },
  { name: 'Malvinas', logo: '/images/escudos/Malvinas.png' },
  { name: 'Talleres', logo: '/images/escudos/Talleres.png' },
];

function toDatetimeLocal(val: string | number | Date | null | undefined): string {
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
  const { user, isSuperAdmin, isDelegado, delegatedCategory, delegatedRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canMatches = !isDelegado || delegatedRole?.permissions.matches !== false;
  const canStandings = !isDelegado || delegatedRole?.permissions.standings !== false;
  const canScorers = !isDelegado || delegatedRole?.permissions.scorers !== false;
  const canCards = !isDelegado || delegatedRole?.permissions.cards !== false;

  const tabParam = searchParams.get('tab');
  const initialTab =
    tabParam === 'tarjetas' && canCards
      ? 'tarjetas'
      : (tabParam === 'posiciones' || tabParam === 'torneos') && canStandings
        ? 'posiciones'
        : tabParam === 'goleadores' && canScorers
          ? 'goleadores'
          : canMatches
            ? 'partidos'
            : canStandings
              ? 'posiciones'
              : canScorers
                ? 'goleadores'
                : 'tarjetas';

  const [activeTab, setActiveTab] = useState<'partidos' | 'posiciones' | 'goleadores' | 'tarjetas'>(
    initialTab,
  );

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'tarjetas' && canCards) setActiveTab('tarjetas');
    else if ((t === 'posiciones' || t === 'torneos') && canStandings) setActiveTab('posiciones');
    else if (t === 'goleadores' && canScorers) setActiveTab('goleadores');
    else if (t === 'partidos' && canMatches) setActiveTab('partidos');
  }, [searchParams, canMatches, canStandings, canScorers, canCards]);

  useEffect(() => {
    if (isDelegado) {
      if (activeTab === 'partidos' && !canMatches) {
        setActiveTab(canStandings ? 'posiciones' : canScorers ? 'goleadores' : 'tarjetas');
      } else if (activeTab === 'posiciones' && !canStandings) {
        setActiveTab(canMatches ? 'partidos' : canScorers ? 'goleadores' : 'tarjetas');
      } else if (activeTab === 'goleadores' && !canScorers) {
        setActiveTab(canMatches ? 'partidos' : canStandings ? 'posiciones' : 'tarjetas');
      } else if (activeTab === 'tarjetas' && !canCards) {
        setActiveTab(canMatches ? 'partidos' : canStandings ? 'posiciones' : 'goleadores');
      }
    }
  }, [isDelegado, canMatches, canStandings, canScorers, canCards, activeTab]);

  // Partidos
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [disciplines, setDisciplines] = useState<DisciplineItem[]>([]);
  const [players, setPlayers] = useState<PlayerItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [showBulkImport, setShowBulkImport] = useState(false);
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

  // Torneos y Posiciones
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');
  const [scorers, setScorers] = useState<ScorerRow[]>([]);
  const [standingsCategory, setStandingsCategory] = useState('Primera División');
  const [scorersCategory, setScorersCategory] = useState('Primera División');
  const [savingTournament, setSavingTournament] = useState(false);

  // Modales de Torneo y Equipo
  const [showCreateTournamentModal, setShowCreateTournamentModal] = useState(false);
  const [newTournamentForm, setNewTournamentForm] = useState({
    nombre: '',
    temporada: String(new Date().getFullYear()),
    categoria: 'Primera División',
    is_active: true,
    initialMode: 'official' as 'official' | 'canv_only' | 'empty',
    formato: 'todos_contra_todos' as TournamentFormat,
    reglas_clasificacion: 'Los 4 primeros clasifican a Play-offs / Semifinales',
    cantidad_clasificados: 4,
    mostrar_goleadores_top: 10,
    grupos: 'Zona A, Zona B',
  });

  const [showEditTournamentModal, setShowEditTournamentModal] = useState(false);
  const [editTournamentForm, setEditTournamentForm] = useState({
    id: '',
    nombre: '',
    temporada: String(new Date().getFullYear()),
    categoria: 'Primera División',
    is_active: true,
    formato: 'todos_contra_todos' as TournamentFormat,
    reglas_clasificacion: '',
    cantidad_clasificados: 4,
    mostrar_goleadores_top: 10,
    grupos: 'Zona A, Zona B',
  });

  const [adminZoneFilter, setAdminZoneFilter] = useState<'todas' | string>('todas');

  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [teamForm, setTeamForm] = useState({
    nombre: '',
    logo_url: '',
    es_canv: false,
    grupo: 'Zona A',
    pj: 0,
    pg: 0,
    pe: 0,
    pp: 0,
    gf: 0,
    gc: 0,
  });

  const [editingTeamLogo, setEditingTeamLogo] = useState<{
    id: string;
    nombre: string;
    logo_url: string;
  } | null>(null);
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState<{
    tournamentId: string;
    teamId: string;
    teamName: string;
  } | null>(null);

  // Modal de Nuevo Goleador
  const [showAddScorerModal, setShowAddScorerModal] = useState(false);
  const [addScorerForm, setAddScorerForm] = useState({
    jugador_nombre: '',
    equipo: 'C.A. Nueva Vizcaya',
    equipo_personalizado: '',
    goles: 1,
    partidos: 1,
    es_canv: true,
    categoria: 'Primera División',
  });

  // Carga inicial
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        { data: mData, error: mError },
        { data: dData, error: dError },
        { data: pData },
        tournamentsData,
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
        fetchTournaments(),
        fetchScorers(),
      ]);

      if (mError) logAdminError('cargar partidos', mError);
      if (dError) logAdminError('cargar disciplinas', dError);
      if (mData) setMatches(mData);
      if (dData) setDisciplines(dData);
      if (pData) setPlayers(pData);
      if (tournamentsData) {
        setTournaments(tournamentsData);
      }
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

  // Forzar categoría si el usuario es delegado
  useEffect(() => {
    if (isDelegado && delegatedCategory) {
      setStandingsCategory(delegatedCategory);
      setScorersCategory(delegatedCategory);
      setNewTournamentForm((f) => ({ ...f, categoria: delegatedCategory }));
      setAddScorerForm((f) => ({ ...f, categoria: delegatedCategory }));
    }
  }, [isDelegado, delegatedCategory]);

  const availableDisciplines =
    isDelegado && delegatedCategory
      ? disciplines.filter((d) => isSameCategory(d.category || d.name, delegatedCategory))
      : disciplines;

  const visibleMatches =
    isDelegado && delegatedCategory
      ? matches.filter((m) =>
          isSameCategory(m.disciplina?.category || m.disciplina?.name, delegatedCategory),
        )
      : matches;

  // Jugadores filtrados para la disciplina seleccionada en el formulario
  const activeDisciplinePlayers = players.filter(
    (p) => !form.disciplina_id || p.disciplina_id === form.disciplina_id,
  );

  const openCreate = () => {
    const defaultDiscId = availableDisciplines[0]?.id || disciplines[0]?.id || '';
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

    const payload: {
      disciplina_id: string;
      opponent_name: string;
      opponent_logo_url: string | null;
      match_date: string;
      location: 'local' | 'visitante';
      venue_name: string | null;
      result: string;
      home_score: number | null;
      away_score: number | null;
      competition: string;
      notes: string;
      updated_at: string;
    } = {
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
    } catch (err) {
      toast('Error al guardar: ' + (err instanceof Error ? err.message : String(err)), 'error');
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
    } catch (err) {
      toast('Error al eliminar: ' + (err instanceof Error ? err.message : String(err)), 'error');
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
        opponent_name: 'Dieguito',
        opponent_logo_url: '/images/escudos/Dieguito.png',
        match_date: new Date(Date.now() + 86400000 * 3).toISOString(),
        location: 'local',
        venue_name: 'Estadio C.A.N.V.',
        result: 'Pendiente',
        competition: 'Liga Federalense de Fútbol',
        is_featured: true,
      },
      {
        disciplina_id: dReserva,
        opponent_name: 'Talleres',
        opponent_logo_url: '/images/escudos/Talleres.png',
        match_date: new Date(Date.now() + 86400000 * 5).toISOString(),
        location: 'visitante',
        venue_name: 'Cancha Talleres',
        result: 'Pendiente',
        competition: 'Torneo Oficial Reserva Sub-25',
      },
      {
        disciplina_id: dFemenino,
        opponent_name: 'Defensores',
        opponent_logo_url: '/images/escudos/Defensores.png',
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
          opponent_goals: [{ player: 'Luciana Cardozo', minute: "38'", is_canv: false }],
          notes: 'Gran victoria con doblete de Florencia Acosta.',
        }),
      },
      {
        disciplina_id: dPrimera,
        opponent_name: 'El Silbido',
        opponent_logo_url: '/images/escudos/el-silbido.png',
        match_date: new Date(Date.now() - 86400000 * 8).toISOString(),
        location: 'visitante',
        venue_name: 'Estadio El Silbido',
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
    } catch (err) {
      toast(
        'Error al importar fixture: ' + (err instanceof Error ? err.message : String(err)),
        'error',
      );
    } finally {
      setSeeding(false);
    }
  };

  // ------------------------------------------------------------
  // GESTIÓN DE TORNEOS Y EQUIPOS
  // ------------------------------------------------------------
  const categoryTournaments = tournaments.filter((t) =>
    isSameCategory(t.categoria, standingsCategory),
  );
  const activeTournament =
    categoryTournaments.find((t) => t.id === selectedTournamentId) ||
    categoryTournaments.find((t) => t.is_active) ||
    categoryTournaments[0];

  // Auto-aprovisionar torneo oficial si no existe ninguno para la categoría actual
  useEffect(() => {
    if (!loading && tournaments.length > 0 && categoryTournaments.length === 0) {
      const initCat = INITIAL_TOURNAMENTS.find((it) =>
        isSameCategory(it.categoria, standingsCategory),
      );
      if (initCat) {
        const updated = [...tournaments, initCat];
        setTournaments(updated);
        setSelectedTournamentId(initCat.id);
        persistTournaments(updated).catch(console.error);
      }
    }
  }, [loading, tournaments, categoryTournaments.length, standingsCategory]);

  // Crear un nuevo torneo
  const handleCreateTournament = async () => {
    if (!newTournamentForm.nombre.trim()) {
      toast('Ingresá el nombre del torneo (ej: Torneo Oficial Apertura 2026).', 'error');
      return;
    }

    const gruposArray = newTournamentForm.grupos
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean);

    const newT = createNewTournament({
      nombre: newTournamentForm.nombre,
      temporada: newTournamentForm.temporada,
      categoria: newTournamentForm.categoria,
      is_active: newTournamentForm.is_active,
      formato: newTournamentForm.formato,
      reglas_clasificacion: newTournamentForm.reglas_clasificacion,
      cantidad_clasificados: Number(newTournamentForm.cantidad_clasificados) || 4,
      mostrar_goleadores_top: Number(newTournamentForm.mostrar_goleadores_top),
      grupos: gruposArray.length > 0 ? gruposArray : ['Zona A', 'Zona B'],
      initialMode: newTournamentForm.initialMode,
    });

    let updatedTournaments = tournaments.map((old) => {
      if (newTournamentForm.is_active && old.categoria === newTournamentForm.categoria) {
        return { ...old, is_active: false };
      }
      return old;
    });

    updatedTournaments = [newT, ...updatedTournaments];
    setTournaments(updatedTournaments);
    setStandingsCategory(newT.categoria);
    setSelectedTournamentId(newT.id);
    setShowCreateTournamentModal(false);

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast(
        `Torneo "${newT.nombre} (${newT.temporada})" creado con ${newT.equipos.length} equipos para ${newT.categoria}.`,
        'success',
      );
      await logAuditEvent({
        action: 'CREAR_TORNEO',
        entity: 'torneos',
        entity_id: newT.id,
        details: {
          nombre: newT.nombre,
          categoria: newT.categoria,
          temporada: newT.temporada,
          formato: newT.formato,
          equipos: newT.equipos.length,
        },
        user: user ? { id: user.id, email: user.email } : null,
      });
    } else {
      toast('Error al persistir el torneo en la base de datos.', 'error');
    }
  };

  // Abrir modal de edición de formato y reglas del torneo activo
  const openEditTournament = (t: Tournament) => {
    setEditTournamentForm({
      id: t.id,
      nombre: t.nombre,
      temporada: t.temporada,
      categoria: t.categoria,
      is_active: t.is_active,
      formato: t.formato || 'todos_contra_todos',
      reglas_clasificacion: t.reglas_clasificacion || '',
      cantidad_clasificados: t.cantidad_clasificados ?? 4,
      mostrar_goleadores_top: t.mostrar_goleadores_top ?? 10,
      grupos: t.grupos && t.grupos.length > 0 ? t.grupos.join(', ') : 'Zona A, Zona B',
    });
    setShowEditTournamentModal(true);
  };

  // Guardar edición de formato y reglas del torneo
  const handleUpdateTournament = async () => {
    if (!editTournamentForm.nombre.trim()) {
      toast('Ingresá el nombre del torneo.', 'error');
      return;
    }

    const gruposArray = editTournamentForm.grupos
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean);

    const updatedTournaments = tournaments.map((t) => {
      if (t.id !== editTournamentForm.id) {
        if (
          editTournamentForm.is_active &&
          isSameCategory(t.categoria, editTournamentForm.categoria)
        ) {
          return { ...t, is_active: false };
        }
        return t;
      }
      return {
        ...t,
        nombre: editTournamentForm.nombre.trim(),
        temporada: editTournamentForm.temporada.trim(),
        is_active: editTournamentForm.is_active,
        formato: editTournamentForm.formato,
        reglas_clasificacion: editTournamentForm.reglas_clasificacion.trim(),
        cantidad_clasificados: Number(editTournamentForm.cantidad_clasificados) || 4,
        mostrar_goleadores_top: Number(editTournamentForm.mostrar_goleadores_top),
        grupos: gruposArray.length > 0 ? gruposArray : ['Zona A', 'Zona B'],
        updated_at: new Date().toISOString(),
      };
    });

    setTournaments(updatedTournaments);
    setShowEditTournamentModal(false);

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);

    if (ok) {
      toast('Formato y reglas del torneo actualizados con éxito.', 'success');
      await logAuditEvent({
        action: 'ACTUALIZAR_FORMATO_TORNEO',
        entity: 'torneos',
        entity_id: editTournamentForm.id,
        details: {
          nombre: editTournamentForm.nombre,
          formato: editTournamentForm.formato,
          reglas: editTournamentForm.reglas_clasificacion,
          clasificados: editTournamentForm.cantidad_clasificados,
          goleadores_top: editTournamentForm.mostrar_goleadores_top,
        },
        user: user ? { id: user.id, email: user.email } : null,
      });
    } else {
      toast('Error al guardar los cambios del torneo.', 'error');
    }
  };

  // Agregar equipo al torneo activo
  const handleAddTeam = async () => {
    if (!activeTournament) {
      toast('Primero debés tener un torneo seleccionado para esta categoría.', 'error');
      return;
    }
    if (!teamForm.nombre.trim()) {
      toast('Ingresá el nombre del club o equipo.', 'error');
      return;
    }

    const pg = Number(teamForm.pg) || 0;
    const pe = Number(teamForm.pe) || 0;
    const pp = Number(teamForm.pp) || 0;
    const gf = Number(teamForm.gf) || 0;
    const gc = Number(teamForm.gc) || 0;
    const pj = Number(teamForm.pj) || pg + pe + pp;
    const dg = gf - gc;
    const pts = pg * 3 + pe;

    const newTeam: TournamentTeam = {
      id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      nombre: teamForm.nombre.trim(),
      logo_url: teamForm.logo_url.trim() || undefined,
      es_canv: teamForm.es_canv,
      grupo:
        activeTournament.formato === 'fase_grupos' ? teamForm.grupo?.trim() || 'Zona A' : undefined,
      pj,
      pg,
      pe,
      pp,
      gf,
      gc,
      dg,
      pts,
    };

    const updatedTournaments = tournaments.map((t) => {
      if (t.id !== activeTournament.id) return t;
      return {
        ...t,
        equipos: [...t.equipos, newTeam],
        updated_at: new Date().toISOString(),
      };
    });

    setTournaments(updatedTournaments);
    setShowAddTeamModal(false);
    setTeamForm({
      nombre: '',
      logo_url: '',
      es_canv: false,
      grupo: 'Zona A',
      pj: 0,
      pg: 0,
      pe: 0,
      pp: 0,
      gf: 0,
      gc: 0,
    });

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast(`Equipo "${newTeam.nombre}" agregado con éxito al torneo.`, 'success');
    } else {
      toast('Error al guardar el equipo.', 'error');
    }
  };

  // Actualizar un campo de un equipo en el torneo activo
  const updateTeamField = (
    tournamentId: string,
    teamId: string,
    field: keyof TournamentTeam,
    val: TournamentTeam[keyof TournamentTeam],
  ) => {
    setTournaments((prev) =>
      prev.map((t) => {
        if (t.id !== tournamentId) return t;
        const newTeams = t.equipos.map((team) => {
          if (team.id !== teamId) return team;
          const updated = { ...team, [field]: val };
          if (['pg', 'pe', 'pp', 'gf', 'gc'].includes(field as string)) {
            const pg = Number(updated.pg) || 0;
            const pe = Number(updated.pe) || 0;
            const pp = Number(updated.pp) || 0;
            const gf = Number(updated.gf) || 0;
            const gc = Number(updated.gc) || 0;
            updated.pj = pg + pe + pp;
            updated.dg = gf - gc;
            updated.pts = pg * 3 + pe;
          }
          return updated;
        });
        return { ...t, equipos: newTeams, updated_at: new Date().toISOString() };
      }),
    );
  };

  // Guardar cambios en todos los torneos y sincronizar tabla de posiciones
  const handleSaveTournaments = async () => {
    setSavingTournament(true);
    const ok = await persistTournaments(tournaments);
    setSavingTournament(false);
    if (ok) {
      toast('Torneos y tabla de posiciones guardados con éxito en la base de datos.', 'success');
      await logAuditEvent({
        action: 'ACTUALIZAR_TORNEOS',
        entity: 'torneos',
        entity_id: activeTournament?.id || 'posiciones',
        details: { categoria: standingsCategory, torneo: activeTournament?.nombre },
        user: user ? { id: user.id, email: user.email } : null,
      });
    } else {
      toast('Error al guardar torneos y posiciones en la base de datos.', 'error');
    }
  };

  // Sincronizar estadísticas del torneo activo desde los partidos jugados en el fixture
  const handleSyncTournamentFromMatches = async () => {
    if (!activeTournament) {
      toast('No hay un torneo activo seleccionado para sincronizar.', 'info');
      return;
    }

    const matchesData = matches.map((m) => ({
      category: m.disciplina?.category,
      opponent_name: m.opponent_name,
      result: m.result,
      location: m.location,
      home_score: m.home_score,
      away_score: m.away_score,
    }));

    const synced = syncTournamentWithMatches(activeTournament, matchesData);

    const updatedTournaments = tournaments.map((t) => (t.id === activeTournament.id ? synced : t));
    setTournaments(updatedTournaments);

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast(
        `Estadísticas de "${activeTournament.nombre}" sincronizadas con los resultados cargados en el fixture.`,
        'success',
      );
    } else {
      toast('Error al guardar la sincronización.', 'error');
    }
  };

  const handleApplyPrimeraDivisionStandings = async () => {
    if (!activeTournament || !isSameCategory(activeTournament.categoria, 'Primera División')) {
      toast('Seleccioná el torneo de Primera División para cargar esta tabla.', 'info');
      return;
    }

    const existingTeams = new Map(
      activeTournament.equipos.map((team) => [team.nombre.trim().toLocaleLowerCase(), team]),
    );
    const updatedTournament: Tournament = {
      ...activeTournament,
      equipos: primeraDivision2026Standings.map((standing, index) => {
        const existing = existingTeams.get(standing.nombre.toLocaleLowerCase());
        const preset = STANDARD_REGIONAL_CLUBS.find((club) => club.nombre === standing.nombre);
        return {
          ...standing,
          id: existing?.id || `primera-2026-${index + 1}`,
          logo_url: existing?.logo_url || preset?.logo_url,
          grupo: existing?.grupo,
        };
      }),
      updated_at: new Date().toISOString(),
    };
    const updatedTournaments = tournaments.map((t) =>
      t.id === activeTournament.id ? updatedTournament : t,
    );

    setTournaments(updatedTournaments);
    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast('Tabla general de Primera División cargada hasta Fecha 11.', 'success');
      await logAuditEvent({
        action: 'CARGAR_TABLA_GENERAL',
        entity: 'torneos',
        entity_id: activeTournament.id,
        details: { categoria: 'Primera División', fecha: 11, equipos: primeraDivision2026Standings.length },
        user: user ? { id: user.id, email: user.email } : null,
      });
    } else {
      toast('No se pudo guardar la tabla general de Primera División.', 'error');
    }
  };

  // Eliminar equipo de un torneo
  const handleDeleteTeam = async (tournamentId: string, teamId: string, teamName: string) => {
    const updatedTournaments = tournaments.map((t) => {
      if (t.id !== tournamentId) return t;
      return {
        ...t,
        equipos: t.equipos.filter((eq) => eq.id !== teamId),
        updated_at: new Date().toISOString(),
      };
    });

    setTournaments(updatedTournaments);
    setConfirmDeleteTeam(null);

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast(`Equipo "${teamName}" eliminado del torneo.`, 'success');
    } else {
      toast('Error al guardar cambios.', 'error');
    }
  };

  // Activar torneo como el oficial de su categoría
  const handleToggleActiveTournament = async (tournamentId: string) => {
    const updatedTournaments = tournaments.map((t) => {
      if (t.id === tournamentId) {
        return { ...t, is_active: true };
      }
      if (t.categoria === standingsCategory) {
        return { ...t, is_active: false };
      }
      return t;
    });

    setTournaments(updatedTournaments);
    setSelectedTournamentId(tournamentId);

    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast('Torneo activado como oficial para la categoría.', 'success');
    }
  };

  // Cargar los 8 clubes regionales estándar en el torneo activo
  const handleSeedStandardClubsIntoActive = async () => {
    if (!activeTournament) return;
    const officialTeams = STANDARD_REGIONAL_CLUBS.map((club, idx) => ({
      id: `team-${idx + 1}-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      nombre: club.nombre,
      logo_url: club.logo_url,
      es_canv: !!club.es_canv,
      pj: 0,
      pg: 0,
      pe: 0,
      pp: 0,
      gf: 0,
      gc: 0,
      dg: 0,
      pts: 0,
    }));

    const updatedTournaments = tournaments.map((t) => {
      if (t.id !== activeTournament.id) return t;
      return { ...t, equipos: officialTeams, updated_at: new Date().toISOString() };
    });

    setTournaments(updatedTournaments);
    setSavingTournament(true);
    const ok = await persistTournaments(updatedTournaments);
    setSavingTournament(false);
    if (ok) {
      toast('8 clubes de la Liga Federalense cargados con sus escudos oficiales.', 'success');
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

    const updatedScorers = [...scorers];
    entries.forEach(([name, count]) => {
      const idx = updatedScorers.findIndex(
        (s) =>
          s.categoria === scorersCategory && s.jugador_nombre.toLowerCase() === name.toLowerCase(),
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

  // Crear un nuevo goleador manualmente
  const handleCreateScorer = async (e: React.FormEvent) => {
    e.preventDefault();
    const playerName = addScorerForm.jugador_nombre.trim();
    if (!playerName) {
      toast('Por favor ingresá el nombre del jugador/goleador.', 'info');
      return;
    }

    const teamName =
      addScorerForm.equipo === '__otro__'
        ? addScorerForm.equipo_personalizado.trim() || 'Club Regional'
        : addScorerForm.equipo;

    const club = STANDARD_REGIONAL_CLUBS.find(
      (c) => c.nombre.toLowerCase().trim() === teamName.toLowerCase().trim(),
    );
    const isCanv =
      addScorerForm.es_canv ||
      teamName.toLowerCase().includes('vizcaya') ||
      teamName.toLowerCase().includes('canv');
    const logoUrl = club?.logo_url || (isCanv ? '/escudo.png' : undefined);

    const targetCat = addScorerForm.categoria || scorersCategory;
    const tourn = tournaments.find((t) => isSameCategory(t.categoria, targetCat));
    const tournamentTitle = tourn ? `${tourn.nombre} ${tourn.temporada}` : 'Liga Federalense 2026';

    const newScorer: ScorerRow = {
      id: `sc-custom-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      posicion: 99,
      jugador_nombre: playerName,
      equipo: teamName,
      equipo_logo_url: logoUrl,
      goles: Math.max(0, Number(addScorerForm.goles) || 0),
      partidos: Math.max(0, Number(addScorerForm.partidos) || 0),
      es_canv: isCanv,
      categoria: targetCat,
      torneo: tournamentTitle,
    };

    // Reordenar categoría por goles descendente
    const updated = [...scorers, newScorer];
    const inCat = updated
      .filter((s) => isSameCategory(s.categoria, targetCat))
      .sort((a, b) => b.goles - a.goles)
      .map((s, idx) => ({ ...s, posicion: idx + 1 }));

    const finalScorers = [
      ...updated.filter((s) => !isSameCategory(s.categoria, targetCat)),
      ...inCat,
    ];

    setScorers(finalScorers);
    setShowAddScorerModal(false);
    setSavingTournament(true);
    const ok = await persistScorers(finalScorers);
    setSavingTournament(false);

    if (ok) {
      toast(`Goleador "${playerName}" agregado exitosamente a ${targetCat}.`, 'success');
      logAuditEvent({
        action: 'fixture_create_scorer',
        entity: 'scorer',
        details: {
          jugador: playerName,
          equipo: teamName,
          categoria: targetCat,
          goles: newScorer.goles,
        },
        user,
      });
    } else {
      toast('Error al guardar el nuevo goleador en la base de datos.', 'error');
    }
  };

  // Actualizar un campo de un goleador
  const updateScorerField = (
    id: string,
    field: keyof ScorerRow,
    value: ScorerRow[keyof ScorerRow],
  ) => {
    setScorers((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <div className="admin-spinner" />
        <p className="admin-loading-text">Cargando fixture y estadísticas...</p>
      </div>
    );
  }

  const filteredScorers = scorers
    .filter((s) => isSameCategory(s.categoria, scorersCategory))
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
               {isSuperAdmin && (
                 <button className="btn btn-outline" onClick={() => setShowBulkImport(true)}>
                   Carga inicial por lote
                 </button>
               )}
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
              onClick={handleSaveTournaments}
              disabled={savingTournament}
            >
              <Check size={16} />{' '}
              {savingTournament ? 'Guardando...' : 'Guardar Torneo y Posiciones'}
            </button>
          )}

          {activeTab === 'goleadores' && (
            <>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setAddScorerForm({
                    jugador_nombre: '',
                    equipo: 'C.A. Nueva Vizcaya',
                    equipo_personalizado: '',
                    goles: 1,
                    partidos: 1,
                    es_canv: true,
                    categoria: scorersCategory,
                  });
                  setShowAddScorerModal(true);
                }}
              >
                <Plus size={16} /> + Agregar Goleador
              </button>
              <button
                className="btn btn-primary"
                onClick={handleSaveScorers}
                disabled={savingTournament}
              >
                <Check size={16} /> {savingTournament ? 'Guardando...' : 'Guardar Goleadores'}
              </button>
            </>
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
        {canMatches && (
          <button
            className={`tab ${activeTab === 'partidos' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('partidos');
              setSearchParams({ tab: 'partidos' });
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Calendar size={16} /> Partidos y Fixture ({visibleMatches.length})
          </button>
        )}
        {canStandings && (
          <button
            className={`tab ${activeTab === 'posiciones' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('posiciones');
              setSearchParams({ tab: 'posiciones' });
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Trophy size={16} /> Torneos y Posiciones
          </button>
        )}
        {canScorers && (
          <button
            className={`tab ${activeTab === 'goleadores' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('goleadores');
              setSearchParams({ tab: 'goleadores' });
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Target size={16} /> Tabla de Goleadores
          </button>
        )}
        {canCards && (
          <button
            className={`tab ${activeTab === 'tarjetas' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('tarjetas');
              setSearchParams({ tab: 'tarjetas' });
            }}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <span>🟨🟥</span> Tarjetas y Sanciones
          </button>
        )}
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

      <FixtureBulkImportModal
        isOpen={showBulkImport}
        disciplines={disciplines}
        matches={matches}
        onClose={() => setShowBulkImport(false)}
        onImported={fetchData}
        onError={(message) => toast(message, 'error')}
        onSuccess={(message) => toast(message, 'success')}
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
                {visibleMatches.map((m) => {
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

                {visibleMatches.length === 0 && (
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
                          {isDelegado && delegatedCategory
                            ? `No hay partidos registrados para ${delegatedCategory}`
                            : 'No hay partidos registrados en la base de datos'}
                        </p>
                        <p
                          className="admin-empty-sub"
                          style={{
                            color: 'var(--color-text-muted)',
                            marginBottom: 'var(--space-4)',
                          }}
                        >
                          {isDelegado && delegatedCategory
                            ? `Hacé clic en "+ Cargar Partido" para agendar el primer encuentro de ${delegatedCategory}.`
                            : 'Podés crear tu primer encuentro con el botón "+ Cargar Partido" o cargar partidos de muestra con escudos y goles.'}
                        </p>
                        {!isDelegado && (
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={handleSeedSampleMatches}
                            disabled={seeding}
                          >
                            <Trophy size={16} /> Cargar Partidos de Muestra
                          </button>
                        )}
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
          PESTAÑA 2: TORNEOS Y TABLA DE POSICIONES
          ======================================================== */}
      {activeTab === 'posiciones' && (
        <div className="admin-card">
          {/* Fila 1: Selector de Categoría (Pills) */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-4)',
              paddingBottom: 'var(--space-3)',
              borderBottom: '1px solid var(--color-border)',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <span
                style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-muted)' }}
              >
                Categoría:
              </span>
              {isDelegado && delegatedCategory ? (
                <span
                  className="btn btn-xs btn-primary"
                  style={{
                    cursor: 'default',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  🛡️ {delegatedCategory} (Categoría Asignada)
                </span>
              ) : (
                TOURNAMENT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn btn-xs ${
                      isSameCategory(standingsCategory, cat) ? 'btn-primary' : 'btn-outline'
                    }`}
                    onClick={() => {
                      setStandingsCategory(cat);
                      const matching =
                        tournaments.find((t) => isSameCategory(t.categoria, cat) && t.is_active) ||
                        tournaments.find((t) => isSameCategory(t.categoria, cat));
                      if (matching) setSelectedTournamentId(matching.id);
                    }}
                  >
                    {cat}
                  </button>
                ))
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
               <button
                 type="button"
                 className="btn btn-secondary btn-sm"
                onClick={() => {
                  setNewTournamentForm({
                    nombre: 'Liga Federalense de Fútbol',
                    temporada: String(new Date().getFullYear()),
                    categoria: standingsCategory,
                    is_active: true,
                    initialMode: 'official',
                    formato: 'todos_contra_todos',
                    reglas_clasificacion: 'Los 4 primeros clasifican a Play-offs / Semifinales',
                    cantidad_clasificados: 4,
                    mostrar_goleadores_top: 10,
                    grupos: 'Zona A, Zona B',
                  });
                  setShowCreateTournamentModal(true);
                }}
              >
                <Plus size={14} /> Nuevo Torneo
              </button>

              {activeTournament && (
                <>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => openEditTournament(activeTournament)}
                    title="Configurar formato (grupos, liga, final directa), reglas de clasificación y límite de goleadores"
                  >
                    <Edit size={14} /> Formato y Reglas
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setTeamForm({
                        nombre: '',
                        logo_url: '',
                        es_canv: false,
                        grupo: 'Zona A',
                        pj: 0,
                        pg: 0,
                        pe: 0,
                        pp: 0,
                        gf: 0,
                        gc: 0,
                      });
                      setShowAddTeamModal(true);
                    }}
                  >
                    <Plus size={14} /> Agregar Equipo
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSyncTournamentFromMatches}
                title="Calcula automáticamente puntos y goles de CANV y los rivales según los partidos finalizados en el fixture"
              >
                 ⚡ Sincronizar desde Partidos
               </button>
               {isSuperAdmin && isSameCategory(standingsCategory, 'Primera División') && (
                 <button
                   type="button"
                   className="btn btn-outline btn-sm"
                   onClick={handleApplyPrimeraDivisionStandings}
                   disabled={!activeTournament || savingTournament}
                   title="Carga la tabla general de la Liga con los resultados oficiales hasta Fecha 11"
                 >
                   Cargar tabla F1-F11
                 </button>
               )}
               <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveTournaments}
                disabled={savingTournament}
              >
                <Check size={14} /> {savingTournament ? 'Guardando...' : 'Guardar Torneo'}
              </button>
            </div>
          </div>

          {/* Fila 2: Selector de Torneo de la Categoría y Estado */}
          {activeTournament ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)',
                background: '#f8fafc',
                padding: 'var(--space-3) var(--space-4)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid #e2e8f0',
                marginBottom: 'var(--space-4)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-3)',
                }}
              >
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}
                >
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}>
                    🏆 Torneo:
                  </span>
                  <select
                    className="admin-input"
                    style={{
                      minWidth: 260,
                      fontWeight: 700,
                      padding: '4px 10px',
                      fontSize: '0.88rem',
                    }}
                    value={activeTournament.id}
                    onChange={(e) => setSelectedTournamentId(e.target.value)}
                  >
                    {categoryTournaments.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre} ({t.temporada}){' '}
                        {t.is_active ? '— [OFICIAL ACTIVO]' : '— [Histórico]'}
                      </option>
                    ))}
                  </select>

                  {activeTournament.is_active ? (
                    <span
                      className="status-badge"
                      style={{ background: '#dcfce7', color: '#15803d', fontWeight: 700 }}
                    >
                      🟢 Oficial Activo (en web pública)
                    </span>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        className="status-badge"
                        style={{ background: '#f1f5f9', color: '#64748b' }}
                      >
                        ⚪ Torneo Histórico
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{ fontSize: '0.72rem', color: 'var(--color-primary)' }}
                        onClick={() => handleToggleActiveTournament(activeTournament.id)}
                      >
                        Establecer como Oficial
                      </button>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                    <strong>{activeTournament.equipos.length}</strong> equipos registrados
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    style={{ fontSize: '0.75rem', color: 'var(--color-primary)', fontWeight: 700 }}
                    onClick={() => openEditTournament(activeTournament)}
                  >
                    <Edit size={12} /> Configurar Formato
                  </button>
                </div>
              </div>

              {/* Fila de metadatos de formato y reglas */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                  paddingTop: '6px',
                  borderTop: '1px dashed #e2e8f0',
                  fontSize: '0.8rem',
                }}
              >
                <span
                  style={{
                    background: '#e0f2fe',
                    color: '#0369a1',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontWeight: 700,
                  }}
                >
                  📋 Formato:{' '}
                  {FORMAT_PRESETS.find((p) => p.id === activeTournament.formato)?.label ||
                    'Liga General'}
                </span>
                <span
                  style={{
                    background: '#fef3c7',
                    color: '#92400e',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontWeight: 600,
                  }}
                >
                  ⭐ Regla: {activeTournament.reglas_clasificacion || 'Clasifican los 4 mejores'}
                </span>
                <span
                  style={{
                    background: '#f1f5f9',
                    color: '#475569',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontWeight: 600,
                  }}
                >
                  🎯 Web:{' '}
                  {activeTournament.mostrar_goleadores_top === 0
                    ? 'Todos los Goleadores'
                    : `Top ${activeTournament.mostrar_goleadores_top ?? 10} Goleadores`}
                </span>
              </div>

              {/* Si es fase de grupos, mostrar filtro rápido por zona */}
              {activeTournament.formato === 'fase_grupos' && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    paddingTop: '6px',
                    borderTop: '1px dashed #e2e8f0',
                    flexWrap: 'wrap',
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569' }}>
                    Filtrar por Zona:
                  </span>
                  <button
                    type="button"
                    className={`btn btn-xs ${adminZoneFilter === 'todas' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => setAdminZoneFilter('todas')}
                    style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                  >
                    Todas las Zonas ({activeTournament.equipos.length})
                  </button>
                  {(activeTournament.grupos && activeTournament.grupos.length > 0
                    ? activeTournament.grupos
                    : ['Zona A', 'Zona B']
                  ).map((grp) => {
                    const count = activeTournament.equipos.filter(
                      (eq) => (eq.grupo?.trim() || 'Zona A') === grp,
                    ).length;
                    return (
                      <button
                        key={grp}
                        type="button"
                        className={`btn btn-xs ${adminZoneFilter === grp ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => setAdminZoneFilter(grp)}
                        style={{ fontSize: '0.75rem', padding: '2px 8px' }}
                      >
                        {grp} ({count})
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                textAlign: 'center',
                padding: 'var(--space-8)',
                background: '#f8fafc',
                borderRadius: 'var(--radius-lg)',
                border: '1px dashed #cbd5e1',
                marginBottom: 'var(--space-4)',
              }}
            >
              <Trophy size={36} style={{ color: '#94a3b8', marginBottom: '8px' }} />
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '4px' }}>
                No hay ningún torneo creado para {standingsCategory}
              </h3>
              <p
                style={{
                  color: 'var(--color-text-muted)',
                  fontSize: '0.85rem',
                  marginBottom: 'var(--space-4)',
                }}
              >
                Creá el torneo para cargar los equipos con sus logos y asentar las posiciones en el
                tiempo.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setNewTournamentForm({
                    nombre: 'Liga Federalense de Fútbol',
                    temporada: String(new Date().getFullYear()),
                    categoria: standingsCategory,
                    is_active: true,
                    initialMode: 'official',
                    formato: 'todos_contra_todos',
                    reglas_clasificacion: 'Los 4 primeros clasifican a Play-offs / Semifinales',
                    cantidad_clasificados: 4,
                    mostrar_goleadores_top: 10,
                    grupos: 'Zona A, Zona B',
                  });
                  setShowCreateTournamentModal(true);
                }}
              >
                <Plus size={16} /> Crear Torneo para {standingsCategory}
              </button>
            </div>
          )}

          {/* Tabla de Equipos y Posiciones */}
          {activeTournament && (
            <div className="admin-table-wrap">
              <table className="admin-table" style={{ fontSize: '0.9rem' }}>
                <thead>
                  <tr>
                    <th style={{ width: 45, textAlign: 'center' }}>#</th>
                    {activeTournament.formato === 'fase_grupos' && (
                      <th style={{ width: 110 }}>Zona / Grupo</th>
                    )}
                    <th>Club / Equipo y Escudo</th>
                    <th style={{ width: 60, textAlign: 'center' }}>PJ</th>
                    <th style={{ width: 60, textAlign: 'center' }}>PG</th>
                    <th style={{ width: 60, textAlign: 'center' }}>PE</th>
                    <th style={{ width: 60, textAlign: 'center' }}>PP</th>
                    <th style={{ width: 60, textAlign: 'center' }}>GF</th>
                    <th style={{ width: 60, textAlign: 'center' }}>GC</th>
                    <th style={{ width: 60, textAlign: 'center' }}>DG</th>
                    <th style={{ width: 75, textAlign: 'center' }}>PTS</th>
                    <th style={{ width: 110, textAlign: 'center' }}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    const isGroups = activeTournament.formato === 'fase_grupos';
                    const filtered = [...activeTournament.equipos].filter((eq) => {
                      if (!isGroups || adminZoneFilter === 'todas') return true;
                      return (eq.grupo?.trim() || 'Zona A') === adminZoneFilter;
                    });

                    const sorted = filtered.sort((a, b) => {
                      if (isGroups && adminZoneFilter === 'todas') {
                        const gA = a.grupo?.trim() || 'Zona A';
                        const gB = b.grupo?.trim() || 'Zona A';
                        if (gA !== gB) return gA.localeCompare(gB);
                      }
                      if (b.pts !== a.pts) return b.pts - a.pts;
                      if (b.dg !== a.dg) return b.dg - a.dg;
                      return b.gf - a.gf;
                    });

                    return sorted.map((eq) => {
                      let pos = 1;
                      let isPlayoff = false;
                      let isFinalist = false;

                      if (isGroups) {
                        const zoneTeams = activeTournament.equipos
                          .filter(
                            (t) => (t.grupo?.trim() || 'Zona A') === (eq.grupo?.trim() || 'Zona A'),
                          )
                          .sort((a, b) =>
                            b.pts !== a.pts
                              ? b.pts - a.pts
                              : b.dg !== a.dg
                                ? b.dg - a.dg
                                : b.gf - a.gf,
                          );
                        pos = zoneTeams.findIndex((t) => t.id === eq.id) + 1;
                        isPlayoff = pos <= (activeTournament.cantidad_clasificados ?? 2);
                        isFinalist = pos === 1;
                      } else if (activeTournament.formato === 'fase_regular_final') {
                        const allSorted = [...activeTournament.equipos].sort((a, b) =>
                          b.pts !== a.pts
                            ? b.pts - a.pts
                            : b.dg !== a.dg
                              ? b.dg - a.dg
                              : b.gf - a.gf,
                        );
                        pos = allSorted.findIndex((t) => t.id === eq.id) + 1;
                        isFinalist = pos === 1;
                        isPlayoff =
                          pos > 1 &&
                          pos <=
                            (activeTournament.cantidad_clasificados
                              ? activeTournament.cantidad_clasificados + 3
                              : 4);
                      } else {
                        const allSorted = [...activeTournament.equipos].sort((a, b) =>
                          b.pts !== a.pts
                            ? b.pts - a.pts
                            : b.dg !== a.dg
                              ? b.dg - a.dg
                              : b.gf - a.gf,
                        );
                        pos = allSorted.findIndex((t) => t.id === eq.id) + 1;
                        isFinalist = pos === 1;
                        isPlayoff = pos <= (activeTournament.cantidad_clasificados ?? 4);
                      }

                      return (
                        <tr
                          key={eq.id}
                          style={
                            eq.es_canv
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
                                background: isFinalist
                                  ? '#fef08a'
                                  : isPlayoff
                                    ? '#dbeafe'
                                    : 'transparent',
                                color: isFinalist ? '#854d0e' : isPlayoff ? '#1e40af' : '#334155',
                                fontWeight: 800,
                                fontSize: '0.8rem',
                              }}
                              title={
                                isFinalist && activeTournament.formato === 'fase_regular_final'
                                  ? '1° Clasificado directo a la Gran Final'
                                  : isPlayoff
                                    ? 'Puesto de clasificación a Play-offs'
                                    : undefined
                              }
                            >
                              {pos}
                            </span>
                          </td>

                          {isGroups && (
                            <td>
                              <select
                                className="admin-input"
                                value={eq.grupo?.trim() || 'Zona A'}
                                onChange={(e) =>
                                  updateTeamField(
                                    activeTournament.id,
                                    eq.id,
                                    'grupo',
                                    e.target.value,
                                  )
                                }
                                style={{
                                  padding: '2px 6px',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  color: '#0369a1',
                                  background: '#f0f9ff',
                                  border: '1px solid #bae6fd',
                                }}
                              >
                                {(activeTournament.grupos && activeTournament.grupos.length > 0
                                  ? activeTournament.grupos
                                  : ['Zona A', 'Zona B']
                                ).map((grp) => (
                                  <option key={grp} value={grp}>
                                    {grp}
                                  </option>
                                ))}
                              </select>
                            </td>
                          )}

                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingTeamLogo({
                                    id: eq.id,
                                    nombre: eq.nombre,
                                    logo_url: eq.logo_url || '',
                                  })
                                }
                                title="Hacé clic para cambiar o subir el escudo oficial del club"
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  cursor: 'pointer',
                                  padding: 0,
                                  display: 'flex',
                                  alignItems: 'center',
                                }}
                              >
                                {eq.logo_url ? (
                                  <img
                                    src={eq.logo_url}
                                    alt={eq.nombre}
                                    style={{
                                      width: 26,
                                      height: 26,
                                      objectFit: 'contain',
                                      borderRadius: '50%',
                                      border: '1px solid rgba(0,0,0,0.1)',
                                      background: '#fff',
                                    }}
                                  />
                                ) : (
                                  <div
                                    style={{
                                      width: 26,
                                      height: 26,
                                      borderRadius: '50%',
                                      background: '#e2e8f0',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      fontSize: '0.75rem',
                                      fontWeight: 800,
                                    }}
                                  >
                                    {eq.nombre.charAt(0)}
                                  </div>
                                )}
                              </button>

                              <input
                                type="text"
                                className="admin-input"
                                value={eq.nombre}
                                onChange={(e) =>
                                  updateTeamField(
                                    activeTournament.id,
                                    eq.id,
                                    'nombre',
                                    e.target.value,
                                  )
                                }
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.88rem',
                                  fontWeight: eq.es_canv ? 800 : 600,
                                  maxWidth: 210,
                                }}
                              />
                              {eq.es_canv && (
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
                              value={eq.pj}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'pj',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.pg}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'pg',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.pe}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'pe',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.pp}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'pp',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.gf}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'gf',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.gc}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'gc',
                                  Number(e.target.value),
                                )
                              }
                              style={{ width: 48, textAlign: 'center', padding: '4px' }}
                            />
                          </td>
                          <td style={{ textAlign: 'center', fontWeight: 700 }}>
                            <span
                              style={{
                                color: eq.dg > 0 ? '#16a34a' : eq.dg < 0 ? '#dc2626' : 'inherit',
                              }}
                            >
                              {eq.dg > 0 ? `+${eq.dg}` : eq.dg}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              className="admin-input"
                              value={eq.pts}
                              onChange={(e) =>
                                updateTeamField(
                                  activeTournament.id,
                                  eq.id,
                                  'pts',
                                  Number(e.target.value),
                                )
                              }
                              style={{
                                width: 54,
                                textAlign: 'center',
                                padding: '4px',
                                fontWeight: 900,
                                fontSize: '0.95rem',
                                background: '#f8fafc',
                              }}
                            />
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() =>
                                  setEditingTeamLogo({
                                    id: eq.id,
                                    nombre: eq.nombre,
                                    logo_url: eq.logo_url || '',
                                  })
                                }
                                title="Subir o cambiar escudo"
                                style={{ padding: '3px 6px', fontSize: '0.72rem' }}
                              >
                                🛡️ Logo
                              </button>
                              {!eq.es_canv && (
                                <button
                                  type="button"
                                  className="btn-reject"
                                  onClick={() =>
                                    setConfirmDeleteTeam({
                                      tournamentId: activeTournament.id,
                                      teamId: eq.id,
                                      teamName: eq.nombre,
                                    })
                                  }
                                  title="Eliminar equipo del torneo"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()}

                  {activeTournament.equipos.length === 0 && (
                    <tr>
                      <td colSpan={activeTournament.formato === 'fase_grupos' ? 12 : 11}>
                        <div className="admin-empty" style={{ padding: 'var(--space-6)' }}>
                          <p style={{ fontWeight: 700, marginBottom: '6px' }}>
                            Este torneo aún no tiene equipos cargados.
                          </p>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={handleSeedStandardClubsIntoActive}
                            >
                              Cargar los 8 Clubes Regionales Oficiales
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => {
                                setTeamForm({
                                  nombre: '',
                                  logo_url: '',
                                  es_canv: false,
                                  grupo: 'Zona A',
                                  pj: 0,
                                  pg: 0,
                                  pe: 0,
                                  pp: 0,
                                  gf: 0,
                                  gc: 0,
                                });
                                setShowAddTeamModal(true);
                              }}
                            >
                              + Agregar Equipo Manualmente
                            </button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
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
              <span
                style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-muted)' }}
              >
                Categoría:
              </span>
              {isDelegado && delegatedCategory ? (
                <span
                  className="btn btn-xs btn-primary"
                  style={{
                    cursor: 'default',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  🛡️ {delegatedCategory} (Categoría Asignada)
                </span>
              ) : (
                TOURNAMENT_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`btn btn-xs ${
                      isSameCategory(scorersCategory, cat) ? 'btn-primary' : 'btn-outline'
                    }`}
                    onClick={() => setScorersCategory(cat)}
                  >
                    {cat}
                  </button>
                ))
              )}
            </div>

            {/* Control de visibilidad de goleadores en web pública */}
            {(() => {
              const catTourn =
                tournaments.find(
                  (t) => isSameCategory(t.categoria, scorersCategory) && t.is_active,
                ) || tournaments.find((t) => isSameCategory(t.categoria, scorersCategory));
              const currentTopVal = catTourn?.mostrar_goleadores_top ?? 10;

              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span
                    style={{
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      color: 'var(--color-text-secondary)',
                    }}
                  >
                    👁️ Mostrar en Web:
                  </span>
                  <select
                    className="admin-input"
                    style={{
                      padding: '4px 8px',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      minWidth: 210,
                    }}
                    value={currentTopVal}
                    onChange={async (e) => {
                      const val = Number(e.target.value);
                      if (catTourn) {
                        const updated = tournaments.map((t) =>
                          t.id === catTourn.id ? { ...t, mostrar_goleadores_top: val } : t,
                        );
                        setTournaments(updated);
                        setSavingTournament(true);
                        const ok = await persistTournaments(updated);
                        setSavingTournament(false);
                        if (ok) {
                          toast(
                            `Visibilidad pública configurada a: ${val === 0 ? 'Mostrar Todos los Goleadores' : `Top ${val} Goleadores`}.`,
                            'success',
                          );
                        }
                      }
                    }}
                  >
                    {SCORERS_DISPLAY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}

            {/* Acciones */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setAddScorerForm({
                    jugador_nombre: '',
                    equipo: 'C.A. Nueva Vizcaya',
                    equipo_personalizado: '',
                    goles: 1,
                    partidos: 1,
                    es_canv: true,
                    categoria: scorersCategory,
                  });
                  setShowAddScorerModal(true);
                }}
              >
                <Plus size={14} /> + Agregar Goleador
              </button>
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
                className="btn btn-outline btn-sm"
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
                        onChange={(e) => updateScorerField(sc.id, 'goles', Number(e.target.value))}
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

            <div
              style={{
                padding: 'var(--space-4)',
                display: 'flex',
                justifyContent: 'center',
                borderTop: '1px solid var(--color-border)',
                background: 'var(--color-surface-2)',
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => {
                  setAddScorerForm({
                    jugador_nombre: '',
                    equipo: 'C.A. Nueva Vizcaya',
                    equipo_personalizado: '',
                    goles: 1,
                    partidos: 1,
                    es_canv: true,
                    categoria: scorersCategory,
                  });
                  setShowAddScorerModal(true);
                }}
                style={{ gap: '6px' }}
              >
                <Plus size={15} /> + Agregar Nuevo Goleador a {scorersCategory}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          PESTAÑA 4: CONTROL DE TARJETAS Y SANCIONES
          ======================================================== */}
      {activeTab === 'tarjetas' && canCards && <TarjetasAdminTab />}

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
              disabled={isDelegado && availableDisciplines.length <= 1}
            >
              {availableDisciplines.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.category ? `— ${d.category}` : ''}
                </option>
              ))}
            </select>
            {isDelegado && delegatedCategory && (
              <span
                style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)', marginTop: '2px' }}
              >
                Solo podés gestionar partidos para tu categoría ({delegatedCategory}).
              </span>
            )}
          </div>

          {/* Equipo Rival y Equipos del Torneo Activo */}
          <div className="admin-field">
            <label className="admin-label">Equipo Rival *</label>
            <input
              className="admin-input"
              value={form.opponent_name}
              onChange={(e) => setForm((f) => ({ ...f, opponent_name: e.target.value }))}
              placeholder="Ej: Club Atlético Pilar, Sportivo Belgrano, etc."
            />

            {/* Equipos del Torneo Activo de esta categoría */}
            {(() => {
              const currentDisc = disciplines.find((d) => d.id === form.disciplina_id);
              const currentCat = currentDisc?.category || 'Primera División';
              const catTournament =
                tournaments.find((t) => t.categoria === currentCat && t.is_active) ||
                tournaments.find((t) => t.categoria === currentCat);
              const rivalTeams = (catTournament?.equipos || []).filter((eq) => !eq.es_canv);

              if (rivalTeams.length === 0) return null;

              return (
                <div style={{ marginTop: '8px' }}>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      color: 'var(--color-primary)',
                      fontWeight: 700,
                      display: 'block',
                      marginBottom: '4px',
                    }}
                  >
                    🏆 Equipos del Torneo Activo ({catTournament?.nombre} — {currentCat}):
                  </span>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {rivalTeams.map((opp) => (
                      <button
                        key={opp.id}
                        type="button"
                        className="btn btn-ghost btn-xs"
                        style={{
                          fontSize: '0.75rem',
                          padding: '3px 8px',
                          border:
                            form.opponent_name === opp.nombre
                              ? '1px solid var(--color-primary)'
                              : '1px solid var(--color-border)',
                          background:
                            form.opponent_name === opp.nombre ? 'rgba(229, 37, 33, 0.08)' : '#fff',
                          borderRadius: 'var(--radius-sm)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            opponent_name: opp.nombre,
                            opponent_logo_url: opp.logo_url || f.opponent_logo_url,
                            competition: catTournament
                              ? `${catTournament.nombre} ${catTournament.temporada}`.trim()
                              : f.competition,
                          }))
                        }
                      >
                        {opp.logo_url ? (
                          <img
                            src={opp.logo_url}
                            alt=""
                            style={{
                              width: 16,
                              height: 16,
                              objectFit: 'contain',
                              borderRadius: '50%',
                              background: '#fff',
                            }}
                          />
                        ) : (
                          <span>🛡️</span>
                        )}
                        {opp.nombre}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Presets rápidos de rivales sugeridos */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-muted)',
                  alignSelf: 'center',
                }}
              >
                Otros clubes:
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
              Dejá <strong>"Pendiente"</strong> si aún no se jugó. Para partidos finalizados, poné
              el marcador en formato <strong>Local - Visitante</strong> (ej: 2-1).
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
                <button type="button" className="btn btn-outline btn-sm" onClick={handleAddOppGoal}>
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
            <button className="btn btn-primary" onClick={handleSave} disabled={saving === 'save'}>
              {saving === 'save' ? 'Guardando...' : editing ? 'Guardar Cambios' : 'Crear Partido'}
            </button>
          </div>
        </div>
      </AdminModal>

      {/* ========================================================
          MODAL: CREAR NUEVO TORNEO
          ======================================================== */}
      <AdminModal
        isOpen={showCreateTournamentModal}
        onClose={() => setShowCreateTournamentModal(false)}
        title="Crear Nuevo Torneo Oficial"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Nombre del Torneo *</label>
            <input
              className="admin-input"
              value={newTournamentForm.nombre}
              onChange={(e) => setNewTournamentForm((f) => ({ ...f, nombre: e.target.value }))}
              placeholder="Ej: Liga Federalense de Fútbol, Torneo Apertura, etc."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="admin-field">
              <label className="admin-label">Temporada / Año *</label>
              <input
                className="admin-input"
                value={newTournamentForm.temporada}
                onChange={(e) => setNewTournamentForm((f) => ({ ...f, temporada: e.target.value }))}
                placeholder="2026"
              />
            </div>
            <div className="admin-field">
              <label className="admin-label">Categoría *</label>
              {isDelegado && delegatedCategory ? (
                <input
                  className="admin-input"
                  value={delegatedCategory}
                  disabled
                  style={{ background: 'var(--color-surface-2)', fontWeight: 700 }}
                />
              ) : (
                <select
                  className="admin-input"
                  value={newTournamentForm.categoria}
                  onChange={(e) =>
                    setNewTournamentForm((f) => ({ ...f, categoria: e.target.value }))
                  }
                >
                  {TOURNAMENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Formato de Competición */}
          <div className="admin-field">
            <label className="admin-label">Formato de Competición *</label>
            <select
              className="admin-input"
              value={newTournamentForm.formato}
              onChange={(e) => {
                const fmt = e.target.value as TournamentFormat;
                const preset = FORMAT_PRESETS.find((p) => p.id === fmt);
                setNewTournamentForm((f) => ({
                  ...f,
                  formato: fmt,
                  reglas_clasificacion: preset?.defaultRule || f.reglas_clasificacion,
                  cantidad_clasificados: preset?.defaultClasificados || f.cantidad_clasificados,
                }));
              }}
            >
              {FORMAT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              {FORMAT_PRESETS.find((p) => p.id === newTournamentForm.formato)?.description}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-3)' }}>
            <div className="admin-field">
              <label className="admin-label">Regla de Clasificación / Definición *</label>
              <input
                className="admin-input"
                value={newTournamentForm.reglas_clasificacion}
                onChange={(e) =>
                  setNewTournamentForm((f) => ({ ...f, reglas_clasificacion: e.target.value }))
                }
                placeholder="Ej: El 1° clasifica directo a la Final"
              />
            </div>
            <div className="admin-field">
              <label className="admin-label">Clasificados Destacados *</label>
              <input
                type="number"
                min={1}
                max={20}
                className="admin-input"
                value={newTournamentForm.cantidad_clasificados}
                onChange={(e) =>
                  setNewTournamentForm((f) => ({
                    ...f,
                    cantidad_clasificados: Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>

          {newTournamentForm.formato === 'fase_grupos' && (
            <div className="admin-field">
              <label className="admin-label">Zonas / Grupos (separados por coma)</label>
              <input
                className="admin-input"
                value={newTournamentForm.grupos}
                onChange={(e) => setNewTournamentForm((f) => ({ ...f, grupos: e.target.value }))}
                placeholder="Zona A, Zona B"
              />
              <p
                style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}
              >
                Podés crear las zonas que requiera el campeonato (ej: Zona A, Zona B, Zona C).
              </p>
            </div>
          )}

          <div className="admin-field">
            <label className="admin-label">Visualización de Goleadores en Web Pública</label>
            <select
              className="admin-input"
              value={newTournamentForm.mostrar_goleadores_top}
              onChange={(e) =>
                setNewTournamentForm((f) => ({
                  ...f,
                  mostrar_goleadores_top: Number(e.target.value),
                }))
              }
            >
              {SCORERS_DISPLAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label className="admin-label">Carga Inicial de Equipos</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="initialTeamsMode"
                  checked={newTournamentForm.initialMode === 'official'}
                  onChange={() => setNewTournamentForm((f) => ({ ...f, initialMode: 'official' }))}
                />
                <span>
                  <strong>Los 8 Clubes Regionales Oficiales</strong> (con sus escudos precargados de
                  base; luego podés agregar o quitar equipos sin límite)
                </span>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="initialTeamsMode"
                  checked={newTournamentForm.initialMode === 'canv_only'}
                  onChange={() => setNewTournamentForm((f) => ({ ...f, initialMode: 'canv_only' }))}
                />
                <span>
                  <strong>Solo C.A. Nueva Vizcaya</strong> (agregaré los rivales manualmente)
                </span>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontSize: '0.88rem',
                  cursor: 'pointer',
                }}
              >
                <input
                  type="radio"
                  name="initialTeamsMode"
                  checked={newTournamentForm.initialMode === 'empty'}
                  onChange={() => setNewTournamentForm((f) => ({ ...f, initialMode: 'empty' }))}
                />
                <span>
                  <strong>Torneo en Blanco</strong> (sin equipos iniciales; para cargar libremente
                  10, 12, 14, 16 o los equipos que hagan falta)
                </span>
              </label>
            </div>
          </div>

          <div className="admin-field">
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={newTournamentForm.is_active}
                onChange={(e) =>
                  setNewTournamentForm((f) => ({ ...f, is_active: e.target.checked }))
                }
              />
              <span>
                <strong>Establecer como Torneo Oficial Activo</strong> para{' '}
                {newTournamentForm.categoria} (se mostrará en la tabla pública de la web)
              </span>
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowCreateTournamentModal(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCreateTournament}
              disabled={savingTournament}
            >
              {savingTournament ? 'Creando...' : 'Crear Torneo'}
            </button>
          </div>
        </div>
      </AdminModal>

      {/* ========================================================
          MODAL: EDITAR FORMATO Y REGLAS DEL TORNEO ACTIVO
          ======================================================== */}
      <AdminModal
        isOpen={showEditTournamentModal}
        onClose={() => setShowEditTournamentModal(false)}
        title={`Configurar Formato y Reglas — ${editTournamentForm.nombre}`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Nombre del Torneo *</label>
            <input
              className="admin-input"
              value={editTournamentForm.nombre}
              onChange={(e) => setEditTournamentForm((f) => ({ ...f, nombre: e.target.value }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="admin-field">
              <label className="admin-label">Temporada / Año *</label>
              <input
                className="admin-input"
                value={editTournamentForm.temporada}
                onChange={(e) =>
                  setEditTournamentForm((f) => ({ ...f, temporada: e.target.value }))
                }
              />
            </div>
            <div className="admin-field">
              <label className="admin-label">Categoría</label>
              <input
                className="admin-input"
                value={editTournamentForm.categoria}
                disabled
                style={{ background: '#f1f5f9', cursor: 'not-allowed' }}
              />
            </div>
          </div>

          {/* Formato del Torneo */}
          <div className="admin-field">
            <label className="admin-label">Formato de Competición *</label>
            <select
              className="admin-input"
              value={editTournamentForm.formato}
              onChange={(e) => {
                const fmt = e.target.value as TournamentFormat;
                const preset = FORMAT_PRESETS.find((p) => p.id === fmt);
                setEditTournamentForm((f) => ({
                  ...f,
                  formato: fmt,
                  reglas_clasificacion: preset?.defaultRule || f.reglas_clasificacion,
                  cantidad_clasificados: preset?.defaultClasificados || f.cantidad_clasificados,
                }));
              }}
            >
              {FORMAT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              {FORMAT_PRESETS.find((p) => p.id === editTournamentForm.formato)?.description}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-3)' }}>
            <div className="admin-field">
              <label className="admin-label">Regla de Clasificación / Definición *</label>
              <input
                className="admin-input"
                value={editTournamentForm.reglas_clasificacion}
                onChange={(e) =>
                  setEditTournamentForm((f) => ({ ...f, reglas_clasificacion: e.target.value }))
                }
                placeholder="Ej: El 1° clasifica a la Final; 2° y 3° juegan semifinal"
              />
            </div>

            <div className="admin-field">
              <label className="admin-label">Clasificados Destacados *</label>
              <input
                type="number"
                min={1}
                max={20}
                className="admin-input"
                value={editTournamentForm.cantidad_clasificados}
                onChange={(e) =>
                  setEditTournamentForm((f) => ({
                    ...f,
                    cantidad_clasificados: Number(e.target.value),
                  }))
                }
              />
            </div>
          </div>

          {editTournamentForm.formato === 'fase_grupos' && (
            <div className="admin-field">
              <label className="admin-label">Zonas / Grupos (separados por coma)</label>
              <input
                className="admin-input"
                value={editTournamentForm.grupos}
                onChange={(e) => setEditTournamentForm((f) => ({ ...f, grupos: e.target.value }))}
                placeholder="Zona A, Zona B"
              />
              <p
                style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}
              >
                Podés crear las zonas que requiera el campeonato (ej: Zona A, Zona B, Zona C).
              </p>
            </div>
          )}

          <div className="admin-field">
            <label className="admin-label">Visualización de Goleadores en Web Pública</label>
            <select
              className="admin-input"
              value={editTournamentForm.mostrar_goleadores_top}
              onChange={(e) =>
                setEditTournamentForm((f) => ({
                  ...f,
                  mostrar_goleadores_top: Number(e.target.value),
                }))
              }
            >
              {SCORERS_DISPLAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-field">
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={editTournamentForm.is_active}
                onChange={(e) =>
                  setEditTournamentForm((f) => ({ ...f, is_active: e.target.checked }))
                }
              />
              <span>
                <strong>Torneo Oficial Activo</strong> para {editTournamentForm.categoria}
              </span>
            </label>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowEditTournamentModal(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleUpdateTournament}
              disabled={savingTournament}
            >
              {savingTournament ? 'Guardando...' : 'Guardar Cambios'}
            </button>
          </div>
        </div>
      </AdminModal>

      {/* ========================================================
          MODAL: AGREGAR EQUIPO AL TORNEO ACTIVO
          ======================================================== */}
      <AdminModal
        isOpen={showAddTeamModal}
        onClose={() => setShowAddTeamModal(false)}
        title={`Agregar Equipo a ${activeTournament?.nombre || 'Torneo'}`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="admin-field">
            <label className="admin-label">Nombre del Club o Equipo *</label>
            <input
              className="admin-input"
              value={teamForm.nombre}
              onChange={(e) => setTeamForm((f) => ({ ...f, nombre: e.target.value }))}
              placeholder="Ej: Club Atlético Pilar, Sportivo Federal, etc."
            />

            {/* Sugerencias de nombres rápidos */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-muted)',
                  alignSelf: 'center',
                }}
              >
                Sugerencias:
              </span>
              {STANDARD_REGIONAL_CLUBS.map((c) => (
                <button
                  key={c.nombre}
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{
                    fontSize: '0.72rem',
                    padding: '2px 8px',
                    border: '1px solid var(--color-border)',
                  }}
                  onClick={() =>
                    setTeamForm((f) => ({
                      ...f,
                      nombre: c.nombre,
                      logo_url: c.logo_url,
                      es_canv: !!c.es_canv,
                    }))
                  }
                >
                  {c.nombre}
                </button>
              ))}
            </div>
          </div>

          <div className="admin-field">
            <label className="admin-label">Escudo / Logo Oficial del Club</label>
            <ImageUpload
              bucket="sponsors"
              value={teamForm.logo_url}
              onChange={(url) => setTeamForm((f) => ({ ...f, logo_url: url }))}
              label=""
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
              Subí una imagen (PNG o JPG) o pegá la URL directa del escudo.
            </p>
          </div>

          {activeTournament?.formato === 'fase_grupos' && (
            <div className="admin-field">
              <label className="admin-label">Zona / Grupo Asignado *</label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <select
                  className="admin-input"
                  value={teamForm.grupo || 'Zona A'}
                  onChange={(e) => setTeamForm((f) => ({ ...f, grupo: e.target.value }))}
                  style={{ fontWeight: 700, minWidth: 140 }}
                >
                  {(activeTournament.grupos && activeTournament.grupos.length > 0
                    ? activeTournament.grupos
                    : ['Zona A', 'Zona B']
                  ).map((grp) => (
                    <option key={grp} value={grp}>
                      {grp}
                    </option>
                  ))}
                </select>
                <input
                  className="admin-input"
                  value={teamForm.grupo}
                  onChange={(e) => setTeamForm((f) => ({ ...f, grupo: e.target.value }))}
                  placeholder="O escribí una zona personalizada"
                  style={{ fontSize: '0.85rem' }}
                />
              </div>
            </div>
          )}

          <div className="admin-field">
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '0.88rem',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={teamForm.es_canv}
                onChange={(e) => setTeamForm((f) => ({ ...f, es_canv: e.target.checked }))}
              />
              <span>
                <strong>Es C.A. Nueva Vizcaya (CANV)</strong> (destacado en la tabla y reporte)
              </span>
            </label>
          </div>

          <div
            style={{
              background: '#f8fafc',
              padding: 'var(--space-3)',
              borderRadius: 'var(--radius-md)',
              border: '1px solid #e2e8f0',
            }}
          >
            <span
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#475569',
                display: 'block',
                marginBottom: '6px',
              }}
            >
              Estadísticas Iniciales (opcional, por defecto 0):
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '6px' }}>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>PJ</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.pj}
                  onChange={(e) => setTeamForm((f) => ({ ...f, pj: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>PG</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.pg}
                  onChange={(e) => setTeamForm((f) => ({ ...f, pg: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>PE</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.pe}
                  onChange={(e) => setTeamForm((f) => ({ ...f, pe: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>PP</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.pp}
                  onChange={(e) => setTeamForm((f) => ({ ...f, pp: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>GF</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.gf}
                  onChange={(e) => setTeamForm((f) => ({ ...f, gf: Number(e.target.value) }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.7rem', fontWeight: 600, display: 'block' }}>GC</label>
                <input
                  type="number"
                  className="admin-input"
                  style={{ textAlign: 'center', padding: '4px' }}
                  value={teamForm.gc}
                  onChange={(e) => setTeamForm((f) => ({ ...f, gc: Number(e.target.value) }))}
                />
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowAddTeamModal(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleAddTeam}
              disabled={savingTournament}
            >
              {savingTournament ? 'Guardando...' : 'Agregar Equipo'}
            </button>
          </div>
        </div>
      </AdminModal>

      {/* ========================================================
          MODAL: CAMBIAR ESCUDO / LOGO DE UN EQUIPO
          ======================================================== */}
      <AdminModal
        isOpen={editingTeamLogo !== null}
        onClose={() => setEditingTeamLogo(null)}
        title={`Escudo / Logo — ${editingTeamLogo?.nombre || 'Equipo'}`}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
            Subí una imagen de alta resolución o pegá la URL directa del escudo oficial de{' '}
            <strong>{editingTeamLogo?.nombre}</strong>.
          </p>

          <ImageUpload
            bucket="sponsors"
            value={editingTeamLogo?.logo_url || ''}
            onChange={(url) => {
              if (editingTeamLogo) {
                setEditingTeamLogo({ ...editingTeamLogo, logo_url: url });
              }
            }}
            label=""
          />

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', width: '100%' }}>
              Logos de clubes regionales disponibles:
            </span>
            {STANDARD_REGIONAL_CLUBS.map((c) => (
              <button
                key={c.nombre}
                type="button"
                className="btn btn-ghost btn-xs"
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 8px',
                  border: '1px solid var(--color-border)',
                }}
                onClick={() => {
                  if (editingTeamLogo) {
                    setEditingTeamLogo({ ...editingTeamLogo, logo_url: c.logo_url });
                  }
                }}
              >
                {c.nombre}
              </button>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-3)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setEditingTeamLogo(null)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (editingTeamLogo && activeTournament) {
                  updateTeamField(
                    activeTournament.id,
                    editingTeamLogo.id,
                    'logo_url',
                    editingTeamLogo.logo_url,
                  );
                  setEditingTeamLogo(null);
                  toast('Escudo actualizado. Recordá guardar el torneo para persistir.', 'info');
                }
              }}
            >
              Aplicar Escudo
            </button>
          </div>
        </div>
      </AdminModal>

      {/* ========================================================
          MODAL: AGREGAR NUEVO GOLEADOR A LA TABLA
          ======================================================== */}
      <AdminModal
        isOpen={showAddScorerModal}
        onClose={() => setShowAddScorerModal(false)}
        title="Agregar Goleador a la Tabla"
      >
        <form
          onSubmit={handleCreateScorer}
          style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}
        >
          {/* Categoría */}
          <div className="admin-field">
            <label className="admin-label">Categoría *</label>
            {isDelegado && delegatedCategory ? (
              <input
                className="admin-input"
                value={delegatedCategory}
                disabled
                style={{ background: 'var(--color-surface-2)', fontWeight: 700 }}
              />
            ) : (
              <select
                className="admin-input"
                value={addScorerForm.categoria}
                onChange={(e) => setAddScorerForm((f) => ({ ...f, categoria: e.target.value }))}
              >
                {TOURNAMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Club / Equipo */}
          <div className="admin-field">
            <label className="admin-label">Club / Equipo *</label>
            <select
              className="admin-input"
              value={addScorerForm.equipo}
              onChange={(e) => {
                const val = e.target.value;
                setAddScorerForm((f) => ({
                  ...f,
                  equipo: val,
                  es_canv: val.includes('Vizcaya') || val.includes('CANV'),
                }));
              }}
            >
              {STANDARD_REGIONAL_CLUBS.map((c) => (
                <option key={c.nombre} value={c.nombre}>
                  {c.nombre} {c.es_canv ? '(Nuestro Club)' : ''}
                </option>
              ))}
              <option value="__otro__">Otro club (ingresar nombre manual)...</option>
            </select>
          </div>

          {addScorerForm.equipo === '__otro__' && (
            <div className="admin-field">
              <label className="admin-label">Nombre del Club Personalizado *</label>
              <input
                type="text"
                className="admin-input"
                placeholder="Ej. San Martín, Deportivo Federal, etc."
                value={addScorerForm.equipo_personalizado}
                onChange={(e) =>
                  setAddScorerForm((f) => ({ ...f, equipo_personalizado: e.target.value }))
                }
                required
              />
            </div>
          )}

          {/* Nombre del Jugador */}
          <div className="admin-field">
            <label className="admin-label">Nombre y Apellido del Jugador / Goleador *</label>
            <input
              type="text"
              className="admin-input"
              placeholder="Ej. Alexis Cis, Juan Pérez..."
              value={addScorerForm.jugador_nombre}
              onChange={(e) => setAddScorerForm((f) => ({ ...f, jugador_nombre: e.target.value }))}
              required
              autoFocus
            />

            {/* Sugerencias de jugadores del plantel si es CANV */}
            {addScorerForm.es_canv && players.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--color-text-muted)',
                    display: 'block',
                    marginBottom: '4px',
                  }}
                >
                  Sugerir del plantel oficial de CANV:
                </span>
                <div
                  style={{
                    display: 'flex',
                    gap: '6px',
                    flexWrap: 'wrap',
                    maxHeight: '90px',
                    overflowY: 'auto',
                  }}
                >
                  {players.slice(0, 12).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="admin-chip"
                      style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                      onClick={() =>
                        setAddScorerForm((f) => ({ ...f, jugador_nombre: p.full_name }))
                      }
                    >
                      {p.full_name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Goles y Partidos */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <div className="admin-field">
              <label className="admin-label">Cantidad de Goles *</label>
              <input
                type="number"
                min="0"
                className="admin-input"
                value={addScorerForm.goles}
                onChange={(e) => setAddScorerForm((f) => ({ ...f, goles: Number(e.target.value) }))}
                required
              />
            </div>

            <div className="admin-field">
              <label className="admin-label">Partidos Jugados</label>
              <input
                type="number"
                min="0"
                className="admin-input"
                value={addScorerForm.partidos}
                onChange={(e) =>
                  setAddScorerForm((f) => ({ ...f, partidos: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              justifyContent: 'flex-end',
              marginTop: 'var(--space-4)',
              borderTop: '1px solid var(--color-border)',
              paddingTop: 'var(--space-4)',
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowAddScorerModal(false)}
            >
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingTournament}>
              <Plus size={16} /> Guardar Goleador
            </button>
          </div>
        </form>
      </AdminModal>

      {/* ========================================================
          CONFIRMACIÓN: ELIMINAR EQUIPO DEL TORNEO
          ======================================================== */}
      <ConfirmDialog
        isOpen={confirmDeleteTeam !== null}
        title="Eliminar Equipo del Torneo"
        message={`¿Estás seguro de que querés eliminar a "${confirmDeleteTeam?.teamName}" de este torneo? Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar Equipo"
        onConfirm={() => {
          if (confirmDeleteTeam) {
            handleDeleteTeam(
              confirmDeleteTeam.tournamentId,
              confirmDeleteTeam.teamId,
              confirmDeleteTeam.teamName,
            );
          }
        }}
        onCancel={() => setConfirmDeleteTeam(null)}
      />
    </div>
  );
}
