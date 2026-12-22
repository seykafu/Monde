import type Phaser from 'phaser';
import { OBJECTIVE_HIDDEN_UNDER } from '../quests/hud';
import { reducedMotion } from '../accessibility/townLife';
import { textSize } from '../accessibility/runtime';
import { playSfx } from '../audio/Sfx';
import { hudPlate } from '../scenes/zone/hudPlate';
import { FAMILY_UI, GAME_WIDTH } from '../util/constants';
import { FELLOW_KEY, type Fellow } from './state';
import { levelUps, SKILL_INFO } from './progress';

const pending = new WeakMap<object, ReturnType<typeof levelUps>>();
export function attachLevelUps(scene: Phaser.Scene, { busy }: { busy(): boolean }): void {
  let stored = pending.get(scene.registry);
  if (!stored) {
    const fresh: ReturnType<typeof levelUps> = [];
    // Loads can clear the fellow between district scenes, while no HUD is attached.
    scene.registry.events.on('removedata', (_: unknown, key: string) => {
      if (key === FELLOW_KEY) fresh.length = 0;
    });
    pending.set(scene.registry, fresh);
    stored = fresh;
  }
  const queue = stored;
  const changed = (_: unknown, next: Fellow, previous?: Fellow) => {
    if (previous?.profile && next.profile) queue.push(...levelUps(previous.skills, next.skills));
  };
  let card: Phaser.GameObjects.Container | undefined;
  let elapsed = 0;
  const reset = (_: unknown, key: string) => {
    if (key === FELLOW_KEY) { queue.length = 0; card?.destroy(); card = undefined; }
  };
  const update = (_: number, delta: number) => {
    const covered = busy() || OBJECTIVE_HIDDEN_UNDER.some(k => scene.scene.isActive(k));
    card?.setVisible(!covered);
    if (covered) return;
    if (!card) {
      const gain = queue.shift();
      if (!gain) return;
      const detail = gain.perks.length ? 'New: ' + gain.perks.map(p => p.text).join(' · ')
        : gain.next ? `Next at level ${gain.next.level}: ${gain.next.text}` : '';
      const label = scene.add.text(0, 10, [`${SKILL_INFO[gain.id].name.toUpperCase()} · LEVEL ${gain.level}`, detail].filter(Boolean).join('\n'), {
        fontFamily: FAMILY_UI, fontSize: textSize(18), color: '#fff0ce', align: 'center', wordWrap: { width: 430 }
      }).setOrigin(.5, 0);
      const plate = scene.add.graphics();
      hudPlate(plate, -230, 0, 460, label.height + 20);
      card = scene.add.container(GAME_WIDTH / 2, 128, [plate, label]).setDepth(999);
      scene.cameras.main.ignore(card);
      elapsed = 0;
      playSfx('bell');
    }
    elapsed += delta;
    if (!reducedMotion()) card.setAlpha(Math.min(1, elapsed / 220, Math.max(0, (4000 - elapsed) / 350))).setY(128 - 5 * elapsed / 4000);
    if (elapsed >= 4000) { card.destroy(); card = undefined; }
  };
  const event = `changedata-${FELLOW_KEY}`;
  scene.registry.events.on(event, changed).on('setdata', reset);
  scene.events.on('update', update);
  scene.events.once('shutdown', () => {
    scene.registry.events.off(event, changed).off('setdata', reset);
    scene.events.off('update', update);
  });
}
