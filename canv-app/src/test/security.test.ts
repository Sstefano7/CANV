import { describe, it, expect } from 'vitest';
import { evaluatePolicy, type PolicyActor } from '../lib/policy';
import { sanitizeArticleHtml } from '../lib/sanitizeArticleHtml';
import { validPassword } from '../lib/security';

const socio: PolicyActor = { id: 'user-1', role: 'socio' };
const admin: PolicyActor = { id: 'admin-1', role: 'admin' };
const superadmin: PolicyActor = { id: 'root-1', role: 'superadmin' };

describe('evaluatePolicy', () => {
  it('permite lecturas públicas sin sesión', () => {
    expect(
      evaluatePolicy(
        {
          table: 'noticias',
          action: 'select',
          filters: [{ column: 'is_published', op: 'eq', value: true }],
        },
        null,
      ),
    ).toBeNull();
    expect(evaluatePolicy({ table: 'noticias', action: 'select' }, null)).toMatch(/visibilidad/);
    expect(
      evaluatePolicy(
        { table: 'partidos', action: 'select', filters: [{ column: 'is_published', op: 'eq', value: true }] },
        null,
      ),
    ).toBeNull();
    expect(evaluatePolicy({ table: 'productos', action: 'select' }, socio)).toMatch(/visibilidad/);
    expect(evaluatePolicy({ table: 'productos', action: 'select' }, admin)).toBeNull();
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'select',
          filters: [{ column: 'key', op: 'eq', value: 'torneos_data' }],
        },
        null,
      ),
    ).toBeNull();
  });

  it('exige sesión para datos privados', () => {
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'select', filters: [{ column: 'id', op: 'eq', value: 'x' }] },
        null,
      ),
    ).toMatch(/sesión válida/);
  });

  it('permite al socio leer solo sus propios datos', () => {
    expect(
      evaluatePolicy(
        {
          table: 'pagos',
          action: 'select',
          filters: [{ column: 'profile_id', op: 'eq', value: 'user-1' }],
        },
        socio,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        {
          table: 'pagos',
          action: 'select',
          filters: [{ column: 'profile_id', op: 'eq', value: 'other' }],
        },
        socio,
      ),
    ).toMatch(/permiso/);
  });

  it('niega escrituras de socios sobre tablas ajenas', () => {
    expect(
      evaluatePolicy(
        {
          table: 'socios',
          action: 'delete',
          filters: [{ column: 'id', op: 'eq', value: 'user-1' }],
        },
        socio,
      ),
    ).toMatch(/permiso/);
  });

  it('permite al socio actualizar solo su perfil y campos seguros', () => {
    expect(
      evaluatePolicy(
        {
          table: 'profiles',
          action: 'update',
          filters: [{ column: 'id', op: 'eq', value: 'user-1' }],
          data: { full_name: 'Nombre' },
        },
        socio,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        {
          table: 'profiles',
          action: 'update',
          filters: [{ column: 'id', op: 'eq', value: 'user-1' }],
          data: { role: 'admin' },
        },
        socio,
      ),
    ).toMatch(/modificar/);
  });

  it('impide que un admin cree o asigne el rol superadmin', () => {
    expect(
      evaluatePolicy(
        {
          table: 'profiles',
          action: 'update',
          filters: [{ column: 'id', op: 'eq', value: 'admin-1' }],
          data: { role: 'superadmin' },
        },
        admin,
      ),
    ).toMatch(/superadministrador/);
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'insert', data: { role: 'superadmin' } },
        admin,
      ),
    ).toMatch(/superadministrador/);
    expect(
      evaluatePolicy(
        {
          table: 'profiles',
          action: 'update',
          filters: [{ column: 'id', op: 'eq', value: 'admin-1' }],
          data: { role: 'superadmin' },
        },
        superadmin,
      ),
    ).toBeNull();
  });

  it('reserva auditoría, backups y ajustes sensibles al superadmin', () => {
    expect(evaluatePolicy({ table: 'audit_logs', action: 'select' }, admin)).toMatch(
      /superadministrador/,
    );
    expect(evaluatePolicy({ table: 'system_backups', action: 'select' }, admin)).toMatch(
      /superadministrador/,
    );
    // La inserción de auditoría sí está permitida: el servidor impone la identidad.
    expect(
      evaluatePolicy({ table: 'audit_logs', action: 'insert', data: { action: 'X' } }, socio),
    ).toBeNull();
  });

  it('restringe system_settings por clave', () => {
    // Roles delegados: solo lectura autenticada, escritura superadmin.
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'select',
          filters: [{ column: 'key', op: 'eq', value: 'canv_delegated_roles_v1' }],
        },
        null,
      ),
    ).toMatch(/sesión válida/);
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'select',
          filters: [{ column: 'key', op: 'eq', value: 'canv_delegated_roles_v1' }],
        },
        socio,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'update',
          filters: [{ column: 'key', op: 'eq', value: 'canv_delegated_roles_v1' }],
          data: { key: 'canv_delegated_roles_v1', value: {} },
        },
        admin,
      ),
    ).toMatch(/superadministrador/);
    // Contenido público: el admin puede escribirlo.
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'update',
          filters: [{ column: 'key', op: 'eq', value: 'torneos_data' }],
          data: { key: 'torneos_data', value: [] },
        },
        admin,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'update',
          filters: [{ column: 'key', op: 'eq', value: 'fixture_tarjetas' }],
          data: { value: [] },
        },
        admin,
      ),
    ).toMatch(/operación autorizada/);
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'update',
          filters: [{ column: 'key', op: 'eq', value: 'fixture_tarjetas' }],
          data: { value: [] },
        },
        superadmin,
      ),
    ).toBeNull();
  });

  it('bloquea claves de reset aunque el llamador sea superadmin', () => {
    expect(
      evaluatePolicy(
        {
          table: 'system_settings',
          action: 'select',
          filters: [{ column: 'key', op: 'eq', value: 'password_reset_abc' }],
        },
        superadmin,
      ),
    ).toMatch(/no permitida/);
  });

  it('restringe los RPC a administradores y funciones permitidas', () => {
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'rpc', rpcName: 'generar_cuotas_mes', rpcArgs: {} },
        socio,
      ),
    ).toMatch(/administrativo/);
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'rpc', rpcName: 'generar_cuotas_mes', rpcArgs: {} },
        admin,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'rpc', rpcName: 'actualizar_cuota_societaria', rpcArgs: {} },
        admin,
      ),
    ).toBeNull();
    expect(
      evaluatePolicy(
        { table: 'profiles', action: 'rpc', rpcName: 'drop_table', rpcArgs: {} },
        superadmin,
      ),
    ).toMatch(/no permitido/);
  });
});

describe('sanitizeArticleHtml', () => {
  it('elimina scripts y handlers pero conserva formato básico', () => {
    const out = sanitizeArticleHtml(
      '<p>Hola <strong>mundo</strong></p><script>alert(1)</script><p onclick="x()">click</p>',
    );
    expect(out).not.toContain('<script');
    expect(out).not.toContain('onclick');
    expect(out).toContain('<strong>mundo</strong>');
  });

  it('neutraliza enlaces javascript:', () => {
    const out = sanitizeArticleHtml('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain('javascript:');
    const ok = sanitizeArticleHtml('<a href="https://canv.com.ar">x</a>');
    expect(ok).toContain('https://canv.com.ar');
  });
});

describe('validPassword', () => {
  it('exige 12 caracteres con mayúscula, minúscula y número', () => {
    expect(validPassword('Corta1Aa')).toBe(false);
    expect(validPassword('sinmayusculas123')).toBe(false);
    expect(validPassword('SINMINUSCULAS123')).toBe(false);
    expect(validPassword('SinNumerosAaBbCc')).toBe(false);
    expect(validPassword('ClaveSegura2026')).toBe(true);
  });
});
