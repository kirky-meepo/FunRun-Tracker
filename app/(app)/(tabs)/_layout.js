// Tab navigator. Runners: Events, My runs, Prizes, Results, Profile.
// Organizers: Overview, Events, Scan, Results, Accounts, Profile.
// Bottom bar on phones, left sidebar from 768 px.
import { Tabs } from 'expo-router';
import {
  CalendarDays,
  Compass,
  Gift,
  LayoutDashboard,
  ScanLine,
  Ticket,
  Timer,
  Trophy,
  User,
  Users,
} from '../../../components/icons';
import { useWindowDimensions } from 'react-native';
import { BottomTabBar, SideTabBar } from '../../../components/TabBar';
import { useAuth } from '../../../lib/auth';
import { colors, motion, wideBreakpoint } from '../../../lib/theme';

function tabIcon(Icon) {
  return function TabIcon({ color, size }) {
    return <Icon size={size} color={color} />;
  };
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const { isOrganizer } = useAuth();
  const isWide = width >= wideBreakpoint;

  return (
    <Tabs
      tabBar={(props) => (isWide ? <SideTabBar {...props} /> : <BottomTabBar {...props} />)}
      screenOptions={{
        headerShown: false,
        tabBarPosition: isWide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: colors.canvas },
        // Tab switch: 250 ms fade.
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: motion.tab } },
      }}
    >
      {/* Runner tabs. Organizers are redirected to Overview. */}
      <Tabs.Protected guard={!isOrganizer} redirectTo="/overview">
        <Tabs.Screen name="index" options={{ title: 'Events', tabBarIcon: tabIcon(Compass) }} />
        <Tabs.Screen name="my-runs" options={{ title: 'My runs', tabBarIcon: tabIcon(Ticket) }} />
        <Tabs.Screen name="prizes" options={{ title: 'Prizes', tabBarIcon: tabIcon(Gift) }} />
        <Tabs.Screen name="results" options={{ title: 'Results', tabBarIcon: tabIcon(Trophy) }} />
      </Tabs.Protected>

      {/* Organizer tabs. Runners are redirected to Events. */}
      <Tabs.Protected guard={isOrganizer} redirectTo="/">
        <Tabs.Screen name="overview" options={{ title: 'Overview', tabBarIcon: tabIcon(LayoutDashboard) }} />
        <Tabs.Screen name="organizer" options={{ title: 'Events', tabBarIcon: tabIcon(CalendarDays) }} />
        <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarIcon: tabIcon(ScanLine) }} />
        <Tabs.Screen name="encode-results" options={{ title: 'Results', tabBarIcon: tabIcon(Timer) }} />
        <Tabs.Screen name="accounts" options={{ title: 'Accounts', tabBarIcon: tabIcon(Users) }} />
      </Tabs.Protected>

      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon(User) }} />
    </Tabs>
  );
}
