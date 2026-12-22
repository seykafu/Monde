import { expect, it } from 'vitest';
import { scaledText } from '../../accessibility/preferences';
import { featuredHeight, pageLayout, stripHeight } from '../layout';

it.each(['normal', 'large', 'larger'] as const)('keeps the busy day between fixed panels at %s size', size => {
  const line = (px: number) => Math.ceil(scaledText(px, size)*1.25);
  const head = line(16)+7;
  const people = head + 3*featuredHeight(line(20), 20, line(14)+2) + stripHeight(Array(4).fill(line(14)*2));
  const work = head + 6*(line(17)+1) + line(14)+6 + 4*(Math.max(line(17), 28)+1) + line(18)+4;
  const skills = head + 4*(line(18)+27) + 2*line(15);
  const columns = [people, work, skills], band = line(17)+line(16)+9;
  const cards = line(17)+line(16)+line(19)+line(16)+7;
  const layout = pageLayout(42+line(34)+line(17), columns, band, cards, line(16)+6);
  expect(layout.panelTop).toBeGreaterThan(layout.top);
  expect(layout.panelBottom-layout.panelTop).toBeGreaterThanOrEqual(cards);
  expect(layout.panelBottom).toBeLessThan(690);
  expect(layout.bandTop).toBeGreaterThan(Math.max(...columns));
  expect(layout.top+layout.bandTop+band-layout.limit).toBeLessThan(layout.panelTop);
  if (size === 'normal') expect(layout.limit).toBe(0);
});
