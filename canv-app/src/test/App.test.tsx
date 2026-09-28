import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import App from '../App';

// Mock de Neon para evitar llamadas reales en tests
const createQueryChain = () => {
  const chain: Record<string, ReturnType<typeof vi.fn>> = {};
  chain.eq = vi.fn(() => chain);
  chain.gte = vi.fn(() => chain);
  chain.order = vi.fn(() => chain);
  chain.limit = vi.fn(() => Promise.resolve({ data: [], error: null }));
  chain.single = vi.fn(() => Promise.resolve({ data: null, error: null }));
  chain.maybeSingle = vi.fn(() => Promise.resolve({ data: null, error: null }));
  chain.in = vi.fn(() => chain);
  chain.ilike = vi.fn(() => chain);
  return chain;
};

vi.mock('../lib/supabaseClient', () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      getSession: vi.fn(() => Promise.resolve({ data: { session: null }, error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => createQueryChain()),
    })),
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
    removeChannel: vi.fn(() => Promise.resolve()),
    channel: vi.fn(() => ({
      on: vi.fn(function (this: unknown) {
        return this;
      }),
      subscribe: vi.fn(function (this: unknown) {
        return this;
      }),
      unsubscribe: vi.fn(),
    })),
  },
}));

describe('App', () => {
  it('renders without crashing', () => {
    render(<App />);
    // App contiene BrowserRouter internamente — no wrappear con MemoryRouter
    expect(document.body).toBeTruthy();
  });
});
