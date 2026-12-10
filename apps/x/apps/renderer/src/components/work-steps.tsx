import * as React from 'react'
import { ChevronRight, ShieldAlert } from 'lucide-react'
import { DjazziMark } from '@/components/djazzi-mark'
import { ThinkingOrb } from '@/components/djazzi-orbs/thinking-orb'
import { orbFor, orbForTool } from '@/components/djazzi-orbs/orb-for'
import type { OrbState } from '@/components/djazzi-orbs/types'
import { cn } from '@/lib/utils'
import { getToolRowSummary, isToolCall, type ConversationItem } from '@/lib/chat-conversation'
import type { WorkStep } from '@/lib/work-steps'
import { PlanCard, SectionHeader } from '@/components/djazzi-work-plan'
import { isPlanItem, latestPlan, sectionOf } from '@/lib/work-plan'

// DJAZZI(09/10/2026): the agent's work, folded (mockup validated by the
// founder).
// DJAZZI(08/11/2026): redrawn as Claude Code shows its work (the founder's
// call): while Djazzi works, what it says and each action it takes appear
// one under the other as they happen, the action under way last; under them
// one status line, the B at work, what it is doing, the time. Done, the work
// folds into one quiet line « Worked 10 s · 16 actions » that opens on the
// same list. Each action opens on its detail, as before.

/** « 4 s », « 1 min 12 s », « 2 min ». */
export function workDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  const rest = s % 60
  return rest ? `${m} min ${rest} s` : `${m} min`
}

/** The B's motions: looking around at work, still while it waits. */
const MOTION = ['loading', 'static'] as const

/** While it works, the last actions only; the earlier ones one click away. */
const LIVE_TAIL = 8

function useNow(live: boolean): number {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    if (!live) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [live])
  return now
}

export type WorkEntry =
  | { kind: 'said'; id: string; text: string }
  | { kind: 'item'; id: string; item: ConversationItem }
  // DJAZZI(30/11/2026): a section the agent opened (lib/work-plan.ts); its plan is drawn apart.
  | { kind: 'section'; id: string; title: string; at: number }

/** The work in the order it happened: the agent's words, then what it did. */
export function workEntries(steps: WorkStep[]): WorkEntry[] {
  const out: WorkEntry[] = []
  for (const step of steps) {
    // A step opened by words has its own id; one without (« Getting ready ») takes its first item's.
    // DJAZZI(30/11/2026): the words that open a section come with the call
    // that opens it, so the section heads them rather than following them.
    const opening = step.items.find((item) => sectionOf(item))
    const section = (item: ConversationItem): WorkEntry => ({ kind: 'section', id: item.id, title: sectionOf(item)!, at: isToolCall(item) ? item.timestamp : 0 })
    if (opening) out.push(section(opening))
    if (step.id !== step.items[0]?.id) out.push({ kind: 'said', id: step.id, text: (step.said ?? step.title).trim() })
    for (const item of step.items) {
      if (item === opening) continue
      if (sectionOf(item)) out.push(section(item))
      else if (!isPlanItem(item)) out.push({ kind: 'item', id: item.id, item })
    }
  }
  return out
}

/** DJAZZI(24/11/2026): the orb for what Djazzi is doing now (assets/orbs/orb-for.ts); none while it gets ready. */
function orbOf(entry: WorkEntry | undefined): OrbState | null {
  if (!entry) return null
  if (entry.kind === 'section') return orbFor({ kind: 'thinking' })
  if (entry.kind === 'said') return orbFor({ kind: 'said' })
  return isToolCall(entry.item) ? orbForTool(entry.item.name) : orbFor({ kind: 'thinking' })
}

