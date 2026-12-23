import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Copy, FileText, Loader2, MessageSquare, MoreHorizontal, Pause, Play, Settings2, SquarePen, Trash2, Users, X, Zap } from 'lucide-react'
import { toast } from '@/components/kit/toast'
import { SHAPE_COLORS, SHAPE_IDS, baarasseurAgentId, DOCUMENTS_DIR, DOCUMENTS_LIMIT, nextRunAt } from '@x/shared/dist/baarasseur.js'
import { AgentAvatarImage } from '@/components/agent-avatar'
import { AgentShape, shapeFor } from '@/components/djazzi-agent-shape'
import { SHAPE_FILL } from '@/lib/djazzi-d-mark'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/kit/dialog'
import { Reveal } from '@/components/kit/reveal'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ModelSelector, modelOverrideToRef, refToModelOverride } from '@/components/model-selector'
import { useModels } from '@/hooks/use-models'
import { appLang } from '@/lib/prompt-library'
import { cn } from '@/lib/utils'
import {
  HOURS, TEMPLATES, TOOLS, WEEKDAYS, describeSystem, duplicateOf, templateOf, idFor, idForNew, parseDescribed, templateToBaarasseur, tint,
  markBaarasseurSeen, runBotNow, scheduleLabel, tokensWords, useApprovals, useBaarasseurs, useBaarasseurUnread, useBotUsage,
  type Baarasseur, type BaarasseurApproval, type BaarasseurSchedule,
} from '@/lib/baarasseurs'

// The Djazzi Bots page (the Baarasseurs page of 06/10/2026, made very simple
// on 22/12/2026 at the founder's request, after ChatGPT's dots and Grok Bot):
// a bot is a contact. None open: one sentence to create one, then the bots as
// a messenger lists them. One open: its conversation, everything else behind
// its name. What waits for approval is answered one at a time, never listed.
// A baarasseur's conversations are chats whose agent is `baarasseur-<id>`.
// Strings are English and whole, for the French layer (fr.ts).

export interface BaarasseurRun { id: string; title?: string; modifiedAt: string; agentId: string }

// DJAZZI(07/11/2026): as on the phone (lib/baarasseurs.tsx BaarasseurAvatar):
// an agent made with a shape is that shape, no disc; one from before the
// shapes, with no avatar either, gets one from its name; the old blue B with
// feet ('original') is the B now. The other drawn avatars stay as they were.
export function Avatar({ b, size = 'md', working }: { b: Pick<Baarasseur, 'name' | 'color' | 'avatar' | 'shape'>; size?: 'sm' | 'md' | 'lg'; working?: boolean }) {
  const px = size === 'sm' ? 28 : size === 'md' ? 44 : 80
  const dot = working && <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-background bg-success" />
  if (b.shape || !b.avatar || b.avatar === 'original') {
    return (
      <span aria-hidden className="relative flex shrink-0 items-center justify-center" style={{ width: px, height: px }} data-no-translate>
        <AgentShape shape={b.shape ?? (b.avatar ? 'b' : shapeFor(b.name, SHAPE_IDS))} color={b.color} size={px} />
        {dot}
      </span>
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full font-bold',
        size === 'sm' && 'size-7 text-sm', size === 'md' && 'size-11 text-lg', size === 'lg' && 'size-20 text-4xl',
        tint(b.color),
      )}
      data-no-translate
    >
      <AgentAvatarImage avatar={b.avatar} />
      {dot}
    </span>
  )
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground" data-no-translate>
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** A conversation's time in the contacts: the hour today, otherwise the day. */
function when(iso: string) {
  const d = new Date(iso)
  const locale = appLang() === 'fr' ? 'fr-FR' : 'en-GB'
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })
}

function blank(taken: string[]): Baarasseur {
  return { id: idFor('baarasseur', taken), name: '', role: '', mission: '', color: 'violet', shape: 'cloud', tools: [], schedule: null, memory: [], documents: [], createdAt: new Date().toISOString() }
}

/** The newest conversation of each baarasseur, by agent id. */
function latestByAgent(runs: BaarasseurRun[]) {
  const by = new Map<string, BaarasseurRun>()
  for (const r of runs) {
    const prev = by.get(r.agentId)
    if (!prev || r.modifiedAt > prev.modifiedAt) by.set(r.agentId, r)
  }
  return by
}

const fileName = (path: string) => path.split('/').pop() ?? path

