import type Phaser from 'phaser';
import { EventEmitter } from 'node:events';
import { expect, it, vi } from 'vitest';
import { attachLevelUps } from '../levelUp';
import { defaultFellow, unsignedFellow, FELLOW_KEY } from '../state';
import { playSfx } from '../../audio/Sfx';

vi.mock('../../quests/hud', () => ({ OBJECTIVE_HIDDEN_UNDER: ['Dialogue'] }));
vi.mock('../../accessibility/townLife', () => ({ reducedMotion: () => true }));
vi.mock('../../accessibility/runtime', () => ({ textSize: (size: number) => size }));
vi.mock('../../scenes/zone/hudPlate', () => ({ hudPlate: vi.fn() }));
vi.mock('../../audio/Sfx', () => ({ playSfx: vi.fn() }));

it('shows earned levels once after dialogue, including across a district restart', () => {
  const registry = { events: new EventEmitter() };
  const events = new EventEmitter();
  const card = { setDepth: vi.fn().mockReturnThis(), setVisible: vi.fn(), destroy: vi.fn() };
  const scene = { registry, events, scene: { isActive: vi.fn(() => false) },
    cameras: { main: { ignore: vi.fn() } }, add: { graphics: vi.fn(), container: vi.fn(() => card),
      text: vi.fn(() => ({ setOrigin: () => ({ height: 30 }) })) } };
  const attach = () => attachLevelUps(scene as unknown as Phaser.Scene, { busy: () => false });
  const frame = () => events.emit('update', 0, 16);
  const signed = defaultFellow(), after = defaultFellow();
  after.skills.heart.level = 5;
  const change = (next: typeof signed, prev: typeof signed) => registry.events.emit('changedata-' + FELLOW_KEY, null, next, prev);
  attach();
  registry.events.emit('setdata', null, FELLOW_KEY, unsignedFellow());
  change(signed, unsignedFellow());
  registry.events.emit('setdata', null, FELLOW_KEY, signed);
  frame();
  expect(playSfx).not.toHaveBeenCalled();
  scene.scene.isActive.mockReturnValue(true);
  change(after, signed);
  frame();
  expect(playSfx).not.toHaveBeenCalled();
  events.emit('shutdown');
  attach();
  scene.scene.isActive.mockReturnValue(false);
  frame();
  events.emit('update', 0, 4000);
  frame();
  expect(playSfx).toHaveBeenCalledTimes(1);
  expect(playSfx).toHaveBeenCalledWith('bell');
});
