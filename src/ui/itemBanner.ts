import type Phaser from 'phaser';
import { label } from './text';
import { UI } from './colors';
import { tex } from '../assets/keys';
import { t } from '../language';
import type { BannerEvent } from '../events';

/** px between the icon and the name, and round them inside the panel */
const GAP = 4, PAD = 8;

/** What was got: its icon and name on a panel at (x, y); it pops up, and fades out after `ms`. */
export function itemBanner(scene: Phaser.Scene, x: number, y: number, { text, icon, ms }: BannerEvent, depth: number): void {
  const head = label(scene, 0, -9, t('banner.got'), { origin: [0.5, 0.5], color: UI.gold });
  const image = scene.add.image(0, 0, tex(icon), 0).setOrigin(0);
  const name = label(scene, 0, 0, t(text));
  const row = image.width + GAP + name.textW, left = -Math.round(row / 2);
  image.setPosition(left, Math.floor((name.textH - image.height) / 2));
  name.moveTo(left + image.width + GAP, 0);
  const w = Math.max(head.textW, row) + 2 * PAD;
  const panel = scene.add.graphics().fillStyle(UI.panel, 0.92).fillRoundedRect(-w / 2, -17, w, 30, 4).lineStyle(1, UI.gold, 0.8).strokeRoundedRect(-w / 2 + 0.5, -16.5, w - 1, 29, 4);
  const box = scene.add.container(x, y, [panel, head, image, name]).setScale(0.6).setAlpha(0).setDepth(depth);
  scene.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 180, ease: 'Back.out' });
  scene.tweens.add({ targets: box, alpha: 0, delay: ms - 300, duration: 300, onComplete: () => box.destroy() });
}
