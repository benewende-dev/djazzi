import { Redirect } from 'expo-router';

import { WorkGate } from '@/components/work-gate';
import { useWebScreen, WebRoutines } from '@/components/djazzi-web-pages';

// DJAZZI(24/12/2026): on the phone the routines are « Repeats », on the tasks'
// page (tab-todo.tsx). This address stays for the browser and old links.
export default function RoutinesScreen() {
  if (!useWebScreen()) return <Redirect href="/(tabs)/todo" />;
  return <WorkGate chrome={false}><WebRoutines /></WorkGate>;
}
