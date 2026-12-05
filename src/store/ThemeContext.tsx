import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ThemeMode, applyThemeMode, installThemeCss, isDarkActive, readThemeMode, saveThemeMode } from '../themeCss';

// O tema é aplicado por variáveis CSS (ver themeCss.ts); este contexto só
// expõe o modo escolhido e se o escuro está activo (o mapa precisa de saber).

interface ThemeCtx {
  mode: ThemeMode;
  dark: boolean;
  setMode: (m: ThemeMode) => void;
}

const Ctx = createContext<ThemeCtx>({ mode: 'auto', dark: false, setMode: () => {} });

// Aplicado no import do módulo, antes da primeira pintura (sem flash branco).
installThemeCss();
applyThemeMode(readThemeMode());

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(readThemeMode);
  const [dark, setDark] = useState(() => isDarkActive(readThemeMode()));

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    applyThemeMode(m);
    saveThemeMode(m);
    setDark(isDarkActive(m));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setDark(isDarkActive(mode));
      applyThemeMode(mode);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [mode]);

  const value = useMemo(() => ({ mode, dark, setMode }), [mode, dark, setMode]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useThemeMode() {
  return useContext(Ctx);
}
