import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import type { blocks } from '@x/shared';

import { Empty, LoadFailed, Row, Segmented, Separator, senderName, when } from '@/components/djazzi-ui';
import { useConnection } from '@/lib/connection';
import { setOpenThread } from '@/lib/email-thread';
import { NOT_LOADED, readList, type Loaded } from '@/lib/loaded';
import { useColors } from '@/theme/colors';

// DJAZZI(06/10/2026): the mailbox on the phone (validated mockup): the
// important threads, the rest, and the drafts; a reply Djazzi prepared shows
// on its row, and the thread lets you send or edit it.

type Thread = blocks.GmailThread;
type Box = 'important' | 'all' | 'drafts';

export default function EmailScreen() {
  const colors = useColors();
  const { rpc, status } = useConnection();
  const [box, setBox] = useState<Box>('important');
  const [{ items: threads, failed }, setMail] = useState<Loaded<Thread>>(NOT_LOADED);
  // The latest read alone counts: a slow box must not land in the next one.
  const latest = useRef(0);
  const [connected, setConnected] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!rpc) return;
    const turn = ++latest.current;
    try {
      const state = (await rpc.call('gmail:getConnectionStatus', {})) as { connected?: boolean } | null;
      if (turn !== latest.current) return;
      if (state && state.connected === false) { setConnected(false); setMail({ items: [], failed: false }); return; }
    } catch {
      // older Macs: assume connected and let the list speak
    }
    const next = await readList<Thread>(async () => {
      const res = box === 'drafts'
        ? await rpc.call('gmail:getDrafts', {})
        : await rpc.call(box === 'important' ? 'gmail:getImportant' : 'gmail:getEverythingElse', { limit: 50 });
      return res.threads ?? [];
    });
    if (turn !== latest.current) return;
    setConnected(true);
    setMail(next);
  }, [rpc, box]);

  useEffect(() => {
    latest.current += 1;
    setMail(NOT_LOADED);
    if (status === 'connected') void load();
  }, [load, status]);

  // Back from Connect apps with a mailbox connected (29/11/2026).
  useFocusEffect(useCallback(() => {
    if (!connected && status === 'connected') void load();
  }, [connected, status, load]));

  const retry = () => {
    setMail((before) => ({ ...before, failed: false }));
    void load();
  };

  const refresh = async () => {
    setRefreshing(true);
    try {
      await rpc?.call('gmail:triggerSync', {});
    } catch {
      // the list below is still worth reloading
    }
    await load();
    setRefreshing(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={threads ?? []}
        keyExtractor={(t) => t.threadId}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
        ListHeaderComponent={
          <View>
            <Segmented<Box>
              items={[{ value: 'important', label: 'Important' }, { value: 'all', label: 'All' }, { value: 'drafts', label: 'Drafts' }]}
              value={box}
              onChange={setBox}
            />
            {failed ? <LoadFailed title="Could not load your emails" onRetry={retry} /> : null}
          </View>
        }
        ItemSeparatorComponent={() => <Separator inset={34} />}
        renderItem={({ item: t }) => (
          <Row
            bold={t.unread}
            title={senderName(t.from) || t.subject || '—'}
            subtitle={`${t.subject ?? ''}${t.preview ? ` — ${t.preview}` : ''}`}
            leading={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.unread ? colors.accent : 'transparent' }} />}
            right={
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <Text style={{ fontSize: 13, color: colors.tertiaryLabel }}>{when(t.date)}</Text>
                {t.draft_response ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.accent }}>Reply ready</Text> : null}
              </View>
            }
            onPress={() => {
              setOpenThread(t);
              router.push({ pathname: '/email/thread', params: { id: t.threadId } });
            }}
          />
        )}
        ListEmptyComponent={
          failed ? null
          : threads === null ? <ActivityIndicator style={{ marginTop: 32 }} />
          : !connected ? (
            <View>
              <Empty title="No mailbox connected" text="Connect Gmail or Outlook: your emails show up here." />
              {/* DJAZZI(29/11/2026): connected from the phone too (lib/composio-connect.ts). */}
              <Pressable onPress={() => router.push('/connect')} accessibilityRole="button"
                style={({ pressed }) => ({ alignSelf: 'center', marginTop: 16, paddingHorizontal: 20, height: 44, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent, opacity: pressed ? 0.8 : 1 })}>
                <Text style={{ color: colors.onAccent, fontWeight: '600', fontSize: 15 }}>Connect a mailbox</Text>
              </Pressable>
            </View>
          )
          : <Empty title="Nothing here" />
        }
      />
    </View>
  );
}
