import type Phaser from 'phaser';
import { SCENES } from '../scenes/keys';
import type { LevelId } from '../levels';
import type Level from '../scenes/Level';
import type { LevelData } from '../scenes/Level';
import type Cutscene from '../scenes/Cutscene';
import type Credits from '../scenes/Credits';
import type { CutsceneId } from './cutscenes';
import { saveStepId, savedStepId } from '../save';

export type FlowEntry =
  | { kind: 'cutscene'; id: CutsceneId }
  | { kind: 'level'; id: LevelId }
  | { kind: 'credits' };

/** Each chapter plays from its first step to its last, then goes back to the title, and keeps its own place in the save. */
const CHAPTERS = {
  birthday: [
    { kind: 'cutscene', id: 'intro' },
    { kind: 'cutscene', id: 'trail' },
    { kind: 'level', id: 'l1' },
    { kind: 'cutscene', id: 'l1-l2' },
    { kind: 'level', id: 'l2' },
    { kind: 'cutscene', id: 'l2-l3' },
    { kind: 'level', id: 'l3' },
    { kind: 'cutscene', id: 'l3-l4' },
    { kind: 'level', id: 'l4' },
    { kind: 'cutscene', id: 'l4-l5' },
    { kind: 'level', id: 'l5' },
    { kind: 'cutscene', id: 'l5-nest' },
    { kind: 'cutscene', id: 'nest-boss' },
    { kind: 'level', id: 'boss' },
    { kind: 'cutscene', id: 'ending' },
    { kind: 'cutscene', id: 'birthday' },
    { kind: 'credits' },
  ],
  christmas: [],
} satisfies Record<string, FlowEntry[]>;

export type ChapterId = keyof typeof CHAPTERS;
export const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[];

/** Every chapter's steps in a row: a step is its index here. */
export const FLOW: FlowEntry[] = Object.values<FlowEntry[]>(CHAPTERS).flat();

export const chapterSteps = (chapter: ChapterId): readonly FlowEntry[] => CHAPTERS[chapter];

export const firstStep = (chapter: ChapterId): number =>
  CHAPTER_IDS.slice(0, CHAPTER_IDS.indexOf(chapter)).reduce((n, c) => n + chapterSteps(c).length, 0);

export const chapterOf = (step: number): ChapterId | undefined =>
  CHAPTER_IDS.find(c => step >= firstStep(c) && step < firstStep(c) + chapterSteps(c).length);

/** A level's number in its chapter, from 1. */
export const levelNumber = (id: LevelId): number => {
  const levels = chapterSteps(chapterOf(stepOf(id))!).filter(s => s.kind === 'level');
  return levels.findIndex(s => s.id === id) + 1;
};

export type FlowScene = Level | Cutscene | Credits;

export const sceneOf = (entry: FlowEntry): typeof SCENES.Cutscene | typeof SCENES.Level | typeof SCENES.Credits =>
  ({ cutscene: SCENES.Cutscene, level: SCENES.Level, credits: SCENES.Credits })[entry.kind];

export const stepOf = (id: string): number => FLOW.findIndex(s => 'id' in s && s.id === id);

/** The step the chapter's save goes on at, or -1. */
export const continueAt = (chapter: ChapterId): number => {
  const step = stepOf(savedStepId(chapter) ?? '');
  return chapterOf(step) === chapter ? step : -1;
};

export interface StepData { step: number }

export function restartAt(game: Phaser.Game, index: number, extra?: Pick<LevelData, 'from'>): void {
  const scenes = game.scene;
  for (const s of scenes.getScenes(false)) if (s.sys.isActive() || s.sys.isPaused()) scenes.stop(s.scene.key);
  // any scene's plugin can start the next, even a stopped one's
  playStep(scenes.getScene(SCENES.Title), index, extra);
}

/** Its save's place, or its first step. */
export function playChapter(scene: Phaser.Scene, chapter: ChapterId): void {
  const at = continueAt(chapter);
  playStep(scene, at >= 0 ? at : firstStep(chapter));
}

export function playStep(scene: Phaser.Scene, index: number, extra?: Pick<LevelData, 'from'>): void {
  const entry = FLOW[index];
  const scenes = scene.scene;
  scenes.stop(SCENES.HUD);
  if (!entry) { scenes.start(SCENES.Title); return; }
  const chapter = chapterOf(index)!;
  saveStepId(chapter, index > firstStep(chapter) && entry.kind !== 'credits' ? entry.id : undefined);
  scenes.start(sceneOf(entry), { ...extra, ...entry, step: index } satisfies StepData);
}

/** The step after `step`, or the title once its chapter is over (and its save forgets it). */
export function playNext(scene: Phaser.Scene, step: number): void {
  const chapter = chapterOf(step);
  if (chapter && chapterOf(step + 1) === chapter) { playStep(scene, step + 1); return; }
  if (chapter) saveStepId(chapter, undefined);
  playStep(scene, -1);
}
