import { describe, expect, it } from 'vitest';
import { attachedY, finishRow, lane, rowStart, wrapLabel } from '../layout';

const area = {
  left: { left: 164, right: 664, top: 127 }, right: { left: 720, right: 1116, top: 127 },
  bottom: 640, hint: { x: 640, y: 653, originX: .5, color: '' }
};
const label = (x: number, originX: number, width: number, word = width) => ({ x, originX, width, word, wrap: 0 });

describe('enlarged notebook rows', () => {
  it.each([30, 34])('flows Ledger headings and pillar values at %ipx', font => {
    const floor = { left: 127, right: 127 };
    let end = 127;
    for (const [y, width] of [[134, 300], [150, 460]] as const) {
      const side = lane(label(640, .5, width), area);
      expect(side).toBe('full');
      const start = rowStart(y, side, floor);
      expect(start).toBeGreaterThanOrEqual(end);
      end = start + font;
      finishRow(end, side, floor);
    }
    const prosperity = label(230, 0, 4 * font);
    const value = label(664, 1, 2 * font);
    const today = label(664, 1, 3 * font, 2 * font);
    for (const t of [prosperity, value, today]) {
      expect(lane(t, area)).toBe('left');
      expect(wrapLabel(t, area.left).width).toBeGreaterThanOrEqual(t.word);
    }
    expect(wrapLabel(prosperity, area.left, value).drop).toBe(false);
    const start = rowStart(196, 'left', floor);
    expect(start).toBeGreaterThan(end);
    expect(rowStart(166, lane(label(720, 0, 110), area), floor)).toBeGreaterThan(end);
    finishRow(start + font, 'left', floor);
    expect(rowStart(228, 'left', floor)).toBeGreaterThan(start + font);
  });
  it('reserves the measured right label or stacks it', () => {
    const left = label(164, 0, 340, 100);
    expect(wrapLabel(left, area.left, label(664, 1, 150))).toEqual({ width: 342, drop: false });
    expect(wrapLabel(left, area.left, label(664, 1, 260)).drop).toBe(true);
  });
  it('keeps hearts below a wrapped tagline', () => {
    expect(attachedY(150, { original: 118, placed: 145, height: 60 }, true, 10) - 10).toBeGreaterThan(205);
  });
});