export function BaarasseursView({ runs, workingAgents, openAgent, onOpen, onClose, chatHost, hasChat, onOpenGroups }: {
  runs: BaarasseurRun[]
  /** The agents with a turn running now: a green dot on their avatar. */
  workingAgents: Set<string>
  /** The baarasseur whose conversation is open (agent id), if any. */
  openAgent: string | null
  /** Opens its conversation: the run to resume, or null for a fresh one. */
  onOpen: (agentId: string, runId: string | null) => void
  onClose: () => void
  /** Where the app mounts the open conversation. */
  chatHost: (element: HTMLDivElement | null) => void
  hasChat: boolean
  /** The groups (Spaces), to add a bot to one. */
  onOpenGroups?: () => void
}) {
  const { team, upsert, remove } = useBaarasseurs()
  const unread = useBaarasseurUnread(runs)
  const { pending, decide } = useApprovals()
  const [editing, setEditing] = useState<{ draft: Baarasseur; isNew: boolean } | null>(null)
  /** The approvals being answered: every bot's, or one's. */
  const [reviewing, setReviewing] = useState<'all' | string | null>(null)
  const [busyBots, setBusyBots] = useState<string[]>([])
  const acting = useRef(new Set<string>())
  const latest = useMemo(() => latestByAgent(runs), [runs])
  const taken = team.map((b) => b.id)
  const open = team.find((b) => baarasseurAgentId(b.id) === openAgent) ?? null
  // The newest first: an old request is often out of date.
  const waiting = pending
    .filter((a) => team.some((b) => b.id === a.bot))
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))

  // The open one is read as its conversations move.
  const openLatest = openAgent ? latest.get(openAgent)?.modifiedAt : undefined
  useEffect(() => {
    if (openAgent && !editing) markBaarasseurSeen(openAgent, openLatest)
  }, [openAgent, openLatest, editing])

  const openOne = (b: Baarasseur) => {
    setEditing(null)
    const agentId = baarasseurAgentId(b.id)
    onOpen(agentId, latest.get(agentId)?.id ?? null)
  }
  const maker = useNewBot(taken)
  const create = async (b: Baarasseur) => {
    const id = idForNew(b, taken)
    await upsert({ ...b, id })
    maker.clear()
    setEditing(null)
    onOpen(baarasseurAgentId(id), null)
  }
  // One thing at a time for a bot: a second click while the first is on its
  // way would run it, or copy it, twice.
  const act = async (b: Baarasseur, run: () => Promise<void>) => {
    if (acting.current.has(b.id)) return
    acting.current.add(b.id)
    setBusyBots([...acting.current])
    try {
      await run()
    } catch {
      toast.error('Something went wrong. Try again.')
    } finally {
      acting.current.delete(b.id)
      setBusyBots([...acting.current])
    }
  }
  const actions = (b: Baarasseur): BotActions => ({
    busy: busyBots.includes(b.id),
    onRunNow: () => void act(b, async () => { onOpen(baarasseurAgentId(b.id), await runBotNow(b)) }),
    onTogglePause: () => void act(b, () => upsert({ ...b, paused: !b.paused })),
    onSettings: () => setEditing({ draft: b, isNew: false }),
    onDuplicate: () => void act(b, async () => {
      const copy = duplicateOf(b, taken, appLang())
      await upsert(copy)
      setEditing({ draft: copy, isNew: false })
    }),
    onOpenGroups,
  })
  // Said in a notification: the window that asked may be closed by then.
  const answer = async (a: BaarasseurApproval, approved: boolean) => {
    const result = await decide(a, approved)
    if (result === 'not-saved') toast.error('Could not save. Try again.')
    if (result === 'not-said') toast.error('Your answer did not reach the bot. Tell it in its conversation.')
  }

  if (editing) {
    return (
      <BotSettings
        initial={editing.draft}
        isNew={editing.isNew}
        onCancel={() => setEditing(null)}
        onSave={async (b, forgotten) => {
          if (editing.isNew) { await create(b); return }
          await upsert(b, forgotten)
          setEditing(null)
        }}
        onRemove={editing.isNew ? undefined : async () => {
          await remove(editing.draft.id)
          setEditing(null)
          if (openAgent === baarasseurAgentId(editing.draft.id)) onClose()
        }}
      />
    )
  }

  const review = reviewing && (
    <ApprovalReview team={team} approvals={reviewing === 'all' ? waiting : waiting.filter((a) => a.bot === reviewing)}
      onDecide={(a, approved) => void answer(a, approved)} onClose={() => setReviewing(null)}
      onOpenConversation={(a) => { setReviewing(null); onOpen(baarasseurAgentId(a.bot), a.sessionId) }} />
  )
  const rows = { team, latest, unread, workingAgents, openAgent, waiting, onOpen: openOne, actions }

  if (open) {
    const agentId = baarasseurAgentId(open.id)
    return (
      <div className="flex min-h-0 flex-1">
        <aside aria-label="Djazzi Bots" className="hidden w-[280px] shrink-0 flex-col border-r border-border bg-ground-soft md:flex">
          <button type="button" onClick={onClose}
            className="mx-2 mt-3 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-base font-medium text-muted-foreground hover:bg-accent hover:text-foreground">
            <ChevronLeft className="size-4" /><span>Djazzi Bots</span>
          </button>
          <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-2"><BotList {...rows} /></nav>
        </aside>
        <Conversation key={open.id} b={open} chatHost={chatHost} hasChat={hasChat} runs={runs} working={workingAgents.has(agentId)}
          waiting={waiting.filter((a) => a.bot === open.id).length} onReview={() => setReviewing(open.id)}
          onBack={onClose} onNew={() => onOpen(agentId, null)} onOpenRun={(runId) => onOpen(agentId, runId)} actions={actions(open)} />
        {review}
      </div>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-10">
        <h1 className="font-serif text-4xl font-medium leading-tight tracking-tight">Djazzi Bots</h1>
        <NewBot maker={maker} team={team} onCreate={create} onSettings={(draft) => setEditing({ draft, isNew: true })}>
          {waiting.length > 0 && (
            <button type="button" onClick={() => setReviewing('all')}
              className="flex w-full items-center gap-3 rounded-2xl border border-border px-4 py-3 text-left text-base font-medium hover:bg-accent">
              <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
              <span className="flex-1">{waiting.length === 1 ? 'One thing to approve' : `${waiting.length} things to approve`}</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </button>
          )}
          {team.length > 0 && <BotList {...rows} />}
        </NewBot>
      </div>
      {review}
    </div>
  )
}

