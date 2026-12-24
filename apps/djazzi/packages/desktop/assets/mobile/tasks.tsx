import { Redirect } from 'expo-router';

import { WebOr, WebTasks } from '@/components/djazzi-web-pages';

// DJAZZI(24/12/2026): the tasks and the routines are one page, a tab
// (tab-todo.tsx). This address stays for the browser's sidebar and old links.
const ToTasks = () => <Redirect href="/(tabs)/todo" />;

export default function TasksScreen() { return <WebOr web={WebTasks} phone={ToTasks} />; }
