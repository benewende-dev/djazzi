import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useConnection } from '@/lib/connection';
import { IMAGES_DIR, IMAGE_EXT } from '@/lib/home-suggestions';
import { useWorkspaceFiles } from '@/lib/motion';
import { useColors } from '@/theme/colors';

// DJAZZI(08/12/2026): the phone's « Images », like the computer's Médias
// (assets/desktop/media-library.tsx): what the agents made in
// generated_images, newest first; a tap opens the full-screen viewer.
const LIMIT = 30;

export function StudioImages() {
  const colors = useColors();
  const { rpc } = useConnection();
  const { url, headers } = useWorkspaceFiles();
  const { width } = useWindowDimensions();
  const [paths, setPaths] = useState<string[]>([]);

  useFocusEffect(useCallback(() => {
    if (!rpc) return;
    let alive = true;
    void rpc.call('workspace:exists', { path: IMAGES_DIR })
      .then(r => r.exists ? rpc.call('workspace:readdir', { path: IMAGES_DIR, opts: { recursive: true, includeHidden: false, includeStats: true } }) : [])
      .then(entries => {
        if (!alive) return;
        setPaths(entries.filter(e => e.kind === 'file' && IMAGE_EXT.test(e.path))
          .sort((a, b) => (b.stat?.mtimeMs ?? 0) - (a.stat?.mtimeMs ?? 0)).slice(0, LIMIT).map(e => e.path));
      })
      .catch(() => { if (alive) setPaths([]); });
    return () => { alive = false; };
  }, [rpc]));

  if (paths.length === 0) return null;
  const size = Math.floor((width - 40 - 2 * 8) / 3);
  return <View style={{ gap: 10 }}>
    <Text style={{ fontSize: 20, fontWeight: '700', color: colors.label }}>Images</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {paths.map(path => <Pressable key={path} accessibilityRole="imagebutton" accessibilityLabel="Show full screen"
        onPress={() => router.push({ pathname: '/viewer', params: { path } })}
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
        <Image source={{ uri: url(path), headers }} contentFit="cover" recyclingKey={path}
          style={{ width: size, height: size, borderRadius: 10, backgroundColor: colors.secondaryBackground }} />
      </Pressable>)}
    </View>
  </View>;
}
