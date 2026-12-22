import type Phaser from 'phaser';
import { baseSkills } from '@monde/shared';
import { textSize } from '../accessibility/runtime';
import { SKILL_INFO, skillProgress } from '../fellow/progress';
import { getFellow } from '../fellow/state';
import { FAMILY_BODY, FAMILY_HEADING, RENDER_SCALE } from '../util/constants';

export class SkillPages {
  constructor(private scene: Phaser.Scene, private content: Phaser.GameObjects.Container) {}

  draw(left: number, right: number, top: number, width: number): void {
    let y = top;
    skillProgress(getFellow(this.scene.registry)?.skills ?? baseSkills()).forEach((s, i) => {
      if (i === 2) y = top;
      const x = i < 2 ? left : right;
      const line = (value: string, size: number, muted = false) => {
        const t = this.scene.add.text(x, y, value, { fontFamily: size > 20 ? FAMILY_HEADING : FAMILY_BODY,
          fontSize: textSize(size), color: muted ? '#6f6150' : '#2b2219', resolution: RENDER_SCALE, wordWrap: { width } });
        this.content.add(t);
        y += t.height + 4;
        return t;
      };
      line(SKILL_INFO[s.id].name, 24);
      line(`Level ${s.level}${s.needed === null ? ' · mastered' : ''}`, 18);
      if (s.needed !== null) {
        const barWidth = 200, barHeight = 10;
        const label = line(`${s.xp} / ${s.needed} XP`, 16).setX(x + barWidth + 12);
        const centerY = label.y + label.height / 2;
        const track = this.scene.add.rectangle(x, centerY, barWidth, barHeight, 0xd8c79c)
          .setOrigin(0, 0.5).setStrokeStyle(1, 0x6f6150);
        this.content.add(track);
        if (s.xp > 0) {
          const fill = this.scene.add.rectangle(x, centerY, barWidth * s.xp / s.needed, barHeight, 0xa67c2e)
            .setOrigin(0, 0.5);
          this.content.add(fill);
        }
      }
      line(SKILL_INFO[s.id].grows, 16);
      for (const p of s.perks) line(`${p.earned ? '✓' : 'Level ' + p.level + ' ·'} ${p.text}`, 16, !p.earned);
      y += 14;
    });
  }
}
