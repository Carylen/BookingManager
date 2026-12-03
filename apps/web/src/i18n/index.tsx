import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { DICTS, type MsgKey } from './dict';

export type Locale = 'id' | 'en';
export const LOCALES: { value: Locale; label: string }[] = [
  { value: 'id', label: 'ID' },
  { value: 'en', label: 'EN' },
];

type Vars = Record<string, string | number>;
export type TFn = (key: MsgKey, vars?: Vars) => string;

const STORAGE_KEY = 'bm.locale';
const fill = (s: string, vars?: Vars) =>
  vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;

interface Api {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: TFn;
}
const Ctx = createContext<Api | null>(null);

function initial(): Locale {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'id' || saved === 'en') return saved;
  }
  return 'id';
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initial);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {}
  }, []);
  const t = useCallback<TFn>((key, vars) => fill(DICTS[locale][key] ?? DICTS.id[key] ?? key, vars), [locale]);
  const api = useMemo<Api>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useI18n(): Api {
  const v = useContext(Ctx);
  if (!v) throw new Error('LocaleProvider missing');
  return v;
}

/** Shorthand: const t = useT() */
export const useT = (): TFn => useI18n().t;