interface BotActions {
  /** One of them is on its way. */
  busy: boolean
  onRunNow: () => void
  onTogglePause: () => void
  onSettings: () => void
  onDuplicate: () => void
  onOpenGroups?: () => void
}

/** Everything one does to a bot besides talking to it, in one menu. */
/** `reveal`: in a row, shown on hover, keyboard focus or touch (kit Reveal; its row is data-reveal-host). */
function BotMenu({ b, working, actions, className, reveal = false }: { b: Baarasseur; working: boolean; actions: BotActions; className?: string; reveal?: boolean }) {
  const trigger = (
    <Button variant="ghost" size="icon" className={className} disabled={actions.busy} aria-label="More">
      {actions.busy ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}
    </Button>
  )
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {reveal ? <Reveal asChild shown={actions.busy}>{trigger}</Reveal> : trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem disabled={working} onSelect={actions.onRunNow}><Zap className="size-4" /><span>Run now</span></DropdownMenuItem>
        {(b.schedule || b.paused) && (
          <DropdownMenuItem onSelect={actions.onTogglePause}>
            {b.paused ? <Play className="size-4" /> : <Pause className="size-4" />}<span>{b.paused ? 'Resume' : 'Pause'}</span>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={actions.onSettings}><Settings2 className="size-4" /><span>Settings</span></DropdownMenuItem>
        <DropdownMenuItem onSelect={actions.onDuplicate}><Copy className="size-4" /><span>Duplicate</span></DropdownMenuItem>
        {actions.onOpenGroups && <DropdownMenuItem onSelect={actions.onOpenGroups}><Users className="size-4" /><span>Add to a group</span></DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The bots as a messenger lists its contacts: the latest conversation first. */
function BotList({ team, latest, unread, workingAgents, openAgent, waiting, onOpen, actions }: {
  team: Baarasseur[]
  latest: Map<string, BaarasseurRun>
  unread: Map<string, number>
  workingAgents: Set<string>
  openAgent: string | null
  waiting: BaarasseurApproval[]
  onOpen: (b: Baarasseur) => void
  actions: (b: Baarasseur) => BotActions
}) {
  const moved = (b: Baarasseur) => latest.get(baarasseurAgentId(b.id))?.modifiedAt ?? b.createdAt
  return (
    <ul aria-label="Your bots" className="flex flex-col gap-0.5">
      {[...team].sort((x, y) => moved(y).localeCompare(moved(x))).map((b) => {
        const agentId = baarasseurAgentId(b.id)
        const run = latest.get(agentId)
        const active = agentId === openAgent
        const working = workingAgents.has(agentId)
        const asks = waiting.filter((a) => a.bot === b.id).length
        const doable = actions(b)
        return (
          <li key={b.id} data-reveal-host="" className={cn('group/bot relative rounded-xl', active ? 'bg-selected' : 'hover:bg-accent')}>
            <button type="button" aria-current={active ? 'page' : undefined} onClick={() => onOpen(b)}
              className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left">
              <span className={cn(b.paused && 'opacity-55')}><Avatar b={b} working={working} /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-base font-semibold" data-no-translate>{b.name}</b>
                {working ? <span className="block truncate text-sm text-muted-foreground">Working</span>
                  : asks > 0 ? <span className="block truncate text-sm font-medium text-foreground">{asks === 1 ? 'One thing to approve' : `${asks} things to approve`}</span>
                    : b.paused ? <span className="block truncate text-sm text-muted-foreground">Paused</span>
                      : <span className="block truncate text-sm text-muted-foreground" data-no-translate>{run?.title || b.role}</span>}
              </span>
              <span className={cn('flex shrink-0 flex-col items-end gap-1 transition-opacity group-focus-within/bot:opacity-0 group-hover/bot:opacity-0', doable.busy && 'opacity-0')}>
                {run && <span className="text-xs tabular-nums text-muted-foreground" data-no-translate>{when(run.modifiedAt)}</span>}
                {!active && <UnreadBadge count={unread.get(agentId) ?? 0} />}
              </span>
            </button>
            <BotMenu b={b} working={working} actions={doable} reveal
              className="absolute right-2 top-1/2 size-8 -translate-y-1/2" />
          </li>
        )
      })}
    </ul>
  )
}

/**
 * The bot being made: the sentence, then the bot prepared from it or picked
 * ready-made. Kept by the page, so coming back from its settings finds it.
 */
function useNewBot(taken: string[]) {
  const [sentence, setSentence] = useState('')
  const [draft, setDraft] = useState<Baarasseur | null>(null)
  const [busy, setBusy] = useState<'describe' | 'create' | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The latest thing asked for: a slower preparation must not replace it.
  const asked = useRef(0)
  const saving = useRef(false)

  const describe = async () => {
    if (!sentence.trim() || busy) return
    const mine = ++asked.current
    setBusy('describe'); setError(null)
    try {
      const res = await window.ipc.invoke('llm:generate', { prompt: sentence.trim(), system: describeSystem(appLang()) })
      if (asked.current !== mine) return
      const filled = res.text ? parseDescribed(res.text) : null
      if (!filled?.name?.trim() || !filled.mission?.trim()) throw new Error(res.error ?? 'empty')
      setDraft({ ...blank(taken), shape: shapeFor(filled.name, SHAPE_IDS), ...filled })
      setBusy(null)
    } catch {
      if (asked.current !== mine) return
      setError('Djazzi could not prepare it. Try again, or set it up yourself.')
      setBusy(null)
    }
  }
  /** Shows this one (or none), whatever was being prepared. */
  const show = (b: Baarasseur | null) => { asked.current++; setBusy(null); setError(null); setDraft(b) }
  const create = async (save: (b: Baarasseur) => Promise<void>) => {
    if (!draft?.name.trim() || saving.current) return
    saving.current = true
    setBusy('create'); setError(null)
    try {
      await save({ ...draft, name: draft.name.trim() })
    } catch {
      setError('Could not save. Try again.')
    } finally {
      saving.current = false
      setBusy(null)
    }
  }
  const clear = () => { show(null); setSentence('') }
  return { sentence, setSentence, draft, setDraft, busy, error, describe, show, create, clear }
}

/**
 * Creating one: a sentence, then a card that says what was understood. A
 * ready-made bot opens the same card. The children (the bots there are) step
 * aside meanwhile: one thing at a time.
 */
function NewBot({ maker, team, onCreate, onSettings, children }: {
  maker: ReturnType<typeof useNewBot>
  team: Baarasseur[]
  onCreate: (b: Baarasseur) => Promise<void>
  onSettings: (draft: Baarasseur) => void
  children: ReactNode
}) {
  const lang = appLang()
  const { sentence, setSentence, draft, setDraft, busy, error, describe, show, create } = maker
  const [browsing, setBrowsing] = useState(false)
  const ready = TEMPLATES.filter((t) => !team.some((b) => templateOf(b)?.id === t.id))
  const alert = error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>

  if (draft) {
    return (
      <section aria-label="Create a bot" className="flex flex-col gap-5 rounded-2xl border border-border p-6">
        <div className="flex items-center gap-4">
          <Avatar b={draft} size="lg" />
          <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm text-muted-foreground"><span>Name</span>
            <Input autoFocus value={draft.name} maxLength={40} onFocus={(e) => e.target.select()} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void create(onCreate) }} className="h-10 text-lg font-semibold text-foreground" data-no-translate /></label>
        </div>
        <p className="whitespace-pre-wrap text-base leading-relaxed" data-no-translate>{draft.mission}</p>
        <div className="flex flex-col gap-1 text-base text-muted-foreground">
          <p>{draft.schedule ? scheduleLabel(draft.schedule) : 'Only when I write'}</p>
          <p>Sending, posting or paying always waits for your approval.</p>
        </div>
        {alert}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="lg" onClick={() => void create(onCreate)} disabled={!draft.name.trim() || busy === 'create'}>
            {busy === 'create' && <Loader2 className="size-4 animate-spin" />}<span>Create</span>
          </Button>
          <Button size="lg" variant="ghost" disabled={busy === 'create'} onClick={() => show(null)}>Cancel</Button>
          <Button size="lg" variant="ghost" className="ml-auto" disabled={busy === 'create'} onClick={() => onSettings(draft)}>More settings</Button>
        </div>
      </section>
    )
  }

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void describe() }}
        className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 pl-4 focus-within:border-ring">
        <Textarea rows={1} value={sentence} disabled={busy === 'describe'} onChange={(e) => setSentence(e.target.value)}
          aria-label="What should your new bot do?" placeholder="What should your new bot do?"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void describe() } }}
          className="field-sizing-content max-h-40 min-h-0 flex-1 resize-none border-0 bg-transparent px-0 py-1.5 text-base shadow-none focus-visible:ring-0 dark:bg-transparent" />
        <button type="submit" aria-label="Create a bot" disabled={!sentence.trim() || busy === 'describe'}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40">
          {busy === 'describe' ? <Loader2 className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}
        </button>
      </form>
      {alert && (
        <div className="flex flex-wrap items-center gap-2">{alert}
          <Button variant="ghost" size="sm" onClick={() => onSettings({ ...blank(team.map((b) => b.id)), mission: sentence.trim() })}>Set it up myself</Button>
        </div>
      )}
      {children}
      {ready.length > 0 && (
        <section aria-label="Ready-made bots" className="flex flex-col gap-1">
          {team.length > 0 ? (
            <button type="button" aria-expanded={browsing} onClick={() => setBrowsing(!browsing)}
              className="flex items-center gap-2 self-start rounded-md px-2.5 py-1 text-base font-medium text-muted-foreground hover:text-foreground">
              <ChevronDown className={cn('size-4 transition-transform', !browsing && '-rotate-90')} /><span>Ready-made bots</span>
            </button>
          ) : <h2 className="px-2.5 py-1 text-base font-medium text-muted-foreground">Or take a ready-made bot</h2>}
          {(browsing || team.length === 0) && (
            <ul className="flex flex-col gap-0.5">
              {ready.map((t) => {
                const b = templateToBaarasseur(t, team.map((x) => x.id))
                return (
                  <li key={t.id}>
                    <button type="button" onClick={() => show(b)} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left hover:bg-accent" data-no-translate>
                      <Avatar b={b} />
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-base font-semibold">{t.role[lang]}</b>
                        <span className="block truncate text-sm text-muted-foreground">{t.summary[lang]}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </>
  )
}

/** What waits for an answer, one at a time: what it is, then yes, no or later. */
function ApprovalReview({ team, approvals, onDecide, onClose, onOpenConversation }: {
  team: Baarasseur[]
  approvals: BaarasseurApproval[]
  onDecide: (a: BaarasseurApproval, approved: boolean) => void
  onClose: () => void
  onOpenConversation: (a: BaarasseurApproval) => void
}) {
  // Answered or put off since it opened: none comes back under the pointer.
  const [done, setDone] = useState<string[]>([])
  const left = approvals.filter((a) => !done.includes(a.id))
  const a = left[0]
  const b = a && team.find((x) => x.id === a.bot)
  const over = !a || !b
  useEffect(() => { if (over) onClose() }, [over, onClose])
  if (over) return null
  const next = () => setDone((ids) => [...ids, a.id])
  const answer = (approved: boolean) => { next(); onDecide(a, approved) }
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent size="xl">
        <DialogDescription className="text-sm">{left.length > 1 ? `${left.length} things to approve` : 'One thing to approve'}</DialogDescription>
        <div className="flex items-start gap-3">
          <Avatar b={b} />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground" data-no-translate>{`${b.name} · ${when(a.createdAt)}`}</p>
            <DialogTitle className="mt-1 leading-snug" data-no-translate>{a.summary}</DialogTitle>
          </div>
        </div>
        {a.detail && <div key={a.id} className="max-h-[45vh] overflow-auto whitespace-pre-wrap rounded-xl bg-muted px-4 py-3 text-base leading-relaxed" data-no-translate>{a.detail}</div>}
        <div className="flex flex-wrap items-center gap-2">
          <Button size="lg" onClick={() => answer(true)}>Approve</Button>
          <Button size="lg" variant="outline" onClick={() => answer(false)}>Refuse</Button>
          <Button size="lg" variant="ghost" onClick={next}>Later</Button>
          <Button size="icon" variant="ghost" className="ml-auto" aria-label="Conversation" title="Conversation" onClick={() => onOpenConversation(a)}><MessageSquare className="size-4" /></Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** The open conversation. Its name opens its details, as in a messenger. */
function Conversation({ b, chatHost, hasChat, runs, working, waiting, onReview, onBack, onNew, onOpenRun, actions }: {
  b: Baarasseur
  chatHost: (element: HTMLDivElement | null) => void
  hasChat: boolean
  runs: BaarasseurRun[]
  working: boolean
  /** How many of its requests wait for an answer. */
  waiting: number
  onReview: () => void
  onBack: () => void
  onNew: () => void
  onOpenRun: (runId: string) => void
  actions: BotActions
}) {
  const [details, setDetails] = useState(false)
  return (
    <div className="relative flex min-h-0 min-w-0 flex-1">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-1 border-b border-border px-3 py-2">
          <Button size="icon" variant="ghost" className="md:hidden" onClick={onBack} aria-label="Back"><ChevronLeft className="size-4" /></Button>
          <button type="button" aria-expanded={details} title="Its details" onClick={() => setDetails(!details)}
            className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-1 text-left hover:bg-accent">
            <Avatar b={b} size="sm" working={working} />
            <span className="min-w-0">
              <h2 className="truncate text-base font-semibold" data-no-translate>{b.name}</h2>
              <span className="block truncate text-sm text-muted-foreground">
                {working ? 'Working' : b.paused ? 'Paused' : b.schedule ? scheduleLabel(b.schedule) : 'Only when I write'}
              </span>
            </span>
          </button>
          <span className="flex-1" />
          <Button size="icon" variant="ghost" onClick={onNew} aria-label="New conversation" title="New conversation"><SquarePen className="size-4" /></Button>
          <BotMenu b={b} working={working} actions={actions} />
        </header>
        {waiting > 0 && (
          <button type="button" onClick={onReview} className="flex shrink-0 items-center gap-3 border-b border-border px-5 py-2.5 text-left text-base font-medium hover:bg-accent">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
            <span className="flex-1">{waiting === 1 ? 'One thing to approve' : `${waiting} things to approve`}</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </button>
        )}
        <div ref={chatHost} className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!hasChat && <div className="m-auto"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>}
        </div>
      </div>
      {details && <Details b={b} runs={runs} onClose={() => setDetails(false)} onOpenRun={onOpenRun} onSettings={actions.onSettings} />}
    </div>
  )
}

function Details({ b, runs, onClose, onOpenRun, onSettings }: {
  b: Baarasseur
  runs: BaarasseurRun[]
  onClose: () => void
  onOpenRun: (runId: string) => void
  onSettings: () => void
}) {
  const { namesByKey } = useModels()
  const used = useBotUsage()[b.id]
  const next = b.schedule && !b.paused ? nextRunAt(b.schedule, new Date()) : null
  const agentId = baarasseurAgentId(b.id)
  const past = runs.filter((r) => r.agentId === agentId).sort((x, y) => y.modifiedAt.localeCompare(x.modifiedAt)).slice(0, 8)
  const title = 'mb-1.5 text-sm font-semibold text-muted-foreground'
  return (
    <aside aria-label="Its details" className="absolute inset-y-0 right-0 z-10 flex w-[300px] flex-col gap-6 overflow-y-auto border-l border-border bg-background px-6 py-5 shadow-lg xl:static xl:shrink-0 xl:shadow-none">
      <div className="flex items-start gap-3">
        <Avatar b={b} size="lg" />
        <span className="flex-1" />
        <Button size="icon" variant="ghost" className="-mr-2 -mt-1" onClick={onClose} aria-label="Close"><X className="size-4" /></Button>
      </div>
      <section>
        <h3 className={title}>Mission</h3>
        <p className="whitespace-pre-wrap text-base leading-relaxed" data-no-translate>{b.mission}</p>
      </section>
      <section>
        <h3 className={title}>Works on its own</h3>
        <p className="text-base">{b.schedule ? scheduleLabel(b.schedule) : 'Only when I write'}</p>
        {b.paused && <p className="text-base text-muted-foreground">Paused: it does not run on its own until you resume it.</p>}
        {next && (
          <p className="text-base text-muted-foreground">
            {`Next run: ${next.toLocaleDateString(appLang() === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
          </p>
        )}
      </section>
      {b.memory.length > 0 && (
        <section>
          <h3 className={title}>What it remembers</h3>
          <ul className="list-disc space-y-1 pl-5 text-base leading-relaxed">{b.memory.map((m) => <li key={m} data-no-translate>{m}</li>)}</ul>
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h3 className={title}>Its journal</h3>
          <ul className="flex flex-col">
            {past.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onOpenRun(r.id)} className="flex w-full items-baseline gap-2 py-1 text-left text-sm hover:underline">
                  <span className="min-w-0 flex-1 truncate" data-no-translate>{r.title || '…'}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground" data-no-translate>{when(r.modifiedAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Button variant="outline" onClick={onSettings}><Settings2 className="size-4" /><span>Settings</span></Button>
      <div className="text-sm text-muted-foreground">
        {b.model && <p data-no-translate>{namesByKey[`${b.provider ?? ''}/${b.model}`] ?? b.model}</p>}
        {used && <p>{`This month: ${tokensWords(used.inputTokens + used.outputTokens)} tokens`}</p>}
      </div>
    </aside>
  )
}

/** The hours one picks in one go; anything else is set by hand. */
const PRESETS: Array<BaarasseurSchedule | null> = [
  null,
  { every: 'day', hour: 8 },
  { every: 'day', hour: 18 },
  { every: 'weekday', hour: 8 },
  { every: 'week', day: 1, hour: 8 },
  { every: 'week', day: 5, hour: 17 },
  { every: 'month', day: 1, hour: 8 },
  { every: 'month', day: 5, hour: 8 },
]
const presetKey = (s: BaarasseurSchedule | null | undefined) => (s ? `${s.every}-${s.day ?? ''}-${s.hour}` : 'never')
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** A bot's settings: what matters first, the rest folded. */
function BotSettings({ initial, isNew, onCancel, onSave, onRemove }: {
  initial: Baarasseur
  isNew: boolean
  onCancel: () => void
  onSave: (b: Baarasseur, forgotten: string[]) => Promise<void>
  onRemove?: () => Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [b, setB] = useState<Baarasseur>({ ...initial, documents: initial.documents ?? [] })
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState<'save' | 'upload' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [custom, setCustom] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const set = (patch: Partial<Baarasseur>) => setB((cur) => ({ ...cur, ...patch }))
  const named = b.name.trim().length > 0
  const documents = b.documents ?? []
  const kept = initial.documents ?? []

  // Its documents go to its own folder in the workspace at once; the list is
  // what the save keeps. A file dropped then let go is removed on leaving.
  const addFiles = async (files: File[]) => {
    if (files.length === 0) return
    setBusy('upload'); setError(null)
    const added: string[] = []
    try {
      for (const file of files) {
        if (documents.length + added.length >= DOCUMENTS_LIMIT) { setError(`${DOCUMENTS_LIMIT} documents at most.`); break }
        if (file.size > MAX_DOCUMENT_BYTES) { setError(`${file.name} is too large (15 MB at most).`); continue }
        const safe = file.name.normalize('NFC').replace(/[\\/:*?"<>|]/g, '-').slice(0, 120)
        const path = `${DOCUMENTS_DIR}/${b.id}/${safe}`
        await window.ipc.invoke('workspace:writeFile', { path, data: await readBase64(file), opts: { encoding: 'base64', mkdirp: true } })
        if (!documents.includes(path) && !added.includes(path)) added.push(path)
      }
    } catch {
      setError('A document could not be added. Try again.')
    } finally {
      if (added.length) setB((cur) => ({ ...cur, documents: [...(cur.documents ?? []), ...added] }))
      setBusy(null)
    }
  }
  const dropFiles = (paths: string[]) => {
    for (const path of paths) void window.ipc.invoke('workspace:remove', { path }).catch(() => {})
  }

  const cancel = () => {
    dropFiles(documents.filter((d) => !kept.includes(d)))
    onCancel()
  }

  const save = async () => {
    if (!named) { setError('Give it a name first.'); return }
    setBusy('save'); setError(null)
    try {
      await onSave({ ...b, name: b.name.trim(), role: b.role.trim(), mission: b.mission.trim() }, initial.memory.filter((m) => !b.memory.includes(m)))
      dropFiles(kept.filter((d) => !documents.includes(d)))
    } catch {
      setError('Could not save. Try again.')
      setBusy(null)
    }
  }

  const schedule = b.schedule ?? null
  // Its own hours stay in the list when they are none of the usual ones.
  const options = PRESETS.some((p) => presetKey(p) === presetKey(schedule)) ? PRESETS : [...PRESETS, schedule]
  const pickPreset = (key: string) => {
    if (key === 'custom') { setCustom(true); if (!schedule) set({ schedule: { every: 'week', day: 1, hour: 8 } }); return }
    setCustom(false)
    set({ schedule: options.find((p) => presetKey(p) === key) ?? null })
  }
  const setEvery = (every: BaarasseurSchedule['every']) => set({
    schedule: { every, hour: schedule?.hour ?? 8, ...(every === 'week' || every === 'month' ? { day: 1 } : {}) },
  })
  const select = 'h-10 min-w-0 rounded-md border border-input bg-background px-3 text-base'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-3">
        <button type="button" aria-label="Back" onClick={cancel} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground">
          <ChevronLeft className="size-4" />
        </button>
        <h1 className="flex-1 text-lg font-semibold">
          {isNew ? <span>Create a bot</span> : <><span>Edit</span> <span data-no-translate>{initial.name}</span></>}
        </h1>
        {onRemove && (confirming ? (
          <span className="flex items-center gap-2 rounded-lg bg-destructive/10 px-2.5 py-1 text-sm">
            <span>Remove this bot?</span>
            <Button size="sm" variant="destructive" onClick={() => void onRemove()}>Remove</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>Cancel</Button>
          </span>
        ) : (
          <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => setConfirming(true)}><Trash2 className="size-4" /></Button>
        ))}
        <Button size="lg" onClick={() => void save()} disabled={busy === 'save' || busy === 'upload'}>
          {busy === 'save' && <Loader2 className="size-4 animate-spin" />}
          {!isNew ? <span>Save</span> : named ? <span>{`Create ${b.name.trim()}`}</span> : <span>Create</span>}
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-7 px-6 py-8">
          {error && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <div className="flex items-center gap-5">
            <Avatar b={{ name: b.name || '?', color: b.color, avatar: b.avatar, shape: b.shape }} size="lg" />
            <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-base font-medium"><span>Name</span>
              <Input value={b.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} className="h-10" data-no-translate /></label>
          </div>
          <label className="flex flex-col gap-1.5 text-base font-medium"><span>Mission</span>
            <Textarea rows={5} value={b.mission} maxLength={4000} onChange={(e) => set({ mission: e.target.value })} className="text-base leading-relaxed" data-no-translate />
            <span className="text-sm font-normal text-muted-foreground">Write as you would to a new hire: what to do, how, and what never to do.</span>
          </label>
          <div className="flex flex-col gap-1.5 text-base font-medium"><span>Works on its own</span>
            <select aria-label="Works on its own" className={select}
              value={custom ? 'custom' : presetKey(schedule)} onChange={(e) => pickPreset(e.target.value)}>
              {options.map((p) => <option key={presetKey(p)} value={presetKey(p)}>{p ? scheduleLabel(p) : 'Only when I write'}</option>)}
              <option value="custom">Other hours…</option>
            </select>
          </div>
          {custom && schedule && (
            <div className="-mt-4 flex flex-wrap gap-2">
              <select aria-label="How often" className={select} value={schedule.every} onChange={(e) => setEvery(e.target.value as BaarasseurSchedule['every'])}>
                <option value="day">Every day</option>
                <option value="weekday">Weekdays</option>
                <option value="week">Every week</option>
                <option value="month">Monthly</option>
              </select>
              {schedule.every === 'week' && (
                <select aria-label="Day" className={select} value={schedule.day ?? 1} onChange={(e) => set({ schedule: { ...schedule, day: Number(e.target.value) } })}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}
                </select>
              )}
              {schedule.every === 'month' && (
                <select aria-label="Day of the month" className={select} data-no-translate value={schedule.day ?? 1} onChange={(e) => set({ schedule: { ...schedule, day: Number(e.target.value) } })}>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              )}
              <select aria-label="Hour" className={select} data-no-translate value={schedule.hour} onChange={(e) => set({ schedule: { ...schedule, hour: Number(e.target.value) } })}>
                {HOURS.map((h) => <option key={h} value={h}>{`${String(h).padStart(2, '0')}:00`}</option>)}
              </select>
            </div>
          )}
          <button type="button" aria-expanded={more} onClick={() => setMore(!more)}
            className="flex items-center gap-2 self-start rounded-md py-1 text-base font-medium text-muted-foreground hover:text-foreground">
            <ChevronDown className={cn('size-4 transition-transform', !more && '-rotate-90')} /><span>More settings</span>
          </button>
          {more && (
            <div className="flex flex-col gap-7">
              <label className="flex flex-col gap-1.5 text-base font-medium"><span>Role</span>
                <Input value={b.role} maxLength={60} onChange={(e) => set({ role: e.target.value })} className="h-10" data-no-translate /></label>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-base font-medium">Tools</legend>
                <div className="flex flex-wrap gap-2">
                  {TOOLS.map((t) => {
                    const on = b.tools.includes(t)
                    return (
                      <label key={t}
                        className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-base',
                          on ? 'border-primary bg-selected font-medium text-primary' : 'border-border hover:bg-muted')}>
                        <input type="checkbox" checked={on} className="size-4 accent-primary"
                          onChange={() => set({ tools: on ? b.tools.filter((x) => x !== t) : [...b.tools, t] })} />
                        <span>{t}</span>
                      </label>
                    )
                  })}
                </div>
                <span className="text-sm text-muted-foreground">Sending, posting or paying always waits for your approval.</span>
              </fieldset>
              <div className="flex flex-col gap-1.5">
                <span className="text-base font-medium">Its documents</span>
                <div role="button" tabIndex={0} aria-label="Add documents"
                  onClick={() => fileInput.current?.click()}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.current?.click() } }}
                  onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => { e.preventDefault(); setDragging(false); void addFiles(Array.from(e.dataTransfer.files)) }}
                  className={cn('flex min-h-12 cursor-pointer flex-wrap items-center gap-2 rounded-lg border border-dashed px-4 py-2.5 text-base',
                    dragging ? 'border-primary bg-selected' : 'border-border hover:bg-muted/40')}>
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  {documents.map((d) => (
                    <span key={d} className="flex items-center gap-1 rounded-md bg-muted py-0.5 pl-2 pr-1 text-sm" onClick={(e) => e.stopPropagation()}>
                      <span className="max-w-[220px] truncate" data-no-translate>{fileName(d)}</span>
                      <button type="button" aria-label="Remove" className="rounded-xs p-0.5 text-muted-foreground hover:text-foreground"
                        onClick={() => set({ documents: documents.filter((x) => x !== d) })}>
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  {busy === 'upload'
                    ? <Loader2 className="size-4 animate-spin text-muted-foreground" />
                    : <span className="text-muted-foreground">{documents.length ? 'Drop other files here' : 'Drop its files here: price list, catalogue, procedures…'}</span>}
                </div>
                <input ref={fileInput} type="file" multiple hidden
                  onChange={(e) => { void addFiles(Array.from(e.target.files ?? [])); e.target.value = '' }} />
              </div>

              {!isNew && b.memory.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h2 className="text-base font-medium">What it remembers</h2>
                  <ul className="flex flex-col gap-1.5">
                    {b.memory.map((m, i) => (
                      <li key={`${i}-${m}`} className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <span className="flex-1" data-no-translate>{m}</span>
                        <button type="button" aria-label="Forget" className="text-muted-foreground hover:text-foreground"
                          onClick={() => set({ memory: b.memory.filter((_, j) => j !== i) })}>
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="flex flex-col gap-1.5 text-base font-medium"><span>Model</span>
                <ModelSelector variant="field" inheritDefault={{ label: 'Automatic' }}
                  value={modelOverrideToRef(b.model, b.provider)}
                  onChange={(sel) => { const o = refToModelOverride(sel); set({ model: o.model, provider: o.provider }) }} />
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-base font-medium">Its shape</legend>
                <div role="radiogroup" aria-label="Choose a shape" className="flex flex-wrap gap-2">
                  {SHAPE_IDS.map((id) => (
                    <button key={id} type="button" role="radio" aria-checked={b.shape === id} aria-label={id}
                      onClick={() => set({ shape: id, avatar: undefined })}
                      className={cn('flex size-16 items-center justify-center rounded-2xl border-2', b.shape === id ? 'border-foreground bg-muted' : 'border-transparent bg-muted/60 hover:bg-accent')}>
                      <AgentShape shape={id} color={b.color} size={40} />
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-base font-medium">Its colour</legend>
                <div role="radiogroup" aria-label="Choose a colour" className="flex flex-wrap gap-2.5">
                  {SHAPE_COLORS.map((c) => (
                    <button key={c} type="button" role="radio" aria-checked={b.color === c} aria-label={c}
                      onClick={() => set({ color: c, shape: b.shape ?? (b.avatar ? 'b' : shapeFor(b.name || '?', SHAPE_IDS)), avatar: undefined })}
                      className={cn('flex size-10 items-center justify-center rounded-full border-2', b.color === c ? 'border-foreground' : 'border-transparent')}>
                      <span className={cn('size-7 rounded-full', c === 'white' && 'border border-border')} style={{ background: c === 'white' ? 'var(--foreground)' : SHAPE_FILL[c] }} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
