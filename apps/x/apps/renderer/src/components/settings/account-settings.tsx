"use client"

import { useState, useEffect, useCallback } from "react"
import { User, CreditCard, LogOut, ExternalLink, Check, Gauge, ChevronRight, ShieldCheck } from "lucide-react"
import { Button } from "@/components/kit/button"
import { Card } from "@/components/kit/card"
import { ConfirmDialog } from "@/components/kit/confirm-dialog"
import { Separator } from "@/components/kit/separator"
import { useBilling } from "@/hooks/useBilling"
import { useRowboatConfig } from "@/hooks/use-rowboat-config"
import { CreditRewards } from "@/components/settings/credit-rewards"
import { PartnerCode } from "@/components/settings/partner-code"
import { toast } from "@/components/kit/toast"
import { getBillingPlanData, type BillingUsageBucket, type PlanOffer } from "@x/shared/dist/billing.js"
import { openPlans } from '@/lib/plans-window'
import { LoadingState, Spinner } from '@/components/kit/page'
import { SettingsSection } from '@/components/kit/settings'

interface AccountSettingsProps {
  dialogOpen: boolean
  /** Opens Settings › Usage, where the limits are told in full. */
  onOpenUsage?: () => void
}

const usedPct = (b: BillingUsageBucket) =>
  b.sanctionedCredits > 0 ? Math.min(100, Math.max(0, Math.round((b.usedCredits / b.sanctionedCredits) * 100))) : 0

/** "BE" for benewende.dev@…: the avatar's letters. */
const initials = (email: string | null | undefined) =>
  (email ?? '').split('@')[0].replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || '?'

