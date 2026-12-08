import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useConnection } from '@/lib/connection';
import { useWorkspaceFiles } from '@/lib/motion';
import { IMAGES_DIR, IMAGE_EXT, pickSuggestions, type EventInput, type FileInput, type Suggestion } from '@/lib/home-suggestions';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(08/12/2026): the phone's home suggestions, taken from the computer's
// content like the computer's home (lib/home-suggestions.ts). Each card shows
// a thumbnail from the content itself (the sender's initials, the day of the
// meeting, the image) and puts a ready sentence in the composer.

type Rpc = NonNullable<ReturnType<typeof useConnection>['rpc']>;

async function listFiles(rpc: Rpc, dir: string, keep: (path: string) => boolean, limit: number): Promise<FileInput[]> {
  const { exists } = await rpc.call('workspace:exists', { path: dir });
  if (!exists) return [];
  const entries = await rpc.call('workspace:readdir', { path: dir, opts: { recursive: true, includeHidden: false, includeStats: true } });
  return entries
    .filter(e => e.kind === 'file' && keep(e.path))
    .map(e => ({ path: e.path, modified: e.stat?.mtimeMs ?? 0 }))
    .sort((a, b) => b.modified - a.modified)
    .slice(0, limit);
}

async function loadEvents(rpc: Rpc): Promise<EventInput[]> {
  const files = await listFiles(rpc, 'calendar_sync', p => p.endsWith('.json'), 200);
  const read = await Promise.allSettled(files.map(async f => JSON.parse((await rpc.call('workspace:readFile', { path: f.path, encoding: 'utf8' })).data) as EventInput));
  return read.flatMap(r => (r.status === 'fulfilled' ? [r.value] : []));
}

export function HomeSuggestions({ onPick }: { onPick: (prompt: string) => void }) {
  const colors = useColors();
  const { rpc } = useConnection();
  const [list, setList] = useState<Suggestion[]>([]);
  // The image itself, fetched like the full-screen viewer does (app/viewer.tsx).
  const { url, headers } = useWorkspaceFiles();

  useFocusEffect(useCallback(() => {
    if (!rpc) return;
    let alive = true;
    const quiet = <T,>(p: Promise<T>, empty: T) => p.catch(() => empty);
    void Promise.all([
      quiet(rpc.call('gmail:getImportant', { limit: 5 }).then(r => r.threads), []),
      quiet<string | null>(rpc.call('gmail:getConnectionStatus', {}).then(r => r.email), null),
      quiet(loadEvents(rpc), []),
      quiet(listFiles(rpc, IMAGES_DIR, p => IMAGE_EXT.test(p), 5), []),
      quiet(listFiles(rpc, 'knowledge', p => p.endsWith('.md') && !p.startsWith('knowledge/Meetings/'), 5), []),
    ]).then(([threads, self, events, images, notes]) => {
      if (alive) setList(pickSuggestions({ threads, self, events, images, notes, now: Date.now() }));
    });
    return () => { alive = false; };
  }, [rpc]));

  if (list.length === 0) return null;
  const thumb = { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.secondaryBackground } as const;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 2 }}>
    {list.map(s => <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`${translate(s.label)}: ${s.title}`}
      onPress={() => onPick(translate(s.prompt.text, s.prompt.values))}
      style={({ pressed }) => ({ width: 232, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 0.5, borderColor: colors.separator, backgroundColor: pressed ? colors.secondaryBackground : 'transparent' })}>
      {s.kind === 'email' ? <View style={{ ...thumb, borderRadius: 22 }}><Text style={{ fontSize: 15, fontWeight: '600', color: colors.label }}>{s.initials}</Text></View>
        : s.kind === 'meeting' ? <View style={thumb}>
          <Text style={{ fontSize: 10, fontWeight: '600', textTransform: 'uppercase', color: colors.secondaryLabel }}>{new Date(s.start).toLocaleDateString(undefined, { month: 'short' }).replace('.', '')}</Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.label }}>{new Date(s.start).getDate()}</Text>
        </View>
        : s.kind === 'image' ? <Image source={{ uri: url(s.path), headers }} recyclingKey={s.path} style={{ width: 44, height: 44, borderRadius: 11, backgroundColor: colors.secondaryBackground }} contentFit="cover" />
        : <View style={thumb}><Image source="sf:doc.text" style={{ width: 20, height: 20 }} tintColor={colors.secondaryLabel} /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.secondaryLabel }}>{translate(s.label)}</Text>
        <Text numberOfLines={2} style={{ fontSize: 15, color: colors.label }}>{s.title}</Text>
      </View>
    </Pressable>)}
  </ScrollView>;
}
