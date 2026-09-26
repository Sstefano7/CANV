import { handleQuery, handleLogin, handleRegister, type QueryFilter } from './neonHandler';

const AUTH_STORAGE_KEY = 'canv_neon_session';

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
    this.actionType = 'select';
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
    this.payloadData = Array.isArray(data) ? data[0] : data;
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
      const result = await handleQuery({
        table: this.tableName,
        action: this.actionType,
        select: this.selectCols,
        filters: this.filterList,
        order: this.orderOpts,
        limit: this.limitCount,
        data: this.payloadData,
        single: this.isSingle,
      });
      const count = Array.isArray(result) ? result.length : (result ? 1 : 0);
      return {
        data: this.isHead ? null : result,
        error: null,
        count: this.hasCountRequested || this.isHead ? count : null,
      };
    } catch (err: any) {
      console.warn(`[NeonDB] Error querying table ${this.tableName}:`, err);
      return { data: null, error: err?.message || 'Error en la consulta', count: null };
    }
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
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

function getStoredSession(): SessionData | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStoredSession(session: SessionData | null) {
  try {
    if (session) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch (err) {
    console.error('Storage error:', err);
  }
}

export const neonClient = {
  from(tableName: string) {
    return new QueryBuilder(tableName);
  },

  auth: {
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      try {
        const res = await handleLogin(email, password);
        if (res.error || !res.user) {
          return { data: { user: null, session: null }, error: { message: res.error || 'Credenciales inválidas' } };
        }

        const session: SessionData = {
          user: res.user,
          profile: res.profile,
          socio: res.socio,
        };
        setStoredSession(session);
        notifyAuthChange('SIGNED_IN', session);

        return { data: { user: res.user, session }, error: null };
      } catch (err: any) {
        return { data: { user: null, session: null }, error: { message: err?.message || 'Error de login' } };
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
        const res = await handleRegister({
          email,
          password,
          full_name: options?.data?.full_name || 'Nuevo Socio',
          phone: options?.data?.phone,
          birth_date: options?.data?.birth_date,
          dni: options?.data?.dni,
          tipo_socio: options?.data?.tipo_socio,
        });

        if (res.error || !res.user) {
          return { data: { user: null, session: null }, error: { message: res.error || 'Error de registro' } };
        }

        const session: SessionData = {
          user: res.user,
          profile: res.profile,
          socio: null,
        };
        setStoredSession(session);
        notifyAuthChange('SIGNED_IN', session);

        return { data: { user: res.user, session }, error: null };
      } catch (err: any) {
        return { data: { user: null, session: null }, error: { message: err?.message || 'Error al registrar' } };
      }
    },

    async signOut() {
      setStoredSession(null);
      notifyAuthChange('SIGNED_OUT', null);
      return { error: null };
    },

    async getSession() {
      const session = getStoredSession();
      return { data: { session }, error: null };
    },

    onAuthStateChange(callback: AuthCallback) {
      authListeners.add(callback);
      // Disparar estado inicial
      const current = getStoredSession();
      callback(current ? 'INITIAL_SESSION' : 'SIGNED_OUT', current);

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
  },

  storage: {
    from(bucket: string) {
      return {
        async upload(path: string, file: File | Blob) {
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
              (window as any).__neonStorageCache = (window as any).__neonStorageCache || new Map<string, string>();
              (window as any).__neonStorageCache.set(path, finalDataUrl);
              (window as any).__neonStorageCache.set(`${bucket}/${path}`, finalDataUrl);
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
          if (path.startsWith('data:') || path.startsWith('http://') || path.startsWith('https://')) {
            return { data: { publicUrl: path } };
          }
          if (typeof window !== 'undefined' && (window as any).__neonStorageCache) {
            const cached = (window as any).__neonStorageCache.get(path) || (window as any).__neonStorageCache.get(`${bucket}/${path}`);
            if (cached) {
              return { data: { publicUrl: cached } };
            }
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
    return {
      name,
      on() {
        return this;
      },
      subscribe() {
        return this;
      },
      unsubscribe() {
        return Promise.resolve();
      },
    };
  },
};
