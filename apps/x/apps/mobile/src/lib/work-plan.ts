import type { turns } from '@x/shared';

// DJAZZI(30/11/2026): Djazzi works by steps (mockup « Djazzi par étapes »
// validated by the founder): the phone's twin of the renderer's
// lib/work-plan.ts. The plan and the sections are tool calls of the turn
// (core tools/domains/work-plan.ts); the phone draws them, never as chips.

export const WORK_PLAN_TOOL = 'work-plan';
export const WORK_SECTION_TOOL = 'work-section';

export type PlanStatus = 'pending' | 'in_progress' | 'done';
export interface PlanStep { text: string; status: PlanStatus; approval: boolean }
export interface WorkPlan { steps: PlanStep[]; done: number; total: number; current: number }

const STATUSES = new Set<PlanStatus>(['pending', 'in_progress', 'done']);

export function isPlanTool(name: string): boolean {
  return name === WORK_PLAN_TOOL || name === WORK_SECTION_TOOL;
}

function inputOf(call: turns.ToolCallState): Record<string, unknown> | null {
  let input = call.input;
  if (typeof input === 'string') {
    try { input = JSON.parse(input); } catch { return null; }
  }
  return input && typeof input === 'object' ? (input as Record<string, unknown>) : null;
}

export function planOf(call: turns.ToolCallState): PlanStep[] | null {
  if (call.toolName !== WORK_PLAN_TOOL) return null;
  const raw = inputOf(call)?.steps;
  if (!Array.isArray(raw)) return null;
  const steps: PlanStep[] = [];
  for (const item of raw) {
    const step = item as { text?: unknown; status?: unknown; approval?: unknown };
    if (typeof step?.text !== 'string' || !step.text.trim()) continue;
    const status = STATUSES.has(step.status as PlanStatus) ? (step.status as PlanStatus) : 'pending';
    steps.push({ text: step.text.trim(), status, approval: step.approval === true });
  }
  return steps.length ? steps : null;
}

export function sectionOf(call: turns.ToolCallState): string | null {
  if (call.toolName !== WORK_SECTION_TOOL) return null;
  const title = inputOf(call)?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : null;
}

/** The turn's latest plan, as the agent last ticked it: never ticked for it. */
export function latestPlan(calls: turns.ToolCallState[]): WorkPlan | null {
  let steps: PlanStep[] | null = null;
  for (const call of [...calls].sort((a, b) => a.modelCallIndex - b.modelCallIndex || a.order - b.order)) {
    steps = planOf(call) ?? steps;
  }
  if (!steps) return null;
  const done = steps.filter((s) => s.status === 'done').length;
  const running = steps.findIndex((s) => s.status === 'in_progress');
  const current = running >= 0 ? running : Math.min(done, steps.length - 1);
  return { steps, done, total: steps.length, current };
}
