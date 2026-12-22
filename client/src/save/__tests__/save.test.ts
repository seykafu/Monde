import { describe, expect, it, vi } from 'vitest';
import { baseSkills, emptyEventLog, emptyFinale, emptyProjects, emptyQuests, migrateSave, SaveGame, startingSkills, type ClientEvent } from '@monde/shared';
import { lookFromChoices, randomChoices } from '../../fellow/options';
import { Clock } from '../../sim/clock';
import { dailyWeather } from '../../sim/weather';
import { createTownState, applyPillarDelta } from '../../town/pillars';
import { runDawnsThrough } from '../../town/townEngine';
import { emptyQuietState } from '../../mind/quietMode';
import { MindClient } from '../../mind/api';
import { collect, type GameState } from '../collect';
import { restore } from '../restore';
import { AUTO_SLOTS, chooseAutosaveSlot, checkpointSlot, formatSummary, sortForMenu } from '../slots';
import { DesktopSaveStorage, IndexedDBSaveStorage, MemorySaveStorage } from '../storage';

const REGARD: Extract<ClientEvent, { kind: 'scripted_regard' }> = { kind: 'scripted_regard', id: 'e1', day: 4, minute: 780, resident: 'pell', scene_id: 's03_tolls', cue_key: 's03_tolls:12', delta: 3 };
function state(): GameState {
  return { clock: new Clock({ day: 4, minute: 783 }),
    town: applyPillarDelta(runDawnsThrough(createTownState(), 4).state, 'charm', 2, 'story'),
    player: { zone: 'market_row', x: 5.23, y: 9.15, facing: 1.2 },
    weather: { seed: 42, daily: dailyWeather(42, 4), override: null },
    story_flags: { station_open: true }, quiet: { ...emptyQuietState(), player: ['GR-001'] },
    client_events: { ...emptyEventLog(), flags_revision: 1200, flags: ['station_open'], outbox: [REGARD],
      rejected: [{ id: 'e0', kind: 'scripted_regard', event: { ...REGARD, id: 'e0', resident: 'nobody' }, reason: 'unknown resident' },
        { id: 'e9', kind: 'scripted_memory', raw: '{"id":"e9"}', reason: 'invalid locally: place: place ids look like zone.place' }] },
    player_name: 'Wren', playtime: 325,
    fellow: { profile: { name: 'Wren', pronouns: 'xe/xem/xyr', background: 'scrapper', why: 'running', loves: 'old clocks' },
      look: lookFromChoices({ ...randomChoices(() => 0.7), outfit: 'dungarees' }) },
    skills: startingSkills('scrapper') };
}
const save = () => collect(state(), 'manual', 'Slot 1', '2026-10-14T12:00:00.000Z');

