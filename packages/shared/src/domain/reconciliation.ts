import type { IsoDate } from '../dates';
import type { ReconSystem } from '../enums';

export interface ReconCell {
  night: IsoDate;
  /** Remaining quota per Booking Manager */
  bookingManager: number;
  ycs: number | null;
  eazy: number | null;
}

export type ReconIssueKind = 'overbooking' | 'eazy_diff' | 'unsold';

export interface ReconIssue {
  kind: ReconIssueKind;
  roomTypeId: string;
  night: IsoDate;
  system: ReconSystem;
  value: number;
  bookingManager: number;
  /** value − bookingManager */
  diff: number;
}

const ORDER: Record<ReconIssueKind, number> = { overbooking: 0, eazy_diff: 1, unsold: 2 };

/**
 * diff = value − BM. YCS positive → overbooking risk, negative → unsold.
 * Any Eazy difference is flagged (quota used outside the system).
 */
export function reconIssues(groups: { roomTypeId: string; cells: ReconCell[] }[]): ReconIssue[] {
  const out: ReconIssue[] = [];
  for (const g of groups) {
    for (const c of g.cells) {
      const bm = Math.max(0, c.bookingManager);
      if (c.ycs !== null && c.ycs !== bm) {
        out.push({
          kind: c.ycs > bm ? 'overbooking' : 'unsold',
          roomTypeId: g.roomTypeId,
          night: c.night,
          system: 'ycs',
          value: c.ycs,
          bookingManager: bm,
          diff: c.ycs - bm,
        });
      }
      if (c.eazy !== null && c.eazy !== bm) {
        out.push({
          kind: 'eazy_diff',
          roomTypeId: g.roomTypeId,
          night: c.night,
          system: 'eazy',
          value: c.eazy,
          bookingManager: bm,
          diff: c.eazy - bm,
        });
      }
    }
  }
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.night.localeCompare(b.night));
}
