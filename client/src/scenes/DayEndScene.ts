import { playSfx } from '../audio/Sfx';
import { FIND_ART } from '../render/town/lifeArt';
import { lifeTexture } from '../render/town/TownLife';
import { featuredHeight, stripHeight, pageLayout } from '../dayend/layout';
import Phaser from 'phaser';
import { reducedMotion, textSize } from '../accessibility/runtime';
import { FAMILY_BODY, FAMILY_HEADING, FAMILY_UI, GAME_WIDTH, GAME_HEIGHT } from '../util/constants';
import type { DayReport } from '../dayend/report';
import type { Clock } from '../sim/clock';
import { findCard } from '../world/roster';
import { drawPillarIcon, PILLAR_COLOR } from './TownLedgerScene';
import { appealToastText } from '../town/appealFeedback';
import { HeartRowView } from '../ui/hearts';
import { Portrait } from '../dialogue/portrait';
import { PORTRAIT_H, portraitArtId, portraitLook } from '../dialogue/portraitModel';
interface Options {
  clock: Clock;
  report: DayReport;
  onDone(): void;
}
export function openDayEnd(host: Phaser.Scene, options: Options) {
  if (!host.scene.get('DayEnd'))
    host.scene.add('DayEnd', DayEndScene, false);
  // Launch is queued. Keep the recorded bedtime until the overlay takes input.
  options.clock.pause('day-end');
  try {
    host.scene.launch('DayEnd', { ...options, host });
  } catch (error) {
    options.clock.resume('day-end');
    throw error;
  }
}
export class DayEndScene extends Phaser.Scene {
  constructor() { super('DayEnd'); }
  create({ clock, report: r, onDone, host }: Options & {
    host: Phaser.Scene;
  }) {
    const keyboard = host.input.keyboard;
    const keysEnabled = keyboard?.enabled;
    if (keyboard) {
      keyboard.resetKeys();
      keyboard.enabled = false;
    }
    const enabled = host.input.enabled;
    host.input.enabled = false;
    this.events.once('shutdown', () => {
      host.input.enabled = enabled;
      if (keyboard && keysEnabled !== undefined) {
        keyboard.enabled = keysEnabled;
        keyboard.resetKeys();
      }
      clock.resume('day-end');
      onDone();
    });
    try {
      this.draw(r);
    }
    catch (error) {
      console.warn('[day-end] Could not draw the recap', error);
      this.scene.stop();
    }
  }
  private draw(r: DayReport) {
    this.scene.bringToTop();
    playSfx('page_turn');
    const paper = 0xf2e8d0, brass = 0xa67c2e, ink = '#392f24', muted = '#6f6150';
    const gold = '#eed38a', brassText = '#8a6a24';
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0d1420, .8).setOrigin(0).setInteractive();
    this.add.rectangle(64, 22, 1152, 676, paper).setOrigin(0).setStrokeStyle(3, brass);
    const frame = this.add.graphics().lineStyle(1, brass).strokeRect(72, 30, 1136, 660);
    frame.fillStyle(brass).fillCircle(1166, 64, 19).fillStyle(paper).fillCircle(1174, 56, 17);
    for (const [x, y, radius] of [[1133, 48, 3], [1190, 42, 2], [1189, 85, 3]] as const) {
      frame.fillStyle(brass).fillPoints([{ x, y: y-radius*2 }, { x:x+radius, y }, { x, y:y+radius*2 }, { x:x-radius, y }], true);
    }
    const header = this.add.container(), body = this.add.container(), band = this.add.container();
    const panel = this.add.container(), footer = this.add.container();
    type Layer = Phaser.GameObjects.Container;
    const text = (layer: Layer, x: number, y: number, value: string, size: number, width: number,
      color = ink, family = FAMILY_BODY, fontStyle = 'normal') => {
      const t = this.add.text(x, y, value, { fontFamily: family, fontSize: textSize(size)+'px', color,
        fontStyle, wordWrap: { width, useAdvancedWrap: true } });
      layer.add(t);
      return t;
    };
    const bottom = (t: Phaser.GameObjects.Text) => t.y + t.height;
    const plate = (layer: Layer, x: number, y: number, w: number, h: number, color: number) => {
      const rect = this.add.rectangle(x, y, w, h, color).setOrigin(0);
      layer.add(rect);
      return rect;
    };
    const title = text(header, 92, 37, r.title, 34, 600, ink, FAMILY_HEADING);
    const how = text(header, 92, bottom(title), r.how, 17, 620, muted);
    const closing = text(header, 1106, 53, r.closing, 20, 385, muted, FAMILY_BODY, 'italic').setOrigin(1, 0).setAlign('right');
    const headerEnd = Math.max(bottom(how), bottom(closing)) + 5;
    frame.lineStyle(2, 0x534837).lineBetween(88, headerEnd, 1192, headerEnd)
      .lineStyle(1, 0x534837).lineBetween(88, headerEnd+4, 1192, headerEnd+4);

