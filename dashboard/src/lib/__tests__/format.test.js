import { describe, expect, it } from 'vitest';
import {
  DASH, fmtInt, fmtCompact, fmtFixed, fmtPct, fmtRate, fmtSigned, fmtBytes, fmtDuration, fmtCredits, fmtAgo, numOrNull, fmtTime,
} from '../format.js';

describe('missing is not zero', () => {
  it.each([null, undefined, '', NaN, Infinity, 'abc'])('prints %s as a dash', (v) => {
    expect(fmtInt(v)).toBe(DASH);
    expect(fmtCompact(v)).toBe(DASH);
    expect(fmtFixed(v)).toBe(DASH);
    expect(fmtPct(v)).toBe(DASH);
    expect(fmtRate(v)).toBe(DASH);
    expect(fmtSigned(v)).toBe(DASH);
    expect(fmtBytes(v)).toBe(DASH);
    expect(fmtCredits(v)).toBe(DASH);
  });
  it('keeps a real zero', () => {
    expect(fmtInt(0)).toBe('0');
    expect(fmtCompact(0)).toBe('0');
    expect(fmtPct(0)).toBe('0%');
    expect(fmtSigned(0)).toBe('±0');
    expect(numOrNull('0')).toBe(0);
  });
});

describe('numbers', () => {
  it('groups integers in one locale', () => expect(fmtInt(12345678.4)).toBe('12,345,678'));
  it('compacts large figures', () => {
    expect(fmtCompact(20_345_678)).toBe('20.3M');
    expect(fmtCompact(1500)).toBe('1.5K');
  });
  it('shows shares as percentages', () => expect(fmtPct(0.4567)).toBe('46%'));
  it('shows rates with their unit', () => {
    expect(fmtRate(12.345)).toBe('12.3/t');
    expect(fmtRate(3, { digits: 0, unit: '/h' })).toBe('3/h');
  });
  it('signs a change with a true minus', () => {
    expect(fmtSigned(-1500)).toBe('−1.5K');
    expect(fmtSigned(42, (n) => n.toFixed(0))).toBe('+42');
  });
  it('keeps two decimals on large credit balances', () => expect(fmtCredits(20_345_678)).toBe('20.35M'));
  it('prints a small balance in full', () => expect(fmtCredits(1234.56)).toBe('1,235'));
});

describe('time', () => {
  it('names the two largest units', () => {
    expect(fmtDuration(3 * 86_400_000 + 4 * 3_600_000)).toBe('3d 4h');
    expect(fmtDuration(5 * 3_600_000 + 20 * 60_000)).toBe('5h 20m');
    expect(fmtDuration(0)).toBe(DASH);
  });
  it('says how long ago', () => {
    expect(fmtAgo(12_000)).toBe('12s');
    expect(fmtAgo(4 * 60_000)).toBe('4m');
    expect(fmtAgo(null)).toBe(DASH);
  });
});

describe('one locale', () => {
  it('writes compact suffixes in capitals and times on a 24-hour clock', () => {
    expect(fmtCompact(115_100)).toBe('115.1K');
    expect(fmtTime(Date.UTC(2026, 0, 1, 15, 4))).toMatch(/^\d{2}:\d{2}$/);
  });
});
