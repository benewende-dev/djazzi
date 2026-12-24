import { router, usePathname, useSegments } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, FlatList, Keyboard, KeyboardAvoidingView, Modal, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { baarasseurs as team } from '@x/shared';

import { BaarasseurAvatar, useBaarasseurs } from '@/lib/baarasseurs';
import { useChats, type ChatEntry } from '@/lib/chats';
import { searchKey } from '@/lib/team-directory';
import { DjazziBotsGlyph } from '@/components/djazzi-bots-glyph';
import { goPlace, useLastBot, type Place } from '@/components/djazzi-pill-tab-bar';
import { RoundButton, tap, useSoft } from '@/components/djazzi-soft';
import { useWebWide } from '@/components/djazzi-web-frame';
import { useColors } from '@/theme/colors';
import { __djazziT as translate } from '@/djazzi-i18n/mobile/runtime';

// DJAZZI(24/12/2026): the menu on the left, short (mockup « Téléphone
// simplifié », claude.ai/artifact/7KLR9ZRXNCnyzYPVXZVr9M): the three places of
// the bar at the foot, then the chats, then « New », the search and the
// settings. The pages it used to list are on « More », the account and the
// plan in the settings. It opens from the left since 23/11/2026.

type Path = Parameters<typeof router.push>[0];

/** Recent chats shown; the search looks through all of them. */
const RECENT = 30;

/** The round button that opens the menu, with the menu itself. */
export function MenuButton() {
  const webWide = useWebWide();
  const [open, setOpen] = useState(false);
  // In the browser on a wide screen, the sidebar is already there (djazzi-web-frame.tsx).
  if (webWide) return <View style={{ width: 46, height: 46 }} />;
  return <>
    <RoundButton icon="sf:line.3.horizontal" label="Open the menu" onPress={() => { Keyboard.dismiss(); setOpen(true); }} />
    <SideMenu open={open} onClose={() => setOpen(false)} />
  </>;
}

function SideMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const panel = Math.min(340, Math.round(width * 0.86));
  const slide = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(open);

  useEffect(() => {
    if (open) setShown(true);
    Animated.timing(slide, { toValue: open ? 1 : 0, duration: open ? 220 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true })
      .start(({ finished }) => { if (finished && !open) setShown(false); });
  }, [open, slide]);

  if (!shown) return null;
  return <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
    <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', opacity: slide }}>
      <Pressable accessibilityRole="button" accessibilityLabel={translate('Close the menu')} onPress={onClose} style={{ flex: 1 }} />
    </Animated.View>
    <Animated.View accessibilityViewIsModal style={{
      position: 'absolute', top: 0, bottom: 0, left: 0, width: panel,
      backgroundColor: colors.background, borderTopRightRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden',
      transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-panel, 0] }) }],
    }}>
      <MenuContent onClose={onClose} />
    </Animated.View>
  </Modal>;
}