/** What Djazzi is doing now, for the status line. */
function CurrentAction({ entry }: { entry: WorkEntry | undefined }) {
  if (!entry) return <span>Getting ready</span>
  if (entry.kind === 'section') return <span data-no-translate>{entry.title}</span>
  if (entry.kind === 'said') return <span data-no-translate>{entry.text.split('\n')[0]}</span>
  if (isToolCall(entry.item)) {
    const row = getToolRowSummary(entry.item)
    return (
      <>
        <span>{row.verb}</span>
        {(row.dimPrefix || row.detail) && <span data-no-translate> {row.dimPrefix}{row.detail}</span>}
      </>
    )
  }
  return <span>Thinking...</span>
}

function Entry({ entry, renderItems }: { entry: WorkEntry; renderItems: (items: ConversationItem[]) => React.ReactNode }) {
  if (entry.kind === 'section') return null
  return entry.kind === 'said' ? (
    <p className="whitespace-pre-wrap py-0.5 text-base leading-relaxed text-foreground/90 [overflow-wrap:anywhere]" data-no-translate>
      {entry.text}
    </p>
  ) : (
    <div className="djazzi-timeline-item min-w-0 [&>*]:!my-0">{renderItems([entry.item])}</div>
  )
}

type Section = { id: string; title: string | null; at: number; entries: WorkEntry[] }

/** DJAZZI(30/11/2026): the work cut where the agent opened its sections; what comes before the first has no title. */
export function sectionsOf(entries: WorkEntry[]): Section[] {
  const out: Section[] = []
  for (const entry of entries) {
    if (entry.kind === 'section') out.push({ id: entry.id, title: entry.title, at: entry.at, entries: [] })
    else {
      if (!out.length) out.push({ id: `${entry.id}-lead`, title: null, at: 0, entries: [] })
      out[out.length - 1].entries.push(entry)
    }
  }
  return out
}

const actionCount = (entries: WorkEntry[]) => entries.filter((e) => e.kind === 'item' && isToolCall(e.item)).length

/** A section: open while it is the one under way, folded into one line once done. */
function SectionBlock({ section, next, live, renderItems }: {
  section: Section
  next: Section | undefined
  live: boolean
  renderItems: (items: ConversationItem[]) => React.ReactNode
}) {
  const underway = live && !next
  const [folded, setFolded] = React.useState(!underway)
  React.useEffect(() => { if (!underway) setFolded(true) }, [underway])
  const time = next && section.at > 0 && next.at > section.at ? workDuration(next.at - section.at) : null
  const body = <div className="flex flex-col gap-1">{section.entries.map((e) => <Entry key={e.id} entry={e} renderItems={renderItems} />)}</div>
  if (!section.title) return body
  return (
    <div className="flex flex-col gap-1">
      <SectionHeader title={section.title} actions={actionCount(section.entries)} time={time} folded={underway ? null : folded} onToggle={() => setFolded((v) => !v)} />
      {(underway || !folded) && body}
    </div>
  )
}

function Timeline({ entries, renderItems, tail, live = false }: {
  entries: WorkEntry[]
  renderItems: (items: ConversationItem[]) => React.ReactNode
  /** Show only the last `tail` entries until the person asks for all. */
  tail?: number
  live?: boolean
}) {
  const [all, setAll] = React.useState(false)
  if (entries.some((e) => e.kind === 'section')) {
    const sections = sectionsOf(entries)
    return (
      <div className="djazzi-timeline ml-[9px] flex flex-col gap-2 border-l border-border pl-4">
        {sections.map((section, i) => <SectionBlock key={section.id} section={section} next={sections[i + 1]} live={live} renderItems={renderItems} />)}
      </div>
    )
  }
  const hidden = !all && tail !== undefined ? Math.max(0, entries.length - tail) : 0
  const shown = hidden ? entries.slice(hidden) : entries
  return (
    <div className="djazzi-timeline ml-[9px] flex flex-col gap-1 border-l border-border pl-4">
      {hidden > 0 && (
        <button type="button" onClick={() => setAll(true)} className="w-fit rounded-md py-0.5 text-left text-sm text-muted-foreground hover:text-foreground">
          {`${hidden} earlier actions`}
        </button>
      )}
      {shown.map((entry) => <Entry key={entry.id} entry={entry} renderItems={renderItems} />)}
    </div>
  )
}

