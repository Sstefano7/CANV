import { createContext, useContext, useEffect, useState } from 'react';
import type { User, Session } from '../types/neon';
import { db } from '../lib/db';
import { logAuditEvent } from '../lib/auditService';

import type { UserRole, AccountStatus, TipoSocio, Profile, Socio, CuotasConfig } from '../types';
import {
  getDelegatedRoleForUser,
  type DelegatedRole,
  type DelegatedCategory,
} from '../lib/delegatesService';

export type {
  UserRole,
  AccountStatus,
  TipoSocio,
  Profile,
  Socio,
  CuotasConfig,
  DelegatedRole,
  DelegatedCategory,
};

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  socio: Socio | null;
  cuotasConfig: CuotasConfig | null;
  loading: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isJugador: boolean;
  isProfesor: boolean;
  isDelegado: boolean;
  delegatedRole: DelegatedRole | null;
  delegatedCategory: DelegatedCategory | null;
  isApproved: boolean;
  accountStatus: AccountStatus | null;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; status?: AccountStatus | UserRole }>;
  signInWithGoogle: (data: {
    email: string;
    fullName: string;
    avatarUrl?: string;
    clerkId?: string;
    clerkToken?: string | null;
  }) => Promise<{ error: string | null; status?: AccountStatus | UserRole; isNew?: boolean }>;
  signUp: (data: SignUpData) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

declare global {
  interface Window {
    __clerkSignOut?: () => Promise<void> | void;
  }
}

export interface SignUpData {
  email: string;
  password: string;
  full_name: string;
  phone?: string;
  birth_date?: string;
  dni?: string;
  tipo_socio?: TipoSocio;
}

