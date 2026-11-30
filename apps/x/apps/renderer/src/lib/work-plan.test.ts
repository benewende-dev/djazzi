import { describe, expect, it } from 'vitest'
import type { ConversationItem, ToolCall } from './chat-conversation'
import { isPlanItem, latestPlan, planOf, sectionOf } from './work-plan'

// DJAZZI(30/11/2026): Djazzi works by steps (mockup « Djazzi par étapes »).
const tool = (id: string, name: string, input: unknown): ToolCall =>
  ({ id, name, input, status: 'completed', timestamp: 0 }) as ToolCall
const plan = (id: string, statuses: string[]) =>
  tool(id, 'work-plan', { steps: statuses.map((status, i) => ({ text: `Étape ${i + 1}`, status, approval: i === 2 })) })

describe('the plan Djazzi shows', () => {
  it('reads the latest plan, as the agent last ticked it', () => {
    const items: ConversationItem[] = [
      plan('p1', ['in_progress', 'pending', 'pending']),
      tool('t1', 'workspace-readFile', { path: 'devis.md' }),
      plan('p2', ['done', 'in_progress', 'pending']),
    ]
    const p = latestPlan(items)!
    expect(p.done).toBe(1)
    expect(p.total).toBe(3)
    expect(p.current).toBe(1)
    expect(p.steps[2].approval).toBe(true)
  })

  it('never ticks a step for the agent', () => {
    const p = latestPlan([plan('p', ['done', 'pending', 'pending'])])!
    expect(p.done).toBe(1)
    expect(p.current).toBe(1)
    expect(latestPlan([plan('p', ['done', 'done'])])!.current).toBe(1)
  })

  it('ignores a plan still streaming or malformed', () => {
    expect(planOf(tool('p', 'work-plan', {}))).toBeNull()
    expect(planOf(tool('p', 'work-plan', '{"steps": [{"text": "Lire", "status": "odd"}]}'))).toEqual([{ text: 'Lire', status: 'pending', approval: false }])
    expect(latestPlan([tool('t', 'workspace-readFile', {})])).toBeNull()
  })

  it('reads sections, and keeps plan and sections out of the action rows', () => {
    expect(sectionOf(tool('s', 'work-section', { title: ' Lecture ' }))).toBe('Lecture')
    expect(sectionOf(tool('s', 'work-section', {}))).toBeNull()
    expect(isPlanItem(tool('s', 'work-section', { title: 'Lecture' }))).toBe(true)
    expect(isPlanItem(tool('t', 'workspace-readFile', {}))).toBe(false)
  })
})
