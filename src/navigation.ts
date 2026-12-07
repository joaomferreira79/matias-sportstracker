import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';

export type TabParamList = {
  Home: undefined;
  Agenda: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Event: { id: string };
  EventForm: { id?: string; day?: string } | undefined;
  /** Mapa em ecrã inteiro: os "Vou" do período (por omissão, o fim-de-semana). */
  Map: { start?: string; end?: string; focus?: string } | undefined;
  Discover: undefined;
};

export type RootNav = NativeStackNavigationProp<RootStackParamList>;

export function useRootNav(): RootNav {
  return useNavigation<RootNav>();
}

export function useGo() {
  const nav = useRootNav();
  return {
    event: (id: string) => nav.navigate('Event', { id }),
    tab: (screen: keyof TabParamList) => nav.navigate('Tabs', { screen }),
    newEvent: (day?: string) => nav.navigate('EventForm', day ? { day } : undefined),
    editEvent: (id: string) => nav.navigate('EventForm', { id }),
    map: (params?: { start?: string; end?: string; focus?: string }) => nav.navigate('Map', params),
    discover: () => nav.navigate('Discover'),
  };
}
