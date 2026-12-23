import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toastError = vi.hoisted(() => vi.fn())
vi.mock('@/components/kit/toast', () => ({ toast: { error: toastError } }))

// DJAZZI(22/12/2026): the Djazzi Bots page made very simple — one sentence to
// create a bot, the bots as contacts, approvals answered one at a time.

const bot = (id: string, name: string) => ({ id, name, role: 'Role', mission: 'Do it.', color: 'rose', tools: [], schedule: null, memory: [], createdAt: '2026-12-01T08:00:00.000Z' })
const approval = (id: string, day: string, summary: string) => ({ id, bot: 'awa', sessionId: 's1', runId: '', summary, detail: `${summary}, in full`, createdAt: `2026-12-${day}T08:00:00.000Z`, status: 'pending' })

let files: Record<string, string>
let generated: string
type Args = { path: string; data: string; sessionId?: string }
let calls: Array<[string, Args]>
/** What a call waits for before it answers, by channel: a slow server, or one that refuses. */
let slow: Record<string, () => Promise<unknown>>
const sent = () => calls.filter(([c]) => c === 'sessions:sendOrQueueMessage').length
const statuses = () => JSON.parse(files['config/baarasseurs-approvals.json']).approvals.map((a: { id: string; status: string }) => [a.id, a.status])
function gate() {
  let open = () => {}
  const wait = new Promise<void>((resolve) => { open = resolve })
  return { open, wait: () => wait }
}

async function show(props: Partial<Record<string, unknown>> = {}) {
  vi.resetModules()
  const { BaarasseursView } = await import('./baarasseurs-view')
  const onOpen = vi.fn()
  render(<BaarasseursView runs={[]} workingAgents={new Set()} openAgent={null} onOpen={onOpen} onClose={() => {}} chatHost={() => {}} hasChat {...props} />)
  return { onOpen }
}

beforeEach(() => {
  calls = []
  slow = {}
  toastError.mockClear()
  generated = ''
  files = {
    'config/baarasseurs.json': JSON.stringify({ baarasseurs: [bot('awa', 'Awa'), bot('mariama', 'Mariama')] }),
    'config/baarasseurs-approvals.json': JSON.stringify({ approvals: [approval('old', '03', 'Old posts'), approval('new', '20', 'New posts')] }),
  }
  ;(window as unknown as { ipc: unknown }).ipc = {
    on: () => () => {},
    invoke: async (channel: string, args: Args) => {
      calls.push([channel, args])
      await slow[channel]?.()
      if (channel === 'workspace:readFile') { if (files[args.path]) return { data: files[args.path] }; throw new Error('none') }
      if (channel === 'workspace:writeFile') files[args.path] = args.data
      if (channel === 'llm:generate') return { text: generated }
      return {}
    },
  }
})
afterEach(cleanup)

