import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Row, Separator } from '@/components/djazzi-ui';
import { connectAccount, disconnectAccount, isAccountConnected } from '@/lib/composio-connect';
import { useConnection } from '@/lib/connection';
import { useColors } from '@/theme/colors';

// DJAZZI(29/11/2026): the main accounts, connected from the phone as on the
// computer (settings/connected-accounts-settings.tsx): the consent page opens
// over the app and the row turns « Connected » by itself (lib/composio-connect.ts).

const ACCOUNTS = [
  { slug: 'gmail', name: 'Gmail', description: 'Read and answer your emails' },
  { slug: 'outlook', name: 'Microsoft Outlook', description: 'Email and calendar' },
  { slug: 'googlecalendar', name: 'Google Calendar', description: 'Your events and meetings' },
];

type State = 'checking' | 'connected' | 'disconnected' | 'connecting';

export default function ConnectionsScreen() {
  const colors = useColors();
  const { rpc, status } = useConnection();
  const [states, setStates] = useState<Record<string, State>>({});

  const set = (slug: string, state: State) => setStates((prev) => ({ ...prev, [slug]: state }));

  useFocusEffect(useCallback(() => {
    if (!rpc || status !== 'connected') return;
    for (const a of ACCOUNTS) {
      setStates((prev) => (prev[a.slug] === 'connecting' ? prev : { ...prev, [a.slug]: prev[a.slug] ?? 'checking' }));
      void isAccountConnected(rpc, a.slug).then(
        (ok) => setStates((prev) => (prev[a.slug] === 'connecting' ? prev : { ...prev, [a.slug]: ok ? 'connected' : 'disconnected' })),
        () => setStates((prev) => (prev[a.slug] === 'connecting' ? prev : { ...prev, [a.slug]: 'disconnected' })),
      );
    }
  }, [rpc, status]));

  const connect = async (slug: string, name: string) => {
    if (!rpc) return;
    set(slug, 'connecting');
    const result = await connectAccount(rpc, slug);
    if (result.outcome === 'connected') {
      set(slug, 'connected');
      if (process.env.EXPO_OS === 'ios') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      return;
    }
    set(slug, 'disconnected');
    if (result.outcome === 'failed') Alert.alert(`Could not connect ${name}`, 'Check your connection and try again.');
  };

  const disconnect = (slug: string, name: string) => {
    if (!rpc) return;
    Alert.alert(`Disconnect ${name}?`, 'Djazzi will no longer read or send anything with this account.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Disconnect',
        style: 'destructive',
        onPress: () => {
          set(slug, 'checking');
          void disconnectAccount(rpc, slug).then(
            () => set(slug, 'disconnected'),
            () => {
              set(slug, 'connected');
              Alert.alert(`Could not disconnect ${name}`, 'Try again in a moment.');
            },
          );
        },
      },
    ]);
  };

  const right = (slug: string, name: string) => {
    const state = states[slug] ?? 'checking';
    if (state === 'checking' || state === 'connecting') return <ActivityIndicator />;
    if (state === 'connected') {
      return <Text style={{ fontSize: 15, color: colors.secondaryLabel }}>Connected</Text>;
    }
    return (
      <Pressable onPress={() => void connect(slug, name)} accessibilityRole="button" hitSlop={6}
        style={({ pressed }) => ({ paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 })}>
        <Text style={{ color: colors.onAccent, fontWeight: '600', fontSize: 14 }}>Connect</Text>
      </Pressable>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.secondaryBackground }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={{ marginHorizontal: 20, marginTop: 12, marginBottom: 8, fontSize: 13, lineHeight: 18, color: colors.secondaryLabel }}>
        The sign-in page opens over the app. Once you accept, the account shows here as connected, on your phone and on your computer.
      </Text>
      <View style={{ marginHorizontal: 16, borderRadius: 14, borderCurve: 'continuous', backgroundColor: colors.background, overflow: 'hidden' }}>
        {ACCOUNTS.map((a, i) => (
          <View key={a.slug}>
            {i > 0 ? <Separator /> : null}
            <Row
              title={a.name}
              subtitle={a.description}
              right={right(a.slug, a.name)}
              onPress={states[a.slug] === 'connected' ? () => disconnect(a.slug, a.name) : undefined}
            />
          </View>
        ))}
      </View>
      {status !== 'connected' ? (
        <Text style={{ marginHorizontal: 20, marginTop: 8, fontSize: 13, lineHeight: 18, color: colors.tertiaryLabel }}>
          Waiting for Djazzi to be reachable…
        </Text>
      ) : null}
    </ScrollView>
  );
}
