import { Inventory, emptyFinds, type SavedFinds } from '@monde/shared';
import { addItem } from '../economy/inventory';
import type { RegistryLike } from '../fellow/state';
import { itemById } from '../economy/content';

export const FINDS_KEY = 'monde.finds';
type Registry = Pick<RegistryLike, 'get' | 'set'>;
type Pickup = SavedFinds['taken'][number];
export function takenToday(state: SavedFinds, day: number): SavedFinds {
  return state.day === day ? state : { day, taken: [], total: state.total };
}
export function readFinds(registry: Registry, day: number): SavedFinds {
  const previous = registry.get(FINDS_KEY) as SavedFinds | undefined;
  const current = takenToday(previous ?? emptyFinds(), day);
  if (current !== previous) registry.set(FINDS_KEY, current);
  return current;
}
export function take(state: SavedFinds, day: number, { id, item }: Pickup): SavedFinds {
  const today = takenToday(state, day);
  return today.taken.some(f => f.id === id) ? today : { day, taken: [...today.taken, { id, item }], total: today.total + 1 };
}
export function pickUp(registry: Registry, day: number, find: Pickup): boolean {
  const state = (registry.get(FINDS_KEY) as SavedFinds | undefined) ?? emptyFinds();
  const next = take(state, day, find);
  if (next === state) return false;
  const bag = addItem(Inventory.parse(registry.get('monde.inventory') ?? {}), itemById(find.item)!);
  if (!bag) return false;
  registry.set('monde.inventory', bag);
  registry.set(FINDS_KEY, next);
  return true;
}
