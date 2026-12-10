import { useEffect, useState } from 'react'
import { FileText, Globe, Presentation } from 'lucide-react'
import { DjazziMark } from '@/components/djazzi-mark'
import { cn } from '@/lib/utils'
import { IMAGES_DIR, IMAGE_EXT, fill, pickSuggestions, type EventInput, type FileInput, type Suggestion } from '@/lib/home-suggestions'

const starters = [
  { icon: FileText, title: 'Summarize a document', prompt: 'Please summarize this document and highlight its key points.' },
  { icon: Presentation, title: 'Prepare a presentation', prompt: 'Please help me prepare a clear, structured presentation.' },
  { icon: Globe, title: 'Search the web', prompt: 'Please research reliable sources on the following subject: ' },
]

// DJAZZI(08/12/2026): a prompt goes into the composer, which the translation
// layer does not read. This puts it in the person's language (English when the
// app is in English).
const say = (text: string) => (window as { __djazziText?: (s: string) => string }).__djazziText?.(text) ?? text

/** A workspace file as the renderer loads it (main.ts: app://workspace/<rel-path>). */
const workspaceUrl = (path: string) => `app://workspace/${path.split('/').map(encodeURIComponent).join('/')}`

async function listFiles(dir: string, keep: (path: string) => boolean, limit: number): Promise<FileInput[]> {
  const { exists } = await window.ipc.invoke('workspace:exists', { path: dir })
  if (!exists) return []
  const entries = await window.ipc.invoke('workspace:readdir', { path: dir, opts: { recursive: true, includeHidden: false, includeStats: true } })
  return entries
    .filter((e) => e.kind === 'file' && keep(e.path))
    .map((e) => ({ path: e.path, modified: e.stat?.mtimeMs ?? 0 }))
    .sort((a, b) => b.modified - a.modified)
    .slice(0, limit)
}

async function loadEvents(): Promise<EventInput[]> {
  // The synced calendar, read the same way as the Meetings page. The 200 most recently written files are enough to find the next meeting.
  const files = await listFiles('calendar_sync', (p) => p.endsWith('.json'), 200)
  const read = await Promise.allSettled(files.map(async (f) => JSON.parse((await window.ipc.invoke('workspace:readFile', { path: f.path, encoding: 'utf8' })).data) as EventInput))
  return read.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
}

/** What the person has right now. A source that fails is simply left out. */
function useSuggestions(enabled: boolean): Suggestion[] {
  const [list, setList] = useState<Suggestion[]>([])
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const quiet = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty)
    void Promise.all([
      quiet(window.ipc.invoke('gmail:getImportant', { limit: 5 }).then((r) => r.threads), []),
      quiet<string | null>(window.ipc.invoke('gmail:getConnectionStatus', {}).then((r) => r.email), null),
      quiet(loadEvents(), []),
      quiet(listFiles(IMAGES_DIR, (p) => IMAGE_EXT.test(p), 5), []),
      quiet(listFiles('knowledge', (p) => p.endsWith('.md') && !p.startsWith('knowledge/Meetings/'), 5), []),
    ]).then(([threads, self, events, images, notes]) => {
      if (alive) setList(pickSuggestions({ threads, self, events, images, notes, now: Date.now() }))
    })
    return () => { alive = false }
  }, [enabled])
  return list
}

function Thumb({ s }: { s: Suggestion }) {
  if (s.kind === 'email') return <span className="djazzi-suggestion-thumb djazzi-suggestion-initials" aria-hidden>{s.initials}</span>
  if (s.kind === 'meeting') {
    const d = new Date(s.start)
    return <span className="djazzi-suggestion-thumb djazzi-suggestion-date" aria-hidden>
      <small>{d.toLocaleDateString(undefined, { month: 'short' }).replace('.', '')}</small>{d.getDate()}
    </span>
  }
  if (s.kind === 'image') return <img className="djazzi-suggestion-thumb djazzi-suggestion-image" src={workspaceUrl(s.path)} alt="" loading="lazy" />
  return <span className="djazzi-suggestion-thumb djazzi-suggestion-note" aria-hidden><FileText size={18} /></span>
}

export function ChatEmptyState({ onPickPrompt, wide = false, variant = 'default' }: {
  onPickPrompt: (prompt: string) => void; wide?: boolean; variant?: 'default' | 'code'
}) {
  const suggestions = useSuggestions(variant !== 'code')
  return <div className={cn('djazzi-chat-welcome', wide && 'djazzi-chat-welcome-wide')}>
    <DjazziMark size={wide ? 48 : 36} />
    <h1>{variant === 'code' ? 'What should we build together?' : 'How can I help you?'}</h1>
    <p>{variant === 'code' ? 'Describe a task or ask a question about your project.' : 'A question, an idea or a document to explore.'}</p>
    {variant !== 'code' && suggestions.length > 0 && <div className="djazzi-suggestions">{suggestions.map((s) =>
      <button type="button" key={s.key} onClick={() => onPickPrompt(say(fill(s.prompt)))}>
        <Thumb s={s} />
        <span className="djazzi-suggestion-text">
          <span className="djazzi-suggestion-label">{s.label}</span>
          {/* The subject, the meeting or the file name: the person's own words, never translated. */}
          <span className="djazzi-suggestion-title" data-no-translate>{s.title}</span>
        </span>
      </button>)}</div>}
    {variant !== 'code' && <div className="djazzi-chat-starters">{starters.map(({ icon: Icon, title, prompt }) =>
      <button type="button" key={title} onClick={() => onPickPrompt(say(prompt))}><Icon size={16} />{title}</button>)}</div>}
  </div>
}
