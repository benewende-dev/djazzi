import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import type { z } from 'zod';
import type { workspace } from '@x/shared';

import { Empty, LoadFailed, Row, Separator, when } from '@/components/djazzi-ui';
import { useConnection } from '@/lib/connection';
import { emptyIfMissing, NOT_LOADED, readList, type Loaded } from '@/lib/loaded';
import { useColors } from '@/theme/colors';

// DJAZZI(06/10/2026): the meetings on the phone (validated mockup): the
// minutes Djazzi wrote (knowledge/Meetings/<source>/<day>/…), newest first;
// a tap opens them. Recording a meeting stays on the computer for now: the
// phone app has no recorder module yet.

type DirEntry = z.infer<typeof workspace.DirEntry>;

function title(e: DirEntry): string {
  return e.name.replace(/\.md$/, '').replace(/^meeting-/, '').replace(/-/g, ' ');
}

export default function MeetingsScreen() {
  const colors = useColors();
  const { rpc } = useConnection();
  const [{ items: entries, failed }, setMeetings] = useState<Loaded<DirEntry>>(NOT_LOADED);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!rpc) return;
    // Before the first meeting the folder is not there.
    setMeetings(await readList(() => emptyIfMissing(rpc.call('workspace:readdir', { path: 'knowledge/Meetings', opts: { recursive: true, includeStats: true } }))));
  }, [rpc]);
  const retry = () => {
    setMeetings((before) => ({ ...before, failed: false }));
    void load();
  };
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const notes = useMemo(
    () => (entries ?? []).filter((e) => e.kind === 'file' && e.name.endsWith('.md')).sort((a, b) => (b.stat?.mtimeMs ?? 0) - (a.stat?.mtimeMs ?? 0)),
    [entries],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={notes}
        keyExtractor={(e) => e.path}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={
          <View>
            <Text style={{ marginHorizontal: 16, marginBottom: 10, fontSize: 15, lineHeight: 21, color: colors.secondaryLabel }}>
              The minutes of your meetings: decisions, tasks and who said what. Record a meeting in Djazzi on your computer.
            </Text>
            {failed ? <LoadFailed title="Could not load meeting notes" onRetry={retry} /> : null}
          </View>
        }
        ItemSeparatorComponent={() => <Separator />}
        renderItem={({ item: e }) => (
          <Row
            title={title(e)}
            subtitle={e.path.split('/').slice(2, -1).join(' · ')}
            right={<Text style={{ fontSize: 13, color: colors.tertiaryLabel }}>{e.stat?.mtimeMs ? when(new Date(e.stat.mtimeMs).toISOString()) : ''}</Text>}
            onPress={() => router.push({ pathname: '/notes/view', params: { path: e.path } })}
          />
        )}
        ListEmptyComponent={failed ? null : entries === null ? <ActivityIndicator style={{ marginTop: 32 }} /> : <Empty title="No meeting yet" />}
      />
    </View>
  );
}
