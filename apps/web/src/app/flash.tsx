import { type ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Icon } from '../components/ui';

type Flash = { msg: string; error?: boolean; key: number } | null;
const Ctx = createContext<(msg: string, error?: boolean) => void>(() => {});

/** Bottom status message after an action ("Booking tersimpan …") */
export function FlashProvider({ children }: { children: ReactNode }) {
  const [flash, setFlash] = useState<Flash>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((msg: string, error?: boolean) => {
    setFlash({ msg, error, key: Date.now() });
  }, []);
  useEffect(() => {
    if (!flash) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 2800);
    return () => clearTimeout(timer.current);
  }, [flash]);
  return (
    <Ctx.Provider value={show}>
      {children}
      {flash && (
        <div key={flash.key} role="status" className={`flash glass drop${flash.error ? ' err-flash' : ''}`}>
          <Icon
            name={flash.error ? 'info' : 'check'}
            stroke={2.2}
            color={flash.error ? 'var(--red)' : 'var(--accent)'}
          />
          {flash.msg}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useFlash = () => useContext(Ctx);
