// GDD-GAP: §18 does not prescribe enlarged notebook layout. Preserve row order with a 6px reading gap.
export function reflowRows(rows: readonly { y: number; height: number }[]): number[] {
  let bottom = -Infinity, previous = -Infinity, placed = 0;
  return rows.map(row => {
    if (row.y !== previous) placed = Math.max(row.y, bottom + 6);
    previous = row.y;
    bottom = Math.max(bottom, placed + row.height);
    return placed;
  });
}
export function focusScroll(scroll: number, y: number, height: number, top: number, bottom: number, limit: number): number {
  return Math.max(0, Math.min(limit, y < scroll + top ? y - top : y + height > scroll + bottom ? y + height - bottom : scroll));
}

export interface Column { left: number; right: number; top: number }
export interface PageArea {
  left: Column; right: Column; bottom: number;
  hint: { x: number; y: number; originX: number; color: string };
}
interface Label { x: number; originX: number; width: number; word: number; wrap: number }
export function lane(t: Pick<Label, 'x' | 'originX' | 'width'>, area: PageArea): 'left' | 'right' | 'full' {
  const start = t.x - t.originX * t.width;
  if (start < area.left.right && start + t.width > area.right.left) return 'full';
  return t.x <= (area.left.right + area.right.left) / 2 ? 'left' : 'right';
}

// GDD-GAP: leave eight pixels between adjacent labels.
export function wrapLabel(t: Label, col: Column, neighbor?: Label) {
  let width = t.originX === 1 ? t.x - col.left : t.originX === 0 ? col.right - t.x :
    2 * Math.min(t.x - col.left, col.right - t.x);
  const room = neighbor ? neighbor.x - neighbor.originX * neighbor.width - t.x - 8 : width;
  const drop = !!neighbor && room < Math.max((col.right - col.left) / 2, t.word);
  if (!drop) width = Math.min(width, room);
  return { width: Math.max(t.word, Math.min(t.wrap || width, width)), drop };
}

// GDD-GAP: use the notebook's six-pixel row spacing for objects below rewrapped text.
export function attachedY(y: number, row: { original: number; placed: number; height: number }, below: boolean, originOffset = 0) {
  return row.placed + Math.max(y - row.original, below ? row.height + 6 + originOffset : -Infinity);
}

type Lane = ReturnType<typeof lane>;
export function rowStart(y: number, side: Lane, floor: { left: number; right: number }) {
  return Math.max(y, side === 'full' ? Math.max(floor.left, floor.right) : floor[side]);
}
export function finishRow(end: number, side: Lane, floor: { left: number; right: number }) {
  if (side !== 'right') floor.left = end + 6;
  if (side !== 'left') floor.right = end + 6;
}
