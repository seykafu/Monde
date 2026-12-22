import { emptyEconomy, heartsOf, type SavedMorning } from '@monde/shared';
import { skillProgress, SKILL_INFO } from '../fellow/progress';
import type { Pillar, TownState } from '../town/pillars';
import { appealAtDawn, appealNow } from '../town/appealFeedback';
import { sleep } from '../economy/rules';
import { formatClock, MIDNIGHT, PASS_OUT, weekdayOf } from '../sim/clock';
type Marker = NonNullable<SavedMorning>;
export interface Hook {
  note?: string;
  when: string;
  text: string;
}
export const counted = (name: string, count: number) => count > 1 ? name + ' ×' + count : name;
export interface DayInput {
  now: Marker;
  morning: SavedMorning;
  minute: number;
  talked: {
    id: string;
    name: string;
    seed: number;
  }[];
  projects: {
    id: string;
    name: string;
    opened: boolean;
  }[];
  favors?: string[];
  puzzles: string[];
  jobs: string[];
  finds: { id: string; name: string; count: number }[];
  town?: TownState;
  hooks: Hook[];
  beat: { day: number; start: number; end: number; where: string; reason: string } | null;
}
const weekdays = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const total = (s: {
  level: number;
  xp: number;
}) => s.xp + 100 * s.level * (s.level - 1) / 2;
export function dayReport(i: DayInput) {
  const n = i.now, m = i.morning?.day === n.day ? i.morning : n;
  const people = i.talked.map(p => ({ ...p, regard: n.regard[p.id] ?? p.seed, before: heartsOf(m.regard[p.id] ?? p.seed), now: heartsOf(n.regard[p.id] ?? p.seed) }))
    .sort((a, b) => (b.now - b.before) - (a.now - a.before) || a.name.localeCompare(b.name));
  const skills = skillProgress(n.skills).map(s => ({ ...s, name: SKILL_INFO[s.id].name, before: m.skills[s.id].level,
    gained: total(s) - total(m.skills[s.id]), levelled: s.level > m.skills[s.id].level }));
  const done = i.projects.filter(p => p.opened).map(p => 'Opened ' + p.name);
  for (const p of i.projects) {
    const hours = (n.player_vh[p.id] ?? 0) - (m.player_vh[p.id] ?? 0);
    if (hours > 0)
      done.push(p.name + ' · ' + hours + ' volunteer hours');
  }
  if (n.marks > m.marks)
    done.push(counted('Answered a Mark', n.marks - m.marks));
  done.push(...i.puzzles);
  if (n.scuffles > m.scuffles)
    done.push(counted('Won a Scuffle', n.scuffles - m.scuffles));
  done.push(...i.jobs, ...(i.favors ?? []));
  const tomorrow = [...i.hooks], beat = i.beat;
  const story = beat && {
    when: (beat.day === n.day + 1 ? '' : 'Day ' + beat.day + ', ') + formatClock(beat.start) + '–' + formatClock(beat.end),
    text: beat.where, note: beat.reason
  };
  if (story && beat.day === n.day + 1)
    tomorrow.unshift(story);
  for (const s of skills)
    if (s.needed && s.needed - s.xp <= 20)
      tomorrow.push({ when: 'Any time', text: s.name + ' is ' + (s.needed - s.xp) + ' XP from level ' + (s.level + 1) + '.' });
  if (story && beat.day > n.day + 1)
    tomorrow.push(story);
  if (!tomorrow.length)
    tomorrow.push({ when: 'Morning', text: 'Your 20-coin stipend and a fresh Lantern.' });
  const opening = i.projects.find(project => project.opened);
  const level = skills.find(s => s.levelled), heart = people.find(p => Math.floor(p.now) > Math.floor(p.before));
  const bedtime = i.minute >= PASS_OUT ? 'Passed out' : i.minute >= MIDNIGHT ? 'In bed after midnight' : 'In bed before midnight';
  const stamina = sleep(emptyEconomy(), n.day, i.minute).stamina;
  let closing = ['The cottage is quiet tonight.', 'Time to put the lamp out.'][n.day % 2]!;
  if (level)
    closing = level.name + ' reached level ' + level.level + '.';
  else if (heart)
    closing = 'Another heart with ' + heart.name + '.';
  else if (n.marks > m.marks)
    closing = 'One fewer unanswered Mark.';
  else if (opening)
    closing = opening.name + ' is open.';
  else if (i.finds.length)
    closing = 'There’s something new in your bag.';
  else if (people.length)
    closing = 'You stopped to talk with ' + people[0]!.name + '.';
  else if (i.jobs.length)
    closing = 'The day’s work is done.';
  const townState = i.town;
  const town = townState && {
    before: appealAtDawn(townState),
    now: appealNow(townState),
    pillars: (Object.keys(townState.pillars) as Pillar[]).map(id => ({
      id, change: townState.pillars[id] - townState.dayStart[id]
    }))
  };
  return {
    title: 'Day ' + n.day + ' · ' + weekdays[weekdayOf(n.day)],
    how: bedtime + ': ' + stamina + ' Stamina tomorrow.',
    people, skills, done, coins: n.coins - m.coins, finds: i.finds.map(f => ({ id: f.id, label: counted(f.name, f.count) })), town,
    tomorrow: tomorrow.slice(0, 3), closing
  };
}
export type DayReport = ReturnType<typeof dayReport>;
