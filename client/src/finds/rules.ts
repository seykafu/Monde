import { distanceField, fits } from '../world/nav';
import { mix } from '../world/scatter';
import type { TownTerrain } from '../world/townTerrain';
import type { Point, ZoneDef } from '../world/zoneFormat';
import { TOWN_MANIFEST, metaOf } from '../world/townSprites';
import { DIORAMA_TILE_W as W, DIORAMA_TILE_H as H, DIORAMA_ELEV_STEP as E } from '../render/dioramaConfig';

export const FINDS_PER_DISTRICT = 3; // GDD-GAP: common finds per board.
const SPACING = 6, CLEARANCE = 2; // GDD-GAP: tile spacing and protected locations.
const districts = ['old_quarter', 'market_row', 'wharf', 'commons'];
function shuffledRound(seed: number, start: number, count: number) {
  const order = districts.slice(0, count);
  for (let i = count - 1; i > 0; i--) {
    const j = mix(seed, start, i) % (i + 1);
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

export function luckyDistrict(seed: number, day: number): string {
  const unlock = 6; // GDD-GAP: Commons opens on day six, starting a fresh round.
  const first = day < unlock ? 1 : unlock;
  const count = day < unlock ? districts.length - 1 : districts.length;
  const offset = (day - first) % count;
  const start = day - offset;
  const order = shuffledRound(seed, start, count);
  // Swapping only the first two preserves the previous full round's final district.
  // Day five ends a partial round, so use its actual scheduled district at the unlock.
  const previous = start === unlock ? luckyDistrict(seed, unlock - 1)
    : start > first ? shuffledRound(seed, start - count, count)[count - 1] : undefined;
  if (order[0] === previous) [order[0], order[1]] = [order[1]!, order[0]!];
  return order[offset]!;
}
const grounds: Record<string, TownTerrain[]> = {
  shell: ['sand', 'shingle', 'wet_sand', 'gravel', 'plaza'], flowers: ['grass', 'meadow'],
  seeds: ['grass', 'meadow', 'soil'], rubbings: ['cobble', 'brick', 'plaza'], marbles: ['cobble', 'brick', 'plaza']
};
// GDD-GAP: duplicate entries weight shells and make Old Quarter rubbings rarer.
const tables: Record<string, string[]> = {
  wharf: ['shell', 'shell', 'flowers'], commons: ['flowers', 'seeds'],
  old_quarter: ['flowers', 'flowers', 'seeds', 'seeds', 'rubbings'], market_row: ['seeds', 'flowers', 'marbles']
};
const luckyItems = ['honey', 'book', 'rubbings', 'lamp_glass', 'timber'];
export interface Find { id: string; item: string; at: Point; lucky: boolean }

function eligible(zone: ZoneDef) {
  const { width, height, tiles } = zone;
  const reserved = [zone.spawn, ...zone.places.map(p => p.door), ...zone.marks.flatMap(m => [m.at, m.stand]), ...zone.social.flatMap(s => s.stand)];
  for (const e of zone.edges) for (let i = e.from; i <= e.to; i++) reserved.push(e.side === 'west' ? [0, i] : e.side === 'east' ? [width - 1, i] : e.side === 'north' ? [i, 0] : [i, height - 1]);
  const elevation = (x: number, y: number) => tiles[y * width + x]!.elev * E;
  const bounds = (sprite: string, x: number, y: number, lift = 0) => ({ x, y, lift, ...TOWN_MANIFEST[sprite]! });
  const obstacles = [
    ...(zone.town?.buildings ?? []).map(b => {
      const [x, y] = b.at, [w, h] = b.foot;
      return bounds(b.sprite, (x + w / 2) * W, (y + h) * H - elevation(x, y + h - 1));
    }),
    ...(zone.town?.props ?? []).filter(p => metaOf(p.sprite).fade).map(p => {
      const [x, y] = p.at;
      return bounds(p.sprite, (x + .5) * W + p.dx, (y + .5) * H - elevation(x, y) + p.dy, p.lift);
    })
  ];
  const reached = distanceField(zone.walkability, zone.spawn);
  const cells: Point[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!Number.isFinite(reached[y * width + x]) || !fits(zone.walkability, x + .5, y + .5)) continue;
    if (reserved.some(([a, b]) => Math.max(Math.abs(x - a), Math.abs(y - b)) <= CLEARANCE)) continue;
    if (zone.places.some(({ rect: [a, b, w, h] }) => x >= a && y >= b && x < a + w && y < b + h)) continue;
    const px = (x + .5) * W, py = (y + .5) * H - elevation(x, y);
    if (obstacles.some(o => Math.abs(px - o.x) <= o.w / 2 && py <= o.y - o.lift && py >= o.y - o.lift - o.h)) continue;
    cells.push([x, y]);
  }
  return cells;
}
const cache = new WeakMap<ZoneDef, { cells: Point[]; seed: number; day: number; finds: Find[] }>();
export function findsFor({ zone, seed, day }: { zone: ZoneDef; seed: number; day: number }): Find[] {
  const table = tables[zone.id];
  if (zone.interior || !table) return [];
  const prior = cache.get(zone);
  if (prior?.seed === seed && prior.day === day) return prior.finds;
  const cells = prior?.cells ?? eligible(zone);
  const finds: Find[] = [];
  let roll = mix(seed, day, districts.indexOf(zone.id));
  const pick = (length: number) => (roll = mix(roll)) % length;
  const count = FINDS_PER_DISTRICT + Number(luckyDistrict(seed, day) === zone.id);
  function place(n: number): boolean {
    if (n === count) return true;
    const lucky = n === FINDS_PER_DISTRICT;
    const options = lucky ? [luckyItems[pick(luckyItems.length)]!] : [...table];
    while (options.length) {
      const item = options.splice(pick(options.length), 1)[0]!;
      const candidates = cells.filter(([x, y]) => (lucky ? !['boards', 'steps'].includes(zone.tiles[y * zone.width + x]!.kind!) : grounds[item]!.includes(zone.tiles[y * zone.width + x]!.kind!))
        && finds.every(f => Math.hypot(x - f.at[0], y - f.at[1]) >= SPACING));
      const start = pick(candidates.length || 1);
      for (let i = 0; i < candidates.length; i++) {
        finds.push({ id: `${zone.id}:${day}:${lucky ? 'lucky' : n}`, item, at: candidates[(start + i) % candidates.length]!, lucky });
        if (place(n + 1)) return true;
        finds.pop();
      }
    }
    return false;
  }
  place(0);
  cache.set(zone, { cells, seed, day, finds });
  return finds;
}
