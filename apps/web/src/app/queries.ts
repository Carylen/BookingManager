import type { MetaDto, Permission, SummaryDto } from '@bm/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errMsg } from '../lib/api';
import { useFlash } from './flash';

/** Doc: polling every 15 s is enough at this scale */
export const POLL_MS = 15_000;

export const useMeta = () =>
  useQuery({ queryKey: ['meta'], queryFn: () => api.get<MetaDto>('/meta'), refetchInterval: POLL_MS });

export const useSummary = () =>
  useQuery({
    queryKey: ['summary'],
    queryFn: () => api.get<SummaryDto>('/summary'),
    refetchInterval: POLL_MS,
  });

export function useCan(p: Permission) {
  const { data } = useMeta();
  return !!data?.me.permissions.includes(p);
}

/**
 * Mutation that refreshes all data afterwards (small app, cheap queries)
 * and reports errors through the flash bar.
 */
export function useAction<TVars, TRes>(
  fn: (v: TVars) => Promise<TRes>,
  onDone?: (res: TRes, v: TVars) => void,
) {
  const qc = useQueryClient();
  const flash = useFlash();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (res, v) => {
      await qc.invalidateQueries();
      onDone?.(res, v);
    },
    onError: (e) => flash(errMsg(e), true),
  });
}

export const useAck = () => {
  const flash = useFlash();
  return useAction(
    (id: string) => api.post(`/bookings/${id}/ack`),
    () => flash('Ditandai dilihat · pengingat dihentikan'),
  );
};
