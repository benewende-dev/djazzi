// DJAZZI(09/12/2026): what the image draft says while the model draws.
// Image models report nothing until the picture is done, so the share shown
// is an estimate from the time spent: quick at first, slower after, and it
// never reaches 100 before the picture arrives. Shared by the desktop
// (image-draft.tsx) and the phone (image-draft.native.tsx).

/** The stages, from the share where each begins. English: the app's French layer translates them. */
export const IMAGE_STAGES: ReadonlyArray<{ from: number; label: string }> = [
  { from: 0, label: 'Sketching the first draft' },
  { from: 25, label: 'Placing the shapes' },
  { from: 50, label: 'Adding colour and light' },
  { from: 75, label: 'Refining the details' },
  { from: 90, label: 'Finishing touches' },
];

/** About how long an image takes; at this point the estimate reads ~76 %. */
const TYPICAL_MS = 20_000;
const CEILING = 95;

export function imageProgress(elapsedMs: number): { percent: number; label: string } {
  const t = Math.max(0, elapsedMs) / TYPICAL_MS;
  const percent = Math.min(CEILING, Math.floor(CEILING * (1 - Math.exp(-1.6 * t))));
  const stage = [...IMAGE_STAGES].reverse().find((s) => percent >= s.from) ?? IMAGE_STAGES[0];
  return { percent, label: stage.label };
}

/** Width over height from the tool's `aspectRatio` ("16:9"); square when absent, "auto" or odd. */
export function imageAspect(input: unknown): number {
  const raw = (input as { aspectRatio?: unknown } | null)?.aspectRatio;
  const match = typeof raw === 'string' ? raw.trim().match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/) : null;
  if (!match) return 1;
  const ratio = Number(match[1]) / Number(match[2]);
  return Number.isFinite(ratio) && ratio > 0 ? Math.min(2.5, Math.max(0.4, ratio)) : 1;
}

/** The image call still under way, if any: its draft stands where the picture will appear. */
export const IMAGE_TOOL = 'generate-image';
