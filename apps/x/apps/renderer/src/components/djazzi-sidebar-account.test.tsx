import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'

// DJAZZI(23/12/2026): the foot of the sidebar while the server starts. It
// offered to sign in again, and the person did, with the session still there.

// The settings pull in the whole app, down to stylesheets vitest cannot load.
vi.mock('@/components/settings-dialog', () => ({ SettingsDialog: () => null }))
vi.mock('react-tweet', () => ({ Tweet: () => null }))

const down = () => Promise.reject(new Error('instance_waking'))
const listeners = new Map<string, Set<(event: unknown) => void>>()
let oauthState: () => Promise<unknown> = down
const bucket = { sanctionedCredits: 1, usedCredits: 0, availableCredits: 1 }

// Before the imports below: some modules subscribe as they load.
Object.assign(window, {
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  ipc: {
    on: (channel: string, listener: (event: unknown) => void) => {
      const set = listeners.get(channel) ?? new Set()
      listeners.set(channel, set.add(listener))
      return () => set.delete(listener)
    },
    send: () => {},
    invoke: (channel: string) => {
      if (channel === 'oauth:getState') return oauthState()
      if (channel === 'billing:getInfo') {
        return Promise.resolve({ userEmail: 'awa@example.com', subscriptionPlanId: null, catalog: { plans: [] }, monthly: bucket, daily: bucket, store: { availableCredits: 0 } })
      }
      return down()
    },
  },
})

const { SidebarContentPanel } = await import('./djazzi-sidebar-content')
const { SidebarProvider } = await import('@/components/kit/sidebar')
const { TooltipProvider } = await import('@/components/kit/tooltip')
const { SidebarSectionProvider } = await import('@/contexts/sidebar-context')

const props = { tree: [], onSelectFile: () => {}, knowledgeActions: {} } as unknown as ComponentProps<typeof SidebarContentPanel>
const show = () => render(
  <TooltipProvider><SidebarSectionProvider><SidebarProvider>
    <SidebarContentPanel {...props} />
  </SidebarProvider></SidebarSectionProvider></TooltipProvider>,
)

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('the account at the foot of the sidebar', () => {
  it('says it is connecting while the server does not answer, then who is signed in', async () => {
    oauthState = down
    show()
    await waitFor(() => expect(screen.getByText('Connecting…')).toBeTruthy())
    expect(screen.queryByText('Sign in to Rowboat')).toBeNull()
    expect(screen.queryByText('?')).toBeNull()

    oauthState = async () => ({ config: { rowboat: { connected: true } } })
    await act(async () => { for (const l of listeners.get('server:resync') ?? []) l({}) })
    await waitFor(() => expect(screen.getByText('awa@example.com')).toBeTruthy())
    expect(screen.queryByText('Connecting…')).toBeNull()
  })

  it('offers to sign in once the server says nobody is', async () => {
    oauthState = async () => ({ config: { rowboat: { connected: false } } })
    show()
    await waitFor(() => expect(screen.getByText('Sign in to Rowboat')).toBeTruthy())
    expect(screen.queryByText('Connecting…')).toBeNull()
  })
})
