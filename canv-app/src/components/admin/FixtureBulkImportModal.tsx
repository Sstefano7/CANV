import { useState } from 'react';
import AdminModal from './AdminModal';
import { db } from '../../lib/db';
import { fetchMatchCards, persistMatchCards, type MatchCardEvent } from '../../lib/cardsService';
import {
  normalizedImportText,
  parseFixtureImport,
  toHomeAwayScore,
  toMatchGoals,
  type FixtureImportRow,
} from '../../lib/fixtureImport';
import { isSameCategory, serializeMatchScorers } from '../../lib/tournamentService';
import { primeraDivision2026CanvImport } from '../../data/primeraDivision2026CanvImport';

interface DisciplineItem {
  id: string;
  name: string;
  category?: string;
}

interface MatchItem {
  id: string;
  disciplina_id: string;
  opponent_name: string;
  match_date: string | Date;
  disciplina?: { name: string; category?: string };
}

interface FixtureBulkImportModalProps {
  isOpen: boolean;
  disciplines: DisciplineItem[];
  matches: MatchItem[];
  onClose: () => void;
  onImported: () => Promise<void>;
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
}

const EXAMPLE = `{
  "partidos": [
    {
      "categoria": "Primera División",
      "fecha": "2026-04-12",
      "hora": "15:30",
      "fecha_numero": "Fecha 1",
      "rival": "Ateneo",
      "resultado": "2-1",
      "localia": "visitante",
      "goles": [{ "jugador": "Juan Pérez", "minuto": "24'", "equipo": "canv" }],
      "tarjetas": [{ "jugador": "Juan Pérez", "tipo": "amarilla", "minuto": "41'" }]
    }
  ]
}`;

const PRIMERA_DIVISION_2026_CANV = JSON.stringify(
  { partidos: primeraDivision2026CanvImport },
  null,
  2,
);

function matchesImportRow(match: MatchItem, row: FixtureImportRow): boolean {
  return (
    isSameCategory(match.disciplina?.category || match.disciplina?.name, row.categoria) &&
    String(match.match_date).slice(0, 10) === row.fecha &&
    normalizedImportText(match.opponent_name) === normalizedImportText(row.rival)
  );
}

