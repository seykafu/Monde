import Phaser from 'phaser';
import { FAMILY_UI, RENDER_SCALE } from '../util/constants';
import { accessibility, textSize } from '../accessibility/runtime';
import { attachedY, finishRow, rowStart, lane, wrapLabel, type PageArea } from '../accessibility/layout';

/** Enlarged notebook bodies reflow and scroll inside the paper. Existing buttons remain interactive. */
export function accessiblePages(scene: Phaser.Scene, content: Phaser.GameObjects.Container, geometry: PageArea | (() => PageArea)): void {
  if (accessibility().textSize === 'normal') return;
  let area = typeof geometry === 'function' ? geometry() : geometry;
  const { bottom } = area;
  const shape = scene.make.graphics({}, false);
  const split = (area.left.right + area.right.left) / 2;
  shape.fillRect(area.left.left, area.left.top, split - area.left.left, bottom - area.left.top);
  shape.fillRect(split, area.right.top, area.right.right - split, bottom - area.right.top);
  const mask = shape.createGeometryMask();
  let first: Phaser.GameObjects.GameObject | undefined, scroll = 0, limit = 0;
  const layout = () => {
    if (first === content.list[0]) return;
    first = content.list[0]; scroll = 0; content.y = 0;
    hint.setVisible(false);
    limit = 0;
    content.clearMask();
    if (accessibility().textSize === 'normal') return;
    const undo: (() => void)[] = [];
    try {
      if (typeof geometry === 'function') area = geometry();
      const labels = content.list.filter((o): o is Phaser.GameObjects.Text => o instanceof Phaser.GameObjects.Text).map(t => {
        t.style.syncFont(t.canvas, t.context);
        const word = Math.ceil(Math.max(0, ...t.text.split(/\s+/).map(w => t.context.measureText(w).width)));
        return { t, x: t.x, y: t.y, originX: t.originX, width: t.width, word, wrap: t.style.wordWrapWidth ?? 0, lane: lane(t, area) };
      }).sort((a,b) => a.y - b.y || a.x - b.x);
      const floor = { left: area.left.top, right: area.right.top };
      const objects = content.list.filter((o): o is Phaser.GameObjects.Container =>
        !(o instanceof Phaser.GameObjects.Text || o instanceof Phaser.GameObjects.Graphics) && 'x' in o && 'y' in o);
      const attachments = objects.map(o => {
        const candidates = labels.filter(l => l.lane === lane({ x: o.x, width: 0, originX: 0 }, area));
        const above = candidates.filter(l => l.x === o.x && l.y < o.y).pop();
        const nearest = candidates.sort((a,b) => Math.abs(a.y-o.y)-Math.abs(b.y-o.y))[0];
        return { o, label: above ?? nearest, below: !!above };
      });
      for (let i = 0; i < labels.length;) {
        const firstLabel = labels[i]!;
        const group = [firstLabel];
        i++;
        while (i < labels.length && labels[i]!.y === firstLabel.y && (labels[i]!.lane === firstLabel.lane || firstLabel.lane === 'full')) group.push(labels[i++]!);
        const side = firstLabel.lane;
        const col = side === 'full' ? { left: area.left.left, right: area.right.right, top: Math.max(floor.left, floor.right) } : area[side];
        let y = rowStart(firstLabel.y, side, floor);
        let end = y;
        for (const [j,l] of group.entries()) {
          const { t } = l;
          const next = group[j+1];
          const { width, drop } = wrapLabel(l,col,next);
          const advanced = t.style.wordWrapUseAdvanced;
          const maxLines = t.style.maxLines;
          undo.push(() => {
            t.style.maxLines = maxLines;
            t.setWordWrapWidth(l.wrap, advanced);
            t.y = l.y;
          });
          t.style.maxLines = 0;
          t.setWordWrapWidth(width, false);
          t.y = y + t.height * t.originY;
          end = Math.max(end,y+t.height);
          for (const a of attachments.filter(a => a.label === l)) {
            const old = a.o.y;
            undo.push(() => { a.o.y = old; });
            const originOffset = a.below ? old - a.o.getBounds().top : 0;
            a.o.y = attachedY(old, { original: l.y, placed: y, height: t.height }, a.below, originOffset);
            if (a.below) end = Math.max(end,a.o.getBounds().bottom);
          }
          if (drop) y = end + 6;
        }
        finishRow(end, side, floor);
        limit = Math.max(limit,end-bottom);
      }
      for (const child of content.list) {
        const input = child.input;
        if (input) {
          const enabled = input.enabled;
          undo.push(() => { input.enabled = enabled; });
        }
      }
      move(0);
      content.setMask(mask);
      for (const child of content.list) if (child instanceof Phaser.GameObjects.Graphics) {
        const visible = child.visible;
        undo.push(() => { child.visible = visible; });
        child.setVisible(false);
      }
      hint.setVisible(limit > 0);
    } catch (error) {
      console.warn('[larger text] Page layout failed', error);
      content.clearMask();
      for (const restore of undo.reverse()) {
        try { restore(); } catch { /* Continue restoring the other page objects. */ }
      }
      limit = 0;
    }
  };
  const move = (dy: number) => {
    if (dy && !limit) return;
    scroll = Phaser.Math.Clamp(scroll + dy, 0, limit); content.y = -scroll;
    for (const child of content.list) {
      if (!child.input || !('getBounds' in child)) continue;
      const bounds = (child as Phaser.GameObjects.Text).getBounds();
      child.input.enabled = bounds.top >= (bounds.centerX <= split ? area.left.top : area.right.top) && bounds.bottom <= bottom;
    }
  };
  const key = (e: KeyboardEvent) => { if (limit && (e.key === 'PageDown' || e.key === 'PageUp')) { e.preventDefault(); move(e.key === 'PageDown' ? 300 : -300); } };
  const wheel = (_p: Phaser.Input.Pointer, _o: unknown, _x: number, dy: number) => move(dy);
  scene.events.on('postupdate', layout);
  scene.input.keyboard?.on('keydown', key); scene.input.on('wheel', wheel);
  const hint = scene.add.text(area.hint.x, area.hint.y, 'Wheel or Page Up / Page Down to read', {
    fontFamily: FAMILY_UI, fontSize: `${textSize(14)}px`, color: area.hint.color, resolution: RENDER_SCALE
  }).setOrigin(area.hint.originX, 0.5).setVisible(false);
  scene.events.once('shutdown', () => { scene.events.off('postupdate', layout); scene.input.keyboard?.off('keydown', key); scene.input.off('wheel', wheel); mask.destroy(); shape.destroy(); hint.destroy(); });
}
