import type { TodoViewId } from '@/lib/todo-views'

// DJAZZI(24/12/2026): « open the Tasks page on this filter », from anywhere
// (the menu, ⌘K, the assistant, a routine's back button). Kept until the
// page takes it: a hidden page runs no effects, and may not be mounted yet.

let wanted: TodoViewId | null = null
const EVENT = 'djazzi:todo-view'

export function requestTodoView(view: TodoViewId): void {
  wanted = view
  window.dispatchEvent(new Event(EVENT))
}

/** Takes what was asked, now and while the page shows; returns the clean-up. */
export function onTodoViewRequest(take: (view: TodoViewId) => void): () => void {
  const apply = () => {
    if (!wanted) return
    const view = wanted
    wanted = null
    take(view)
  }
  apply()
  window.addEventListener(EVENT, apply)
  return () => window.removeEventListener(EVENT, apply)
}
