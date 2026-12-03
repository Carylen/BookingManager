// Pure HTML parsers for the Eazy member portal (eazyhospitality.com).
// The portal serves ready-made HTML (no JSON API), so we read HTML. Structure per docs/eazy recon.
// Tolerant regex parsing with explicit assumptions; unit-tested with synthetic fixtures.

/** An unauthenticated/expired session renders a tiny "Unauthorized Access" page (~3.7 KB) */
export const isUnauthorized = (html: string) =>
  /unauthorized access/i.test(html) ||
  (html.length < 6000 && /href="[^"]*\/login"/i.test(html) && !/sign ?out/i.test(html));

/** After login the home nav shows My Property / Sign Out instead of a Login button */
export const isLoggedIn = (html: string) => /sign ?out/i.test(html) && !/>\s*login\s*</i.test(html);

export interface QuotaNumbers {
  owned: number;
  used: number;
  entrusted: number;
  available: number;
}

const intOf = (s: string | undefined) => {
  const n = Number((s ?? '').replace(/[^\d-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/**
 * My Property shows four numbers per property. We locate the block for the given
 * property id (the page keys inputs by `numberInput<id>` / `id_project<id>`), then
 * read the four labelled figures near it. Labels vary, so we match on keywords.
 */
export function parseQuota(html: string): QuotaNumbers | null {
  // Grab labelled numbers anywhere: "Owned 10", "Used 3", "Entrusted 0", "Available 7"
  const pick = (label: RegExp) => {
    const m = html.match(label);
    return m ? intOf(m[1]) : null;
  };
  const owned = pick(/owned[^0-9-]{0,40}?(-?\d+)/i);
  const used = pick(/used[^0-9-]{0,40}?(-?\d+)/i);
  const entrusted = pick(/entrust\w*[^0-9-]{0,40}?(-?\d+)/i);
  const available = pick(/available[^0-9-]{0,40}?(-?\d+)/i);
  if (owned === null && available === null) return null;
  return { owned: owned ?? 0, used: used ?? 0, entrusted: entrusted ?? 0, available: available ?? 0 };
}

export interface EazyRoom {
  roomId: number;
  name: string;
  strikePrice: number | null;
  memberPrice: number | null;
  available: number | null;
  checkoutPath: string;
}

const rupiah = (s: string | undefined) => {
  if (!s) return null;
  const n = Number(s.replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * `POST /cek/room` returns one card per room type, each with
 * `<a href="/cek/checkout/{roomId}">Book Now</a>`. We split on those anchors and
 * read the surrounding card for name, prices and availability.
 */
export function parseRooms(html: string): EazyRoom[] {
  const rooms: EazyRoom[] = [];
  const anchorRe = /href="([^"]*\/cek\/checkout\/(\d+))"/gi;
  const anchors: { path: string; id: number; index: number }[] = [];
  let m: RegExpExecArray | null;
  m = anchorRe.exec(html);
  while (m) {
    anchors.push({ path: m[1]!, id: Number(m[2]), index: m.index });
    m = anchorRe.exec(html);
  }
  anchors.forEach((a, i) => {
    // Card text = from previous anchor (or far enough back for the first card) up to this anchor.
    // Verified against live HTML: the room name sits ~3.6 KB before the Book Now anchor.
    const start = i === 0 ? Math.max(0, a.index - 6000) : anchors[i - 1]!.index;
    const card = html.slice(start, a.index);
    // "Rp. 1.900.000" (space after dot) and "Rp.1.235.000" (no space) both occur on the live site
    const prices = [...card.matchAll(/(?:rp|idr)\.?\s*([\d.,]+)/gi)]
      .map((x) => rupiah(x[1]))
      .filter((n): n is number => n !== null);
    // Live markup strikes the old price via inline style, not a <del>/<s>/<strike> tag
    const strike =
      card.match(/<span[^>]*line-through[^>]*>\s*(?:rp|idr)?\.?\s*([\d.,]+)/i) ??
      card.match(/<(?:del|s|strike)[^>]*>\s*(?:rp|idr)?\.?\s*([\d.,]+)/i);
    // "8 rooms available" (number before) or "available: 8" (number after)
    const avail =
      card.match(/(\d+)\s*(?:rooms?|kamar)[^0-9]{0,20}?(?:available|tersedia|left)/i) ??
      card.match(/(?:available|tersedia|left)[^0-9]{0,20}(\d+)/i);
    // Name: last heading-ish text in the card
    const nameMatch = [
      ...card.matchAll(/<(?:h[1-6]|strong|b|td|span)[^>]*>\s*([A-Za-z][A-Za-z &'-]{2,40}?)\s*</gi),
    ].map((x) => x[1]!.trim());
    const name =
      nameMatch.reverse().find((n) => /room|suite|deluxe|premium|family|villa/i.test(n)) ??
      nameMatch.at(-1) ??
      `Room ${a.id}`;
    const strikeVal = strike ? rupiah(strike[1]) : null;
    const member = prices.find((p) => p !== strikeVal) ?? prices[0] ?? null;
    rooms.push({
      roomId: a.id,
      name,
      strikePrice: strikeVal ?? (prices.length > 1 ? Math.max(...prices) : null),
      memberPrice: member,
      available: avail ? intOf(avail[1]) : null,
      checkoutPath: a.path,
    });
  });
  return rooms;
}

/** The checkout form's `free_night` max is the tickets-left guard (client-side only) */
export function parseCheckoutMaxTickets(html: string): number | null {
  const m =
    html.match(/name="free_night"[^>]*max="(\d+)"/i) ?? html.match(/max="(\d+)"[^>]*name="free_night"/i);
  return m ? Number(m[1]) : null;
}
