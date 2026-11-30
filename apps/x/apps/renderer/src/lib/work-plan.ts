// DJAZZI(30/11/2026): Djazzi works by steps (mockup « Djazzi par étapes »
// validated by the founder): its plan and its sections are tool calls of the
// turn (core tools/domains/work-plan.ts). This reads them back for the work
// block (components/work-steps.tsx): the latest plan, and where each section
// opens. The phone reads the same calls (desktop assets/mobile/work-plan.ts).

import { isToolCall, normalizeToolInput, type ConversationItem } from '@/lib/chat-conversation'

export const WORK_PLAN_TOOL = 'work-plan'
export const WORK_SECTION_TOOL = 'work-section'

export type PlanStatus = 'pending' | 'in_progress' | 'done'
export interface PlanStep { text: string; status: PlanStatus; approval: boolean }
export interface WorkPlan { steps: PlanStep[]; done: number; total: number; current: number }

const STATUSES = new Set<PlanStatus>(['pending', 'in_progress', 'done'])

/** A plan or a section: drawn as such, never as an action row. */
export function isPlanItem(item: ConversationItem): boolean {
  return isToolCall(item) && (item.name === WORK_PLAN_TOOL || item.name === WORK_SECTION_TOOL)
}

/** The steps a work-plan call carries, or null when its input is not (yet) a plan. */
export function planOf(item: ConversationItem): PlanStep[] | null {
  if (!isToolCall(item) || item.name !== WORK_PLAN_TOOL) return null
  const input = normalizeToolInput(item.input) as { steps?: unknown } | undefined
  if (!Array.isArray(input?.steps)) return null
  const steps: PlanStep[] = []
  for (const raw of input.steps) {
    const step = raw as { text?: unknown; status?: unknown; approval?: unknown }
    if (typeof step?.text !== 'string' || !step.text.trim()) continue
    const status = STATUSES.has(step.status as PlanStatus) ? (step.status as PlanStatus) : 'pending'
    steps.push({ text: step.text.trim(), status, approval: step.approval === true })
  }
  return steps.length ? steps : null
}

/** The section a work-section call opens, or null. */
export function sectionOf(item: ConversationItem): string | null {
  if (!isToolCall(item) || item.name !== WORK_SECTION_TOOL) return null
  const input = normalizeToolInput(item.input) as { title?: unknown } | undefined
  return typeof input?.title === 'string' && input.title.trim() ? input.title.trim() : null
}

/** The latest plan among the turn's items, as the agent last ticked it: never ticked for it. */
export function latestPlan(items: ConversationItem[]): WorkPlan | null {
  let steps: PlanStep[] | null = null
  for (const item of items) steps = planOf(item) ?? steps
  if (!steps) return null
  const done = steps.filter((s) => s.status === 'done').length
  const running = steps.findIndex((s) => s.status === 'in_progress')
  const current = running >= 0 ? running : Math.min(done, steps.length - 1)
  return { steps, done, total: steps.length, current }
}
