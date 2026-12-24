import { Tabs } from 'expo-router';
import { TopNavigation } from '@/components/top-navigation';
import { PillTabBar } from '@/components/djazzi-pill-tab-bar';

// DJAZZI(12/10/2026): keep the existing tab routes and their state.
// DJAZZI(24/12/2026): the bar at the foot has three icons, the home, Djazzi
// Bots and « More » (pill-tab-bar.tsx); « More » opens the other pages.
export default function TabsLayout() {
  return <Tabs tabBar={(props) => <PillTabBar {...props} />} screenOptions={{ headerShown: false }} backBehavior="history">
    <Tabs.Screen name="home" options={{ title: 'Djazzi' }} />
    <Tabs.Screen name="spaces" options={{ title: 'Groups' }} />
    <Tabs.Screen name="todo" options={{ title: 'Tasks' }} />
    <Tabs.Screen name="more" options={{ title: 'More' }} />
    <Tabs.Screen name="email" options={{ title: 'Email' }} />
    <Tabs.Screen name="meetings" options={{ title: 'Meetings', headerShown: true, header: () => <TopNavigation mode="work" /> }} />
  </Tabs>;
}
