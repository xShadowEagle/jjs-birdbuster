import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { Label } from './text';
import { UI } from './colors';
import { onTap } from './Button';
import { GAME_H } from '../constants';
import { anim, tex } from '../assets/keys';

const BAUBLE_SCALE = 2;
const PAD = 6, GAP = 6, LINE_GAP = 2;
/** px above and below the tree */
const TREE_PAD = 4;

/** The title's banner for the Christmas chapter. */
export class EventBanner extends Phaser.GameObjects.Container {
  private readonly bg: Phaser.GameObjects.Graphics;
  /** what moves down a pixel while pressed */
  private readonly content: Phaser.GameObjects.Container;
  private readonly bw: number;
  private readonly bh: number;

  constructor(scene: Phaser.Scene, small: string, name: string, onClick: () => void) {
    super(scene);
    this.bg = scene.add.graphics();
    const tree = scene.add.image(0, 0, tex('ui.christmas_tree')).setOrigin(0);
    const bauble = scene.add.sprite(0, 0, tex('ui.bauble')).setOrigin(0.5, 0).setScale(BAUBLE_SCALE).play(anim('bauble_swing'));
    const top = new Label(scene, 0, 0, small, { color: UI.gold }), main = new Label(scene, 0, 0, name);
    const treeW = tree.width, treeH = tree.height, baubleW = bauble.width * BAUBLE_SCALE;
    const textW = Math.max(top.textW, main.textW), textH = top.textH + LINE_GAP + main.textH;
    this.bw = PAD + treeW + GAP + textW + GAP + baubleW + PAD;
    this.bh = Math.max(treeH + 2 * TREE_PAD, textH + 2 * PAD);
    const x0 = -Math.floor(this.bw / 2), y0 = -Math.floor(this.bh / 2);
    tree.setPosition(x0 + PAD, y0 + Math.round((this.bh - treeH) / 2));
    const tx = x0 + PAD + treeW + GAP, ty = y0 + Math.round((this.bh - textH) / 2);
    top.moveTo(tx, ty);
    main.moveTo(tx, ty + top.textH + LINE_GAP);
    // it hangs from the top edge
    bauble.setPosition(x0 + this.bw - PAD - Math.floor(baubleW / 2), y0 + 1);
    this.content = scene.add.container(0, 0, [tree, top, main, bauble]);
    this.add([this.bg, this.content]);
    this.setSize(this.bw + 4, this.bh + 4);
    this.setInteractive({ useHandCursor: true });
    onTap(this, () => { sfx.click(); onClick(); }, down => this.draw(down));
    this.draw(false);
    scene.add.existing(this);
  }

  toBottomLeft(margin: number): this {
    return this.setPosition(margin + Math.ceil(this.bw / 2), GAME_H - margin - Math.ceil(this.bh / 2));
  }

  private draw(pressed: boolean): void {
    const g = this.bg, w = this.bw, h = this.bh;
    const x0 = -Math.floor(w / 2), y0 = -Math.floor(h / 2);
    g.clear();
    g.fillStyle(UI.panel, pressed ? 1 : 0.92).fillRect(x0 + 1, y0 + 1, w - 2, h - 2);
    // a gold edge with its corners cut
    g.fillStyle(UI.gold).fillRect(x0 + 1, y0, w - 2, 1).fillRect(x0 + 1, y0 + h - 1, w - 2, 1).fillRect(x0, y0 + 1, 1, h - 2).fillRect(x0 + w - 1, y0 + 1, 1, h - 2);
    // a snowflake between the text and the bauble
    const fx = x0 + w - PAD - 30, fy = y0 + 4;
    g.fillStyle(0x8aa0c0).fillRect(fx - 1, fy, 3, 1).fillRect(fx, fy - 1, 1, 3);
    g.fillStyle(0xf4f8ff).fillRect(fx, fy, 1, 1);
    this.content.setY(pressed ? 1 : 0);
  }
}
