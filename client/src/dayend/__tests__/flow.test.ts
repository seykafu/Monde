import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import type Phaser from 'phaser';
import { Clock } from '../../sim/clock';
import { createTownState } from '../../town/pillars';
import type { DayReport } from '../report';
vi.mock('phaser', () => ({ default: { Scene: class {
    }, Textures: { FilterMode: { NEAREST: 0 } } } }));
const { attachEconomy, attachEconomyClock } = await import('../../economy/attach');
const { DayEndScene } = await import('../../scenes/DayEndScene');
it.each(['bed', 'pass-out', 'unavailable'])('settles once and captures dawn after the stipend (%s)', mode => {
  const clock = new Clock({ day: 4, minute: mode === 'pass-out' ? 1559 : 720 });
  const registry = new Map<string, unknown>([['monde.clock', clock], ['monde.town', createTownState()], ['monde.coins', { balance: 37 }]]);
  const events = new EventEmitter(), keyboard = Object.assign(new EventEmitter(), { resetKeys: vi.fn(), enabled: true });
  const display: object = new Proxy({}, { get: () => () => display });
  const page = new DayEndScene();
  Object.assign(page, { events: new EventEmitter(), draw: vi.fn() });
  let report: DayReport | undefined;
  const launch = (_key: string, options: Parameters<typeof page.create>[0]) => {
    if (mode === 'unavailable')
      throw Error('unavailable');
    report = options.report;
    page.create(options);
  };
  const host = { events, registry, input: { keyboard, enabled: true }, scene: { get: () => page, launch },
    add: { graphics: () => display, text: () => display }, cameras: { main: { ignore: vi.fn() } }, time: { delayedCall: (_n: number, fn: () => void) => fn() } } as unknown as Phaser.Scene;
  const home = vi.fn();
  attachEconomyClock(host, clock);
  let dawn: unknown;
  clock.onDawn(() => { dawn = registry.get('monde.morning'); });
  const economy = attachEconomy(host, clock, vi.fn(), home);
  if (mode === 'pass-out')
    clock.advanceMinutes(1);
  else {
    economy.interaction('old_quarter.lamplighter_cottage')!.run();
    keyboard.emit('keydown', { key: 'Enter' });
  }
  if (mode !== 'unavailable') {
    expect(home).not.toHaveBeenCalled();
    expect(clock.paused).toBe(true);
    expect(report?.how).toContain(mode === 'pass-out' ? '70 Stamina' : '110 Stamina');
    page.events.emit('shutdown');
    page.events.emit('shutdown');
  }
  expect(clock.paused).toBe(false);
  expect(home).toHaveBeenCalledTimes(1);
  expect(clock.day).toBe(5);
  expect(dawn).toMatchObject({ day: 5, coins: 57 });
});

it('restores the noon marker and reads the same evening page without changing the registry', async () => {
  const { baseSkills, emptyEventLog } = await import('@monde/shared');
  const { collect } = await import('../../save/collect');
  const { restore } = await import('../../save/restore');
  const { emptyQuietState } = await import('../../mind/quietMode');
  const { dailyWeather } = await import('../../sim/weather');
  const { ensureMorning, MORNING } = await import('../morning');
  const { readDay } = await import('../read');
  const clock = new Clock({ day: 4, minute: 360 });
  const town = createTownState({ day: 4 });
  const registry = new Map<string, unknown>([['monde.clock', clock], ['monde.town', town], ['monde.coins', { balance: 20 }]]);
  const r = registry as unknown as Phaser.Data.DataManager;
  ensureMorning(r, clock.day);
  clock.setTime(4, 720);
  registry.set('monde.coins', { balance: 15 });
  const saved = collect({ clock, town, morning: r.get(MORNING), coins: r.get('monde.coins'),
    skills: baseSkills(), fellow: { profile: null, look: null }, player_name: 'Wren', playtime: 0,
    player: { zone: 'old_quarter', x: 5, y: 5, facing: 0 }, weather: { seed: 1, daily: dailyWeather(1, 4), override: null },
    story_flags: {}, quiet: emptyQuietState(), client_events: emptyEventLog() }, 'manual', 'Noon');
  const loaded = restore(JSON.parse(JSON.stringify(saved)));
  const restored = new Map<string, unknown>([['monde.clock', loaded.clock], ['monde.town', loaded.town],
    [MORNING, loaded.morning], ['monde.coins', loaded.coins]]) as unknown as Phaser.Data.DataManager;
  for (const [data, time] of [[r, clock], [restored, loaded.clock]] as const) {
    ensureMorning(data, time.day);
    time.setTime(4, 1320);
    data.set('monde.coins', { balance: 35 });
  }
  const writes = vi.spyOn(restored, 'set');
  const report = readDay(restored, loaded.clock);
  expect(report).toEqual(readDay(r, clock));
  expect(report.coins).toBe(15);
  expect(writes).not.toHaveBeenCalled();
});

it.each([
  [3, '9:30', 'The ferry sails from the Wharf.'],
  [4, '8:00–14:00', 'Saturday market.']
] as const)('prints tomorrow’s timetable on Day %i', async (day, when, text) => {
  const { readDay } = await import('../read');
  const clock = new Clock({ day, minute: 1320 });
  const registry = new Map<string, unknown>([['monde.clock', clock], ['monde.town', createTownState({ day })]]);
  expect(readDay(registry as unknown as Phaser.Data.DataManager, clock).tomorrow).toContainEqual({ when, text });
});
