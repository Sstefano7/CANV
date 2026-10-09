import { describe, expect, it } from 'vitest';
import { ALLOWED_RPC_NAMES } from '../lib/neonHandler';

describe('ALLOWED_RPC_NAMES', () => {
  it('permite la actualización atómica de cuota social', () => {
    expect(ALLOWED_RPC_NAMES.has('actualizar_cuota_societaria')).toBe(true);
  });
});
