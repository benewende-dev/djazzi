import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SidebarProvider } from '@/components/kit/sidebar'
import { TooltipProvider } from '@/components/kit/tooltip'

// The bots' own block in the sidebar (validated mockup A, 24/12/2026).
const team = vi.hoisted(() => ({ list: [] as unknown[], pending: [] as unknown[] }))
vi.mock('@/lib/baarasseurs', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useBaarasseurs: () => ({ team: team.list, upsert: vi.fn(), remove: vi.fn(), reload: vi.fn() }),
  useApprovals: () => ({ approvals: team.pending, pending: team.pending, decide: vi.fn(), reload: vi.fn() }),
}))
vi.mock('@/components/baarasseurs-view', () => ({ Avatar: () => <i /> }))
import { BOTS_SHOWN, DjazziBotsBlock } from './djazzi-bots-block'
import { baarasseurAgentId } from '@x/shared/dist/baarasseur.js'

const bot = (id: string, createdAt = '2026-12-01T00:00:00Z') => ({ id, name: `Bot ${id}`, role: 'Helper', mission: '', color: 'violet', tools: [], createdAt })
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia
const open = vi.fn(); const all = vi.fn(); const create = vi.fn()
const show = (props: Partial<Parameters<typeof DjazziBotsBlock>[0]> = {}) => render(
  <TooltipProvider><SidebarProvider><DjazziBotsBlock active={false} onOpenAll={all} onOpenBot={open} onNewBot={create} {...props} /></SidebarProvider></TooltipProvider>,
)
const names = () => screen.queryAllByText(/^Bot /).map((el) => el.textContent)
afterEach(() => { cleanup(); vi.clearAllMocks(); team.list = []; team.pending = [] })

describe('the bots block', () => {
  it('puts who waits for an answer first, with how many, then the latest talk', () => {
    team.list = [bot('a'), bot('b'), bot('c')]
    team.pending = [{ bot: 'c' }, { bot: 'c' }]
    show({ lastSeen: new Map([[baarasseurAgentId('b'), '2026-12-20T00:00:00Z']]), unread: new Map([[baarasseurAgentId('b'), 1]]) })
    expect(names()).toEqual(['Bot c', 'Bot b', 'Bot a'])
    expect(screen.getByLabelText('2 things to approve')).toHaveTextContent('2')
    expect(screen.getByLabelText('One new message')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Bot c'))
    expect(open).toHaveBeenCalledWith(baarasseurAgentId('c'))
  })

  it('stays short: the page has the others', () => {
    team.list = Array.from({ length: BOTS_SHOWN + 2 }, (_, i) => bot(String(i)))
    show()
    expect(names()).toHaveLength(BOTS_SHOWN)
    fireEvent.click(screen.getByText('View all'))
    expect(all).toHaveBeenCalled()
  })

  it('offers to create the first one', () => {
    show()
    fireEvent.click(within(screen.getByRole('group', { name: 'Djazzi Bots' })).getByText('Create a bot'))
    expect(create).toHaveBeenCalled()
  })

  it('shows the title alone on the free plan', () => {
    team.list = [bot('a')]
    show({ locked: true })
    expect(names()).toEqual([])
    expect(screen.getByText('Djazzi Bots')).toBeInTheDocument()
  })
})
