import type { SkillId, Skills } from '@monde/shared';

const order = ['handiwork', 'wits', 'heart', 'grit'] as const;
const perk = (level: number, text: string) => ({ level, text });
export const SKILL_INFO = {
  handiwork: { name: 'Handiwork', grows: 'Grows with sweeping, picking up litter, mending nets, weeding and Project shifts.', perks: [
    perk(5, 'Restoring a home takes 20% fewer materials')] },
  wits: { name: 'Wits', grows: 'Grows with Marks, puzzles, Library Returns and winning Scuffles.', perks: [
    perk(3, 'The first hint on a puzzle or a Mark comes straight away')] },
  heart: { name: 'Heart', grows: 'Grows with talks, gifts, Mail Round and Duck Duty.', perks: [
    perk(3, 'Talks earn 15% more Regard'), perk(5, 'Four replies to choose from'),
    perk(7, 'Talk Down gains 20 percentage points, up to 95%')] },
  grit: { name: 'Grit', grows: 'Grows with winning Scuffles.', perks: [
    perk(2, '5 more Grit in a Scuffle'), perk(4, 'Ready counters hit 25% harder'),
    perk(6, 'Second Wind restores a quarter of your Grit at 25% or less, once per Scuffle'),
    perk(8, '1 more AP in a Scuffle')] }
} satisfies Record<SkillId, { name: string; grows: string; perks: ReturnType<typeof perk>[] }>;

export function skillProgress(skills: Skills) {
  return order.map(id => {
    const { level, xp } = skills[id];
    const perks = SKILL_INFO[id].perks.map(p => ({ ...p, earned: level >= p.level }));
    return { id, level, xp, needed: level === 10 ? null : level * 100, perks, next: perks.find(p => !p.earned) ?? null };
  });
}

export function levelUps(before: Skills, after: Skills) {
  return skillProgress(after).filter(s => s.level > before[s.id].level).map(s => ({
    ...s, perks: s.perks.filter(p => p.earned && p.level > before[s.id].level)
  }));
}
