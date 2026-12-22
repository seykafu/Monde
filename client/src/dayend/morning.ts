import type Phaser from 'phaser';
import { baseSkills, type SavedMorning, type SavedRiddles } from '@monde/shared';
import { coinsOf } from '../economy/runtime';
import { getFellow } from '../fellow/state';
import { getFriendship, regardMap } from '../scenes/friendship';
import { projectsOf } from '../projects/runtime';
import { scufflesOf } from '../scuffles/runtime';
export const MORNING = 'monde.morning';
export function snapshot(r: Phaser.Data.DataManager, day: number): NonNullable<SavedMorning> {
  const entries = (r.get('monde.riddles') as SavedRiddles | undefined)?.entries ?? {};
  const friendship = getFriendship(r);
  const known = new Set([...Object.keys(friendship.residents), ...Object.keys(friendship.regard)]);
  return { day, coins: coinsOf(r), skills: structuredClone(getFellow(r)?.skills ?? baseSkills()),
    regard: regardMap(r, [...known]),
    marks: Object.values(entries).filter(e => e.status === 'solved').length,
    scuffles: Object.values(scufflesOf(r).results).filter(e => e.outcome === 'win' || e.outcome === 'talk_down').length,
    player_vh: Object.fromEntries(Object.entries(projectsOf(r).projects).map(([id, p]) => [id, p.player_vh])) };
}
export function ensureMorning(r: Phaser.Data.DataManager, day: number) {
  if (r.get(MORNING)?.day !== day)
    r.set(MORNING, snapshot(r, day));
}
