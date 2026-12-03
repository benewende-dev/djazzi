import * as WebBrowser from 'expo-web-browser';
import { AppState } from 'react-native';
import { composioConnect } from '@x/shared';

import type { useConnection } from '@/lib/connection';

// DJAZZI(29/11/2026): an app (Gmail, Outlook, Google Calendar, Slack…)
// connected from the phone, for « Connect apps » (connect.tsx). Composio's
// consent page opens in the system's sheet over the app
// (SFSafariViewController, Chrome Custom Tabs): no browser to choose, no ad
// blocker in the way. The sheet closes by itself once the account is
// connected (iOS); on Android one comes back to the app with « back ».

type Rpc = NonNullable<ReturnType<typeof useConnection>['rpc']>;

/** Resolves when the app is in front again after the page sent it to the background. */
function backToApp(): { promise: Promise<void>; stop: () => void } {
  let stop = () => {};
  const promise = new Promise<void>((resolve) => {
    let left = false;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') left = true;
      else if (left) {
        sub.remove();
        resolve();
      }
    });
    stop = () => sub.remove();
  });
  return { promise, stop };
}

export async function isAccountConnected(rpc: Rpc, toolkitSlug: string): Promise<boolean> {
  const result = (await rpc.call('composio:get-connection-status', { toolkitSlug })) as { isConnected?: boolean } | null;
  return !!result?.isConnected;
}

export function connectAccount(rpc: Rpc, toolkitSlug: string): Promise<composioConnect.ConnectOutcome> {
  return composioConnect.connectInPage(toolkitSlug, {
    initiate: async (slug) => (await rpc.call('composio:initiate-connection', { toolkitSlug: slug })) as { success: boolean; redirectUrl?: string; error?: string },
    isConnected: (slug) => isAccountConnected(rpc, slug),
    openPage: async (url) => {
      // Android's tab does not say when it is closed: coming back to the app does.
      // DJAZZI(03/12/2026, review of PR #215): the listener goes away if the tab never opens.
      const back = process.env.EXPO_OS === 'android' ? backToApp() : null;
      try {
        await WebBrowser.openBrowserAsync(url, { dismissButtonStyle: 'close', enableBarCollapsing: true });
      } catch (error) {
        back?.stop();
        throw error;
      }
      if (back) await back.promise;
    },
    closePage: () => {
      if (process.env.EXPO_OS === 'ios') void WebBrowser.dismissBrowser().catch(() => {});
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  });
}
