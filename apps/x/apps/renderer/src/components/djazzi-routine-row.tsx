import type { ReactNode } from 'react'
import type { BackgroundTaskSummary } from '@x/shared/dist/background-task.js'
import { Badge } from '@/components/kit/badge'
import { ListRow, ListRowActions, ListRowTarget } from '@/components/kit/list'
import { Spinner } from '@/components/kit/page'
import { Switch } from '@/components/kit/switch'
import { runFailure } from '@/lib/run-failure'
import { scheduleWords } from '@/lib/schedule-words'

// DJAZZI(24/12/2026): a routine as one line of the Tasks page (validated
// mockup A): its name, when it repeats, how its last run went, and its
// switch. The whole line opens it; the rest is in its menu.

export function DjazziRoutineRow({ task, lastRun, running, updating, onOpen, onToggleActive, menu }: {
  task: BackgroundTaskSummary
  /** « 5m ago », or null when it never ran. */
  lastRun: string | null
  running: boolean
  updating: boolean
  onOpen: () => void
  onToggleActive: (active: boolean) => void
  menu: ReactNode
}) {
  // A paused routine is not failing: its last error waits in its page (23/11/2026).
  const failed = !running && task.active && !!task.lastRunError
  return (
    <ListRow>
      <div className="min-w-0 flex-1">
        <ListRowTarget onClick={onOpen} className="block max-w-full truncate font-medium"><span data-no-translate>{task.name}</span></ListRowTarget>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span>{scheduleWords(task.triggers).join(' · ')}</span>
          <span>{lastRun ? `Last run ${lastRun}` : 'Never run'}</span>
        </div>
      </div>
      {running ? <Badge variant="info"><Spinner size="sm" /> Running</Badge>
        : failed ? <Badge variant="warning" title={runFailure(task.lastRunError!)}>Last run failed</Badge>
        : !task.active ? <Badge>Paused</Badge> : null}
      <ListRowActions>
        <Switch checked={task.active} disabled={updating || running} onCheckedChange={onToggleActive} aria-label={task.active ? 'Pause' : 'Resume'} />
        {menu}
      </ListRowActions>
    </ListRow>
  )
}
