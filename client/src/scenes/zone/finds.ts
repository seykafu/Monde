import Phaser from 'phaser';
import { findsFor, FINDS_PER_DISTRICT, type Find } from '../../finds/rules';
import { pickUp, readFinds } from '../../finds/state';
import { itemById } from '../../economy/content';
import { BAG_KEY, bagOf } from '../../economy/runtime';
import { addItem } from '../../economy/inventory';
import type { ZoneDef } from '../../world/zoneFormat';
import type { Clock } from '../../sim/clock';
import type { ObliqueProjection } from '../../render/ObliqueProjection';
import { addTorchGlow } from '../../render/diorama/Lighting';
import { OVER_NIGHT } from '../../render/town/TownBoard';
import { darkness } from '../../sim/sunAngle';
import { actorDepth } from '../../render/depth';
import { FIND_ART, FIND_TWINKLE, LUCKY_TWINKLE, LUCKY_GLINT } from '../../render/town/lifeArt';
import { reducedMotion, lifeTexture } from '../../render/town/TownLife';
import { playSfx } from '../../audio/Sfx';

export function attachFinds(scene: Phaser.Scene, { zone, projection, clock, seed, toast }: {
  zone: ZoneDef; projection: ObliqueProjection; clock: Clock; seed: number; toast(text: string): void
}) {
  const still = reducedMotion();
  // GDD-GAP: shadow size, glint height, pulse and pickup animation timing.
  const commonStar = lifeTexture(scene, 'find:twinkle', FIND_TWINKLE);
  const luckyStar = lifeTexture(scene, 'find:lucky-twinkle', LUCKY_TWINKLE);
  const smallGlint = lifeTexture(scene, 'find:lucky-glint', LUCKY_GLINT);
  const pool = Array.from({ length: FINDS_PER_DISTRICT + 1 }, () => {
    const shadow = scene.add.ellipse(0, 0, 25, 8, 0x30252b, .32);
    const art = scene.add.image(0, -2, '__WHITE').setOrigin(.5, 1).setScale(2);
    const group = scene.add.container(0, 0, [shadow, art]).setVisible(false);
    const star = scene.add.image(0, 0, commonStar, 0).setOrigin(.5, 1).setScale(2);
    const glint = scene.add.image(12, 0, smallGlint, 0).setOrigin(.5, 1).setScale(2);
    // GDD-GAP: a low, elliptical pool, smaller and dimmer than a lamp. Keep it steady.
    const glow = addTorchGlow(scene, 0, 0, { scaleX: .50, scaleY: .23 });
    scene.tweens.killTweensOf(glow);
    const lights = scene.add.container(0, 0, [glow, star, glint]).setDepth(OVER_NIGHT)
      .setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    if (!still) scene.tweens.add({ targets: star, alpha: .48, duration: 650, yoyo: true, repeat: -1 });
    return { group, lights, art, star, glint, glow, find: null as Find | null, fits: false };
  });
  const lightGround = () => {
    const dark = darkness(clock.day, clock.minute);
    // GDD-GAP: a trace by daylight, rising to about a third of a lamp head by night.
    for (const slot of pool) slot.glow.setAlpha(.10 + .24 * dark);
  };
  lightGround();
  const offMinute = clock.onMinute(lightGround);
  const refreshBag = () => {
    const bag = bagOf(scene.registry);
    for (const slot of pool) slot.fits = !!slot.find && !!addItem(bag, itemById(slot.find.item)!);
  };
  const layout = () => {
    const today = readFinds(scene.registry, clock.day);
    const finds = findsFor({ zone, seed, day: clock.day });
    pool.forEach((slot, i) => {
      scene.tweens.killTweensOf([slot.group, slot.lights]);
      const find = finds[i];
      slot.find = find && !today.taken.some(t => t.id === find.id) ? find : null;
      slot.group.setVisible(!!slot.find);
      slot.lights.setVisible(!!slot.find);
      if (!slot.find) return;
      const { at: [x, y], item, lucky } = slot.find, p = projection.tileToWorld({ x, y });
      slot.group.setPosition(p.x, p.y).setAlpha(1).setDepth(actorDepth(p.y));
      slot.lights.setPosition(p.x, p.y).setAlpha(1);
      slot.glint.setVisible(lucky);
      slot.art.setTexture(lifeTexture(scene, 'find:' + item, FIND_ART[item]!), 0);
      const bottom = slot.art.y - slot.art.displayHeight - 2; // One art pixel of clear ground.
      slot.star.setTexture(lucky ? luckyStar : commonStar, 0).setY(bottom);
      slot.glint.setY(bottom);
    });
    refreshBag();
  };
  layout();
  const off = clock.onDawn(layout);
  const onData = (_: unknown, key: string) => { if (key === BAG_KEY) refreshBag(); };
  scene.registry.events.on('changedata', onData).on('setdata', onData);
  scene.events.once('shutdown', () => { off(); offMinute(); scene.registry.events.off('changedata', onData).off('setdata', onData); });
  return {
    target(position: { x: number; y: number }) {
      let nearest: typeof pool[number] | undefined;
      let distance = 1.1; // GDD-GAP: pickup reach in tiles.
      for (const slot of pool) if (slot.find) {
        const [x, y] = slot.find.at, d = Math.hypot(position.x - x - .5, position.y - y - .5);
        if (d <= distance) { distance = d; nearest = slot; }
      }
      const slot = nearest, find = slot?.find;
      if (!slot || !find) return null;
      const name = itemById(find.item)!.name;
      return {
        label: 'Pick up: ' + name, fits: slot.fits, run: () => {
          if (slot.find !== find) return;
          if (!pickUp(scene.registry, clock.day, find)) { toast('Your bag is full.'); return; }
          slot.find = null;
          const hide = () => { slot.group.setVisible(false); slot.lights.setVisible(false); };
          if (still) hide();
          // GDD-GAP: lift the sprite ten pixels over 180 ms as it fades.
          else scene.tweens.add({ targets: [slot.group, slot.lights], y: slot.group.y - 10, alpha: 0, duration: 180, onComplete: hide });
          playSfx(find.lucky ? 'heart_chime' : 'coin');
          const left = pool.filter(s => s.find && !s.find.lucky).length;
          const district = zone.id === 'market_row' ? zone.name : 'the ' + zone.name.replace(/^the /i, '');
          toast(find.lucky ? `A lucky find: ${name}!` : `Found: ${name}. ` + (left ? `${left} more somewhere in ${district} today.` : `That's all of ${district}'s finds for today.`));
        }
      };
    }
  };
}
