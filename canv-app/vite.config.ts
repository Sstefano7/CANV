import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'vite-dev-api-send-reset',
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (req.url && req.url.startsWith('/api/send-reset') && req.method === 'POST') {
              let bodyStr = '';
              req.on('data', (chunk) => {
                bodyStr += chunk;
              });
              req.on('end', async () => {
                try {
                  const body = bodyStr ? JSON.parse(bodyStr) : {};
                  const fakeReq = {
                    method: 'POST',
                    body,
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
                    end: () => res.end(),
                  };

                  if (!process.env.DATABASE_URL && (env.DATABASE_URL || env.VITE_DATABASE_URL)) {
                    process.env.DATABASE_URL = env.DATABASE_URL || env.VITE_DATABASE_URL;
                  }
                  if (!process.env.VITE_DATABASE_URL && (env.VITE_DATABASE_URL || env.DATABASE_URL)) {
                    process.env.VITE_DATABASE_URL = env.VITE_DATABASE_URL || env.DATABASE_URL;
                  }
                  if (!process.env.RESEND_API_KEY && env.RESEND_API_KEY) {
                    process.env.RESEND_API_KEY = env.RESEND_API_KEY;
                  }
                  if (!process.env.RESEND_FROM_EMAIL && env.RESEND_FROM_EMAIL) {
                    process.env.RESEND_FROM_EMAIL = env.RESEND_FROM_EMAIL;
                  }

                  const mod = await server.ssrLoadModule('./api/send-reset.ts');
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
