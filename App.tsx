import './src/store/ThemeContext'; // aplica o tema antes da primeira pintura
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useThemeMode } from './src/store/ThemeContext';
import { EventsProvider, useTz } from './src/store/EventsContext';
import { PlanningProvider } from './src/store/PlanningContext';
import { useConflicts } from './src/store/useSelection';
import { usePlanning } from './src/store/PlanningContext';
import type { RootStackParamList, TabParamList } from './src/navigation';
import { Icon, type IconName } from './src/components/Icon';
import { TAB_BAR_HEIGHT } from './src/components/Screen';
import { ACCENT, ALERT, HAIRLINE, LABEL, TABBAR } from './src/theme';
import HomeScreen from './src/screens/HomeScreen';
import CalendarScreen from './src/screens/CalendarScreen';
import MapScreen from './src/screens/MapScreen';
import DiscoverScreen from './src/screens/DiscoverScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import EventDetailScreen from './src/screens/EventDetailScreen';
import EventFormScreen from './src/screens/EventFormScreen';
import { eventDay } from './src/utils/events';
import { addDays } from './src/utils/time';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const TABS: { name: keyof TabParamList; label: string; icon: IconName }[] = [
  { name: 'Home', label: 'Início', icon: 'home' },
  { name: 'Calendar', label: 'Calendário', icon: 'calendar' },
  { name: 'Map', label: 'Mapa', icon: 'map' },
  { name: 'Discover', label: 'Descobrir', icon: 'compass' },
  { name: 'Settings', label: 'Definições', icon: 'settings' },
];

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [],
  config: {
    screens: {
      Tabs: {
        screens: { Home: '', Calendar: 'calendario', Map: 'mapa', Discover: 'descobrir', Settings: 'definicoes' },
      },
      Event: 'evento/:id',
      EventForm: 'novo',
    },
  },
};

function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const conflicts = useConflicts();
  const { today } = usePlanning();
  const tz = useTz();
  const soonConflict = conflicts.list.some((c) => {
    const d = eventDay(c.a, tz);
    return d >= today && d <= addDays(today, 7);
  });
  return (
    <View style={[tb.bar, { paddingBottom: Math.max(insets.bottom, 6), height: TAB_BAR_HEIGHT + Math.max(insets.bottom, 6) }]} accessibilityRole="tablist">
      {state.routes.map((route, i) => {
        const meta = TABS.find((t) => t.name === route.name)!;
        const focused = state.index === i;
        const color = focused ? ACCENT : LABEL;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={meta.label}
            onPress={() => {
              const ev = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!focused && !ev.defaultPrevented) navigation.navigate(route.name);
            }}
            style={tb.item}
          >
            <View>
              <Icon name={meta.icon} size={24} color={color} strokeWidth={focused ? 2.2 : 1.8} />
              {meta.name === 'Home' && soonConflict ? <View style={tb.badge} /> : null}
            </View>
            <Text style={[tb.label, { color }]}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Tabs() {
  return (
    <Tab.Navigator tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, lazy: true }}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: 'Matias Sports' }} />
      <Tab.Screen name="Calendar" component={CalendarScreen} options={{ title: 'Calendário · Matias Sports' }} />
      <Tab.Screen name="Map" component={MapScreen} options={{ title: 'Mapa · Matias Sports' }} />
      <Tab.Screen name="Discover" component={DiscoverScreen} options={{ title: 'Descobrir · Matias Sports' }} />
      <Tab.Screen name="Settings" component={SettingsScreen} options={{ title: 'Definições · Matias Sports' }} />
    </Tab.Navigator>
  );
}

function Root() {
  const { dark } = useThemeMode();
  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: 'transparent', card: 'transparent', border: 'transparent' } };
  return (
    <NavigationContainer linking={linking} theme={navTheme} documentTitle={{ formatter: (o) => o?.title ?? 'Matias Sports' }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Event" component={EventDetailScreen} options={{ title: 'Evento · Matias Sports', animation: 'slide_from_right' }} />
        <Stack.Screen name="EventForm" component={EventFormScreen} options={{ title: 'Novo evento · Matias Sports', presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <EventsProvider>
          <PlanningProvider>
            <Root />
          </PlanningProvider>
        </EventsProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const tb = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    backgroundColor: TABBAR,
    borderTopWidth: 1,
    borderTopColor: HAIRLINE,
    paddingTop: 6,
    backdropFilter: 'saturate(180%) blur(20px)',
    WebkitBackdropFilter: 'saturate(180%) blur(20px)',
  } as any,
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', gap: 2, minHeight: 44 },
  label: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.1 },
  badge: { position: 'absolute', top: -1, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: ALERT, borderWidth: 1.5, borderColor: 'var(--ms-surface)' },
});
