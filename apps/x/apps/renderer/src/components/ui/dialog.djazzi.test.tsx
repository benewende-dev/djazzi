import { describe, expect, it } from 'vitest'
import { isToastInteraction } from './dialog'

// DJAZZI(29/11/2026): a click on a toast does not close the dialog under it.

describe('isToastInteraction', () => {
  it('recognises a click inside the toaster', () => {
    const toaster = document.createElement('section')
    toaster.setAttribute('data-sonner-toaster', '')
    const button = document.createElement('button')
    toaster.appendChild(button)
    document.body.appendChild(toaster)
    expect(isToastInteraction(button)).toBe(true)
    toaster.remove()
  })

  it('leaves any other click outside the dialog alone', () => {
    const div = document.createElement('div')
    document.body.appendChild(div)
    expect(isToastInteraction(div)).toBe(false)
    expect(isToastInteraction(null)).toBe(false)
    div.remove()
  })
})
