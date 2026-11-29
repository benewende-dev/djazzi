import { Message, MessageContent } from '@/components/ai-elements/message'
import { Button } from '@/components/ui/button'
import { openPlans } from '@/lib/plans-window'
import { quotaReachedTitle, quotaReachedWhen, type QuotaReached } from '@/lib/usage-reset'

// DJAZZI(29/11/2026): the plan's limit said in the conversation — which
// window, when it comes back, and the plans. Payment is not open yet: the
// plans page says so (pricing-page.ts, paySoon), this notice promises nothing.
export function QuotaReachedNotice({ id, quota }: { id: string; quota: QuotaReached }) {
  const when = quotaReachedWhen(quota)
  return (
    <Message from="assistant" data-message-id={id}>
      <MessageContent className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3">
        <p className="text-sm font-medium text-foreground">{quotaReachedTitle(quota.window)}</p>
        {when && <p className="mt-1 text-xs text-muted-foreground">{when}</p>}
        <Button size="sm" variant="outline" className="mt-3" onClick={() => openPlans()}>View plans</Button>
      </MessageContent>
    </Message>
  )
}