/** Mounted only while the menu shows: a closed menu reads and searches nothing. */
function MenuContent({ onClose }: { onClose: () => void }) {
  const colors = useColors();
  const soft = useSoft();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const onTabs = (useSegments()[0] as string | undefined) === '(tabs)';
  const { entries, refresh } = useChats();
  const { team: agents } = useBaarasseurs();
  const { bot, waiting: botWaiting } = useLastBot();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => { void refresh(); }, [refresh]);

  const byId = useMemo(() => new Map((agents ?? []).map(b => [b.id, b])), [agents]);
  const needle = searchKey(query);
  const found = useMemo(() => needle
    ? entries.filter(e => searchKey(`${e.title ?? ''} ${byId.get(team.baarasseurIdOf(e.lastAgentId) ?? '')?.name ?? ''}`).includes(needle))
    : entries.slice(0, RECENT), [entries, needle, byId]);

  const go = (path: Path) => { onClose(); router.push(path); };
  const openChat = (entry: ChatEntry) => {
    const b = byId.get(team.baarasseurIdOf(entry.lastAgentId) ?? '');
    tap();
    go({ pathname: '/chat', params: { id: entry.sessionId, ...(b ? { agent: team.baarasseurAgentId(b.id) } : {}) } });
  };

  const current: Place | null = pathname === '/home' ? 'home' : pathname === '/baarasseurs' ? 'bots' : pathname === '/more' ? 'more' : null;
  const places: Array<{ id: Place; label: string; icon: ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Image source="sf:house" style={{ width: 24, height: 24 }} tintColor={colors.label} /> },
    { id: 'bots', label: 'Djazzi Bots', icon: bot ? <BaarasseurAvatar b={bot} size={25} /> : <DjazziBotsGlyph size={24} color={colors.label} /> },
    { id: 'more', label: 'More', icon: <Image source="sf:square.grid.2x2" style={{ width: 24, height: 24 }} tintColor={colors.label} /> },
  ];

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
    <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 14 }}>
      {searching ? <View style={{ height: 50, borderRadius: 25, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, backgroundColor: colors.secondaryBackground }}>
        <Image source="sf:magnifyingglass" style={{ width: 17, height: 17 }} tintColor={colors.secondaryLabel} />
        <TextInput autoFocus value={query} onChangeText={setQuery} placeholder={translate('Search your chats')} placeholderTextColor={colors.tertiaryLabel}
          returnKeyType="search" style={{ flex: 1, height: 50, fontSize: 16, color: colors.label }} />
        <Pressable accessibilityRole="button" accessibilityLabel={translate('Close the search')} hitSlop={12} onPress={() => { setQuery(''); setSearching(false); }}>
          <Image source="sf:xmark" style={{ width: 15, height: 15 }} tintColor={colors.secondaryLabel} />
        </Pressable>
      </View> : places.map(place => {
        const active = current === place.id;
        const waiting = place.id === 'bots' && botWaiting;
        return <Pressable key={place.id} accessibilityRole="button" accessibilityState={{ selected: active }}
          accessibilityHint={waiting ? translate('Waiting for your approval') : undefined}
          onPress={() => { tap(); onClose(); if (!active) goPlace(place.id, onTabs); }}
          style={({ pressed }) => ({ minHeight: 54, borderRadius: 18, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: active || pressed ? colors.secondaryBackground : 'transparent' })}>
          <View style={{ width: 25, alignItems: 'center' }}>{place.icon}</View>
          <Text style={{ flex: 1, fontSize: 20, fontWeight: '500', color: colors.label }}>{translate(place.label)}</Text>
          {waiting ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: soft.orange }} /> : null}
        </Pressable>;
      })}
    </View>

    <FlatList data={found} keyExtractor={e => e.sessionId} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }}
      contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 12 }}
      ListHeaderComponent={found.length ? <Text accessibilityRole="header" style={{ paddingHorizontal: 14, paddingTop: 22, paddingBottom: 6, fontSize: 14, fontWeight: '500', color: colors.tertiaryLabel }}>{needle ? translate('Conversations found') : translate('Chats')}</Text> : null}
      ListEmptyComponent={needle ? <Text style={{ padding: 14, fontSize: 15, color: colors.secondaryLabel }}>No conversation found</Text> : null}
      renderItem={({ item }) => {
        const waiting = item.latestTurnStatus === 'suspended';
        return <Pressable accessibilityRole="button" onPress={() => openChat(item)}
          accessibilityHint={waiting ? translate('Waiting for your approval') : undefined}
          style={({ pressed }) => ({ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? colors.secondaryBackground : 'transparent' })}>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 17, color: colors.label }}>{item.title || translate('New chat')}</Text>
          {waiting ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: soft.orange }} /> : null}
        </Pressable>;
      }} />

    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, paddingHorizontal: 18, paddingBottom: Math.max(insets.bottom, 14) }}>
      <Pressable accessibilityRole="button" accessibilityLabel={translate('New chat')} onPress={() => { tap(); go({ pathname: '/chat', params: { id: '' } }); }}
        style={({ pressed }) => ({ height: 52, borderRadius: 26, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: soft.orange, opacity: pressed ? 0.8 : 1 })}>
        <Image source="sf:square.and.pencil" style={{ width: 19, height: 19 }} tintColor={soft.onOrange} />
        <Text style={{ fontSize: 17, fontWeight: '600', color: soft.onOrange }}>{translate('New')}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', height: 52, borderRadius: 26, paddingHorizontal: 4, alignItems: 'center', backgroundColor: colors.secondaryBackground }}>
        <RoundButton plain icon="sf:magnifyingglass" label="Search your chats" onPress={() => { setQuery(''); setSearching(on => !on); }} />
        <RoundButton plain icon="sf:gearshape" label="Settings" onPress={() => go('/settings')} />
      </View>
    </View>
  </KeyboardAvoidingView>;
}
