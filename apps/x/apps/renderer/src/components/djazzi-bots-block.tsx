import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { baarasseurAgentId } from '@x/shared/dist/baarasseur.js'
import { Avatar } from '@/components/baarasseurs-view'
import { DjazziBotsIcon } from '@/components/djazzi-bots-icon'
import { Count } from '@/components/kit/badge'
import { IconButton } from '@/components/kit/button'
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/kit/sidebar'
import { useApprovals, useBaarasseurs } from '@/lib/baarasseurs'

// DJAZZI(24/12/2026): the bots have a block of their own in the sidebar,
// framed, apart from the pages (validated mockup A): a bot is someone, not a
// page. Each shows its face, its role and what it waits for; what waits for
// an answer comes first, then what moved. Strings are English and whole, for
// the French layer (fr.ts).

/** Past this many, « View all » opens the page. */
export const BOTS_SHOWN = 4

export function DjazziBotsBlock({ label, active, locked = false, unread, lastSeen, onOpenAll, onOpenBot, onNewBot }: {
  /** The admin console's own name for the page, if any. */
  label?: string | null
  active: boolean
  /** The free plan: the title alone, with its padlock; the page explains. */
  locked?: boolean
  /** What moved since each was last opened, by agent id. */
  unread?: Map<string, number>
  /** Each one's latest conversation (ISO), by agent id. */
  lastSeen?: Map<string, string>
  onOpenAll: () => void
  onOpenBot: (agentId: string) => void
  onNewBot: () => void
}) {
  const { team } = useBaarasseurs()
  const { pending } = useApprovals()
  const rows = useMemo(() => team
    .map((b) => {
      const agentId = baarasseurAgentId(b.id)
      return {
        b, agentId,
        waiting: pending.filter((a) => a.bot === b.id).length,
        moved: unread?.get(agentId) ?? 0,
        at: lastSeen?.get(agentId) ?? b.createdAt,
      }
    })
    .sort((x, y) => Number(y.waiting > 0) - Number(x.waiting > 0) || y.at.localeCompare(x.at)),
  [team, pending, unread, lastSeen])

  return (
    <div role="group" aria-label="Djazzi Bots" className={locked ? 'djazzi-bots djazzi-locked' : 'djazzi-bots'}>
      <SidebarMenu>
        <SidebarMenuItem className="flex items-center">
          <SidebarMenuButton isActive={active} onClick={onOpenAll}>
            <DjazziBotsIcon className="size-4 shrink-0" />
            <span className="flex-1 truncate font-semibold">{label ? <span data-no-translate>{label}</span> : 'Djazzi Bots'}</span>
          </SidebarMenuButton>
          {!locked && <IconButton label="Create a bot" size="sm" onClick={onNewBot}><Plus /></IconButton>}
        </SidebarMenuItem>
        {!locked && rows.slice(0, BOTS_SHOWN).map(({ b, agentId, waiting, moved }) => (
          <SidebarMenuItem key={b.id}>
            <SidebarMenuButton onClick={() => onOpenBot(agentId)} className="h-auto py-1">
              <Avatar b={b} size="sm" />
              <span className="min-w-0 flex-1 leading-tight" data-no-translate>
                <span className="block truncate font-medium">{b.name}</span>
                {b.role && <span className="block truncate text-xs text-muted-foreground">{b.role}</span>}
              </span>
              <BotCount waiting={waiting} moved={moved} />
            </SidebarMenuButton>
          </SidebarMenuItem>
        ))}
        {!locked && rows.length > BOTS_SHOWN && (
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenAll} className="text-muted-foreground"><span>View all</span></SidebarMenuButton>
          </SidebarMenuItem>
        )}
        {!locked && rows.length === 0 && (
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onNewBot} className="text-muted-foreground"><span>Create a bot</span></SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </div>
  )
}

/** What needs an answer is said first, in red; otherwise what is new, quietly. */
function BotCount({ waiting, moved }: { waiting: number; moved: number }) {
  if (waiting > 0) {
    const words = waiting === 1 ? 'One thing to approve' : `${waiting} things to approve`
    return <Count value={waiting} variant="alert" title={words} aria-label={words} />
  }
  if (moved > 0) {
    const words = moved === 1 ? 'One new message' : `${moved} new messages`
    return <Count value={moved} variant="muted" title={words} aria-label={words} />
  }
  return null
}
