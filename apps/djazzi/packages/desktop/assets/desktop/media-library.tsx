// DJAZZI(08/12/2026): « Médias », a view of the Library (knowledge-view.tsx,
// scripts/desktop-layout.mjs): the images (and videos) the agents made, in
// <WorkDir>/generated_images (core runtime/tools/domains/image.ts). Newest
// first; a click opens the file like any other.
import { useEffect, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { IMAGES_DIR, IMAGE_EXT, VIDEO_EXT, fileTitle } from '@/lib/home-suggestions'

type Media = { path: string; modified: number; video: boolean }

/** A workspace file as the renderer loads it (main.ts: app://workspace/<rel-path>). */
const workspaceUrl = (path: string) => `app://workspace/${path.split('/').map(encodeURIComponent).join('/')}`

async function loadMedia(): Promise<Media[]> {
  const { exists } = await window.ipc.invoke('workspace:exists', { path: IMAGES_DIR })
  if (!exists) return []
  const entries = await window.ipc.invoke('workspace:readdir', { path: IMAGES_DIR, opts: { recursive: true, includeHidden: false, includeStats: true } })
  return entries
    .filter((e) => e.kind === 'file' && (IMAGE_EXT.test(e.path) || VIDEO_EXT.test(e.path)))
    .map((e) => ({ path: e.path, modified: e.stat?.mtimeMs ?? 0, video: VIDEO_EXT.test(e.path) }))
    .sort((a, b) => b.modified - a.modified)
}

export function MediaLibrary({ onOpen }: { onOpen: (path: string) => void }) {
  const [items, setItems] = useState<Media[] | null>(null)
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // Every finished read is shown, even when another has started since: the
    // workspace can report changes faster than a read completes (a sync), and
    // dropping each read for the next one left the page blank.
    const load = () => { void loadMedia().catch(() => []).then((list) => { if (alive) setItems(list) }) }
    load()
    // An image an agent makes while the page is open shows at once. A burst of
    // changes reads the folder once.
    const off = window.ipc.on('workspace:didChange', (event) => {
      const touched = event.type === 'moved' ? [event.from, event.to] : event.type === 'bulkChanged' ? (event.paths ?? [IMAGES_DIR]) : [event.path]
      if (!touched.some((p) => p === IMAGES_DIR || p.startsWith(`${IMAGES_DIR}/`))) return
      clearTimeout(timer)
      timer = setTimeout(load, 400)
    })
    return () => { alive = false; clearTimeout(timer); off() }
  }, [])

  if (items === null) return <div className="flex-1" />
  if (items.length === 0) {
    return <div className="djazzi-media-empty">
      <ImageIcon size={28} aria-hidden />
      <h2>No images yet</h2>
      <p>The images your agents create appear here.</p>
    </div>
  }
  return <div className="flex-1 overflow-y-auto">
    <div className="djazzi-media-grid">
      {items.map((m) => <button type="button" key={m.path} onClick={() => onOpen(m.path)} title={fileTitle(m.path)}>
        {m.video
          ? <video src={workspaceUrl(m.path)} muted preload="metadata" />
          : <img src={workspaceUrl(m.path)} alt="" loading="lazy" />}
        <span data-no-translate>{fileTitle(m.path)}</span>
      </button>)}
    </div>
  </div>
}
