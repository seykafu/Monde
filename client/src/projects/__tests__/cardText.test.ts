import { describe, expect, it } from 'vitest';
import { costOptions, firstFit, leadOptions } from '../cardText';

describe('firstFit', () => {
  const options = ['longest', 'short', 'tiny'];
  const measure = (s: string) => s.length;

  it('chooses the first wording within the width, including an exact fit', () => {
    expect(firstFit(options, 5, measure)).toBe('short');
  });

  it('falls back to the last wording when none fits', () => {
    expect(firstFit(options, 3, measure)).toBe('tiny');
  });
});

describe('leadOptions', () => {
  it.each(['', ' · stretch'])('preserves the suffix %j', extra => {
    expect(leadOptions('Fountain Square', 'Kasimir & Bertrand', extra)).toEqual([
      `Fountain Square · Lead: Kasimir & Bertrand${extra}`,
      `Fountain Square · Kasimir & Bertrand${extra}`
    ]);
  });
});

describe('costOptions', () => {
  const timber = { noun: 'planks of timber', have: 19, need: 20, carried: 19 };
  const paint = { noun: 'tins of paint', have: 5, need: 6, carried: 5 };

  it('shortens paid Fund and two materials in the requested order', () => {
    expect(costOptions(600, true, [timber, paint])).toEqual([
      '✓ 600 coins, Pell signed  ·  ○ planks of timber 19/20 (+19 carried)  ·  ○ tins of paint 5/6 (+5 carried)',
      '✓ 600 coins  ·  ○ planks of timber 19/20 (+19 carried)  ·  ○ tins of paint 5/6 (+5 carried)',
      '✓ 600 coins  ·  ○ planks of timber 19/20 (+19)  ·  ○ tins of paint 5/6 (+5)',
      '✓ 600 coins · ○ planks of timber 19/20 (+19) · ○ tins of paint 5/6 (+5)',
      '○ planks of timber 19/20 (+19) · ○ tins of paint 5/6 (+5)'
    ]);
  });

  it('keeps unpaid Fund and skips duplicate options when nothing is carried', () => {
    expect(costOptions(600, false, [{ ...timber, carried: 0 }])).toEqual([
      '○ 600 coins  ·  ○ planks of timber 19/20',
      '○ 600 coins · ○ planks of timber 19/20'
    ]);
  });

  it('keeps the zero-cost wording and omits carried stock for a finished material', () => {
    expect(costOptions(0, false, [{ ...timber, have: 20 }])).toEqual([
      '✓ no Fund cost  ·  ✓ planks of timber 20/20',
      '✓ no Fund cost · ✓ planks of timber 20/20'
    ]);
    expect(costOptions(0, false, [])).toEqual(['✓ no Fund cost']);
  });
});
