import { expect, it } from 'vitest';
import { emptyFinds } from '@monde/shared';
import { distanceField, fits } from '../../world/nav';
import { zones, interiors } from '../../world/zones';
import { findsFor, luckyDistrict } from '../rules';
import { FINDS_KEY, pickUp, takenToday } from '../state';
import { itemById } from '../../economy/content';
import { emptyInventory } from '../../economy/inventory';
const BAG_KEY = 'monde.inventory';

it.each([7, 42, 984])('stocks the districts throughout spring for seed %i', seed => {
  const luckyZones = new Set<string>();
  const reachable = Object.fromEntries(Object.values(zones).map(z => [z.id, distanceField(z.walkability, z.spawn)]));
  const districtItems: Record<string, string[]> = { wharf: ['shell', 'flowers'], commons: ['flowers', 'seeds'],
    market_row: ['flowers', 'seeds', 'marbles'], old_quarter: ['flowers', 'seeds', 'rubbings'] };
  const ground: Record<string, string[]> = { shell: ['sand', 'shingle', 'wet_sand', 'gravel', 'plaza'],
    flowers: ['grass', 'meadow'], seeds: ['grass', 'meadow', 'soil'], rubbings: ['cobble', 'brick', 'plaza'], marbles: ['cobble', 'brick', 'plaza'] };
  for (let day = 1; day <= 25; day++) {
    const lucky = luckyDistrict(seed, day);
    luckyZones.add(lucky);
    if (day < 6) expect(lucky).not.toBe('commons');
    for (const zone of Object.values(zones)) {
      const finds = findsFor({ zone, seed, day });
      expect(finds.filter(f => !f.lucky)).toHaveLength(3);
      expect(finds.filter(f => f.lucky)).toHaveLength(Number(zone.id === lucky));
      for (const [i, f] of finds.entries()) {
        expect(itemById(f.item)).toBeDefined();
        const [x, y] = f.at;
        const index = y * zone.width + x;
        expect(Number.isFinite(reachable[zone.id]![index])).toBe(true);
        expect(fits(zone.walkability, x + .5, y + .5)).toBe(true);
        const protectedCells = [zone.spawn, ...zone.places.map(p => p.door), ...zone.marks.flatMap(m => [m.at, m.stand]), ...zone.social.flatMap(s => s.stand)];
        expect(protectedCells.every(([a,b]) => Math.max(Math.abs(x-a), Math.abs(y-b)) > 2)).toBe(true);
        expect(zone.places.some(({rect:[a,b,w,h]}) => x >= a && x < a+w && y >= b && y < b+h)).toBe(false);
        if (f.lucky) expect(['honey', 'book', 'rubbings', 'lamp_glass', 'timber']).toContain(f.item);
        else {
          expect(districtItems[zone.id]).toContain(f.item);
          expect(ground[f.item]).toContain(zone.tiles[index]!.kind);
        }
        for (const other of finds.slice(i + 1)) expect(Math.hypot(x - other.at[0], y - other.at[1])).toBeGreaterThanOrEqual(6);
      }
      const next = findsFor({ zone, seed, day: day + 1 });
      expect(next.map(f => f.at)).not.toEqual(finds.map(f => f.at));
      expect(findsFor({ zone, seed, day })).toEqual(finds);
    }
  }
  expect(luckyZones.size).toBe(4);
  expect(findsFor({ zone: Object.values(interiors)[0]!, seed, day: 1 })).toEqual([]);
});
it.each([7, 42, 984])('shuffles each round without consecutive repeats for seed %i', seed => {
  const days = Array.from({ length: 25 }, (_, i) => luckyDistrict(seed, i + 1));
  expect(days.slice(0, 5)).not.toContain('commons');
  expect(new Set(days.slice(0, 3)).size).toBe(3);
  expect(new Set(days.slice(3, 5)).size).toBe(2);
  for (let i = 5; i < days.length; i += 4) expect(new Set(days.slice(i, i + 4)).size).toBe(4);
  days.slice(1).forEach((district, i) => expect(district).not.toBe(days[i]));
  expect(days.slice(5, 9)).not.toEqual(days.slice(9, 13));
});

it('adds a pickup once and preserves both records when the bag is full', () => {
  const registry = new Map();
  const find = { id: 'wharf:1:0', item: 'shell' };
  expect(pickUp(registry, 1, find)).toBe(true);
  expect(pickUp(registry, 1, find)).toBe(false);
  expect(registry.get(BAG_KEY).slots[0].count).toBe(1);
  const full = { slots: emptyInventory().slots.map(() => ({ item: 'flowers', count: 1 })) };
  registry.set(BAG_KEY, full);
  const state = registry.get(FINDS_KEY);
  expect(pickUp(registry, 2, { ...find, id: 'wharf:2:0' })).toBe(false);
  expect(registry.get(BAG_KEY)).toBe(full);
  expect(registry.get(FINDS_KEY)).toBe(state);
  expect(takenToday(state, 2)).toEqual({ ...emptyFinds(), day: 2, total: 1 });
});
