import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { Sidebar, SidebarHeader, SidebarProvider } from './sidebar'

// DJAZZI(25/12/2026): folded, the sidebar is only clipped, and its header's
// drag region took the clicks of the page over it: « ‹ Djazzi Bots » did
// nothing. No DOM test sees Electron's regions, so this one checks that the
// rule in App.css that lifts the region reaches the header, folded only.
const css = readFileSync(join(__dirname, '../../App.css'), 'utf8')
const lifted = /([^{}*/]+)\{\s*-webkit-app-region:\s*none;/.exec(css)?.[1].trim() ?? ''

vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
afterEach(cleanup)

const header = (open: boolean) => {
  render(<SidebarProvider open={open}><Sidebar><SidebarHeader className="titlebar-drag-region" data-testid="header" /></Sidebar></SidebarProvider>)
  return screen.getByTestId('header')
}

it('lifts the drag region of a folded sidebar', () => {
  expect(lifted).not.toBe('')
  expect(header(false).matches(lifted)).toBe(true)
})

it('keeps the window draggable by an open one', () => {
  expect(header(true).matches(lifted)).toBe(false)
})