describe('save format and restore', () => {
  it('round trips JSON, validates all sections and detaches nested engine state', () => {
    const source = state();
    const file = collect(source, 'manual', 'Home');
    expect(SaveGame.parse(JSON.parse(JSON.stringify(file)))).toEqual(file);
    source.town.pillars.charm = 99;
    expect(file.town.pillars.charm).not.toBe(99);
    expect(() => migrateSave({ ...file, town: {} })).toThrow();
    expect(() => migrateSave({ ...file, inventory: { arbitrary: 1 } })).toThrow();
    expect(() => migrateSave({ ...file, fellow: { ...file.fellow, look: { ...file.fellow.look, hairStyle: 'mohawk' } } })).toThrow();
    expect(() => migrateSave({ ...file, skills: { ...file.skills, grit: { level: 11, xp: 0 } } })).toThrow();
  });
  it('migrates v1 and v2 and rejects unknown future and pre-format versions cleanly', () => {
    const file = save();
    expect(migrateSave(file)).toEqual(file);
    // A v2 file (W-07): the offline log of G-10's story cues, before M-06's ClientEvent log.
    const { client_events: _events, ...v3rest } = file;
    const v2 = { ...v3rest, schema_version: 2, offline_events: [
      { day: 1, minute: 600, type: 'regard', resident_id: 'pell', data: { delta: 3, key: 's01a_ferry|s01a_ferry:12', scene: 's01a_ferry', cue: 's01a_ferry:12' } },
      { day: 1, minute: 601, type: 'memory', resident_id: 'moss', data: { kind: 'scripted', text: 'Brought the Fellow in.', importance: 4, place: 'wharf.ferry_slip', participants: 'player', valence: null, key: 's01a_ferry|s01a_ferry:90', scene: 's01a_ferry', cue: 's01a_ferry:90' } },
      { day: 1, minute: 602, type: 'memory', resident_id: 'margo', data: { text: 'x'.repeat(230), importance: 5, place: 'old_quarter.library', scene: 's02_marks', cue: 's02_marks:133' } },
      { day: 4, minute: 780, type: 'talk', resident_id: 'pell', data: { text: 'Hello' } }
    ] };
    const warn = vi.fn();
    const migrated = migrateSave(v2, warn);
    expect(migrated.schema_version).toBe(3);
    expect(migrated.client_events).toEqual({ outbox: [
      { kind: 'scripted_regard', id: 'legacy:scripted_regard:s01a_ferry|s01a_ferry:12', day: 1, minute: 600, resident: 'pell', scene_id: 's01a_ferry', cue_key: 's01a_ferry:12', delta: 3 },
      { kind: 'scripted_memory', id: 'legacy:scripted_memory:s01a_ferry|s01a_ferry:90', day: 1, minute: 601, resident: 'moss', scene_id: 's01a_ferry', cue_key: 's01a_ferry:90', place: 'wharf.ferry_slip', text: 'Brought the Fellow in.', importance: 4 }
    ], rejected: [], flags_revision: 0, flags: null });
    // Over 200 characters, and a type the old log never sent: dropped, with a warning each.
    expect(warn).toHaveBeenCalledTimes(2);
    // A v1 file (W-06): no fellow, an empty skills placeholder. It comes back with no profile, the default look and level-1 skills.
    const { fellow: _fellow, ...rest } = v2;
    const v1 = { ...rest, schema_version: 1, skills: {}, offline_events: [] };
    expect(migrateSave(v1)).toEqual({ ...file, fellow: { profile: null, look: null }, skills: baseSkills(), client_events: emptyEventLog() });
    expect(() => migrateSave({ ...v1, skills: { grit: 3 } })).toThrow();
    expect(() => migrateSave({ ...file, schema_version: 4 })).toThrow('Unsupported save schema version 4');
    expect(() => migrateSave({ ...file, schema_version: 0 })).toThrow('Unsupported save schema version 0');
    expect(() => migrateSave({ ...file, schema_version: 2.5 })).toThrow('Unsupported save schema version 2.5');
  });
  it('collect → restore retains the clock, town, player, memory, weather and offline log', () => {
    const source = state();
    const file = collect(source, 'manual', 'Home');
    const restored = restore(file);
    expect(restored.clock.time).toEqual(source.clock.time);
    const defaults = collect(source, 'manual', 'Home');
    expect({ ...restored, clock: null }).toEqual({ ...source, clock: null, puzzles: defaults.puzzles, riddles: defaults.riddles, friendship: defaults.friendship, inventory: defaults.inventory, coins: defaults.coins, economy: defaults.economy, projects: defaults.projects, scuffles: defaults.scuffles, morning: null, finds: defaults.finds, finale: defaults.finale, quests: defaults.quests });
    restored.town.pillars.charm++;
    expect(restored.town.pillars.charm).not.toEqual(source.town.pillars.charm);
    expect(runDawnsThrough(restored.town, 5).state.day).toBe(5);
  });
  it('keeps the morning baseline when saving at noon and accepts an older file', () => {
    const game = state();
    game.clock.setTime(4, 720);
    game.morning = { day: 4, coins: 27, skills: baseSkills(), regard: { pell: 15 }, marks: 2, scuffles: 1, player_vh: { fountain: 3 } };
    const saved = collect(game, 'manual', 'Noon');
    expect(restore(JSON.parse(JSON.stringify(saved))).morning).toEqual(game.morning);
    const { morning: _morning, ...older } = saved;
    expect(restore(older).morning).toBeNull();
  });
  it('keeps the Projects (G-03) in v3, and reads a save from before them as none begun', () => {
    const projects = { ...emptyProjects(), projects: { fountain: {
      def: 'fountain', target: null, unlocked: 5, funded: 5, signed_by: 'scene' as const, materials: { pipe_fitting: 3 }, vh: 4.5, player_vh: 3, volunteer_vh: 1.5,
      donors: [], material_donors: ['bertrand'], ceremony: null, opened: null, attendees: []
    } }, volunteers: [{ project: 'fountain', resident: 'tib', day: 6, source: 'scene' as const, credited: false }],
    standing: [{ project: 'fountain', resident: 'tib', from: 6 }], sold: { pipe_fitting: 2 } };
    const saved = collect({ ...state(), projects }, 'autosave', 'Dawn', '2026-10-14T12:00:00.000Z');
    expect(saved.schema_version).toBe(3);
    expect(restore(JSON.parse(JSON.stringify(saved))).projects).toEqual(projects);
    const { projects: _p, ...old } = saved;
    expect(migrateSave(old).projects).toEqual(emptyProjects());
  });

  it('keeps the Journal’s Quests (the dreams known, the first-steps card), and reads an older save as none of it', () => {
    const quests = { first_steps: true, dreams: { odile: { learned: 4, how: 'regard' as const, stage: 1, done: [{ stage: 0, day: 4, by: 'regard' as const, printed: 5 }] } } };
    const saved = collect({ ...state(), quests }, 'autosave', 'Dawn', '2026-10-18T12:00:00.000Z');
    expect(restore(JSON.parse(JSON.stringify(saved))).quests).toEqual(quests);
    const { quests: _q, ...old } = saved;
    expect(migrateSave(old).quests).toEqual(emptyQuests());
  });

  it('keeps the Spring finale (G-11), and reads a save from before the fair as none of it', () => {
    const finale = { ...emptyFinale(), reportDay: 26, freePlay: true, quotes: [{ id: 'odile', band: 'fellow' as const, text: 'Your jar.', live: false }] };
    const saved = collect({ ...state(), finale }, 'checkpoint', 'end of spring', '2026-10-14T12:00:00.000Z');
    expect(restore(JSON.parse(JSON.stringify(saved))).finale).toEqual(finale);
    const { finale: _f, ...old } = saved;
    expect(migrateSave(old).finale).toEqual(emptyFinale());
  });

  it('preserves pass-out rather than silently advancing a day', () => {
    const source = state(); source.clock.setTime(4, 1559); source.clock.advanceMinutes(1);
    expect(restore(collect(source, 'manual', 'Night')).clock.time).toEqual(source.clock.time);
  });
});

