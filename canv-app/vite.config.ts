import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
          name: 'vite-dev-api',
          configureServer(server) {
            server.middlewares.use(async (req, res, next) => {
              const requestUrl = new URL(req.url || '/', 'http://localhost');
              const apiPath = requestUrl.pathname.replace(/^\/api\//, '');
              const allowedEndpoints = new Set([
                'send-reset',
                'query',
                'auth/login',
                'auth/register',
                'auth/session',
                'auth/logout',
                'auth/google',
                'auth/admin-password',
                'password-reset',
                'member-card',
                'geo',
                'cards',
                'news-share',
              ]);
              if (requestUrl.pathname.startsWith('/api/') && allowedEndpoints.has(apiPath)) {
                let bodyStr = '';
                req.on('data', (chunk) => {
                  bodyStr += chunk;
              });
              req.on('end', async () => {
                try {
                  const body = bodyStr ? JSON.parse(bodyStr) : {};
                  const query = Object.fromEntries(requestUrl.searchParams.entries());
                  const fakeReq = {
                    method: req.method,
                    body,
                    headers: req.headers,
                    query,
                    socket: req.socket,
                  };
                  const fakeRes = {
                    setHeader: (k: string, v: string) => res.setHeader(k, v),
                    status: (code: number) => {
                      res.statusCode = code;
                      return fakeRes;
                    },
                    json: (data: unknown) => {
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify(data));
                    },
                    end: (data?: string) => res.end(data),
                  };

                  if (!process.env.DATABASE_URL && env.DATABASE_URL) {
                    process.env.DATABASE_URL = env.DATABASE_URL;
                  }
                  if (!process.env.RESEND_API_KEY && env.RESEND_API_KEY) {
                    process.env.RESEND_API_KEY = env.RESEND_API_KEY;
                  }
                  if (!process.env.RESEND_FROM_EMAIL && env.RESEND_FROM_EMAIL) {
                    process.env.RESEND_FROM_EMAIL = env.RESEND_FROM_EMAIL;
                  }

                  const mod = await server.ssrLoadModule(`./api/${apiPath}.ts`);
                  const handler = mod.default || mod;
                  await handler(fakeReq, fakeRes);
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : 'Error en Vite dev API';
                  res.statusCode = 500;
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify({ error: msg }));
                }
              });
            } else {
              next();
            }
          });
        },
      },
    ],
  };
});
