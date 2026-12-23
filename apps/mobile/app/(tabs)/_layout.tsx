import { Tabs } from 'expo-router';
import { useTheme } from '@/lib/theme';

export default function TabsLayout() {
  const { palette } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.surfaceBgSheet },
        headerTintColor: palette.surfaceTextPrimary,
        tabBarStyle: {
          backgroundColor: palette.surfaceBgSheet,
          borderTopColor: palette.surfaceBorderGrid,
        },
        tabBarActiveTintColor: palette.accentPrimaryBg,
        tabBarInactiveTintColor: palette.surfaceTextMuted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Overview' }} />
      <Tabs.Screen name="unpaid" options={{ title: 'Unpaid' }} />
      <Tabs.Screen name="wallets" options={{ title: 'Wallets' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}