describe('the Djazzi Bots page', () => {
  it('lists the bots as contacts, and only counts what waits', async () => {
    const { onOpen } = await show()
    const list = await screen.findByRole('list', { name: 'Your bots' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    await screen.findByRole('button', { name: '2 things to approve' })
    expect(screen.queryByText('New posts')).toBeNull()
    fireEvent.click(within(list).getByText('Mariama'))
    expect(onOpen).toHaveBeenCalledWith('baarasseur-mariama', null)
  })

  it('asks for one approval at a time, the newest first, and « Later » decides nothing', async () => {
    await show()
    fireEvent.click(await screen.findByRole('button', { name: '2 things to approve' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('New posts')).toBeTruthy()
    expect(within(dialog).queryByText('Old posts')).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Approve' }))
    await within(dialog).findByText('Old posts')
    await waitFor(() => expect(calls.some(([c, a]) => c === 'sessions:sendOrQueueMessage' && a.sessionId === 's1')).toBe(true))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Later' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(statuses()).toEqual([['old', 'pending'], ['new', 'approved']])
  })

  it('creates a bot from one sentence, once its card is confirmed', async () => {
    generated = '{"name":"Relances","role":"Relances","mission":"Relance les clients.","tools":["WhatsApp"],"schedule":{"every":"week","day":1,"hour":8}}'
    const { onOpen } = await show()
    const field = await screen.findByRole('textbox', { name: 'What should your new bot do?' })
    fireEvent.change(field, { target: { value: 'Relance mes clients' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await screen.findByText('Relance les clients.')
    expect(calls.some(([c]) => c === 'workspace:writeFile')).toBe(false)
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Fatou' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('baarasseur-fatou', null))
    const saved = JSON.parse(files['config/baarasseurs.json']).baarasseurs
    expect(saved.at(-1)).toMatchObject({ id: 'fatou', name: 'Fatou', role: 'Relances', tools: ['WhatsApp'], schedule: { every: 'week', day: 1, hour: 8 } })
  })

  it('keeps the sentence when it could not be prepared, and offers to set it up by hand', async () => {
    await show()
    const field = await screen.findByRole('textbox', { name: 'What should your new bot do?' })
    fireEvent.change(field, { target: { value: 'Suivre mes stocks' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await screen.findByRole('alert')
    expect((field as HTMLTextAreaElement).value).toBe('Suivre mes stocks')
    fireEvent.click(screen.getByRole('button', { name: 'Set it up myself' }))
    expect((screen.getByRole('textbox', { name: /^Mission/ }) as HTMLTextAreaElement).value).toBe('Suivre mes stocks')
  })

  it('shows the ready-made bots at once to someone who has none', async () => {
    files = {}
    await show()
    await screen.findByText('Or take a ready-made bot')
    expect(screen.queryByRole('list', { name: 'Your bots' })).toBeNull()
    expect(screen.getAllByRole('listitem').length).toBe(12)
  })

  // The review of 23/12/2026.
  it('says so when the last answer did not reach the bot, its window closed', async () => {
    files['config/baarasseurs-approvals.json'] = JSON.stringify({ approvals: [approval('only', '20', 'Only one')] })
    slow['sessions:sendOrQueueMessage'] = () => Promise.reject(new Error('down'))
    await show()
    fireEvent.click(await screen.findByRole('button', { name: 'One thing to approve' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Your answer did not reach the bot. Tell it in its conversation.'))
  })

  it('keeps both answers when they are given faster than the server writes', async () => {
    await show()
    fireEvent.click(await screen.findByRole('button', { name: '2 things to approve' }))
    const write = gate()
    slow['workspace:writeFile'] = write.wait
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await screen.findByText('Old posts')
    fireEvent.click(screen.getByRole('button', { name: 'Refuse' }))
    // Answered: no longer asked, even before the list on disk says so.
    await waitFor(() => expect(screen.queryByRole('button', { name: /to approve/ })).toBeNull())
    write.open()
    await waitFor(() => expect(sent()).toBe(2))
    expect(statuses()).toEqual([['old', 'refused'], ['new', 'approved']])
  })

  it('asks again for an answer that could not be written', async () => {
    slow['workspace:writeFile'] = () => Promise.reject(new Error('down'))
    await show()
    fireEvent.click(await screen.findByRole('button', { name: '2 things to approve' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Could not save. Try again.'))
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }))
    await screen.findByRole('button', { name: '2 things to approve' })
    expect(sent()).toBe(0)
  })

  it('runs a bot once, however often it is asked while starting', async () => {
    const start = gate()
    slow['sessions:create'] = start.wait
    await show()
    const row = within(await screen.findByRole('list', { name: 'Your bots' })).getAllByRole('listitem')[0]
    const more = within(row).getByRole('button', { name: 'More' }) as HTMLButtonElement
    fireEvent.keyDown(more, { key: 'Enter' })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Run now' }))
    await waitFor(() => expect(more.disabled).toBe(true))
    start.open()
    await waitFor(() => expect(more.disabled).toBe(false))
    expect(calls.filter(([c]) => c === 'sessions:create')).toHaveLength(1)
  })

  it('keeps a ready-made bot tied to its template, whatever its name', async () => {
    files = {}
    const { onOpen } = await show()
    fireEvent.click((await screen.findAllByRole('listitem'))[1].querySelector('button')!)
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Fatou' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await waitFor(() => expect(onOpen).toHaveBeenCalledWith('baarasseur-accountant', null))
  })

  it('does not replace the bot picked meanwhile with the one prepared', async () => {
    files = {}
    generated = '{"name":"Relances","mission":"Relance les clients."}'
    const answer = gate()
    slow['llm:generate'] = answer.wait
    await show()
    const field = await screen.findByRole('textbox', { name: 'What should your new bot do?' })
    fireEvent.change(field, { target: { value: 'Relance mes clients' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.click((await screen.findAllByRole('listitem'))[0].querySelector('button')!)
    const picked = (screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value
    answer.open()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe(picked)
  })

  it('creates one bot on a double Enter, and finds it again after a look at its settings', async () => {
    generated = '{"name":"Relances","mission":"Relance les clients."}'
    const { onOpen } = await show()
    const field = await screen.findByRole('textbox', { name: 'What should your new bot do?' })
    fireEvent.change(field, { target: { value: 'Relance mes clients' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.click(await screen.findByRole('button', { name: 'More settings' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    const name = screen.getByRole('textbox', { name: 'Name' })
    expect((name as HTMLInputElement).value).toBe('Relances')
    fireEvent.keyDown(name, { key: 'Enter' })
    fireEvent.keyDown(name, { key: 'Enter' })
    await waitFor(() => expect(onOpen).toHaveBeenCalled())
    expect(calls.filter(([c, a]) => c === 'workspace:writeFile' && a.path === 'config/baarasseurs.json')).toHaveLength(1)
  })
})
