import { Tabs } from 'expo-router';
import { TopNavigation } from '@/components/top-navigation';
import { PillTabBar } from '@/components/djazzi-pill-tab-bar';

// DJAZZI(12/10/2026): keep the existing tab routes and their state.
// DJAZZI(23/11/2026): the bar at the foot is back, as a pill (the founder's
// call, after the new Claude app): Djazzi, Groups, Tasks and Studio
// (pill-tab-bar.tsx); the menu on the left holds the rest (side-menu.tsx).
// DJAZZI(30/11/2026): the bar is now Djazzi, Email, Code and Djazzi Bots
// (soft-style mockup, claude.ai/artifact/2xeKbLgiwoHEKwbsLMRHUK); Groups and
// Tasks stay tabs, reached from the menu on the left.
export default function TabsLayout() {
  return <Tabs tabBar={(props) => <PillTabBar {...props} />} screenOptions={{ headerShown: false }} backBehavior="history">
    <Tabs.Screen name="home" options={{ title: 'Djazzi' }} />
    <Tabs.Screen name="spaces" options={{ title: 'Groups' }} />
    <Tabs.Screen name="todo" options={{ title: 'Tasks' }} />
    <Tabs.Screen name="more" options={{ title: 'Work' }} />
    <Tabs.Screen name="email" options={{ title: 'Email' }} />
    <Tabs.Screen name="meetings" options={{ title: 'Meetings', headerShown: true, header: () => <TopNavigation mode="work" /> }} />
  </Tabs>;
}
