import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useLedgerBadge } from '@/lib/ledger-badge-context';
import { useTheme } from '@/lib/theme';

export default function TabsLayout() {
  const { palette, fonts } = useTheme();
  const { unpaidCount } = useLedgerBadge();

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: palette.surfaceBgSheet },
        headerTintColor: palette.surfaceTextPrimary,
        headerTitleStyle: { fontFamily: fonts.sansSemiBold, fontSize: 17 },
        tabBarStyle: {
          backgroundColor: palette.surfaceBgSheet,
          borderTopColor: palette.surfaceBorderGrid,
          minHeight: 60,
          paddingTop: 4,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.sansMedium,
          fontSize: 11,
        },
        tabBarActiveTintColor: palette.accentPrimaryBg,
        tabBarInactiveTintColor: palette.surfaceTextMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Overview',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="receipt-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="unpaid"
        options={{
          title: 'Unpaid',
          tabBarBadge: unpaidCount > 0 ? unpaidCount : undefined,
          tabBarBadgeStyle: {
            backgroundColor: palette.feedbackWarningText,
            color: '#FFFFFF',
            fontFamily: fonts.monoSemiBold,
            fontSize: 11,
          },
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="time-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="wallets"
        options={{
          title: 'Wallets',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
