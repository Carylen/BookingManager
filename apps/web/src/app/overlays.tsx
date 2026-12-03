import { type ReactNode, createContext, useContext, useMemo, useState } from 'react';

export interface ManualPrefill {
  roomTypeId?: string;
  checkIn?: string;
  checkOut?: string;
}

interface State {
  booking: string | null;
  manual: ManualPrefill | null;
  quota: string | null;
  channel: string | null;
  newChannel: boolean;
  roomType: boolean;
  drawer: boolean;
}

const EMPTY: State = {
  booking: null,
  manual: null,
  quota: null,
  channel: null,
  newChannel: false,
  roomType: false,
  drawer: false,
};

interface Api extends State {
  openBooking: (id: string) => void;
  openManual: (prefill?: ManualPrefill) => void;
  openQuota: (roomTypeId: string) => void;
  openChannel: (id: string) => void;
  openNewChannel: () => void;
  openRoomType: () => void;
  setDrawer: (open: boolean) => void;
  closeAll: () => void;
  anyOpen: boolean;
}

const Ctx = createContext<Api | null>(null);

/** One overlay at a time: detail panel, manual booking, quota, channel modals, phone drawer */
export function OverlayProvider({ children }: { children: ReactNode }) {
  const [s, set] = useState<State>(EMPTY);
  // Stable action identities: effects may depend on them (e.g. close on route change)
  const actions = useMemo(
    () => ({
      openBooking: (id: string) => set({ ...EMPTY, booking: id }),
      openManual: (prefill: ManualPrefill = {}) => set({ ...EMPTY, manual: prefill }),
      openQuota: (id: string) => set({ ...EMPTY, quota: id }),
      openChannel: (id: string) => set({ ...EMPTY, channel: id }),
      openNewChannel: () => set({ ...EMPTY, newChannel: true }),
      openRoomType: () => set({ ...EMPTY, roomType: true }),
      setDrawer: (open: boolean) => set({ ...EMPTY, drawer: open }),
      closeAll: () => set(EMPTY),
    }),
    [],
  );
  const api = useMemo<Api>(
    () => ({
      ...s,
      ...actions,
      anyOpen: !!(s.booking || s.manual || s.quota || s.channel || s.newChannel || s.roomType || s.drawer),
    }),
    [s, actions],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useOverlays = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('OverlayProvider missing');
  return v;
};