export function WorkBlock({ steps, active, startedAt, endedAt, renderItems, forceOpen = false }: {
  steps: WorkStep[]
  active: boolean
  startedAt: number
  endedAt: number
  renderItems: (items: ConversationItem[]) => React.ReactNode
  /** An action waits for the person (a permission): the work shows, and says so. */
  forceOpen?: boolean
}) {
  const waiting = active && forceOpen
  const [open, setOpen] = React.useState(forceOpen)
  React.useEffect(() => {
    if (forceOpen) setOpen(true)
  }, [forceOpen])
  const now = useNow(active)
  const total = workDuration((active ? now : endedAt) - startedAt)
  const entries = React.useMemo(() => workEntries(steps), [steps])
  const actions = entries.filter((e) => e.kind === 'item' && isToolCall(e.item)).length
  const current = entries[entries.length - 1]
  const orb = orbOf(current)
  // DJAZZI(30/11/2026): the plan the agent keeps for a request of several steps (lib/work-plan.ts).
  const plan = React.useMemo(() => latestPlan(steps.flatMap((step) => step.items)), [steps])

  if (active) {
    return (
      <div className={cn('djazzi-work is-active flex flex-col gap-3', waiting && 'is-waiting')} data-work-block>
        {plan && <PlanCard plan={plan} live />}
        {entries.length > 0 && <Timeline entries={entries} renderItems={renderItems} tail={waiting ? undefined : LIVE_TAIL} live />}
        <div role="status" className="flex min-w-0 items-center gap-2.5 text-base">
          <span className="relative flex size-6 shrink-0 items-center justify-center">
            <DjazziMark motion={MOTION[waiting ? 1 : 0]} size={22} className="text-foreground" />
            {waiting && <span className="djazzi-work-badge absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full"><ShieldAlert className="size-2" /></span>}
          </span>
          <span className={cn('shrink-0 font-medium text-foreground', !waiting && 'djazzi-shimmer')}>
            {waiting ? 'Waiting for your approval' : 'Working...'}
          </span>
          {!waiting && (
            <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
              {orb && <ThinkingOrb key={orb} state={orb} size={20} diameter={16} />}
              <span className="min-w-0 truncate">
                {plan && <span className="tabular-nums">{`Step ${plan.current + 1} of ${plan.total}`}</span>}
                {plan && <span data-no-translate>{' · '}</span>}
                <CurrentAction entry={current} />
              </span>
            </span>
          )}
          <span className="ml-auto shrink-0 pl-2 text-sm tabular-nums text-muted-foreground" data-no-translate>{total}</span>
        </div>
      </div>
    )
  }

  return (
    <div className="djazzi-work flex flex-col" data-work-block>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-fit flex-wrap items-center gap-1.5 whitespace-nowrap rounded-lg px-1 py-1 text-left text-base text-muted-foreground hover:text-foreground"
      >
        <DjazziMark size={16} className="shrink-0" />
        <span>Worked</span>
        <span className="tabular-nums" data-no-translate>{total}</span>
        {plan && (
          <>
            <span data-no-translate>·</span>
            <span className="tabular-nums" data-no-translate>{plan.total}</span>
            <span>{plan.total === 1 ? 'step' : 'steps'}</span>
          </>
        )}
        {actions > 0 && (
          <>
            <span data-no-translate>·</span>
            <span className="tabular-nums" data-no-translate>{actions}</span>
            <span>{actions === 1 ? 'action' : 'actions'}</span>
          </>
        )}
        <ChevronRight className={cn('size-3 shrink-0 transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-3">
          {plan && <PlanCard plan={plan} live={false} />}
          <Timeline entries={entries} renderItems={renderItems} />
        </div>
      )}
    </div>
  )
}
