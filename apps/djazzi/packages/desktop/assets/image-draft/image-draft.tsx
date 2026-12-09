import * as React from 'react'
import { imageProgress } from './progress'

// DJAZZI(09/12/2026): while Djazzi makes an image, a draft stands where the
// picture will appear: a grid of dots at the image's shape that a soft light
// crosses, the stage under way above it, and the share done. Founder's request
// of 09/12/2026. The light stays still when the system asks for less motion.

const CSS = `
.djazzi-image-draft-dots{background-image:radial-gradient(circle,color-mix(in srgb,var(--foreground) 16%,transparent) 1.2px,transparent 1.7px);background-size:14px 14px;background-position:center}
.djazzi-image-draft-dots::after{content:'';position:absolute;inset:0;background-image:radial-gradient(circle,color-mix(in srgb,var(--foreground) 55%,transparent) 1.4px,transparent 2px);background-size:14px 14px;background-position:center;-webkit-mask-image:linear-gradient(115deg,transparent 35%,var(--foreground) 50%,transparent 65%);mask-image:linear-gradient(115deg,transparent 35%,var(--foreground) 50%,transparent 65%);-webkit-mask-size:250% 100%;mask-size:250% 100%;-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;animation:djazzi-image-draft-light 2.6s ease-in-out infinite}
@keyframes djazzi-image-draft-light{from{-webkit-mask-position:100% 0;mask-position:100% 0}to{-webkit-mask-position:0% 0;mask-position:0% 0}}
@media (prefers-reduced-motion: reduce){.djazzi-image-draft-dots::after{animation:none;-webkit-mask-position:50% 0;mask-position:50% 0}}
`

export function ImageDraft({ aspect, startedAt }: { aspect: number; startedAt: number }) {
  const [now, setNow] = React.useState(() => Date.now())
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [])
  const labelId = React.useId()
  const { percent, label } = imageProgress(now - Math.min(startedAt || now, now))
  // Only the stage is read aloud; the share is a progress bar, read on demand
  // (09/12/2026, review: a live share was announced every second). A tall
  // image keeps its draft within 60 % of the window's height.
  return (
    <div className="flex w-full max-w-md flex-col gap-2" data-image-draft>
      <style>{CSS}</style>
      <p id={labelId} className="text-sm text-muted-foreground" aria-live="polite">{label}</p>
      <div
        className="relative w-full overflow-hidden rounded-xl border border-border bg-muted"
        style={{ aspectRatio: String(aspect), maxWidth: `calc(60vh * ${aspect})` }}
        role="progressbar"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="djazzi-image-draft-dots absolute inset-0" />
        <span className="absolute bottom-3 left-3 rounded-full bg-background px-2 py-0.5 text-xs tabular-nums text-muted-foreground" data-no-translate>
          {percent}{' '}%
        </span>
      </div>
    </div>
  )
}
