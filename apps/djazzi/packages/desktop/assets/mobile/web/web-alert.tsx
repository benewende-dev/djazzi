import { useEffect, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, View, type AlertButton } from 'react-native';

import { useColors } from '@/theme/colors';
import { say } from '@/lib/say';

// DJAZZI(24/12/2026): React Native's Alert does nothing in a browser: every
// question of the app (« Unpair this phone? », the appearance, an error) stayed
// silent there. This draws them, once for all the screens. The phone keeps its
// own system windows.

type Asked = { title: string; message?: string; buttons: AlertButton[] };
let show: ((asked: Asked) => void) | null = null;

if (Platform.OS === 'web') {
  Alert.alert = (title, message, buttons) => show?.({ title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }] });
}

export function WebAlert() {
  const colors = useColors();
  const [queue, setQueue] = useState<Asked[]>([]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    show = asked => setQueue(all => [...all, asked]);
    return () => { show = null; };
  }, []);
  const asked = queue[0];
  if (!asked) return null;
  const answer = (button?: AlertButton) => { setQueue(all => all.slice(1)); button?.onPress?.(); };
  const cancel = asked.buttons.find(b => b.style === 'cancel');
  // Outside a choice, a tap beside the window only closes what can be cancelled or merely says « OK ».
  const beside = () => { if (cancel || asked.buttons.length === 1) answer(cancel); };
  return <Modal transparent visible animationType="none" onRequestClose={beside}>
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={say('Close the menu')} onPress={beside} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View accessibilityRole="alert" style={{ width: '100%', maxWidth: 340, maxHeight: '80%', padding: 10, borderRadius: 24, backgroundColor: colors.secondaryBackground, borderWidth: 1, borderColor: colors.separator }}>
        <ScrollView style={{ flexGrow: 0 }}>
          <View style={{ padding: 12, gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', color: colors.label }}>{asked.title}</Text>
            {!!asked.message && <Text style={{ fontSize: 15, lineHeight: 21, color: colors.secondaryLabel }}>{asked.message}</Text>}
          </View>
          {asked.buttons.map((b, i) => <Pressable key={i} accessibilityRole="button" onPress={() => answer(b)}
            style={({ pressed }) => ({ minHeight: 46, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 14, backgroundColor: pressed ? colors.background : 'transparent' })}>
            <Text style={{ fontSize: 16, color: b.style === 'destructive' ? colors.destructive : b.style === 'cancel' ? colors.secondaryLabel : colors.label }}>{b.text ?? 'OK'}</Text>
          </Pressable>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}
