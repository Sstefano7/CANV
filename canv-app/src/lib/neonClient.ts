/* eslint-disable @typescript-eslint/no-explicit-any -- shim compatible con la API */

export interface QueryFilter {
  column: string;
  op: 'eq' | 'neq' | 'gte' | 'gt' | 'lte' | 'lt' | 'is' | 'like' | 'ilike' | 'in';
  value: unknown;
}

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'La solicitud no pudo completarse.');
  return payload as T;
}

interface SessionData {
  user: {
    id: string;
    email: string;
    user_metadata?: { full_name?: string };
  };
  profile: any;
  socio: any;
}

class QueryBuilder {
  private tableName: string;
  private actionType: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private selectCols = '*';
  private filterList: QueryFilter[] = [];
  private orderOpts?: { column: string; ascending: boolean };
  private limitCount?: number;
  private payloadData?: Record<string, any>;
  private isSingle = false;
  private isHead = false;
  private hasCountRequested = false;

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(cols = '*', options?: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean }) {
    if (this.actionType !== 'insert' && this.actionType !== 'update') {
      this.actionType = 'select';
    }
    this.selectCols = cols;
    if (options?.head) {
      this.isHead = true;
    }
    if (options?.count) {
      this.hasCountRequested = true;
    }
    return this;
  }

  insert(data: Record<string, any> | Record<string, any>[]) {
    this.actionType = 'insert';
    this.payloadData = data as any;
    return this;
  }

  update(data: Record<string, any>) {
    this.actionType = 'update';
    this.payloadData = data;
    return this;
  }

  delete() {
    this.actionType = 'delete';
    return this;
  }

  eq(column: string, value: any) {
    this.filterList.push({ column, op: 'eq', value });
    return this;
  }

  neq(column: string, value: any) {
    this.filterList.push({ column, op: 'neq', value });
    return this;
  }

  gte(column: string, value: any) {
    this.filterList.push({ column, op: 'gte', value });
    return this;
  }

  lte(column: string, value: any) {
    this.filterList.push({ column, op: 'lte', value });
    return this;
  }

  gt(column: string, value: any) {
    this.filterList.push({ column, op: 'gt', value });
    return this;
  }

  lt(column: string, value: any) {
    this.filterList.push({ column, op: 'lt', value });
    return this;
  }

  like(column: string, value: any) {
    this.filterList.push({ column, op: 'like', value });
    return this;
  }

  ilike(column: string, value: any) {
    this.filterList.push({ column, op: 'ilike', value });
    return this;
  }

  in(column: string, values: any[]) {
    this.filterList.push({ column, op: 'in', value: values });
    return this;
  }

  // Compat: .or() — el shim Neon lo ignora (los filtros eq ya aplicados mandan).
  or(_expr: string) {
    void _expr;
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderOpts = { column, ascending: options?.ascending !== false };
    return this;
  }

  limit(count: number) {
    this.limitCount = count;
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  maybeSingle() {
    this.isSingle = true;
    return this;
  }

  async execute(): Promise<{ data: any; error: any; count: number | null }> {
    try {
      const response = await apiRequest<{ data: any }>('/api/query', {
        method: 'POST',
        body: JSON.stringify({
          table: this.tableName,
          action: this.actionType,
          select: this.selectCols,
          filters: this.filterList,
          order: this.orderOpts,
          limit: this.limitCount,
          data: this.payloadData,
          single: this.isSingle,
        }),
      });
      const result = response.data;
      const count = Array.isArray(result) ? result.length : result ? 1 : 0;
      return {
        data: this.isHead ? null : result,
        error: null,
        count: this.hasCountRequested || this.isHead ? count : null,
      };
    } catch (err: any) {
      console.warn(`[NeonDB] Error querying table ${this.tableName}:`, err);
      const errMsg = err?.message || (typeof err === 'string' ? err : 'Error en la consulta');
      const errObj =
        err && typeof err === 'object' ? { ...err, message: errMsg } : { message: errMsg };
      return { data: null, error: errObj, count: null };
    }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?:
      | ((value: {
          data: any;
          error: any;
          count: number | null;
        }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

// Escuchas de autenticación
type AuthCallback = (event: string, session: SessionData | null) => void;
const authListeners = new Set<AuthCallback>();

function notifyAuthChange(event: string, session: SessionData | null) {
  authListeners.forEach((cb) => {
    try {
      cb(event, session);
    } catch (e) {
      console.error('Auth listener error:', e);
    }
  });
}

async function notifySignedIn(session: SessionData) {
  // The session cookie can take one task to become available after a login response.
  // Confirm it before listeners issue their authenticated profile queries.
  for (const delay of [0, 50, 150]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    try {
      const response = await apiRequest<{ session: SessionData | null }>('/api/auth/session');
      if (response.session?.user.id === session.user.id) {
        notifyAuthChange('SIGNED_IN', response.session);
        return;
      }
    } catch {
      // Retry while the browser commits the HttpOnly session cookie.
    }
  }

  notifyAuthChange('SIGNED_IN', session);
}

export const neonClient = {
  from(tableName: string) {
    return new QueryBuilder(tableName);
  },

  // RPCs Neon (cuotas familiares, resúmenes). Ver neonHandler.handleQuery action 'rpc'.
  async rpc(fnName: string, args: Record<string, any> = {}) {
    try {
      const response = await apiRequest<{ data: any }>('/api/query', {
        method: 'POST',
        body: JSON.stringify({ table: 'profiles', action: 'rpc', rpcName: fnName, rpcArgs: args }),
      });
      return { data: response.data, error: null };
    } catch (err: any) {
      return { data: null, error: { message: err?.message || 'Error RPC' } };
    }
  },

  // Compat con código que usaba supabase.removeChannel(...)
  removeChannel(channel: { unsubscribe?: () => unknown } | null) {
    try {
      (channel as any)?.unsubscribe?.();
    } catch {
      // noop
    }
    return Promise.resolve();
  },

  auth: {
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      try {
        const res = await apiRequest<{ user: SessionData['user']; profile: any; socio: any }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          },
        );

        const session: SessionData = {
          user: res.user,
          profile: res.profile,
          socio: res.socio,
        };
        await notifySignedIn(session);

        return { data: { user: res.user, session }, error: null };
      } catch (err: any) {
        return {
          data: { user: null, session: null },
          error: { message: err?.message || 'Error de login' },
        };
      }
    },

    async signUp({
      email,
      password,
      options,
    }: {
      email: string;
      password: string;
      options?: {
        data?: {
          full_name?: string;
          phone?: string;
          birth_date?: string;
          dni?: string;
          tipo_socio?: string;
        };
      };
    }) {
      try {
        const res = await apiRequest<{ user: SessionData['user']; profile: any; socio: any }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: JSON.stringify({
              email,
              password,
              full_name: options?.data?.full_name || 'Nuevo Socio',
              phone: options?.data?.phone,
              birth_date: options?.data?.birth_date,
              dni: options?.data?.dni,
              tipo_socio: options?.data?.tipo_socio,
            }),
          },
        );

        const session: SessionData = {
          user: res.user,
          profile: res.profile,
          socio: null,
        };
        await notifySignedIn(session);

        return { data: { user: res.user, session }, error: null };
      } catch (err: any) {
        return {
          data: { user: null, session: null },
          error: { message: err?.message || 'Error al registrar' },
        };
      }
    },

    async signInWithGoogle({
      email,
      fullName,
      avatarUrl,
      clerkId,
      clerkToken,
    }: {
      email: string;
      fullName: string;
      avatarUrl?: string;
      clerkId?: string;
      clerkToken?: string;
    }) {
      try {
        void email;
        void fullName;
        void avatarUrl;
        void clerkId;
        const res = await apiRequest<{
          user: SessionData['user'];
          profile: any;
          socio: any;
          isNew: boolean;
        }>('/api/auth/google', {
          method: 'POST',
          headers: clerkToken ? { Authorization: `Bearer ${clerkToken}` } : {},
          body: JSON.stringify({}),
        });

        const session: SessionData = {
          user: res.user,
          profile: res.profile,
          socio: res.socio,
        };
        await notifySignedIn(session);

        return {
          data: { user: res.user, session },
          profile: res.profile,
          socio: res.socio,
          isNew: res.isNew,
          error: null,
        };
      } catch (err: any) {
        return {
          data: { user: null, session: null },
          error: { message: err?.message || 'Error al autenticar con Google' },
        };
      }
    },

    async signOut() {
      await apiRequest('/api/auth/logout', { method: 'POST', body: '{}' });
      notifyAuthChange('SIGNED_OUT', null);
      return { error: null };
    },

    async getSession() {
      try {
        const response = await apiRequest<{ session: SessionData | null }>('/api/auth/session');
        return { data: { session: response.session }, error: null };
      } catch (error: any) {
        return {
          data: { session: null },
          error: { message: error?.message || 'No se pudo verificar la sesión.' },
        };
      }
    },

    onAuthStateChange(callback: AuthCallback) {
      authListeners.add(callback);
      void neonClient.auth.getSession().then(({ data }) => {
        callback(data.session ? 'INITIAL_SESSION' : 'SIGNED_OUT', data.session);
      });

      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(callback);
            },
          },
        },
      };
    },

    async validateResetToken(token: string) {
      try {
        return await apiRequest<{ valid: boolean; error?: string }>(
          `/api/password-reset?token=${encodeURIComponent(token)}`,
        );
      } catch (error: any) {
        return { valid: false, error: error?.message || 'No se pudo validar el enlace.' };
      }
    },

    async resetPasswordWithToken(token: string, newPass: string) {
      try {
        await apiRequest('/api/password-reset', {
          method: 'POST',
          body: JSON.stringify({ token, password: newPass }),
        });
        return { error: null };
      } catch (error: any) {
        return { error: error?.message || 'No se pudo actualizar la contraseña.' };
      }
    },

    async adminSetUserPassword(userId: string, newPass: string) {
      try {
        const response = await apiRequest<{ user: any }>('/api/auth/admin-password', {
          method: 'POST',
          body: JSON.stringify({ userId, password: newPass }),
        });
        return { error: null, user: response.user };
      } catch (error: any) {
        return { error: error?.message || 'No se pudo actualizar la contraseña.' };
      }
    },
  },

  storage: {
    from(bucket: string) {
      const mem = (
        typeof window !== 'undefined' ? (window as any).__neonStorageCache : null
      ) as Map<string, string> | null;
      const cache: Map<string, string> = mem ?? new Map<string, string>();
      if (typeof window !== 'undefined') {
        (window as any).__neonStorageCache = cache;
        // Hidratar desde localStorage (persistente entre recargas; demo sin backend)
        try {
          const raw = localStorage.getItem(`canv_storage_${bucket}`);
          if (raw) {
            const obj = JSON.parse(raw) as Record<string, string>;
            Object.entries(obj).forEach(([k, v]) => cache.set(k, v));
          }
        } catch {
          // noop
        }
      }
      const persist = () => {
        try {
          const obj: Record<string, string> = {};
          cache.forEach((v, k) => {
            if (k.startsWith(`${bucket}/`) && v.length < 400000) obj[k] = v;
          });
          localStorage.setItem(`canv_storage_${bucket}`, JSON.stringify(obj));
        } catch {
          // cuota excedida: se mantiene solo en memoria
        }
      };
      return {
        async upload(path: string, file: File | Blob, _options?: { upsert?: boolean }) {
          void _options;
          try {
            // Conversión y optimización de imagen para almacenamiento ligero y rápido en DB
            let finalDataUrl = '';
            if (typeof window !== 'undefined' && file.type && file.type.startsWith('image/')) {
              finalDataUrl = await new Promise<string>((resolve) => {
                const reader = new FileReader();
                reader.onload = (e) => {
                  const img = new Image();
                  img.onload = () => {
                    const maxDim = 800;
                    let { width, height } = img;
                    if (width > maxDim || height > maxDim) {
                      if (width > height) {
                        height = Math.round((height * maxDim) / width);
                        width = maxDim;
                      } else {
                        width = Math.round((width * maxDim) / height);
                        height = maxDim;
                      }
                    }
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                      ctx.drawImage(img, 0, 0, width, height);
                      resolve(canvas.toDataURL('image/jpeg', 0.85));
                      return;
                    }
                    resolve((e.target?.result as string) || '');
                  };
                  img.onerror = () => resolve((e.target?.result as string) || '');
                  img.src = (e.target?.result as string) || '';
                };
                reader.onerror = () => resolve('');
                reader.readAsDataURL(file);
              });
            } else {
              const reader = new FileReader();
              finalDataUrl = await new Promise<string>((resolve, reject) => {
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = reject;
                reader.readAsDataURL(file);
              });
            }

            if (typeof window !== 'undefined') {
              cache.set(path, finalDataUrl);
              cache.set(`${bucket}/${path}`, finalDataUrl);
              persist();
            }

            return {
              data: {
                path,
                publicUrl: finalDataUrl,
              },
              error: null,
            };
          } catch (err: any) {
            return { data: null, error: err };
          }
        },

        getPublicUrl(path: string) {
          if (
            path.startsWith('data:') ||
            path.startsWith('http://') ||
            path.startsWith('https://')
          ) {
            return { data: { publicUrl: path } };
          }
          const cached = cache.get(path) || cache.get(`${bucket}/${path}`);
          if (cached) {
            return { data: { publicUrl: cached } };
          }
          return {
            data: {
              publicUrl: `/uploads/${bucket}/${path}`,
            },
          };
        },
      };
    },
  },

  channel(name: string) {
    const ch = {
      name,
      on(...args: unknown[]) {
        void args;
        return ch;
      },
      subscribe(...args: unknown[]) {
        void args;
        return ch;
      },
      unsubscribe() {
        return Promise.resolve();
      },
    };
    return ch;
  },
};

export const db = neonClient;
export default db;
