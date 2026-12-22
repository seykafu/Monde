import type Phaser from 'phaser';
import { COMMUNITY_TASKS, FERRY_SAILING_MINUTE, emptyFinds, isBirthday, type SavedFinds } from '@monde/shared';
import { bedtimeThreads } from '../quests/runtime';
import { projectName, projectsOf, itemName } from '../projects/runtime';
import { begun } from '../projects/engine';
import { PROJECTS } from '../projects/catalog';
import { getFriendship, seedFor, townNames } from '../scenes/friendship';
import { metResidents } from '../friendship/state';
import { findCard } from '../world/roster';
import { getTown } from '../scenes/TownLedgerScene';
import { isFerryDay } from '../town/migration';
import { isMarketDay } from '../town/fund';
import { MARKET_CLOSES, MARKET_OPENS } from '../town/market';
import { QUIZ_FIRST_DAY } from '../town/rhythm';
import { formatClock, weekdayOf, type Clock } from '../sim/clock';
import { takenToday } from '../finds/state';
import { economyOf } from '../economy/runtime';
import { puzzles } from '../puzzles/catalog';
import { getEventLog } from '../scenes/events';
import { puzzleSave } from '../puzzles/runtime';
import { snapshot, MORNING } from './morning';
import { counted, dayReport, type Hook } from './report';
export function readDay(r: Phaser.Data.DataManager, clock: Clock) {
  const day = clock.day, next = day + 1, names = townNames(), friendship = getFriendship(r);
  const projects = begun(PROJECTS, projectsOf(r)).map(({ id, def, progress }) => ({ id, name: projectName(def, progress), opened: progress.opened === day, ceremony: progress.ceremony?.day }));
  const { beat, favors } = bedtimeThreads(r, day);
  const hooks: Hook[] = projects.filter(p => p.ceremony === next).map(p => ({ when: 'All day', text: p.name + ' opens.' }));
  hooks.push(...favors.map(f => ({ when: 'Last day', text: f.task + ' for ' + f.name + ' · ' + f.placeName })));
  for (const id of metResidents(friendship))
    if (isBirthday(next, findCard(id)?.birthday))
      hooks.push({ when: 'All day', text: names[id] + "'s birthday." });
  const town = getTown(r);
  if (isFerryDay(next, town?.flags))
    hooks.push({ when: formatClock(FERRY_SAILING_MINUTE), text: 'The ferry sails from the Wharf.' });
  if (isMarketDay(next))
    hooks.push({ when: formatClock(MARKET_OPENS) + '–' + formatClock(MARKET_CLOSES), text: 'Saturday market.' });
  if (next >= QUIZ_FIRST_DAY && weekdayOf(next) === 'Wed')
    hooks.push({ when: '20:00', text: 'Pub quiz at the Gull & Anchor.' });
  if (weekdayOf(next) === 'Sun')
    hooks.push({ when: '10:00', text: 'Service at St. Brigid’s.' });
  const counts = new Map<string, number>();
  for (const f of takenToday((r.get('monde.finds') as SavedFinds) ?? emptyFinds(), day).taken)
    counts.set(f.item, (counts.get(f.item) ?? 0) + 1);
  return dayReport({ now: snapshot(r, day), morning: r.get(MORNING), minute: clock.minute,
    talked: Object.entries(friendship.residents).filter(([, p]) => p.last_talk_day === day).map(([id]) => ({ id, name: names[id] ?? id, seed: seedFor(id) })),
    favors: getEventLog(r).outbox.flatMap(e => e.kind === 'favor_done' && e.day === day ? ['Finished a Favor for ' + (names[e.resident] ?? e.resident)] : []),
    projects, puzzles: Object.entries(puzzleSave(r).solvedDays ?? {}).filter(([, d]) => d === day).map(([id]) => 'Solved ' + (puzzles[id]?.title ?? id)),
    jobs: Object.entries(economyOf(r).work).filter(([, n]) => n > 0).map(([id, n]) => counted(COMMUNITY_TASKS.find(t => t.id === id)?.name ?? 'Duck Duty', n)),
    finds: Array.from(counts, ([id, count]) => ({ id, name: itemName(id), count })), hooks, beat,
    town
  });
}
