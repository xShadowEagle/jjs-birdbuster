// localStorage can be missing or throw (private mode, blocked site data): every access is guarded.
export const SAVE_KEY = 'jjs-birdbuster';

/** places: each chapter's step to go on at, by its id. woken: Bobo was poked awake here. */
interface SaveData { muted: boolean; volume: number; beaten: boolean; language?: string; places: Record<string, string>; woken?: boolean }

const DEFAULT_VOLUME = 0.5;

function load(): SaveData {
  try {
    // key: kept where the old secret link opened the game, so Bobo was never poked there.
    // place: the birthday story's step, saved before there were chapters.
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<SaveData> & { key?: unknown; place?: unknown };
    const volume = typeof d.volume === 'number' && d.volume >= 0 && d.volume <= 1 ? d.volume : DEFAULT_VOLUME;
    const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
    const places: Record<string, string> = {};
    for (const [chapter, id] of Object.entries(typeof d.places === 'object' && d.places !== null ? d.places : {})) if (typeof id === 'string') places[chapter] = id;
    if (typeof d.place === 'string') places.birthday ??= d.place;
    return { muted: d.muted ?? false, volume, beaten: d.beaten === true, language: text(d.language), places, woken: d.woken === true || d.key !== undefined };
  } catch { return { muted: false, volume: DEFAULT_VOLUME, beaten: false, places: {} }; }
}

function store(d: SaveData): void {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(d)); } catch {}
}

export function savedMuted(): boolean { return load().muted; }
export function saveMuted(muted: boolean): void { store({ ...load(), muted }); }
export function savedVolume(): number { return load().volume; }
export function saveVolume(volume: number): void { store({ ...load(), volume }); }
export function savedLanguage(): string | undefined { return load().language; }
export function saveLanguage(language: string): void { store({ ...load(), language }); }
export function savedBeaten(): boolean { return load().beaten; }
export function saveBeaten(beaten: boolean): void { store({ ...load(), beaten }); }
export function savedStepId(chapter: string): string | undefined { return load().places[chapter]; }
export function saveStepId(chapter: string, id: string | undefined): void {
  const d = load();
  if (id === undefined) delete d.places[chapter];
  else d.places[chapter] = id;
  store(d);
}
export function savedWoken(): boolean { return load().woken === true; }
export function saveWoken(): void { store({ ...load(), woken: true }); }
