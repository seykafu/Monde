import { describe, expect, it } from 'vitest';
import { baseSkills } from '@monde/shared';
import { dayReport, type DayInput } from '../report';
function quiet(day = 4): DayInput {
  const now = { day, coins: 20, regard: { pell: 0 }, skills: baseSkills(), marks: 0, scuffles: 0, player_vh: {} };
  return { now, morning: structuredClone(now), minute: 1200, talked: [], projects: [], puzzles: [], jobs: [], finds: [], hooks: [], beat: null };
}
describe('Day’s End', () => {
  it('keeps a quiet Friday concrete', () => { const r = dayReport(quiet()); expect(r.title).toBe('Day 4 · Friday'); expect(r.done).toEqual([]); expect(r.tomorrow[0]?.text).toContain('Lantern'); });
  it('uses morning totals across a level and lists the next appointment first', () => {
    const i = quiet();
    i.now.skills.wits = { level: 2, xp: 15 };
    i.now.coins += 10;
    i.now.marks++;
    i.now.scuffles++;
    i.talked = [{ id: 'pell', name: 'Pell', seed: 0 }];
    i.now.regard.pell = 20;
    i.jobs = ['Sweep Market Row ×2'];
    i.finds = [{ id: 'posy', name: 'Lane-end posy', count: 2 }, { id: 'mint', name: 'Mint', count: 1 }];
    i.hooks = Array.from({ length: 3 }, () => ({ when: 'Morning', text: 'Market' }));
    i.beat = { day: 5, start: 600, end: 840, where: 'Meet Pell', reason: 'Pell has your letter.' };
    const r = dayReport(i);
    expect(r.skills.find(s => s.id === 'wits')).toMatchObject({ gained: 115, levelled: true });
    expect(r.people[0]!.now).toBeGreaterThan(0);
    expect(r.coins).toBe(10);
    expect(r.done).toEqual(['Answered a Mark', 'Won a Scuffle', 'Sweep Market Row ×2']);
    expect(r.tomorrow).toHaveLength(3);
    expect(r.tomorrow[0]).toMatchObject({ when: '10:00–14:00', text: 'Meet Pell', note: 'Pell has your letter.' });
    expect(r.finds.map(f => f.label)).toEqual(['Lane-end posy ×2', 'Mint']);
  });
  it('keeps the date on a later story card and its reason on a separate line', () => {
    const i = quiet();
    i.beat = { day: 7, start: 600, end: 720, where: 'The Wharf', reason: 'Pell has your letter.' };
    expect(dayReport(i).tomorrow).toEqual([{ when: 'Day 7, 10:00–12:00', text: 'The Wharf', note: 'Pell has your letter.' }]);
  });
  it('includes losses', () => { const i = quiet(); i.now.coins = 5; expect(dayReport(i).coins).toBe(-15); });
  it('explains a late night', () => { const i = quiet(); i.minute = 1560; expect(dayReport(i).how).toContain('70 Stamina'); });
  it('ignores absent and stale markers', () => { const i = quiet(); i.now.marks = 7; i.now.coins = 90; for (const m of [null, { ...i.now, day: 3, coins: 20, marks: 0 }]) {
    const r = dayReport({ ...i, morning: m });
    expect(r.coins).toBe(0);
    expect(r.done).toEqual([]);
  } });
  it('still has a morning after Day 25', () => { const i = quiet(25); i.beat = { day: 24, start: 600, end: 720, where: 'Wharf', reason: 'Passed' }; expect(dayReport(i).tomorrow).toEqual([{ when: 'Morning', text: 'Your 20-coin stipend and a fresh Lantern.' }]); });
});
