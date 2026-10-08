import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/admin/AdminToast';
import {
  fetchAuditLogs,
  getSystemLogs,
  clearSystemLogs,
  generateFullDatabaseDump,
  downloadBackupFile,
  fetchBackupHistory,
  fetchScheduledBackupConfig,
  saveScheduledBackupConfig,
  getScheduledBackupConfig,
  type AuditLogEntry,
  type SystemLogEntry,
  type BackupRecord,
  type ScheduledBackupConfig,
  ALL_BACKUP_TABLES,
} from '../../lib/auditService';
import {
  Shield,
  Search,
  RefreshCw,
  Download,
  Database,
  Trash2,
  Calendar,
  CheckCircle,
  Clock,
  Activity,
  Archive,
} from '../../icons';
import './Admin.css';

export default function AuditoriaBackupsPage() {
  const { user, profile, isSuperAdmin } = useAuth();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<'audit' | 'logs' | 'backups'>('audit');

  // Auditoría
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState('todos');

  // System Logs
  const [systemLogs, setSystemLogs] = useState<SystemLogEntry[]>([]);
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'warn' | 'error'>('all');

  // Backups
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>([]);
  const [scheduledConfig, setScheduledConfig] = useState<ScheduledBackupConfig>(
    getScheduledBackupConfig(),
  );
  const [generatingBackup, setGeneratingBackup] = useState(false);
  const [backupFormat, setBackupFormat] = useState<'json' | 'sql'>('json');
  const [verifiedFile, setVerifiedFile] = useState<{
    filename: string;
    totalRecords: number;
    tables: string[];
    exportedAt: string;
  } | null>(null);

  // Cargar datos iniciales desde base de datos
  const loadData = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const [logs, history, sched] = await Promise.all([
        fetchAuditLogs(),
        fetchBackupHistory(),
        fetchScheduledBackupConfig(),
      ]);
      setAuditLogs(logs);
      setBackupHistory(history);
      setScheduledConfig(sched);
    } catch (err) {
      console.error('Error cargando datos de auditoría:', err);
    } finally {
      setLoadingAudit(false);
    }

    setSystemLogs(getSystemLogs());
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Si no es Administrador
  const canAccess = isSuperAdmin || profile?.role === 'admin' || profile?.role === 'superadmin';
  if (!canAccess) {
    return (
      <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
        <div style={{ color: '#dc2626', marginBottom: 'var(--space-4)' }}>
          <Shield size={56} style={{ margin: '0 auto' }} />
        </div>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: 'var(--text-2xl)' }}>
          Acceso Restringido a Administradores
        </h2>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: 500, margin: '8px auto' }}>
          Este módulo contiene herramientas sensibles del sistema, logs de auditoría y gestión de
          copias de seguridad de la base de datos de C.A.N.V.
        </p>
      </div>
    );
  }

  // ── ACCIONES: BACKUP ──────────────────────────────────────────────
  const handleGenerateBackup = async () => {
    setGeneratingBackup(true);
    try {
      const { jsonString, sqlDumpString, record } = await generateFullDatabaseDump(
        user?.email || 'admin@canv.com',
      );

      if (backupFormat === 'json') {
        downloadBackupFile(jsonString, record.filename, 'application/json');
      } else {
        const sqlFilename = record.filename.replace('.json', '.sql');
        downloadBackupFile(sqlDumpString, sqlFilename, 'text/sql');
      }

      toast(`Backup generado con éxito: ${record.total_records} registros exportados.`, 'success');
      const updatedHistory = await fetchBackupHistory();
      setBackupHistory(updatedHistory);
      // Recargar logs
      const updatedAudit = await fetchAuditLogs();
      setAuditLogs(updatedAudit);
      setSystemLogs(getSystemLogs());
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast('Error al generar el backup: ' + msg, 'error');
    } finally {
      setGeneratingBackup(false);
    }
  };

  const handleSaveScheduled = async () => {
    await saveScheduledBackupConfig(scheduledConfig);
    toast('Configuración de backup programado guardada en la base de datos.', 'success');
  };

  const handleClearLogs = () => {
    clearSystemLogs();
    setSystemLogs([]);
    toast('Logs de sistema limpiados.', 'info');
  };

  const handleVerifyBackupUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (parsed.metadata && parsed.tables) {
          setVerifiedFile({
            filename: file.name,
            totalRecords: parsed.metadata.total_records || 0,
            tables: Object.keys(parsed.tables),
            exportedAt: parsed.metadata.exported_at || new Date().toISOString(),
          });
          toast('Archivo de backup válido verificado.', 'success');
        } else {
          toast('El archivo no contiene la estructura de backup válida de CANV.', 'error');
        }
      } catch {
        toast('El archivo no es un JSON válido.', 'error');
      }
    };
    reader.readAsText(file);
  };

  // Filtrado de auditoría
  const filteredAudit = auditLogs.filter((log) => {
    const matchesSearch =
      auditSearch === '' ||
      log.action.toLowerCase().includes(auditSearch.toLowerCase()) ||
      log.entity.toLowerCase().includes(auditSearch.toLowerCase()) ||
      (log.user_email && log.user_email.toLowerCase().includes(auditSearch.toLowerCase())) ||
      (log.user_name && log.user_name.toLowerCase().includes(auditSearch.toLowerCase()));

    if (!matchesSearch) return false;

    if (auditFilter === 'todos') return true;
    if (auditFilter === 'usuarios')
      return (
        log.entity === 'profiles' || log.entity === 'socios' || log.entity === 'grupos_familiares'
      );
    if (auditFilter === 'cuotas')
      return log.entity === 'pagos' || log.entity === 'cuotas' || log.action.includes('PAGO');
    if (auditFilter === 'seguridad')
      return (
        log.action.includes('ROL') ||
        log.action.includes('AUTH') ||
        log.action.includes('SESION') ||
        log.action.includes('RECHAZAR')
      );
    if (auditFilter === 'deportes')
      return (
        log.entity === 'partidos' ||
        log.entity === 'matches' ||
        log.entity === 'disciplinas' ||
        log.entity === 'jugadores'
      );
    if (auditFilter === 'contenido')
      return (
        log.entity === 'noticias' ||
        log.entity === 'galeria' ||
        log.entity === 'sponsors' ||
        log.entity === 'productos'
      );
    if (auditFilter === 'backups')
      return log.entity === 'backups' || log.entity === 'config_backups';
    return true;
  });

  // Filtrado de system logs
  const filteredSystemLogs = systemLogs.filter((l) => {
    if (logLevelFilter === 'all') return true;
    return l.level === logLevelFilter;
  });

  return (
    <div>
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span
              style={{
                background: '#dc2626',
                color: '#fff',
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Shield size={12} /> SUPER ADMIN
            </span>
          </div>
          <h1 className="admin-page-title">Centro de Auditoría, Logs y Backups</h1>
          <p className="admin-page-subtitle">
            Monitoreo en tiempo real de operaciones, registro de seguridad y control integral de
            copias de seguridad de la base de datos
          </p>
        </div>

        <button className="btn btn-secondary btn-sm" onClick={loadData} title="Refrescar datos">
          <RefreshCw size={14} /> Actualizar
        </button>
      </div>

      {/* Tabs */}
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <div
          className="tabs"
          style={{ borderBottom: '2px solid var(--color-border)', display: 'flex', gap: '8px' }}
        >
          <button
            className={`tab ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => setActiveTab('audit')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Activity size={16} /> Registros de Auditoría ({auditLogs.length})
          </button>
          <button
            className={`tab ${activeTab === 'logs' ? 'active' : ''}`}
            onClick={() => setActiveTab('logs')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Clock size={16} /> Logs de Sistema ({systemLogs.length})
          </button>
          <button
            className={`tab ${activeTab === 'backups' ? 'active' : ''}`}
            onClick={() => setActiveTab('backups')}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Database size={16} /> Backups y Programación
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* PESTAÑA 1: AUDITORÍA */}
      {/* ========================================================================= */}
      {activeTab === 'audit' && (
        <div>
          {/* Métricas de Auditoría */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 'var(--space-4)',
              marginBottom: 'var(--space-6)',
            }}
          >
            <div className="admin-card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Total Eventos
              </div>
              <div style={{ fontSize: '24px', fontWeight: 700, marginTop: '4px' }}>
                {auditLogs.length}
              </div>
            </div>
            <div className="admin-card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Usuarios / Socios
              </div>
              <div
                style={{ fontSize: '24px', fontWeight: 700, color: '#2563eb', marginTop: '4px' }}
              >
                {auditLogs.filter((l) => l.entity === 'profiles' || l.entity === 'socios').length}
              </div>
            </div>
            <div className="admin-card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Cuotas y Pagos
              </div>
              <div
                style={{ fontSize: '24px', fontWeight: 700, color: '#16a34a', marginTop: '4px' }}
              >
                {
                  auditLogs.filter(
                    (l) =>
                      l.entity === 'pagos' || l.entity === 'cuotas' || l.action.includes('PAGO'),
                  ).length
                }
              </div>
            </div>
            <div className="admin-card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Seguridad y Roles
              </div>
              <div
                style={{ fontSize: '24px', fontWeight: 700, color: '#dc2626', marginTop: '4px' }}
              >
                {
                  auditLogs.filter((l) => l.action.includes('ROL') || l.action.includes('AUTH'))
                    .length
                }
              </div>
            </div>
            <div className="admin-card" style={{ padding: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                Backups Realizados
              </div>
              <div
                style={{ fontSize: '24px', fontWeight: 700, color: '#7c3aed', marginTop: '4px' }}
              >
                {auditLogs.filter((l) => l.entity === 'backups').length}
              </div>
            </div>
          </div>

          {/* Filtros de Auditoría */}
          <div
            style={{
              display: 'flex',
              gap: 'var(--space-3)',
              marginBottom: 'var(--space-4)',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '260px' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  className="admin-input"
                  placeholder="Buscar por usuario, acción o entidad..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  style={{ paddingLeft: '32px' }}
                />
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {(
                [
                  'todos',
                  'usuarios',
                  'cuotas',
                  'seguridad',
                  'deportes',
                  'contenido',
                  'backups',
                ] as const
              ).map((fil) => (
                <button
                  key={fil}
                  className={`btn btn-sm ${auditFilter === fil ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setAuditFilter(fil)}
                  style={{ textTransform: 'capitalize' }}
                >
                  {fil}
                </button>
              ))}
            </div>
          </div>

          {/* Tabla de Auditoría */}
          <div className="admin-card">
            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Fecha y Hora</th>
                    <th>Usuario</th>
                    <th>Acción</th>
                    <th>Entidad</th>
                    <th>Detalles</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingAudit ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                        <span
                          className="spinner"
                          style={{ width: 28, height: 28, borderWidth: 3 }}
                        />
                      </td>
                    </tr>
                  ) : filteredAudit.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        style={{
                          textAlign: 'center',
                          padding: 'var(--space-8)',
                          color: 'var(--color-text-muted)',
                        }}
                      >
                        No se encontraron registros de auditoría que coincidan con la búsqueda.
                      </td>
                    </tr>
                  ) : (
                    filteredAudit.map((log) => {
                      const isSecurity =
                        log.action.includes('ROL') ||
                        log.action.includes('AUTH') ||
                        log.action.includes('RECHAZAR');
                      const isBackup = log.entity === 'backups';

                      return (
                        <tr key={log.id}>
                          <td style={{ whiteSpace: 'nowrap', fontSize: '12px' }}>
                            {new Date(log.created_at).toLocaleString('es-AR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, fontSize: '13px' }}>
                              {log.user_name || 'Super Admin'}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                              {log.user_email || '—'}
                            </div>
                          </td>
                          <td>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: 700,
                                background: isSecurity
                                  ? '#fee2e2'
                                  : isBackup
                                    ? '#dcfce7'
                                    : '#f1f5f9',
                                color: isSecurity ? '#991b1b' : isBackup ? '#166534' : '#334155',
                              }}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td>
                            <span
                              style={{
                                fontSize: '12px',
                                fontWeight: 600,
                                color: 'var(--color-text-muted)',
                              }}
                            >
                              {log.entity}
                            </span>
                          </td>
                          <td>
                            {log.details ? (
                              <pre
                                style={{
                                  margin: 0,
                                  fontSize: '11px',
                                  background: '#f8fafc',
                                  padding: '4px 8px',
                                  borderRadius: '4px',
                                  maxHeight: '60px',
                                  overflowY: 'auto',
                                  whiteSpace: 'pre-wrap',
                                }}
                              >
                                {JSON.stringify(log.details, null, 2)}
                              </pre>
                            ) : (
                              <span style={{ color: 'var(--color-text-muted)', fontSize: '12px' }}>
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 2: LOGS DEL SISTEMA */}
      {/* ========================================================================= */}
      {activeTab === 'logs' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 'var(--space-4)',
              flexWrap: 'wrap',
              gap: 'var(--space-3)',
            }}
          >
            <div style={{ display: 'flex', gap: '8px' }}>
              {(['all', 'error', 'warn', 'info'] as const).map((lvl) => (
                <button
                  key={lvl}
                  className={`btn btn-sm ${logLevelFilter === lvl ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setLogLevelFilter(lvl)}
                  style={{ textTransform: 'uppercase' }}
                >
                  {lvl === 'all' ? 'Todos los Niveles' : lvl}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-secondary btn-sm" onClick={handleClearLogs}>
                <Trash2 size={14} /> Limpiar Logs
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const content = systemLogs
                    .map(
                      (l) =>
                        `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.source}]: ${l.message}`,
                    )
                    .join('\n');
                  downloadBackupFile(content, `canv_system_logs_${Date.now()}.txt`, 'text/sql');
                }}
              >
                <Download size={14} /> Descargar .txt
              </button>
            </div>
          </div>

          <div
            className="admin-card"
            style={{
              background: '#0f172a',
              color: '#f8fafc',
              fontFamily: 'monospace',
              padding: 'var(--space-4)',
              borderRadius: 'var(--radius-lg)',
              maxHeight: '550px',
              overflowY: 'auto',
            }}
          >
            {filteredSystemLogs.length === 0 ? (
              <div style={{ color: '#64748b', textAlign: 'center', padding: 'var(--space-8)' }}>
                No hay logs del sistema en esta categoría.
              </div>
            ) : (
              filteredSystemLogs.map((l) => {
                const color =
                  l.level === 'error' ? '#f87171' : l.level === 'warn' ? '#fde047' : '#38bdf8';

                return (
                  <div
                    key={l.id}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.06)',
                      padding: '6px 0',
                      fontSize: '12px',
                      display: 'flex',
                      gap: '8px',
                      alignItems: 'flex-start',
                    }}
                  >
                    <span style={{ color: '#64748b', flexShrink: 0 }}>
                      {new Date(l.timestamp).toLocaleTimeString('es-AR')}
                    </span>
                    <span
                      style={{
                        color,
                        fontWeight: 700,
                        width: '55px',
                        flexShrink: 0,
                        textTransform: 'uppercase',
                      }}
                    >
                      [{l.level}]
                    </span>
                    <span style={{ color: '#a5b4fc', fontWeight: 600, flexShrink: 0 }}>
                      [{l.source}]
                    </span>
                    <span style={{ color: '#e2e8f0', wordBreak: 'break-all' }}>{l.message}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* PESTAÑA 3: BACKUPS */}
      {/* ========================================================================= */}
      {activeTab === 'backups' && (
        <div>
          {/* Card Principal: Generar Backup Inmediato */}
          <div
            className="admin-card"
            style={{
              marginBottom: 'var(--space-6)',
              background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
              color: '#fff',
              border: 'none',
              padding: 'var(--space-6)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
              }}
            >
              <div>
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: 'var(--text-xl)',
                    color: '#fff',
                    margin: 0,
                    marginBottom: '4px',
                  }}
                >
                  Generar Backup Completo Inmediato
                </h2>
                <p
                  style={{ margin: 0, fontSize: 'var(--text-sm)', color: '#94a3b8', maxWidth: 600 }}
                >
                  Exporta en tiempo real las 14 tablas del sistema ({ALL_BACKUP_TABLES.join(', ')}),
                  socios, cuotas, jugadores y noticias en un archivo autocontenido descargable.
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <select
                  className="admin-select"
                  value={backupFormat}
                  onChange={(e) => setBackupFormat(e.target.value as 'json' | 'sql')}
                  style={{
                    width: 'auto',
                    background: '#334155',
                    color: '#fff',
                    borderColor: '#475569',
                  }}
                >
                  <option value="json">Formato JSON (Estructurado)</option>
                  <option value="sql">Formato SQL (Dump INSERTs)</option>
                </select>

                <button
                  className="btn btn-primary"
                  onClick={handleGenerateBackup}
                  disabled={generatingBackup}
                  style={{
                    background: '#16a34a',
                    borderColor: '#16a34a',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                  }}
                >
                  {generatingBackup ? (
                    <>
                      <span className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} />
                      Generando Dump...
                    </>
                  ) : (
                    <>
                      <Download size={18} /> Generar y Descargar Backup
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 'var(--space-6)',
              marginBottom: 'var(--space-6)',
            }}
          >
            {/* Configuración de Backup Programado */}
            <div className="admin-card">
              <div className="admin-card-header">
                <h3
                  className="admin-card-title"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <Calendar size={18} /> Programación Automática de Backups
                </h3>
              </div>
              <div className="admin-card-body">
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  <label
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}
                  >
                    <input
                      type="checkbox"
                      checked={scheduledConfig.enabled}
                      onChange={(e) =>
                        setScheduledConfig((c) => ({ ...c, enabled: e.target.checked }))
                      }
                      style={{ width: 18, height: 18 }}
                    />
                    <span style={{ fontWeight: 600 }}>
                      Habilitar Backups Automáticos Programados
                    </span>
                  </label>
                </div>

                <div className="admin-form-row">
                  <div>
                    <label className="form-label">Frecuencia</label>
                    <select
                      className="admin-select"
                      disabled={!scheduledConfig.enabled}
                      value={scheduledConfig.frequency}
                      onChange={(e) =>
                        setScheduledConfig((c) => ({
                          ...c,
                          frequency: e.target.value as 'daily' | 'weekly' | 'monthly',
                        }))
                      }
                    >
                      <option value="daily">Diario (Todos los días)</option>
                      <option value="weekly">Semanal (Cada domingo)</option>
                      <option value="monthly">Mensual (1° de cada mes)</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Hora de ejecución</label>
                    <input
                      type="time"
                      className="admin-input"
                      disabled={!scheduledConfig.enabled}
                      value={scheduledConfig.time}
                      onChange={(e) => setScheduledConfig((c) => ({ ...c, time: e.target.value }))}
                    />
                  </div>
                </div>

                {scheduledConfig.enabled && scheduledConfig.next_run && (
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-3)',
                      marginTop: 'var(--space-4)',
                      fontSize: 'var(--text-xs)',
                      color: '#166534',
                    }}
                  >
                    <strong>Próximo backup estimado:</strong>{' '}
                    {new Date(scheduledConfig.next_run).toLocaleString('es-AR')}
                  </div>
                )}

                <button
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: 'var(--space-4)' }}
                  onClick={handleSaveScheduled}
                >
                  Guardar Configuración
                </button>
              </div>
            </div>

            {/* Verificador de Backup */}
            <div className="admin-card">
              <div className="admin-card-header">
                <h3
                  className="admin-card-title"
                  style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <Archive size={18} /> Verificar Integridad de Archivo de Backup
                </h3>
              </div>
              <div className="admin-card-body">
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
                  Seleccioná un archivo <code>.json</code> descargado previamente para validar su
                  estructura, cantidad de registros y tablas incluidas:
                </p>

                <input
                  type="file"
                  accept=".json"
                  onChange={handleVerifyBackupUpload}
                  style={{ fontSize: 'var(--text-sm)', marginTop: 'var(--space-2)' }}
                />

                {verifiedFile && (
                  <div
                    style={{
                      marginTop: 'var(--space-4)',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: 'var(--radius-md)',
                      padding: 'var(--space-3)',
                      fontSize: 'var(--text-xs)',
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#16a34a', marginBottom: 4 }}>
                      ✅ Archivo Válido: {verifiedFile.filename}
                    </div>
                    <div>
                      <strong>Total Registros:</strong> {verifiedFile.totalRecords}
                    </div>
                    <div>
                      <strong>Fecha de Exportación:</strong>{' '}
                      {new Date(verifiedFile.exportedAt).toLocaleString('es-AR')}
                    </div>
                    <div>
                      <strong>Tablas incluidas:</strong> {verifiedFile.tables.join(', ')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Historial de Backups */}
          <div className="admin-card">
            <div className="admin-card-header">
              <h3 className="admin-card-title">Historial de Backups Realizados</h3>
            </div>
            <div className="admin-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Nombre de Archivo</th>
                    <th>Tipo</th>
                    <th>Registros</th>
                    <th>Tamaño</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {backupHistory.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: 'center',
                          padding: 'var(--space-6)',
                          color: 'var(--color-text-muted)',
                        }}
                      >
                        Aún no se han generado copias de seguridad en esta sesión.
                      </td>
                    </tr>
                  ) : (
                    backupHistory.map((b) => (
                      <tr key={b.id}>
                        <td style={{ fontSize: '12px' }}>
                          {new Date(b.created_at).toLocaleString('es-AR')}
                        </td>
                        <td style={{ fontWeight: 600 }}>{b.filename}</td>
                        <td>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '11px',
                              background: b.backup_type === 'programado' ? '#e0e7ff' : '#f1f5f9',
                              color: b.backup_type === 'programado' ? '#3730a3' : '#334155',
                              fontWeight: 600,
                            }}
                          >
                            {b.backup_type}
                          </span>
                        </td>
                        <td>{b.total_records}</td>
                        <td>{(b.size_bytes / 1024).toFixed(1)} KB</td>
                        <td>
                          <span
                            style={{
                              color: '#16a34a',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <CheckCircle size={14} /> Completado
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