describe('slots', () => {
  it('fills three slots then replaces the oldest dawn, never a manual or checkpoint', () => {
    const entries = [{ slot: 'manual:1', save: save() }, { slot: checkpointSlot('campaign_season'), save: save() }];
    for (const [i, slot] of AUTO_SLOTS.entries()) {
      expect(chooseAutosaveSlot(entries)).toBe(slot);
      entries.push({ slot, save: { ...save(), kind: 'autosave', saved_at: `2026-10-1${i + 5}T06:00:00.000Z` } });
    }
    expect(chooseAutosaveSlot(entries)).toBe('dawn:1');
    expect(sortForMenu(entries)[0]!.slot).toBe('dawn:3');
    expect(entries[0]!.slot).toBe('manual:1');
    expect(formatSummary(save())).toContain('13:03');
    expect(() => checkpointSlot('../escape')).toThrow();
  });
});

for (const kind of ['memory', 'unavailable IndexedDB'] as const) {
  describe(kind, () => {
    it('lists, overwrites, reads detached saves and deletes', async () => {
      const storage = kind === 'memory' ? new MemorySaveStorage() : new IndexedDBSaveStorage(() => { throw new Error('SecurityError'); });
      expect(await storage.list()).toEqual([]);
      expect(await storage.read('missing')).toBeNull();
      const file = save(); await storage.write('manual:1', file); file.town.fund = -100;
      expect((await storage.read('manual:1'))!.town.fund).not.toBe(-100);
      const copy = (await storage.list())[0]!; copy.save.label = 'mutated';
      expect((await storage.read('manual:1'))!.label).toBe('Slot 1');
      await storage.write('manual:1', { ...save(), label: 'Replacement' });
      expect(await storage.list()).toHaveLength(1);
      expect((await storage.read('manual:1'))!.label).toBe('Replacement');
      await storage.delete('manual:1'); await storage.delete('missing');
      expect(await storage.list()).toEqual([]);
    });
  });
}
it('desktop bridge validates reads and excludes unsupported entries from Continue', async () => {
  const bridge = { list: vi.fn(async () => [{ slot: 'future', save: { schema_version: 50 } }, { slot: 'manual:1', save: save() }]),
    read: vi.fn(async () => ({ schema_version: 50 })), write: vi.fn(), delete: vi.fn() };
  const storage = new DesktopSaveStorage(bridge);
  expect(await storage.list()).toHaveLength(1);
  await expect(storage.read('future')).rejects.toThrow('Unsupported save');
  await storage.write('manual:1', save()); expect(bridge.write).toHaveBeenCalled();
});