    const left = 92, middle = 464, right = 840, w = 344;
    const head = (x: number, name: string) => {
      const end = bottom(text(body, x, 0, name, 16, w, brassText, FAMILY_UI));
      plate(body, x, end+1, w, 1, brass);
      return end+7;
    };
    const fading: Layer[] = [];
    const portrait = (id: string, x: number, y: number, height: number) => {
      const card = findCard(id);
      if (!card) return;
      const view = new Portrait(this, { residentId: portraitArtId(card), look: portraitLook(card, brass), x, y, art: true });
      view.setExpression('neutral', true);
      view.root.setScale(height / PORTRAIT_H);
      body.add(view.root);
      fading.push(view.root);
      this.events.once('shutdown', () => view.destroy());
    };
    const chip = (x: number, y: number, value: string, bright: boolean) => {
      const label = text(body, x+5, y+1, value, 14, w, bright ? '#33250d' : brassText, FAMILY_UI, 'bold');
      const bg = plate(body, x, y, label.width+10, label.height+2, bright ? 0xf4c960 : 0xead9af);
      bg.setStrokeStyle(1, brass);
      body.bringToTop(label);
      return bg.height;
    };

    let withY = head(left, 'WITH');
    for (const p of r.people.slice(0, 3)) {
      portrait(p.id, left, withY, 64);
      const x = left+68;
      const name = text(body, x, withY, p.name, 20, w-68, ink, FAMILY_HEADING);
      const hearts = new HeartRowView(this, x, bottom(name)+14);
      hearts.setRegard(p.regard);
      body.add(hearts.container);
      fading.push(hearts.container);
      const gain = Math.floor(p.now)-Math.floor(p.before);
      const badge = gain > 0 ? chip(x, bottom(name)+hearts.height+6, '+'+gain+(gain===1?' heart':' hearts'), false) : 0;
      withY += featuredHeight(name.height, hearts.height, badge);
    }
    const strip = r.people.slice(3, 8);
    const names = strip.map((person, index) => {
      const width = w / strip.length;
      const x = left + (index+.5)*width;
      portrait(person.id, x-17, withY, 40);
      return text(body, x, withY+42, person.name, 14, width-4).setOrigin(.5, 0).setAlign('center').height;
    });
    const more = r.people.length-8;
    const stripBottom = withY + stripHeight(names);
    withY = more > 0 ? bottom(text(body, left, stripBottom, 'and '+more+' more', 14, w, muted)) : stripBottom;
    if (!r.people.length) withY = bottom(text(body, left, withY, "Nobody today. They'll be about tomorrow.", 17, w, muted));

    let didY = head(middle, 'DID');
    for (const line of r.done.slice(0, 6)) didY = bottom(text(body, middle, didY, line, 17, w))+1;
    if (r.done.length > 6) didY = bottom(text(body, middle, didY, 'and '+(r.done.length-6)+' more', 14, w, muted))+2;
    if (!r.done.length && !r.finds.length) didY = bottom(text(body, middle, didY, 'A quiet day in town.', 17, w, muted));
    if (r.finds.length) didY = bottom(text(body, middle, didY+4, 'FOUND', 14, w, brassText, FAMILY_UI))+2;
    for (const find of r.finds) {
      const art = FIND_ART[find.id];
      const row = text(body, middle+34, didY, find.label, 17, w-34);
      const height = Math.max(row.height, art ? art.h*2 : 0);
      if (art) body.add(this.add.image(middle+15, didY+height/2, lifeTexture(this, 'find:'+find.id, art), 0).setScale(2));
      didY += height+1;
    }
    if (r.coins) didY = bottom(text(body, middle, didY+4, (r.coins>0?'+':'')+r.coins+' coins', 18, w, brassText, FAMILY_HEADING));

    let grewY = head(right, 'GREW');
    const bars: { morning: Phaser.GameObjects.Rectangle; gain: Phaser.GameObjects.Rectangle }[] = [];
    for (const s of r.skills) {
      const color = s.gained ? ink : muted;
      const name = text(body, right, grewY, s.name, 18, w, color, FAMILY_HEADING);
      const levelX = right+name.width+8;
      const levelHeight = s.levelled ? chip(levelX, grewY, 'LEVEL '+s.level, true)
        : text(body, levelX, grewY+1, 'Level '+s.level, 16, w, color).height+1;
      if (s.gained) text(body, right+w, grewY, '+'+s.gained+' XP', 16, w, brassText, FAMILY_UI).setOrigin(1, 0);
      grewY += Math.max(name.height, levelHeight)+4;
      plate(body, right, grewY, w, 10, 0xe5dbc4).setStrokeStyle(1, 0x766a51);
      const current = s.needed ? s.xp/s.needed : 1;
      const old = s.needed ? Math.max(0, s.xp-s.gained)/s.needed : Number(!s.levelled);
      const inner = w-2;
      const morning = plate(body, right+1, grewY+1, inner*old, 8, 0x48624e);
      const gain = plate(body, right+1, grewY+1, inner*(current-old), 8, 0xd8a331);
      bars.push({ morning, gain });
      grewY += 13;
      if (s.levelled) {
        const earned = s.perks.filter(p => p.level>s.before && p.earned);
        const info = earned.length ? 'New: '+earned.map(p => p.text).join(' · ') : s.next ? 'Next at level '+s.next.level+': '+s.next.text : '';
        if (info) grewY = bottom(text(body, right, grewY, info, 15, w, muted, FAMILY_BODY, 'italic'));
      }
      grewY += 10;
    }

