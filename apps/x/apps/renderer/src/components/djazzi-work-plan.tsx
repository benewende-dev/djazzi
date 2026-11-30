import * as React from 'react'
import { Check, ChevronRight } from 'lucide-react'
import { ThinkingOrb } from '@/components/djazzi-orbs/thinking-orb'
import { cn } from '@/lib/utils'
import type { WorkPlan } from '@/lib/work-plan'

// DJAZZI(30/11/2026): Djazzi's plan and sections in the chat (mockup
// « Djazzi par étapes » validated by the founder, artboards D1 and D2): the
// plan is a checklist that ticks as it goes, its step under way with the
// working orb, a step that sends or pays marked « Your approval »; a
// finished section folds into one line with its actions and its time. The
// mockup kept the plan in a column on the right; here it heads the work and
// stays in view (sticky), so the chat's layout (App.tsx) is not touched.

export function PlanCard({ plan, live }: { plan: WorkPlan; live: boolean }) {
  return (
    <div className={cn('rounded-2xl border bg-background/90 px-4 py-3 shadow-sm backdrop-blur', live && 'sticky top-2 z-10')} data-work-plan>
      <div className="flex items-baseline gap-2.5">
        <span className="text-sm font-semibold">The plan</span>
        <span className="text-xs tabular-nums text-muted-foreground">{`${plan.done} of ${plan.total}`}</span>
      </div>
      <ol className="mt-1.5 flex flex-col">
        {plan.steps.map((step, i) => {
          const now = live && i === plan.current && step.status !== 'done'
          return (
            <li key={`${i}-${step.text}`} className="flex min-h-8 items-center gap-2.5 text-sm">
              <span className="flex size-5 shrink-0 items-center justify-center">
                {step.status === 'done' ? (
                  <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-background"><Check className="size-2.5" strokeWidth={3} /></span>
                ) : now ? (
                  <ThinkingOrb state="working" size={20} diameter={18} />
                ) : (
                  <span className="size-4 rounded-full border border-muted-foreground/50" />
                )}
              </span>
              <span
                className={cn('min-w-0 flex-1', step.status === 'done' && 'text-muted-foreground line-through decoration-muted-foreground/40', now && 'font-medium')}
                data-no-translate
              >
                {step.text}
              </span>
              {step.approval && step.status !== 'done' && (
                <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground">Your approval</span>
              )}
            </li>
          )
        })}
      </ol>
      <div className="mt-2 flex gap-1" aria-hidden>
        {plan.steps.map((step, i) => (
          <i key={i} className={cn('h-1 flex-1 rounded-full', step.status === 'done' ? 'bg-foreground' : live && i === plan.current ? 'bg-muted-foreground/50' : 'bg-muted')} />
        ))}
      </div>
    </div>
  )
}

/** « Lecture · 3 actions · 14 s »: a finished section, folded, that opens on its actions. */
export function SectionHeader({ title, actions, time, folded, onToggle }: {
  title: string
  actions: number
  time: string | null
  folded: boolean | null
  onToggle?: () => void
}) {
  const label = (
    <>
      <span className="font-semibold uppercase tracking-wide" data-no-translate>{title}</span>
      <i className="h-px flex-1 bg-border" />
      {actions > 0 && (
        <span className="normal-case">
          <span className="tabular-nums" data-no-translate>{actions}</span> <span>{actions === 1 ? 'action' : 'actions'}</span>
        </span>
      )}
      {time && <span className="tabular-nums" data-no-translate>{time}</span>}
      {folded !== null && <ChevronRight className={cn('size-3 shrink-0 transition-transform', !folded && 'rotate-90')} />}
    </>
  )
  const cls = 'flex w-full items-center gap-2 py-1 text-left text-xs text-muted-foreground'
  return folded === null
    ? <div className={cls}>{label}</div>
    : <button type="button" aria-expanded={!folded} onClick={onToggle} className={cn(cls, 'hover:text-foreground')}>{label}</button>
}