// ============================================================
// Context
// ============================================================
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [socio, setSocio] = useState<Socio | null>(null);
  const [cuotasConfig, setCuotasConfig] = useState<CuotasConfig | null>(null);
  const [delegatedRole, setDelegatedRole] = useState<DelegatedRole | null>(null);
  // Empieza en true hasta que obtengamos la sesión inicial
  const [loading, setLoading] = useState(true);
  // Referencia al canal Realtime activo (para poder cancelarlo al hacer logout)
  const realtimeChannelRef = { current: null as ReturnType<typeof db.channel> | null };

  const isSuperAdmin = profile?.role === 'superadmin';
  const isDelegado = !!delegatedRole && !isSuperAdmin;
  const delegatedCategory = delegatedRole?.category ?? null;
  const isAdmin = profile?.role === 'admin' || profile?.role === 'superadmin' || isDelegado;
  const isJugador = profile?.role === 'jugador';
  const isProfesor = profile?.role === 'profesor';
  const isApproved = profile?.account_status === 'aprobado';
  const accountStatus = profile?.account_status ?? null;

  // ── Helpers internos ──────────────────────────────────────
  const fetchProfile = async (userId: string): Promise<Profile | null> => {
    try {
      const { data, error } = await db.from('profiles').select('*').eq('id', userId).single();
      if (error || !data) return null;
      return data as Profile;
    } catch {
      return null;
    }
  };

  const fetchSocio = async (userId: string) => {
    try {
      const { data } = await db.from('socios').select('*').eq('profile_id', userId).maybeSingle();
      return (data as Socio) || null;
    } catch {
      return null;
    }
  };

  const fetchCuotasConfig = async () => {
    try {
      const { data } = await db.from('cuotas_config').select('tipo, monto');
      if (data && data.length > 0) {
        const config: Partial<CuotasConfig> = {};
        data.forEach((row: { tipo: string; monto: number }) => {
          config[row.tipo as keyof CuotasConfig] = row.monto;
        });
        setCuotasConfig(config as CuotasConfig);
      }
    } catch {
      // Offline fallback
    }
  };

  const applySession = async (newSession: Session | null) => {
    setSession(newSession);
    setUser(newSession?.user ?? null);

    if (newSession?.user) {
      const [p, s, d] = await Promise.all([
        fetchProfile(newSession.user.id),
        fetchSocio(newSession.user.id),
        getDelegatedRoleForUser(newSession.user.id),
      ]);
      setProfile(p);
      setSocio(s);
      setDelegatedRole(d);
    } else {
      setProfile(null);
      setSocio(null);
      setDelegatedRole(null);
    }
  };

  // ── Inicialización ────────────────────────────────────────
  useEffect(() => {
    // Cargar cuotas en paralelo (no bloquea el auth)
    fetchCuotasConfig();

    // PATRÓN NEON:
    // onAuthStateChange dispara INITIAL_SESSION primero, que es equivalente a
    // getSession() pero es el único lugar correcto para inicializar el estado.
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, newSession) => {
      // Limpiar canal Realtime anterior al hacer logout
      if (event === 'SIGNED_OUT' && realtimeChannelRef.current) {
        db.removeChannel(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }

      // Ejecutar de forma asíncrona sin bloquear el Auth de Neon
      // Esto evita el error: 'Lock was not released within 5000ms'
      applySession(newSession).finally(() => {
        setLoading(false);

        // Suscribir Realtime al perfil del usuario recién logueado
        if (newSession?.user && !realtimeChannelRef.current) {
          const userId = newSession.user.id;
          const channel = db
            .channel(`profile-updates-${userId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'profiles',
                filter: `id=eq.${userId}`,
              },
              (payload: { new: unknown }) => {
                setProfile(payload.new as Profile);
              },
            )
            .subscribe();
          realtimeChannelRef.current = channel;
        }
      });
    });

    return () => {
      subscription.unsubscribe();
      if (realtimeChannelRef.current) {
        db.removeChannel(realtimeChannelRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Acciones de Auth ──────────────────────────────────────
  const signIn = async (email: string, password: string) => {
    try {
      const { error, data } = await db.auth.signInWithPassword({ email, password });

      if (error) {
        return { error: translateAuthError(error.message) };
      }

      if (!data?.user) {
        return { error: 'No se pudo obtener el usuario.' };
      }

      // El onAuthStateChange ya cargará el perfil en paralelo.
      // Hacemos una lectura directa para obtener el status/role actualizado.
      const p = await fetchProfile(data.user.id);

      if (p?.account_status === 'rechazado') {
        await db.auth.signOut();
        return {
          error:
            'Tu solicitud fue rechazada por la administración del club. Dirigite a las oficinas del club.',
          status: 'rechazado' as AccountStatus,
        };
      }

      if (p?.account_status === 'pendiente') {
        return { error: null, status: 'pendiente' as AccountStatus };
      }

      // Para admins devolvemos el rol para que LoginPage pueda redirigir al panel
      const returnStatus =
        p?.role === 'superadmin' || p?.role === 'admin'
          ? (p.role as AccountStatus | UserRole)
          : ('aprobado' as AccountStatus);

      logAuditEvent({
        action: 'INICIO_SESION',
        entity: 'profiles',
        entity_id: data.user.id,
        details: {
          email: data.user.email,
          rol: p?.role || 'socio',
          status: p?.account_status,
        },
        user: {
          id: data.user.id,
          email: data.user.email,
          full_name: p?.full_name || data.user.email,
        },
      });

      return { error: null, status: returnStatus };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
        return {
          error: 'No se pudo conectar con el servidor. Verificá tu conexión a internet.',
        };
      }
      return { error: 'Error al iniciar sesión: ' + msg };
    }
  };

  const signInWithGoogle = async (googleData: {
    email: string;
    fullName: string;
    avatarUrl?: string;
    clerkId?: string;
    clerkToken?: string | null;
  }) => {
    try {
      const res = await db.auth.signInWithGoogle({
        ...googleData,
        clerkToken: googleData.clerkToken ?? undefined,
      });
      if (res.error) {
        return { error: res.error.message || 'Error al autenticar con Google' };
      }

      const p = res.profile as Profile;

      if (p?.account_status === 'rechazado') {
        await db.auth.signOut();
        return {
          error:
            'Tu solicitud fue rechazada por la administración del club. Dirigite a las oficinas del club.',
          status: 'rechazado' as AccountStatus,
        };
      }

      if (p?.account_status === 'pendiente') {
        return { error: null, status: 'pendiente' as AccountStatus, isNew: res.isNew };
      }

      const returnStatus =
        p?.role === 'superadmin' || p?.role === 'admin'
          ? (p.role as AccountStatus | UserRole)
          : ('aprobado' as AccountStatus);

      logAuditEvent({
        action: res.isNew ? 'REGISTRO_GOOGLE_CLERK' : 'INICIO_SESION_GOOGLE',
        entity: 'profiles',
        entity_id: p.id,
        details: {
          email: p.email,
          rol: p.role,
          status: p.account_status,
          proveedor: 'google_clerk',
        },
        user: {
          id: p.id,
          email: p.email,
          full_name: p.full_name || p.email,
        },
      });

      return { error: null, status: returnStatus, isNew: res.isNew };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return { error: 'Error al conectar con Google: ' + msg };
    }
  };

  const signUp = async (data: SignUpData) => {
    const { email, password, full_name, phone, birth_date, dni, tipo_socio } = data;
    const { error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: { full_name, phone, birth_date, dni, tipo_socio },
      },
    });
    if (error) return { error: translateAuthError(error.message) };

    logAuditEvent({
      action: 'REGISTRO_USUARIO',
      entity: 'profiles',
      details: {
        email,
        full_name,
        dni,
        tipo_socio,
      },
      user: {
        email,
        full_name,
      },
    });

    return { error: null };
  };

  const signOut = async () => {
    if (user) {
      logAuditEvent({
        action: 'CIERRE_SESION',
        entity: 'profiles',
        entity_id: user.id,
        details: {
          email: user.email,
          rol: profile?.role || 'socio',
        },
        user: {
          id: user.id,
          email: user.email,
          full_name: profile?.full_name || user.email,
        },
      });
    }
    if (typeof window !== 'undefined' && window.__clerkSignOut) {
      try {
        await window.__clerkSignOut();
      } catch {
        // noop
      }
    }
    await db.auth.signOut();
    // El onAuthStateChange se encargará de limpiar el estado vía applySession(null)
  };

  const refreshProfile = async () => {
    if (user) {
      const [p, d] = await Promise.all([fetchProfile(user.id), getDelegatedRoleForUser(user.id)]);
      setProfile(p);
      setDelegatedRole(d);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        socio,
        cuotasConfig,
        loading,
        isAdmin,
        isSuperAdmin,
        isJugador,
        isProfesor,
        isDelegado,
        delegatedRole,
        delegatedCategory,
        isApproved,
        accountStatus,
        signIn,
        signInWithGoogle,
        signUp,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}

// ── Helpers ───────────────────────────────────────────────
function translateAuthError(msg: string): string {
  if (msg.includes('Invalid login credentials')) return 'Email o contraseña incorrectos.';
  if (msg.includes('Email not confirmed'))
    return 'Tu cuenta aún no fue confirmada. Contactá a la administración.';
  if (msg.includes('User already registered')) return 'Ya existe una cuenta con ese email.';
  if (msg.includes('Password should be at least'))
    return 'La contraseña debe tener al menos 6 caracteres.';
  if (msg.includes('rate limit')) return 'Demasiados intentos. Esperá unos minutos.';
  return 'Ocurrió un error. Intentá de nuevo.';
}