    let bandHeight = 0;
    if (r.town) {
      const appeal = text(band, left, 4, appealToastText(r.town.before, r.town.now), 17, 1096);
      const y = bottom(appeal)+1;
      const icons = this.add.graphics();
      band.add(icons);
      r.town.pillars.forEach(({ id, change }, index) => {
        const x = left+index*276;
        drawPillarIcon(icons, id, x+9, y+10, 7, PILLAR_COLOR[id], 0xe8dabc);
        const delta = change ? (change>0?'▲':'▼')+Math.abs(change).toFixed(1) : 'steady';
        const label = id[0]!.toUpperCase()+id.slice(1)+' '+delta;
        bandHeight = Math.max(bandHeight, bottom(text(band, x+24, y, label, 16, 250))+4);
      });
      band.sendToBack(plate(band, 84, 0, 1112, bandHeight, 0xe8dabc));
    }
    const panelHead = text(panel, left+8, 5, 'TOMORROW', 17, 1090, gold, FAMILY_UI, 'bold');
    const cardY = bottom(panelHead)+2, cardW = 1096 / r.tomorrow.length;
    let cardsHeight = cardY;
    r.tomorrow.forEach((h, index) => {
      const x = left+8+index*cardW, width = cardW-24;
      const when = text(panel, x, cardY, h.when, 16, width, gold, FAMILY_UI);
      const hook = text(panel, x, bottom(when), h.text, 19, width, '#fff2da', FAMILY_HEADING);
      const end = h.note ? bottom(text(panel, x, bottom(hook), h.note, 16, width, '#f1e3cd', FAMILY_BODY, 'italic')) : bottom(hook);
      cardsHeight = Math.max(cardsHeight, end);
      if (index) plate(panel, x-12, cardY, 1, end-cardY, 0x687384);
    });
    const sleep = text(footer, 1178, 3, 'Enter · Sleep', 16, 240, ink, FAMILY_UI).setOrigin(1, 0);
    const button = plate(footer, sleep.x-sleep.width-12, 0, sleep.width+24, sleep.height+6, 0xe7d7b4);
    button.setStrokeStyle(1, brass).setInteractive({ useHandCursor:true });
    footer.bringToTop(sleep);
    const layout = pageLayout(headerEnd, [withY, didY, grewY], bandHeight, cardsHeight, button.height);
    panel.sendToBack(plate(panel, 80, 0, 1120, layout.panelBottom-layout.panelTop, 0x24324a));
    panel.y = layout.panelTop;
    footer.y = layout.footerBottom-button.height;
    band.y = layout.bandTop;
    body.add(band);
    body.y = layout.top;
    const mask = this.make.graphics({}, false).fillRect(80, layout.top, 1120, layout.viewport);
    body.setMask(mask.createGeometryMask());
    this.events.once('shutdown', () => { body.clearMask(true); mask.destroy(); });
    if (layout.limit) text(footer, left, 3, 'Page Up / Page Down to read', 16, 640, muted, FAMILY_UI);
    const scroll = (dy: number) => body.setY(Phaser.Math.Clamp(body.y-dy, layout.top-layout.limit, layout.top));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => scroll(dy));

    let filling = !reducedMotion();
    const paint = (progress: number) => {
      fading.forEach(view => view.setAlpha(progress));
      for (const { morning, gain } of bars) {
        morning.setScale(progress, 1);
        gain.setX(morning.x + morning.displayWidth).setScale(progress, 1);
      }
    };
    const finish = () => {
      filling = false;
      paint(1);
      if (r.skills.some(s => s.levelled)) playSfx('bell');
    };
    // GDD-GAP: the joint portrait and skill reveal lasts 600 ms.
    if (filling) paint(0);
    const animation = filling ? this.tweens.addCounter({ from: 0, to: 1, duration: 600,
      onUpdate: tween => paint(tween.getValue() ?? 1), onComplete: finish }) : null;
    if (!filling) finish();
    const advance = () => {
      if (filling) { animation?.stop(); finish(); }
      else this.scene.stop();
    };
    button.on('pointerup', advance);
    this.input.on('pointerup', (_pointer: Phaser.Input.Pointer, hits: Phaser.GameObjects.GameObject[]) => {
      if (filling && !hits.includes(button)) advance();
    });
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      if (event.repeat) return;
      switch (event.key.toLowerCase()) {
        case 'escape': this.scene.stop(); break;
        case 'enter': case ' ': case 'e': advance(); break;
        case 'pagedown': scroll(layout.viewport); break;
        case 'pageup': scroll(-layout.viewport); break;
      }
    });
  }
}
