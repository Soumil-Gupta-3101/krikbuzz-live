import { describe, expect, it } from 'vitest';
import { DEMO_MATCH, SQUADS, generateMatchScript } from '../src/match/script.js';

describe('seeded match script', () => {
  it('defines fictional teams and 11-player squads with 5 bowlers each', () => {
    expect(DEMO_MATCH.id).toBe('demo');
    expect(SQUADS.teamA.batters).toHaveLength(11);
    expect(SQUADS.teamB.batters).toHaveLength(11);
    expect(SQUADS.teamA.bowlers).toHaveLength(5);
    expect(SQUADS.teamB.bowlers).toHaveLength(5);
  });

  it('produces identical script and hash for the same seed', () => {
    const first = generateMatchScript('krikbuzz-demo-2026');
    const second = generateMatchScript('krikbuzz-demo-2026');
    expect(first.scriptHash).toBe(second.scriptHash);
    expect(first.entries).toEqual(second.entries);
    expect(first.entries.length).toBeGreaterThan(100);
  });

  it('produces different scripts for different seeds', () => {
    const a = generateMatchScript('seed-alpha');
    const b = generateMatchScript('seed-beta');
    expect(a.scriptHash).not.toBe(b.scriptHash);
  });

  it('contains both innings 1 and innings 2 deliveries', () => {
    const { entries } = generateMatchScript('krikbuzz-demo-2026');
    const hasInnings1 = entries.some((e) => e.innings === 1);
    const hasInnings2 = entries.some((e) => e.innings === 2);
    expect(hasInnings1).toBe(true);
    expect(hasInnings2).toBe(true);
  });
});
