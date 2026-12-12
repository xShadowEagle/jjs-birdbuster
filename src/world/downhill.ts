import Phaser from 'phaser';
import { until } from '../events';

const NODE = 'FilterDownhill';

// The shader also shakes the picture with the scene's camera: a layer's own camera doesn't.
const FRAGMENT = `
#pragma phaserTemplate(shaderName)
precision mediump float;
uniform sampler2D uMainSampler;
uniform vec2 uSize;
uniform float uSlope;
uniform float uPivot;
uniform vec2 uShake;
varying vec2 outTexCoord;
#pragma phaserTemplate(fragmentHeader)
vec4 texel(vec2 px)
{
    return texture2D(uMainSampler, clamp(px / uSize, 0.5 / uSize, 1.0 - 0.5 / uSize));
}
void main ()
{
    vec2 px = outTexCoord * uSize;
    float x = px.x - uShake.x;
    float drop = (floor(x) + 0.5 - uPivot) * uSlope;
    float whole = floor(drop);
    float y = px.y + uShake.y + whole;
    gl_FragColor = mix(texel(vec2(x, y)), texel(vec2(x, y + 1.0)), drop - whole);
}
`;

class DownhillNode extends Phaser.Renderer.WebGL.RenderNodes.BaseFilterShader {
  constructor(manager: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(NODE, manager, undefined, FRAGMENT);
  }

  override setupUniforms(controller: Phaser.Filters.Controller, drawingContext: Phaser.Renderer.WebGL.DrawingContext): void {
    const { slope, pivot, view } = controller as DownhillFilter;
    const z = view.zoomX, ox = view.width * view.originX, oy = view.height * view.originY;
    this.programManager.setUniform('uSize', [drawingContext.width, drawingContext.height]);
    this.programManager.setUniform('uSlope', slope);
    // in the picture's px, the view's zoom times the world's
    this.programManager.setUniform('uPivot', pivot * z);
    // what the view's matrix moves beyond its scroll (zoomed about its origin) is its shake
    const m = view.getViewMatrix(true);
    this.programManager.setUniform('uShake', [m.tx - ox + z * (view.scrollX + ox), m.ty - oy + view.zoomY * (view.scrollY + oy)]);
  }
}

class DownhillFilter extends Phaser.Filters.Controller {
  /** `view`: the scene's camera; `pivot` in the world's px from the screen's left */
  constructor(camera: Phaser.Cameras.Scene2D.Camera, readonly slope: number, readonly pivot: number, readonly view: Phaser.Cameras.Scene2D.Camera) {
    super(camera, NODE);
  }
}

type Placeable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.ScrollFactor
  & Phaser.GameObjects.Components.Visible & Partial<Phaser.GameObjects.Components.Origin & Phaser.GameObjects.Components.ComputedSize>;

/** `pivot`: px from the screen's left, where nothing moves down; the canvas renderer keeps it all flat */
export default class Hillside {
  private readonly moved: [{ y: number }, number][] = [];
  private readonly webgl: boolean = false;

  constructor(private readonly scene: Phaser.Scene, readonly slope: number, readonly pivot: number) {
    const renderer = scene.renderer;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
    this.webgl = true;
    if (!renderer.renderNodes.hasNode(NODE)) renderer.renderNodes.addNodeConstructor(NODE, DownhillNode);
    // the follow sets the camera's scroll for this frame just before it draws
    const camera = scene.cameras.main;
    until(scene, camera, [[Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, () => this.place(camera.worldView.x)]]);
    // also before the next update: a step that doesn't draw (the play-tests') has no RENDER
    const restore = () => this.restore();
    until(scene, scene.events, [[Phaser.Scenes.Events.RENDER, restore], [Phaser.Scenes.Events.PRE_UPDATE, restore]]);
  }

  /** A layer of scenery at `depth`, sloped as one picture. */
  layer(depth: number, objects: Phaser.GameObjects.GameObject[] = []): Phaser.GameObjects.Layer {
    const layer = this.scene.add.layer(objects).setDepth(depth);
    // external: that one draws straight to the canvas, without another copy of the screen
    if (this.webgl) layer.enableFilters().filters!.external.add(new DownhillFilter(layer.filterCamera!, this.slope, this.pivot, this.scene.cameras.main));
    return layer;
  }

  private drop(screenX: number): number { return Math.round((screenX - this.pivot) * this.slope); }

  /** `left`: the world's x at the screen's left */
  private place(left: number): void {
    this.restore();
    for (const child of this.scene.children.list) {
      const o = child as Placeable;
      if (child instanceof Phaser.GameObjects.Layer || !o.visible || o.scrollFactorX === 0) continue;
      const x = o.x - left * o.scrollFactorX;
      if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter) {
        child.forEachAlive(p => this.move(p, this.drop(x + p.x)), this);
        continue;
      }
      this.move(o, this.drop(x + (0.5 - (o.originX ?? 0.5)) * (o.displayWidth ?? 0)));
    }
  }

  private move(o: { y: number }, dy: number): void {
    if (!dy) return;
    o.y += dy;
    this.moved.push([o, dy]);
  }

  private restore(): void {
    for (const [o, dy] of this.moved) o.y -= dy;
    this.moved.length = 0;
  }
}
