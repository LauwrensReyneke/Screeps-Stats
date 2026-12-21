// The API's history helpers (api/_db.js): what each frame stores of the
// bot's branch profile, and how deploys are read from the stored frames.
import { describe, expect, it } from 'vitest';
import { profileOf, deploysIn } from '../../../../api/_db.js';

describe('a frame stores its creep CPU by branch, flat', () => {
  it('keeps logic a run and CPU a tick by branch, and logic a tick by role', () => {
    const s = { global: { profile: {
      top: [{ key: 'upgrader:none', perTick: 3.07, logicPerRun: 0.081 }, { key: 'lorry:nap', perTick: 0.47, logicPerRun: 0.071 }],
      accounting: [{ role: 'lorry', logic: 1.41 }],
    } } };
    expect(profileOf(s)).toEqual({
      'upgrader:none|logic': 0.081, 'upgrader:none|tick': 3.07,
      'lorry:nap|logic': 0.071, 'lorry:nap|tick': 0.47,
      'lorry|logic': 1.41,
    });
  });
  it('stores nothing without a profile', () => expect(profileOf({ global: {} })).toEqual({}));
});

describe('deploys are read from the frames', () => {
  const rows = [
    { ts: 100, build_sha: null },
    { ts: 200, build_sha: 'aaa1111', build_subject: 'one', build_at: 150 },
    { ts: 300, build_sha: 'aaa1111', build_subject: 'one', build_at: 150 },
    { ts: 400, build_sha: 'bbb2222', build_subject: 'two', build_at: null },
  ];
  it('lists each commit once, at its deploy time when known', () => {
    expect(deploysIn(rows)).toEqual([
      { sha: 'aaa1111', subject: 'one', ts: 150 },
      { sha: 'bbb2222', subject: 'two', ts: 400 },
    ]);
  });
  it('keeps only deploys inside the range', () => {
    expect(deploysIn(rows, 200, 500).map((d) => d.sha)).toEqual(['bbb2222']);
  });
});
