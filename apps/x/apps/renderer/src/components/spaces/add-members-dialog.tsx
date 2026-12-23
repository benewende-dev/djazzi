import { invokeSpace } from '@/lib/spaces-invoke'
import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import type { spaces } from '@x/shared'
import { Button, RowButton } from '@/components/kit/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/kit/dialog'
import { AgentBadge, MemberAvatar } from '@/components/spaces/atoms'
import { refreshMembers, useOrgRoster } from '@/hooks/use-space-members'
import { useBaarasseurs } from '@/lib/baarasseurs'
import type { OrgWithSpaces } from '@/hooks/use-spaces'
import { toast } from '@/components/kit/toast'
import { cn } from '@/lib/utils'
import { mayAdd } from '@/lib/spaces-direct'
import { SearchField } from '@/components/kit/search-field'
import { Spinner } from '@/components/kit/page'

// "Add people" (2026-09-29): any member adds existing org members, people or
// agents, to a space they are in. The candidates are the org roster (the
// whole org since 2026-09-29) minus who is already here. They learn of it by
// their sidebar and the stream's join line; no notification in v1.
//
// DJAZZI(07/10/2026): the person's baarasseurs are offered too. One that is
// not on the server yet joins it first as an agent the person owns (core
// spaces/baarasseur-members.ts keeps its key), then the space, like the
// phone's « New group » does.

export function AddMembersDialog({ org, space, members, open, onOpenChange, kind }: {
    kind?: 'people' | 'agents'
    org: OrgWithSpaces
    space: spaces.Space
    /** Who is in the space now — never offered. */
    members: readonly spaces.Member[]
    open: boolean
    onOpenChange: (open: boolean) => void
}) {
    const spaceIds = useMemo(() => org.spaces.map((s) => s.id), [org.spaces])
    const roster = useOrgRoster(org.id, spaceIds)
    const [query, setQuery] = useState('')
    const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set())
    const [adding, setAdding] = useState(false)
    const { team } = useBaarasseurs()

    const inSpace = useMemo(() => new Set(members.map((m) => m.id)), [members])
    const candidates = useMemo(() => {
        const q = query.trim().toLowerCase()
        // A deleted account, or someone else's personal agent, is never offered
        // (2026-10-13, 2026-10-26): Harbor refuses the add. Nor is Ro while it is off (2026-10-30).
        // Nor a space connection's member (harbor spec §8 Space connections, 2026-11-28): it belongs to the one space its app was connected to.
        // Nor a guest in an open space, unless you are an admin (harbor spec §4 Guests, 2026-12-18, Slack's rule): Harbor refuses the whole add.
        const guestsOffered = space.visibility !== 'open' || roster.find((m) => m.id === org.memberId)?.role === 'admin'
        return roster.filter((m) => mayAdd(m, guestsOffered) && (!kind || (m.kind === 'agent') === (kind === 'agents')) && !inSpace.has(m.id) && (!q || m.displayName.toLowerCase().includes(q)))
    }, [roster, inSpace, query, kind, space.visibility, org.memberId])

    useEffect(() => {
        if (!open) return
        setQuery('')
        setPicked(new Set())
        setAdding(false)
    }, [open])

    // A baarasseur already in the org is its roster entry (same name, owned by the person).
    const crew = useMemo(() => {
        const q = query.trim().toLowerCase()
        const mine = roster.filter((m) => m.kind === 'agent' && m.ownerId === org.memberId)
        return (team ?? []).filter((b) =>
            !mine.some((m) => m.displayName === b.name) && (!q || b.name.toLowerCase().includes(q)))
    }, [team, roster, org.memberId, query])

    const toggle = (id: string) => setPicked((prev) => {
        const next = new Set(prev)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
    })

    const add = async () => {
        if (picked.size === 0 || adding) return
        setAdding(true)
        try {
            const memberIds = [...picked].filter((id) => !id.startsWith('b:'))
            const baarasseurs = [...picked].filter((id) => id.startsWith('b:'))
            for (const id of baarasseurs) {
                const { memberId } = await window.ipc.invoke('spaces:enrollBaarasseur', { orgId: org.id, baarasseurId: id.slice(2) })
                memberIds.push(memberId)
            }
            await invokeSpace('spaces:addMembers', { orgId: org.id, spaceId: space.id, memberIds })
            refreshMembers(org.id, space.id, { force: true })
            toast.success(picked.size === 1 ? `Added to #${space.name}` : `Added ${picked.size} to #${space.name}`)
            onOpenChange(false)
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not add them')
        } finally {
            setAdding(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent size="sm" className="gap-0 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
                <DialogHeader className="px-4 pb-2 pt-4">
                    <DialogTitle className="text-base">Add people to #{space.name}</DialogTitle>
                    <DialogDescription className="text-sm">People and agents in {org.name}. They’ll see #{space.name} in their sidebar.</DialogDescription>
                </DialogHeader>
                <div className="px-3 pb-2">
                    <SearchField
                        autoFocus
                        value={query}
                        placeholder="Search by name"
                        onChange={(e) => setQuery(e.target.value)}
                        onClear={() => setQuery('')}
                    />
                </div>
                <div className="max-h-72 overflow-y-auto border-t border-border p-1.5">
                    {crew.map((b) => {
                        const on = picked.has(`b:${b.id}`)
                        return (
                            <button
                                key={b.id}
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                onClick={() => toggle(`b:${b.id}`)}
                                className={cn('flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-base hover:bg-accent/60', on && 'bg-accent')}
                            >
                                <MemberAvatar id={b.id} name={b.name} size="md" agent />
                                <span className="min-w-0 flex-1 truncate">{b.name}<span className="ml-1.5 text-sm text-muted-foreground">{b.role}</span></span>
                                <AgentBadge />
                                <span className={cn('inline-flex size-4 shrink-0 items-center justify-center rounded-xs border', on ? 'border-foreground bg-foreground text-background' : 'border-border')}>
                                    {on && <Check className="size-3" />}
                                </span>
                            </button>
                        )
                    })}
                    {candidates.length === 0 && crew.length === 0 ? (
                        <div className="px-2 py-6 text-center text-sm text-muted-foreground">
                            {query.trim() ? 'No one matches.' : `Everyone in ${org.name} is already in #${space.name}.`}
                        </div>
                    ) : (
                        candidates.map((m) => {
                            const on = picked.has(m.id)
                            return (
                                <RowButton
                                    key={m.id}
                                    type="button"
                                    role="checkbox"
                                    aria-checked={on}
                                    selected={on}
                                    onClick={() => toggle(m.id)}
                                    className="flex items-center gap-2 px-2 py-1.5 text-base"
                                >
                                    <MemberAvatar orgId={org.id} avatarUrl={m.avatarUrl} id={m.id} name={m.displayName} size="md" agent={m.kind === 'agent'} agentKind={m.agentKind} />
                                    <span className="min-w-0 flex-1 truncate">{m.displayName}</span>
                                    {m.kind === 'agent' && <AgentBadge agentKind={m.agentKind} agentConnection={m.agentConnection} />}
                                    <span className={cn('inline-flex size-4 shrink-0 items-center justify-center rounded-xs border', on ? 'border-foreground bg-foreground text-background' : 'border-border')}>
                                        {on && <Check className="size-3" />}
                                    </span>
                                </RowButton>
                            )
                        })
                    )}
                </div>
                <DialogFooter className="border-t border-border px-3 py-2">
                    <Button size="sm" disabled={picked.size === 0 || adding} onClick={() => void add()}>
                        {adding && <Spinner size="sm" />}
                        {picked.size > 1 ? `Add ${picked.size}` : 'Add'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
