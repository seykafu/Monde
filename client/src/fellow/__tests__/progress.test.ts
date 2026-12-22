import { expect, it } from 'vitest';
import { baseSkills, skillPerks } from '@monde/shared';
import { levelUps, skillProgress, SKILL_INFO } from '../progress';

it('shows costs, progress and the next working perk', () => {
  const skills = baseSkills();
  skills.wits = { level: 3, xp: 140 };
  skills.grit = { level: 10, xp: 0 };
  expect(skillProgress(skills)).toMatchObject([
    { id: 'handiwork', level: 1, xp: 0, needed: 100, next: { level: 5 } },
    { id: 'wits', xp: 140, needed: 300, next: null }, { id: 'heart' },
    { id: 'grit', xp: 0, needed: null, next: null }
  ]);
});
it('reports each crossed perk once and ignores XP within a level', () => {
  const before = baseSkills();
  before.heart.level = 2;
  expect(levelUps(before, { ...before, heart: { level: 2, xp: 50 } })).toEqual([]);
  expect(levelUps(before, { ...before, heart: { level: 3, xp: 0 } })).toMatchObject([{ level: 3, perks: [{ level: 3 }] }]);
  expect(levelUps(before, { ...before, heart: { level: 5, xp: 0 } })).toMatchObject([{ level: 5, perks: [{ level: 3 }, { level: 5 }] }]);
});
it('lists each working perk at its shared rule threshold', () => {
  const rules = { handiwork: ['homeMaterialMultiplier'], wits: ['immediateFirstHint'],
    heart: ['regardGainMultiplier', 'dialogueChoices', 'talkDownBonus'],
    grit: ['gritBonus', 'readyCounterMultiplier', 'secondWindAtFraction', 'apBonus'] } as const;
  for (const { id } of skillProgress(baseSkills())) {
    expect(SKILL_INFO[id].perks).toHaveLength(rules[id].length);
    rules[id].forEach((rule, index) => {
      const skills = baseSkills();
      const initial = skillPerks(skills)[rule];
      const threshold = SKILL_INFO[id].perks[index]!.level;
      for (let level = 1; level <= 10; level++) {
        skills[id].level = level;
        expect(skillPerks(skills)[rule] !== initial).toBe(level >= threshold);
      }
    });
  }
});
