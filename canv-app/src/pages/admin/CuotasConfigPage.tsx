import { useEffect, useState, useCallback } from 'react';
import { db } from '../../lib/db';
import { useAuth } from '../../context/AuthContext';
import { logAdminError } from '../../lib/adminUtils';
import { logAuditEvent } from '../../lib/auditService';
import { useToast } from '../../components/admin/AdminToast';
import { Check, Shield, ChevronDown, ChevronUp } from '../../icons';
import './Admin.css';

interface CuotaConfig {
  id: string;
  tipo: string;
  monto: number;
  descripcion: string;
}

const TIPO_INFO: Record<string, { label: string; color: string; badge?: string }> = {
  socio: { label: 'Socio General', color: '#e30613', badge: 'Cuota Oficial Única' },
  activo: { label: 'Activo', color: '#64748b', badge: 'Histórico / En desuso' },
  cadete: { label: 'Cadete', color: '#64748b', badge: 'Histórico / En desuso' },
  grupo_familiar: { label: 'Grupo Familiar', color: '#64748b', badge: 'Inactivo' },
  deportiva: { label: 'Cuota Deportiva', color: '#ea580c' },
};

export default function CuotasConfigPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [configs, setConfigs] = useState<CuotaConfig[]>([]);
  const [disciplinas, setDisciplinas] = useState<
    { id: string; name: string; category: string; monto_mensual: number }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, number>>({});
  const [descripciones, setDescripciones] = useState<Record<string, string>>({});
  const [showHistoricos, setShowHistoricos] = useState(false);

  const fetchConfig = useCallback(async () => {
    const [{ data: cuotasData, error: cuotasError }, { data: discData, error: discError }] =
      await Promise.all([
        db.from('cuotas_config').select('*').neq('tipo', 'deportiva').order('tipo'),
        db
          .from('disciplinas')
          .select('id, name, category, monto_mensual')
          .eq('is_active', true)
          .order('name'),
      ]);

    logAdminError('cargar config cuotas', cuotasError);
    logAdminError('cargar disciplinas', discError);

    const vals: Record<string, number> = {};
    const descs: Record<string, string> = {};

    if (cuotasData) {
      setConfigs(cuotasData as CuotaConfig[]);
      cuotasData.forEach((c: CuotaConfig) => {
        vals[c.tipo] = c.monto;
        descs[c.tipo] = c.descripcion || '';
      });
    }
    if (discData) {
      setDisciplinas(discData);
      discData.forEach((d: { id: string; monto_mensual: number }) => {
        vals[`disc_${d.id}`] = d.monto_mensual;
      });
    }
    setValores(vals);
    setDescripciones(descs);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchConfig();
  }, [fetchConfig]);

  const handleSave = async (tipo: string) => {
    setSaving(tipo);
    let error;
    let savedSuccessfully = false;
    if (tipo.startsWith('disc_')) {
      const id = tipo.replace('disc_', '');
      ({ error } = await db
        .from('disciplinas')
        .update({ monto_mensual: valores[tipo] })
        .eq('id', id));
    } else {
      if (tipo !== 'socio') {
        setSaving(null);
        return;
      }
      const response = await db.rpc('actualizar_cuota_societaria', {
        p_monto: valores.socio ?? socioConfig.monto,
        p_descripcion: descripciones.socio ?? socioConfig.descripcion,
      });
      error = response.error;
    }
    logAdminError('guardar config cuota', error);
    if (!error) {
      savedSuccessfully = true;
      await fetchConfig();
      logAuditEvent({
        action: 'ACTUALIZAR_VALOR_CUOTA',
        entity: 'cuotas_config',
        details: {
          tipo,
          nuevo_monto: valores[tipo],
          descripcion: descripciones[tipo] ?? '',
        },
        user,
      });
    } else {
      toast('No se pudo guardar la cuota. Intentá nuevamente.', 'error');
    }
    if (savedSuccessfully) {
      setSaved(tipo);
      setTimeout(() => setSaved(null), 2000);
    }
    setSaving(null);
  };

  if (loading)
    return (
      <div style={{ textAlign: 'center', padding: 'var(--space-12)' }}>
        <span className="spinner" style={{ width: 36, height: 36, borderWidth: 3 }} />
      </div>
    );

  const socioConfig = configs.find((c) => c.tipo === 'socio') || {
    id: 'socio-default',
    tipo: 'socio',
    monto: 8000,
    descripcion: 'Cuota social general del club',
  };

  const historicosConfigs = configs.filter((c) => c.tipo !== 'socio');

  return (
    <div>
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Configuración de Cuotas y Membresías</h1>
          <p className="admin-page-subtitle">
            Gestioná el valor de la cuota societaria única del club y las cuotas deportivas
          </p>
        </div>
      </div>

      <div
        style={{
          background: 'linear-gradient(135deg, rgba(227,6,19,0.06), rgba(0,0,0,0.02))',
          border: '1px solid rgba(227,6,19,0.2)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--space-4) var(--space-5)',
          marginBottom: 'var(--space-6)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-3)',
        }}
      >
        <Shield size={24} color="var(--color-primary)" style={{ flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--color-text)' }}>
            Membresía Única Simplificada
          </div>
          <p style={{ margin: 0, fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
            Actualmente el club opera con <strong>un único tipo de socio general</strong> («Socio»),
            sin distinción entre cadetes ni grupos familiares. Podés ajustar el monto mensual y la
            descripción oficial a continuación.
          </p>
        </div>
      </div>

      <h2 style={{ fontSize: 'var(--text-lg)', marginBottom: 'var(--space-4)' }}>
        Cuota Societaria Principal
      </h2>

      {/* Tarjeta destacada de Cuota Socio */}
      <div
        className="admin-card"
        style={{
          borderLeft: '5px solid var(--color-primary)',
          boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
          marginBottom: 'var(--space-6)',
        }}
      >
        <div className="admin-card-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
              <span className="admin-card-title" style={{ fontSize: 'var(--text-lg)' }}>
                Socio (Cuota General del C.A.N.V.)
              </span>
              <span
                style={{
                  background: 'rgba(227,6,19,0.1)',
                  color: 'var(--color-primary)',
                  fontWeight: 700,
                  fontSize: '11px',
                  padding: '2px 8px',
                  borderRadius: '12px',
                }}
              >
                Activa / Pública
              </span>
            </div>
            <p
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--color-text-muted)',
                margin: '4px 0 0',
              }}
            >
              Esta es la membresía que ven todos los socios al registrarse o consultar en la web
              oficial.
            </p>
          </div>
        </div>

        <div className="admin-card-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 'var(--space-4)',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <label
                style={{
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  color: 'var(--color-text-muted)',
                  display: 'block',
                  marginBottom: 'var(--space-2)',
                }}
              >
                Monto mensual ($)
              </label>
              <div style={{ position: 'relative' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-text-muted)',
                    fontWeight: 700,
                    fontSize: 'var(--text-lg)',
                  }}
                >
                  $
                </span>
                <input
                  type="number"
                  className="admin-input"
                  style={{ paddingLeft: '28px', fontSize: 'var(--text-xl)', fontWeight: 700 }}
                  value={valores['socio'] ?? socioConfig.monto}
                  onChange={(e) => setValores((v) => ({ ...v, socio: Number(e.target.value) }))}
                  min={0}
                  step={500}
                />
              </div>
            </div>

            <div>
              <label
                style={{
                  fontSize: 'var(--text-sm)',
                  fontWeight: 600,
                  color: 'var(--color-text-muted)',
                  display: 'block',
                  marginBottom: 'var(--space-2)',
                }}
              >
                Descripción oficial
              </label>
              <input
                type="text"
                className="admin-input"
                value={descripciones['socio'] ?? socioConfig.descripcion}
                onChange={(e) => setDescripciones((d) => ({ ...d, socio: e.target.value }))}
                placeholder="Ej. Cuota social general del club"
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 'var(--space-4)',
              paddingTop: 'var(--space-4)',
              borderTop: '1px solid var(--color-border)',
            }}
          >
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
              Valor actual visible al público:{' '}
              <strong style={{ color: 'var(--color-primary)' }}>
                ${(valores['socio'] ?? socioConfig.monto).toLocaleString('es-AR')}
              </strong>{' '}
              /mes
            </div>

            <button
              className={`btn ${saved === 'socio' ? '' : 'btn-primary'}`}
              style={saved === 'socio' ? { background: '#16a34a', color: 'white' } : {}}
              onClick={() => handleSave('socio')}
              disabled={saving === 'socio'}
            >
              {saving === 'socio' ? (
                <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
              ) : saved === 'socio' ? (
                <>
                  <Check size={16} /> Guardado
                </>
              ) : (
                'Guardar Cambios'
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Categorías secundarias / archivadas */}
      {historicosConfigs.length > 0 && (
        <div style={{ marginBottom: 'var(--space-8)' }}>
          <button
            type="button"
            onClick={() => setShowHistoricos(!showHistoricos)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-2)',
              fontSize: 'var(--text-sm)',
              color: 'var(--color-text-muted)',
              padding: 'var(--space-2) 0',
              fontWeight: 600,
            }}
          >
            {showHistoricos ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            {showHistoricos
              ? 'Ocultar tipos de socios secundarios o inactivos'
              : 'Ver tipos de socios secundarios o inactivos (Cadete, Activo, etc.)'}
          </button>

          {showHistoricos && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 'var(--space-4)',
                marginTop: 'var(--space-3)',
              }}
            >
              {historicosConfigs.map((config) => {
                const info = TIPO_INFO[config.tipo] ?? {
                  label: config.tipo,
                  color: '#64748b',
                  badge: 'Inactivo',
                };
                const isSaving = saving === config.tipo;
                const isSaved = saved === config.tipo;

                return (
                  <div key={config.id} className="admin-card" style={{ opacity: 0.9 }}>
                    <div
                      className="admin-card-header"
                      style={{ borderLeft: `4px solid ${info.color}` }}
                    >
                      <div>
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}
                        >
                          <span className="admin-card-title">{info.label}</span>
                          {info.badge && (
                            <span
                              style={{
                                background: '#f1f5f9',
                                color: '#64748b',
                                fontSize: '10px',
                                padding: '1px 6px',
                                borderRadius: '8px',
                              }}
                            >
                              {info.badge}
                            </span>
                          )}
                        </div>
                        <p
                          style={{
                            fontSize: 'var(--text-xs)',
                            color: 'var(--color-text-muted)',
                            margin: '4px 0 0',
                          }}
                        >
                          {config.descripcion}
                        </p>
                      </div>
                    </div>
                    <div className="admin-card-body">
                      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                        <div style={{ position: 'relative', flex: 1 }}>
                          <span
                            style={{
                              position: 'absolute',
                              left: '12px',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              color: 'var(--color-text-muted)',
                              fontWeight: 700,
                              fontSize: 'var(--text-lg)',
                            }}
                          >
                            $
                          </span>
                          <input
                            type="number"
                            className="admin-input"
                            style={{
                              paddingLeft: '28px',
                              fontSize: 'var(--text-base)',
                              fontWeight: 600,
                            }}
                            value={valores[config.tipo] ?? config.monto}
                            onChange={(e) =>
                              setValores((v) => ({ ...v, [config.tipo]: Number(e.target.value) }))
                            }
                            min={0}
                            step={500}
                          />
                        </div>
                        <button
                          className={`btn btn-sm ${isSaved ? '' : 'btn-primary'}`}
                          style={isSaved ? { background: '#16a34a', color: 'white' } : {}}
                          onClick={() => handleSave(config.tipo)}
                          disabled={isSaving}
                        >
                          {isSaving ? (
                            <span
                              className="spinner"
                              style={{ width: 14, height: 14, borderWidth: 2 }}
                            />
                          ) : isSaved ? (
                            'Guardado'
                          ) : (
                            'Guardar'
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Cuotas Deportivas */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 'var(--space-4)',
        }}
      >
        <h2 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>
          Cuotas Deportivas (Por Disciplina)
        </h2>
        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
          Gestioná las disciplinas en{' '}
          <a href="/admin/disciplinas" style={{ color: 'var(--color-primary)' }}>
            Disciplinas
          </a>
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 'var(--space-5)',
        }}
      >
        {disciplinas.map((disc) => {
          const key = `disc_${disc.id}`;
          const isSaving = saving === key;
          const isSaved = saved === key;

          return (
            <div key={disc.id} className="admin-card">
              <div
                className="admin-card-header"
                style={{
                  borderLeft: `4px solid #ea580c`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <span className="admin-card-title">{disc.name}</span>
                  </div>
                  <p
                    style={{
                      fontSize: 'var(--text-xs)',
                      color: 'var(--color-text-muted)',
                      margin: '4px 0 0',
                    }}
                  >
                    Categoría: {disc.category || 'General'}
                  </p>
                </div>
              </div>
              <div className="admin-card-body">
                <label
                  style={{
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                    color: 'var(--color-text-muted)',
                    display: 'block',
                    marginBottom: 'var(--space-2)',
                  }}
                >
                  Monto mensual ($)
                </label>
                <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: '12px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--color-text-muted)',
                        fontWeight: 700,
                        fontSize: 'var(--text-lg)',
                      }}
                    >
                      $
                    </span>
                    <input
                      type="number"
                      className="admin-input"
                      style={{ paddingLeft: '28px', fontSize: 'var(--text-xl)', fontWeight: 700 }}
                      value={valores[key] ?? disc.monto_mensual}
                      onChange={(e) => setValores((v) => ({ ...v, [key]: Number(e.target.value) }))}
                      min={0}
                      step={500}
                    />
                  </div>
                  <button
                    className={`btn btn-sm ${isSaved ? '' : 'btn-primary'}`}
                    style={isSaved ? { background: '#16a34a', color: 'white' } : {}}
                    onClick={() => handleSave(key)}
                    disabled={isSaving}
                  >
                    {isSaving ? (
                      <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                    ) : isSaved ? (
                      'Guardado'
                    ) : (
                      'Guardar'
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tabla resumen */}
      <div className="admin-card" style={{ marginTop: 'var(--space-6)' }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">Resumen de cuotas vigentes</h2>
        </div>
        <div className="admin-card-body">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Descripción</th>
                  <th>Monto mensual</th>
                  <th>Monto anual</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                      Socio (Cuota General)
                    </span>
                  </td>
                  <td style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                    {descripciones['socio'] || socioConfig.descripcion}
                  </td>
                  <td style={{ fontWeight: 700, fontSize: 'var(--text-lg)' }}>
                    ${(valores['socio'] ?? socioConfig.monto).toLocaleString('es-AR')}
                  </td>
                  <td style={{ color: 'var(--color-text-muted)' }}>
                    ${((valores['socio'] ?? socioConfig.monto) * 12).toLocaleString('es-AR')}
                  </td>
                </tr>
                {disciplinas.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <span style={{ fontWeight: 600 }}>Deportiva: {d.name}</span>
                    </td>
                    <td style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>
                      Cuota mensual disciplina {d.name} ({d.category || 'General'})
                    </td>
                    <td style={{ fontWeight: 700, fontSize: 'var(--text-base)' }}>
                      ${(valores[`disc_${d.id}`] ?? d.monto_mensual).toLocaleString('es-AR')}
                    </td>
                    <td style={{ color: 'var(--color-text-muted)' }}>
                      ${((valores[`disc_${d.id}`] ?? d.monto_mensual) * 12).toLocaleString('es-AR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 'var(--space-4)',
              padding: 'var(--space-4)',
              background: '#f8fafc',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid #e2e8f0',
            }}
          >
            <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: '#334155' }}>
              <strong>Nota:</strong> Todos los nuevos socios abonan la cuota base de{' '}
              <strong>Socio</strong>. Si el socio es además jugador federado en una disciplina, su
              cuota mensual total será la suma de la cuota social + la cuota deportiva
              correspondiente.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
