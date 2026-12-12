import Phaser from 'phaser';
import { UI } from './colors';
import { label } from './text';
import { LINE_H, textWidth } from './font';
import { Button, onTap } from './Button';
import { Slider } from './Slider';
import { sfx } from '../audio/sfx';
import { getVolume, isSoundMuted, setSoundMuted, setVolume, toggleMute } from '../audio/settings';
import { canLock, enterFullscreen } from '../orientation';
import { onPress, pressTo } from '../controls';
import { isTouchScreen } from '../device';
import { t } from '../language';
import { tex } from '../assets/keys';

const BUTTON_W = 84;
/** The volume slider: px it starts left of the middle, its length, px to its label and to the percentage; the label goes above it where beside it would come within `margin` px of the side. */
const VOLUME = { x: 34, len: 80, gap: 8, pctGap: 10, margin: 16 };
/** y: px under the middle; margin: px it keeps from the sides */
const KEY_TABLE = { y: 62, gap: 7, between: 22, margin: 8 };

interface PauseMenuOptions {
  /** the screen it covers, at the scene's scale */
  w: number;
  h: number;
  depth: number;
  /** from `pauseButton` */
  button: Phaser.GameObjects.Image;
  resume: () => void;
  toTitle: () => void;
  /** the scene's own keys, listed before the menu's: what, and which */
  keys: [string, string][];
  /** after the sound is switched on or off here */
  onMute?: () => void;
}

export function pauseButton(scene: Phaser.Scene, onPause: () => void): Phaser.GameObjects.Image {
  const button = scene.add.image(10, 10, tex('ui.pause')).setInteractive({
    hitArea: new Phaser.Geom.Rectangle(-6, -6, 21, 21), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true,
  });
  onTap(button, onPause);
  return button;
}

/** the scene's clock and its tweens */
export function freezeTime(scene: Phaser.Scene, on: boolean): void {
  scene.time.paused = on;
  if (on) scene.tweens.pauseAll(); else scene.tweens.resumeAll();
}

/** Paused: the volume, sound on or off, back to the title, fullscreen where it can lock, and on a keyboard the keys. A click beside it resumes. The sound's key works while it's hidden too. */
export class PauseMenu {
  private readonly box: Phaser.GameObjects.Container;
  private readonly soundBtn: Button;
  private readonly volume: Slider;
  private shadeDown = false;

  constructor(private readonly scene: Phaser.Scene, private readonly opts: PauseMenuOptions) {
    const { w, h } = opts, cx = w / 2, cy = h / 2;
    const shade = scene.add.rectangle(0, 0, w, h, UI.panel, 0.55).setOrigin(0).setInteractive();
    // only a full click: the release of the one that opened the menu lands here too
    shade.on(Phaser.Input.Events.POINTER_DOWN, () => { this.shadeDown = true; });
    shade.on(Phaser.Input.Events.POINTER_UP, () => { if (this.shadeDown) opts.resume(); this.shadeDown = false; });

    this.soundBtn = new Button(scene, cx - 50, cy + 42, '', () => this.switchSound(), { minWidth: BUTTON_W });
    this.showMute();
    const volumeName = t('pause.volume'), above = cx - VOLUME.x - VOLUME.gap - textWidth(volumeName) < VOLUME.margin;
    const sx = above ? Math.round(cx - (VOLUME.len + VOLUME.pctGap + textWidth('100%')) / 2) : cx - VOLUME.x, sy = above ? cy + 18 : cy + 14;
    const pct = label(scene, sx + VOLUME.len + VOLUME.pctGap, sy, '', { origin: [0, 0.5] });
    const showPct = (v: number) => pct.setText(`${Math.round(v * 100)}%`);
    this.volume = new Slider(scene, sx, sy, VOLUME.len, getVolume(), (v, done) => {
      setVolume(v, done);
      showPct(v);
      if (isSoundMuted()) { setSoundMuted(false); this.showMute(); opts.onMute?.(); }
      if (done) sfx.click();
    });
    showPct(this.volume.value);

    this.box = scene.add.container(0, 0, [
      shade,
      label(scene, cx, cy - 36, t('pause.title'), { scale: 3, origin: 0.5 }),
      label(scene, cx, cy - 12, pressTo('continue'), { origin: 0.5, color: UI.dim }),
      above ? label(scene, cx, cy + 4, volumeName, { origin: 0.5 }) : label(scene, sx - VOLUME.gap, sy, volumeName, { origin: [1, 0.5] }),
      this.volume,
      pct,
      this.soundBtn,
      new Button(scene, cx + 50, cy + 42, t('pause.toTitle'), opts.toTitle, { minWidth: BUTTON_W }),
    ]).setVisible(false).setDepth(opts.depth);
    if (canLock()) this.fullscreenButton(cx, cy);
    if (!isTouchScreen()) this.keyTable(cx, cy, opts.w);
    onPress(scene, ['M'], () => this.switchSound());
    onPress(scene, ['LEFT'], () => this.nudgeVolume(-0.1), { repeat: true });
    onPress(scene, ['RIGHT'], () => this.nudgeVolume(0.1), { repeat: true });
  }

  get shown(): boolean { return this.box.visible; }

  /** While it's shown, the scene's time stands still and its pause button is hidden. */
  show(on: boolean): void {
    this.shadeDown = false;
    this.box.setVisible(on);
    this.opts.button.setVisible(!on);
    freezeTime(this.scene, on);
  }

  /** while it's shown */
  private nudgeVolume(by: number): void {
    if (this.shown) this.volume.set(this.volume.value + by, true);
  }

  private switchSound(): void {
    toggleMute();
    this.showMute();
    this.opts.onMute?.();
  }

  private showMute(): void {
    this.soundBtn.setText(isSoundMuted() ? t('pause.soundOff') : t('pause.soundOn'));
  }

  /** the scene's keys beside the menu's, or above them where that's too wide */
  private keyTable(cx: number, cy: number, w: number): void {
    const menu: [string, string][] = [[t('pause.keys.pause'), t('key.pause')], [t('pause.keys.sound'), t('key.sound')], [t('pause.volume'), t('key.volume')]];
    const widest = (rows: [string, string][], i: 0 | 1) => Math.max(...rows.map(r => textWidth(r[i])));
    const width = (rows: [string, string][]) => widest(rows, 0) + KEY_TABLE.gap + widest(rows, 1);
    const keys = this.opts.keys, beside = !keys.length || width(keys) + KEY_TABLE.between + width(menu) <= w - 2 * KEY_TABLE.margin;
    const groups = beside ? [keys, menu].filter(g => g.length) : [[...keys, ...menu]];
    let x = Math.round(cx - (groups.reduce((sum, g) => sum + width(g), 0) + KEY_TABLE.between * (groups.length - 1)) / 2);
    for (const rows of groups) {
      const keysX = x + widest(rows, 0) + KEY_TABLE.gap;
      rows.forEach(([action, which], i) => this.box.add([
        label(this.scene, x, cy + KEY_TABLE.y + i * LINE_H, action, { color: UI.dim }),
        label(this.scene, keysX, cy + KEY_TABLE.y + i * LINE_H, which),
      ]));
      x += width(rows) + KEY_TABLE.between;
    }
  }

  private fullscreenButton(cx: number, cy: number): void {
    const btn = new Button(this.scene, cx, cy + 66, t('pause.fullscreen'), () => void enterFullscreen(), { minWidth: BUTTON_W });
    this.box.add(btn);
    const show = () => btn.setVisible(!document.fullscreenElement);
    show();
    document.addEventListener('fullscreenchange', show);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => document.removeEventListener('fullscreenchange', show));
  }
}