export function AccountSettings({ dialogOpen, onOpenUsage }: AccountSettingsProps) {
  const [isRowboatConnected, setIsRowboatConnected] = useState(false)
  const [connectionLoading, setConnectionLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [connecting, setConnecting] = useState(false)
  // A Rowboat session that exists only for Spaces (one session, two uses):
  // the app reads as logged out, and logging in here is a flag flip — no
  // browser trip — so the copy says so.
  const [spacesOnlySession, setSpacesOnlySession] = useState(false)
  const appUrl = useRowboatConfig()?.appUrl ?? null
  const { billing, isLoading: billingLoading, refresh: refreshBilling } = useBilling(isRowboatConnected)
  // When the numbers on screen were fetched: « Last updated » counts from it.
  const [billingLoadedAt, setBillingLoadedAt] = useState(() => Date.now())
  const [seenBilling, setSeenBilling] = useState(billing)
  if (billing !== seenBilling) {
    setSeenBilling(billing)
    setBillingLoadedAt(Date.now())
  }
  const currentPlan = billing ? getBillingPlanData(billing.catalog, billing.subscriptionPlanId) : null
  // Djazzi (03/10/2026): what the plan includes, worded like the pricing
  // page (control /v1/plans), so the account says what one pays for.
  const [offers, setOffers] = useState<PlanOffer[] | null>(null)
  useEffect(() => {
    if (!dialogOpen) return
    let live = true
    void window.ipc.invoke('billing:getPlans', { lang: 'fr' }).then(
      (result) => live && setOffers(result?.plans ?? null),
      () => live && setOffers(null),
    )
    return () => { live = false }
  }, [dialogOpen])
  const offer = offers?.find((o) => o.levels.some((l) => l.id === billing?.subscriptionPlanId)) ?? null
  const hasPaidSubscription = currentPlan?.category === 'starter' || currentPlan?.category === 'pro'

  const checkConnection = useCallback(async () => {
    try {
      setConnectionLoading(true)
      const result = await window.ipc.invoke('oauth:getState', null)
      const connected = result.config?.rowboat?.connected ?? false
      setIsRowboatConnected(connected)
      const account = await window.ipc.invoke('spaces:accountState', null).catch(() => null)
      setSpacesOnlySession(!!account && account.hasSession && !account.appSignedIn)
    } catch {
      setIsRowboatConnected(false)
    } finally {
      setConnectionLoading(false)
    }
  }, [])

  useEffect(() => {
    if (dialogOpen) {
      checkConnection()
    }
  }, [dialogOpen, checkConnection])

  // Back from a drop: a check that failed meanwhile read as signed out.
  useEffect(() => {
    if (!dialogOpen) return
    return window.ipc.on('server:resync', () => void checkConnection())
  }, [dialogOpen, checkConnection])

  useEffect(() => {
    const cleanup = window.ipc.on('oauth:didConnect', (event) => {
      if (event.provider === 'rowboat') {
        setIsRowboatConnected(event.success)
        setConnecting(false)
        if (event.success) {
          toast.success('Logged in to Rowboat')
        }
      }
    })
    return cleanup
  }, [])

  // A confirmed reward grant changes the bonus-credit balance; refetch so the
  // Earn-credits section shows the updated number while the dialog is open.
  useEffect(() => {
    return window.ipc.on('credits:didActivate', () => {
      refreshBilling()
    })
  }, [refreshBilling])

  const handleConnect = useCallback(async () => {
    try {
      setConnecting(true)
      const result = await window.ipc.invoke('oauth:connect', { provider: 'rowboat' })
      if (!result.success) {
        toast.error(result.error || 'Failed to log in to Rowboat')
        setConnecting(false)
      }
    } catch {
      toast.error('Failed to log in to Rowboat')
      setConnecting(false)
    }
  }, [])

  // The kit's ConfirmDialog (2026-12-10) is busy while this runs, and says a failure on itself.
  const handleDisconnect = useCallback(async () => {
    const result = await window.ipc.invoke('oauth:disconnect', { provider: 'rowboat' })
    if (!result.success) throw new Error('Could not log out of Rowboat')
    setIsRowboatConnected(false)
    toast.success('Logged out of Rowboat')
  }, [])

  if (connectionLoading) {
    return (
      <LoadingState align="center" />
    )
  }

  if (!isRowboatConnected) {
    return (
      <div className="flex flex-col items-center justify-center py-12 gap-4">
        <div className="flex size-14 items-center justify-center rounded-full bg-muted">
          <User className="size-7 text-muted-foreground" />
        </div>
        <div className="text-center space-y-1">
          <p className="text-base font-medium">Not logged in</p>
          <p className="text-sm text-muted-foreground">
            {spacesOnlySession
              ? 'Your Rowboat account is connected for Spaces. Log in to use it for premium features too.'
              : 'Log in to your Rowboat account to access premium features'}
          </p>
        </div>
        <Button onClick={handleConnect} disabled={connecting}>
          {connecting ? <Spinner size="md" className="mr-2" /> : null}
          Log in to Rowboat
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Profile Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
            {initials(billing?.userEmail)}
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="truncate text-base font-medium">
              {billing?.userEmail ?? 'Loading…'}
            </p>
            <p className="text-sm text-muted-foreground">
              Rowboat Account{currentPlan ? ` · ${currentPlan.displayName}` : ''}
            </p>
          </div>
        </div>
      </div>

      <Separator />

      {/* Plan Section */}
      <SettingsSection title="Plan" icon={<CreditCard />}>

        {billingLoading ? (
          <LoadingState size="sm" label="Loading plan details…" />
        ) : billing ? (
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-base font-medium capitalize">
                  {currentPlan?.displayName ?? (billing.subscriptionPlanId ? 'Unknown' : 'No plan')}
                </p>
                {billing.subscriptionStatus === 'trialing' && billing.trialExpiresAt ? (() => {
                  const days = Math.max(0, Math.ceil((new Date(billing.trialExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
                  return (
                    <p className="text-sm text-muted-foreground">
                      Trial · {days === 0 ? 'expires today' : days === 1 ? '1 day left' : `${days} days left`}
                    </p>
                  )
                })() : billing.subscriptionStatus ? (
                  <p className="text-sm text-muted-foreground capitalize">{billing.subscriptionStatus}</p>
                ) : null}
                {!billing.subscriptionPlanId && (
                  <p className="text-sm text-muted-foreground">Subscribe to access AI features</p>
                )}
              </div>
              <Button variant="outline" size="sm" onClick={() => openPlans()}>
                {!billing.subscriptionPlanId ? 'Subscribe' : currentPlan?.category === 'free' ? 'Upgrade' : 'Change plan'}
              </Button>
            </div>
            {offer && (
              <div className="space-y-1.5 border-t pt-3">
                <p className="text-sm font-medium text-muted-foreground">{offer.for}</p>
                <ul className="space-y-1">
                  {offer.points.map((point) => (
                    <li key={point} className="flex gap-2 text-sm">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {/* Djazzi: the limits in short; Settings › Usage tells them in full. */}
            <button
              type="button"
              onClick={onOpenUsage}
              className="flex w-full items-center gap-3 rounded-md border-t pt-3 text-left"
            >
              <Gauge className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 text-sm tabular-nums">
                {`Session ${billing.daily.resetsAt && Date.parse(billing.daily.resetsAt) > billingLoadedAt ? usedPct(billing.daily) : 0}% · Week ${usedPct(billing.monthly)}% used`}
              </span>
              <span className="flex items-center gap-0.5 text-sm text-primary">
                See usage
                <ChevronRight className="size-3.5" />
              </span>
            </button>
          </Card>
        ) : (
          <p className="text-sm text-muted-foreground">Unable to load plan details</p>
        )}
      </SettingsSection>

      <Separator />

      <PartnerCode
        enabled={isRowboatConnected && dialogOpen}
        offers={offers}
        currentPlanName={currentPlan?.displayName ?? null}
        onApplied={() => void refreshBilling()}
      />

      {/* Earn Credits Section */}
      <CreditRewards store={billing?.store ?? null} />

      <Separator />

      {/* Payment Section */}
      <SettingsSection title="Payment" icon={<CreditCard />} description="Manage invoices, payment methods, and billing details.">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasPaidSubscription}
          onClick={() => appUrl && window.open(appUrl)}
        >
          <ExternalLink className="size-3" />
          Manage in Stripe
        </Button>
        {!hasPaidSubscription && (
          <p className="text-xs text-muted-foreground">Upgrade to a paid plan first</p>
        )}
      </SettingsSection>

      <Separator />

      {/* DJAZZI(03/10/2026): the admin console, for an admin's account only (control /v1/me). */}
      {billing?.adminUrl && (
        <>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-muted-foreground" />
              <h4 className="text-base font-medium">Admin console</h4>
            </div>
            <p className="text-sm text-muted-foreground">
              Clients, plans, models and instances, in your browser.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => billing.adminUrl && window.open(billing.adminUrl)}
              className="gap-1.5"
            >
              <ExternalLink className="size-3" />
              Open the console
            </Button>
          </div>

          <Separator />
        </>
      )}

      {/* Log Out Section */}
      <SettingsSection title="Log Out" icon={<LogOut />} description="Logging out will remove access to synced data and Rowboat-provided models.">
        <Button variant="destructive-ghost" size="sm" onClick={() => setLoggingOut(true)}>
          Log Out
        </Button>
        <ConfirmDialog open={loggingOut} onOpenChange={setLoggingOut} onConfirm={handleDisconnect}
          title="Log out of your Rowboat account?"
          description="This will remove access to synced data and Rowboat-provided models. You can log back in at any time."
          confirmLabel="Log out" destructive />
      </SettingsSection>
    </div>
  )
}