function mindWith(handler: (url: string, init?: RequestInit) => Response | Promise<Response>, offline = false) {
  const data = new Map<string, string>([['monde.mind.device', 'device'], ['monde.mind.session', JSON.stringify({ device_id: 'device', world_id: 'world', token: 'token', base_url: 'https://mind.test' })]]);
  const fetcher = vi.fn((input: RequestInfo | URL, init?: RequestInit) => Promise.resolve(handler(String(input), init)));
  return { fetcher, mind: new MindClient({ baseUrl: 'https://mind.test', offline,
    storage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); }, removeItem: k => { data.delete(k); } },
    fetch: fetcher, randomUUID: () => 'device' }) };
}
it('snapshots the current world and switches future requests to the restored branch', async () => {
  const { mind, fetcher } = mindWith(url => Response.json(url.endsWith('/restore') ? { world_id: 'branch-world', token: 'new-token', branch_id: 'branch' } : { snapshot_id: 'snapshot' }));
  const link = await mind.createSnapshot(4, 783, 'Slot 1');
  expect(link.snapshot_id).toBe('snapshot');
  expect(JSON.parse(String(fetcher.mock.calls[0]![1]!.body))).toEqual({ day: 4, minute: 783, label: 'Slot 1' });
  expect(await mind.restoreSnapshot(link)).toBe(true);
  expect(mind.worldId).toBe('branch-world');
  const next = await mind.createSnapshot(4, 800, 'Next');
  expect(next.branch_id).toBe('branch');
  expect(fetcher.mock.calls.at(-1)![0]).toBe('https://mind.test/v1/worlds/branch-world/snapshots');
});
it('missing endpoints, offline mode and network failures leave the current world usable', async () => {
  for (const handler of [() => new Response('', { status: 404 }), () => { throw new Error('Offline'); }]) {
    const { mind } = mindWith(handler);
    expect((await mind.createSnapshot(1, 360, 'Dawn')).snapshot_id).toBeNull();
    expect(await mind.restoreSnapshot({ world_id: 'world', snapshot_id: 'snap' })).toBe(false);
    expect(mind.worldId).toBe('world');
  }
  const { mind, fetcher } = mindWith(() => Response.json({}), true);
  await mind.createSnapshot(1, 360, 'Dawn'); await mind.restoreSnapshot({ world_id: 'world', snapshot_id: 'snap' });
  expect(fetcher).not.toHaveBeenCalled();
});

it('restores the two recorded finds and defaults older saves to empty',()=>{
  const finds={day:4,total:2,taken:[{id:'market_row:4:0',item:'flowers'},{id:'market_row:4:1',item:'seeds'}]};
  const file=collect({...state(),finds},'manual','Finds');
  expect(restore(file).finds).toEqual(finds);
  expect(restore(migrateSave({...file,finds:undefined})).finds).toEqual({day:0,total:0,taken:[]});
});
