import './src/store/ThemeContext'; // aplica o tema antes da primeira pintura
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer, DefaultTheme, DarkTheme, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useThemeMode } from './src/store/ThemeContext';
import { EventsProvider } from './src/store/EventsContext';
import { PlanningProvider } from './src/store/PlanningContext';
import type { RootStackParamList } from './src/navigation';
import HomeScreen from './src/screens/HomeScreen';
import AgendaScreen from './src/screens/AgendaScreen';
import MapScreen from './src/screens/MapScreen';
import DiscoverScreen from './src/screens/DiscoverScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import SourceScreen from './src/screens/SourceScreen';
import EventDetailScreen from './src/screens/EventDetailScreen';
import EventFormScreen from './src/screens/EventFormScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: [],
  config: {
    screens: {
      Home: '',
      Agenda: 'agenda',
      Settings: 'definicoes',
      Source: 'fonte/:id',
      Event: 'evento/:id',
      EventForm: 'novo',
      Map: 'mapa',
      Discover: 'descobrir',
    },
  },
};
function Root() {
  const { dark } = useThemeMode();
  const base = dark ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: 'transparent', card: 'transparent', border: 'transparent' } };
  return (
    <NavigationContainer linking={linking} theme={navTheme} documentTitle={{ formatter: (o) => o?.title ?? 'Matias Sports' }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'Matias Sports' }} />
        <Stack.Screen name="Agenda" component={AgendaScreen} options={{ title: 'Agenda · Matias Sports', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Definições · Matias Sports', animation: 'slide_from_right' }} />
        <Stack.Screen name="Source" component={SourceScreen} options={{ title: 'Fonte · Matias Sports', animation: 'slide_from_right' }} />
        <Stack.Screen name="Event" component={EventDetailScreen} options={{ title: 'Evento · Matias Sports', animation: 'slide_from_right' }} />
        <Stack.Screen name="Map" component={MapScreen} options={{ title: 'Mapa · Matias Sports', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="Discover" component={DiscoverScreen} options={{ title: 'Descobrir · Matias Sports', animation: 'slide_from_right' }} />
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
