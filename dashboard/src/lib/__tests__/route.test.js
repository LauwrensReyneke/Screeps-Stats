import { describe, expect, it } from 'vitest';
import { parseHash, formatHash } from '../route.js';

const VIEWS = ['overview', 'rooms', 'economy', 'systems'];

describe('the URL hash', () => {
  it('reads a view, a room, a sort and a section', () => {
    expect(parseHash('#rooms/W57S27?sort=stored.asc&section=sec-table', VIEWS)).toEqual({
      view: 'rooms', room: 'W57S27', section: 'sec-table', sort: { key: 'stored', dir: 'asc' },
    });
  });
  it('falls back for an unknown view and ignores a bad room', () => {
    expect(parseHash('#nope/<script>', VIEWS)).toMatchObject({ view: 'overview', room: null });
    expect(parseHash('', VIEWS, 'rooms').view).toBe('rooms');
  });
  it('sends the old Waste view to Economy', () => {
    expect(parseHash('#waste', VIEWS)).toMatchObject({ view: 'economy', section: 'sec-waste-energy' });
  });
  it('round-trips', () => {
    const s = { view: 'rooms', room: 'E1N2', section: null, sort: { key: 'cpu', dir: 'desc' } };
    expect(parseHash(formatHash(s), VIEWS)).toEqual(s);
    expect(formatHash({ view: 'overview' })).toBe('#overview');
  });
});
