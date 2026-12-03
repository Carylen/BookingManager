import type { IsoDate } from '../dates';

/** Greedy lane packing for calendar bars; always returns at least `minLanes` lanes */
export function packLanes<T extends { checkIn: IsoDate; checkOut: IsoDate }>(
  items: T[],
  minLanes: number,
): T[][] {
  const lanes: T[][] = Array.from({ length: Math.max(0, minLanes) }, () => []);
  const sorted = [...items].sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  for (const it of sorted) {
    let lane = lanes.find((L) => L.every((y) => y.checkOut <= it.checkIn || it.checkOut <= y.checkIn));
    if (!lane) {
      lane = [];
      lanes.push(lane);
    }
    lane.push(it);
  }
  return lanes;
}
