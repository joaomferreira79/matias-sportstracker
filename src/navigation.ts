import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import type { Category } from './model/types';

export type RootStackParamList = {
  Home: undefined;
  /** highlight: id de um evento acabado de criar, para o mostrar na lista. */
  Agenda: { highlight?: string } | undefined;
  Settings: undefined;
  /** Página de uma fonte (Tomás, Benfica, F1, …). */
  Source: { id: Category };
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
    home: () => nav.navigate('Home'),
    agenda: () => nav.navigate('Agenda'),
    settings: () => nav.navigate('Settings'),
    source: (id: Category) => nav.navigate('Source', { id }),
    /** Volta atrás; se se entrou directamente pelo URL, vai para o Início. */
    back: () => (nav.canGoBack() ? nav.goBack() : nav.navigate('Home')),
    newEvent: (day?: string) => nav.navigate('EventForm', day ? { day } : undefined),
    editEvent: (id: string) => nav.navigate('EventForm', { id }),
    map: (params?: { start?: string; end?: string; focus?: string }) => nav.navigate('Map', params),
    discover: () => nav.navigate('Discover'),
  };
}
