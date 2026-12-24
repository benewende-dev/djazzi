import { Appearance, Platform } from 'react-native';

// DJAZZI(24/12/2026): the browser's Appearance only reads the system's scheme:
// choosing « Light » or « Dark » failed there. This keeps the choice, and tells
// every screen (useColorScheme listens to the same Appearance).

type Scheme = 'light' | 'dark';
type Listener = Parameters<typeof Appearance.addChangeListener>[0];

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const system = Appearance.getColorScheme.bind(Appearance);
  const listeners = new Set<Listener>();
  let chosen: Scheme | null = null;
  const current = (): Scheme => chosen ?? (system() === 'dark' ? 'dark' : 'light');
  const tell = () => {
    document.documentElement.style.colorScheme = current();
    for (const listener of [...listeners]) listener({ colorScheme: current() });
  };
  Appearance.getColorScheme = current;
  Appearance.addChangeListener = listener => {
    listeners.add(listener);
    return { remove: () => { listeners.delete(listener); } } as ReturnType<typeof Appearance.addChangeListener>;
  };
  Appearance.setColorScheme = scheme => { chosen = scheme === 'light' || scheme === 'dark' ? scheme : null; tell(); };
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!chosen) tell(); });
}