export default function FixtureBulkImportModal({
  isOpen,
  disciplines,
  matches,
  onClose,
  onImported,
  onError,
  onSuccess,
}: FixtureBulkImportModalProps) {
  const [input, setInput] = useState('');
  const [preview, setPreview] = useState<FixtureImportRow[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const preparePreview = () => {
    const parsed = parseFixtureImport(input);
    setPreview(parsed.rows);
    setErrors(parsed.errors);
  };

  const loadPrimeraDivisionCanv = () => {
    const parsed = parseFixtureImport(PRIMERA_DIVISION_2026_CANV);
    setInput(PRIMERA_DIVISION_2026_CANV);
    setPreview(parsed.rows);
    setErrors(parsed.errors);
  };

  const importRows = async () => {
    if (preview.length === 0 || errors.length > 0) return;
    setSaving(true);
    try {
      const cards = await fetchMatchCards();
      const importedCards: MatchCardEvent[] = [];
      let created = 0;
      let updated = 0;

      for (const row of preview) {
        const discipline = disciplines.find((d) =>
          isSameCategory(d.category || d.name, row.categoria),
        );
        if (!discipline) throw new Error(`No existe una disciplina para ${row.categoria}.`);

        const existing = matches.find((match) => matchesImportRow(match, row));
        const { homeScore, awayScore } = toHomeAwayScore(row);
        const matchDate = new Date(`${row.fecha}T${row.hora || '12:00'}:00`).toISOString();
        const payload = {
          disciplina_id: discipline.id,
          opponent_name: row.rival,
          match_date: matchDate,
          location: row.localia || 'local',
          venue_name: null,
          result: row.resultado,
          home_score: homeScore,
          away_score: awayScore,
          competition: row.torneo || 'Liga Federalense de Fútbol',
          notes: serializeMatchScorers({
            canv_goals: toMatchGoals(row.goles, 'canv'),
            opponent_goals: toMatchGoals(row.goles, 'rival'),
          }),
          updated_at: new Date().toISOString(),
        };

        let matchId = existing?.id;
        if (existing) {
          const { error } = await db.from('partidos').update(payload).eq('id', existing.id);
          if (error) throw new Error(`No se pudo actualizar ${row.rival}: ${error.message}`);
          updated += 1;
        } else {
          const { data, error } = await db.from('partidos').insert(payload);
          if (error) throw new Error(`No se pudo crear ${row.rival}: ${error.message}`);
          matchId = Array.isArray(data) ? data[0]?.id : data?.id;
          created += 1;
        }

        row.tarjetas.forEach((card, index) => {
          const esCanv = (card.equipo || 'canv') === 'canv';
          const duplicate = [...cards, ...importedCards].some(
            (current) =>
              isSameCategory(current.categoria, row.categoria) &&
              current.fecha_partido === row.fecha &&
              normalizedImportText(current.jugador_nombre) === normalizedImportText(card.jugador) &&
              current.tipo_tarjeta === card.tipo &&
              current.minuto === card.minuto,
          );
          if (duplicate) return;
          importedCards.push({
            id: `import-${Date.now()}-${preview.indexOf(row)}-${index}`,
            jugador_nombre: card.jugador,
            equipo: esCanv ? 'C.A.N.V.' : row.rival,
            es_canv: esCanv,
            categoria: row.categoria,
            torneo: row.torneo || 'Liga Federalense de Fútbol',
            fecha_numero: row.fecha_numero || 'Fecha sin número',
            partido: `vs. ${row.rival}`,
            partido_id: matchId,
            tipo_tarjeta: card.tipo,
            minuto: card.minuto,
            motivo: card.motivo,
            fecha_partido: row.fecha,
            sancion_fechas: card.tipo === 'roja' ? card.sancion_fechas || 1 : 0,
            estado_sancion: card.tipo === 'roja' ? 'activa' : 'sin_sancion',
            created_at: new Date().toISOString(),
          });
        });
      }

      if (importedCards.length > 0 && !(await persistMatchCards([...importedCards, ...cards]))) {
        throw new Error('Los partidos se guardaron, pero no se pudieron guardar las tarjetas.');
      }
      await onImported();
      onSuccess(
        `Carga completada: ${created} creados, ${updated} actualizados y ${importedCards.length} tarjetas.`,
      );
      setInput('');
      setPreview([]);
      onClose();
    } catch (error) {
      onError(error instanceof Error ? error.message : 'No se pudo completar la carga masiva.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminModal isOpen={isOpen} onClose={onClose} title="Carga inicial por lote" size="lg">
      <div style={{ overflowY: 'auto', paddingRight: 4 }}>
        <p className="admin-page-subtitle" style={{ marginTop: 0 }}>
          Pegá el lote extraído de la Liga. Solo se aceptan Primera, Reserva y Femenino.
          Pre-Veteranos queda excluido.
        </p>
        <textarea
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setPreview([]);
            setErrors([]);
          }}
          placeholder={EXAMPLE}
          aria-label="Datos de partidos a importar"
          style={{
            width: '100%',
            minHeight: 250,
            fontFamily: 'monospace',
            fontSize: '0.78rem',
            resize: 'vertical',
          }}
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 12, alignItems: 'center' }}>
          <button type="button" className="btn btn-outline" onClick={() => setInput(EXAMPLE)}>
            Ver ejemplo
          </button>
          <button type="button" className="btn btn-outline" onClick={loadPrimeraDivisionCanv}>
            Precargar Nueva Vizcaya 2026
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={preparePreview}
            disabled={!input.trim()}
          >
            Validar lote
          </button>
        </div>

        {errors.length > 0 && (
          <div className="admin-alert admin-alert-error" style={{ marginTop: 16 }} role="alert">
            <strong>Corregí el lote antes de importarlo.</strong>
            {errors.slice(0, 8).map((error) => (
              <div key={error}>{error}</div>
            ))}
            {errors.length > 8 && <div>Y {errors.length - 8} errores más.</div>}
          </div>
        )}

        {preview.length > 0 && errors.length === 0 && (
          <div style={{ marginTop: 16 }}>
            <strong>{preview.length} partidos listos para importar</strong>
            <div
              className="admin-table-wrap"
              style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto' }}
            >
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Categoría</th>
                    <th>Fecha</th>
                    <th>Rival</th>
                    <th>Resultado</th>
                    <th>Datos</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row) => (
                    <tr key={`${row.categoria}-${row.fecha}-${row.rival}`}>
                      <td>{row.categoria}</td>
                      <td>{row.fecha}</td>
                      <td>{row.rival}</td>
                      <td>{row.resultado}</td>
                      <td>
                        {row.goles.length} goles, {row.tarjetas.length} tarjetas
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="admin-cell-muted" style={{ marginTop: 8 }}>
              Si ya existe un partido con la misma categoría, fecha y rival, se actualizará en vez
              de duplicarse.
            </p>
            {input === PRIMERA_DIVISION_2026_CANV && (
              <p className="admin-cell-muted" style={{ marginTop: 8 }}>
                Las fechas de esta precarga son provisorias, salvo Fecha 6. Podés editarlas después.
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={importRows}
              disabled={saving}
            >
              {saving ? 'Importando...' : `Importar ${preview.length} partidos`}
            </button>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
