import { describe, expect, it } from 'vitest';
import {
  fifaAttributesForPosition,
  fifaOverall,
  hasCompleteFifaStats,
  type PlayerFifaStats,
} from './playerFifaCard';

const outfieldStats: PlayerFifaStats = {
  pace: 82,
  shooting: 74,
  passing: 81,
  dribbling: 79,
  defending: 67,
  physical: 84,
};

describe('player FIFA card attributes', () => {
  it('uses the outfield attributes for field players', () => {
    expect(fifaAttributesForPosition('Mediocampista').map((attribute) => attribute.label)).toEqual([
      'RIT',
      'TIR',
      'PAS',
      'REG',
      'DEF',
      'FIS',
    ]);
    expect(hasCompleteFifaStats(outfieldStats, 'Mediocampista')).toBe(true);
    expect(fifaOverall(outfieldStats, 'Mediocampista')).toBe(78);
  });

  it('requires goalkeeper-specific attributes and ratings from 1 through 99', () => {
    const goalkeeperStats: PlayerFifaStats = {
      diving: 80,
      handling: 78,
      kicking: 72,
      reflexes: 88,
      speed: 61,
      positioning: 83,
    };

    expect(hasCompleteFifaStats(goalkeeperStats, 'Arquero')).toBe(true);
    expect(hasCompleteFifaStats({ ...goalkeeperStats, reflexes: 100 }, 'Arquero')).toBe(false);
    expect(hasCompleteFifaStats(outfieldStats, 'Arquera')).toBe(false);
  });
});
