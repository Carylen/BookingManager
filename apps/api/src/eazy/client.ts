// Eazy Hospitality member-portal client. READ-ONLY: it logs in, reads tickets,
// searches rooms, and loads the checkout form. It never POSTs /cek/checkout
// (that is the only step that consumes a ticket) — booking stays a human action.
import {
  type EazyRoom,
  type QuotaNumbers,
  isLoggedIn,
  isUnauthorized,
  parseCheckoutMaxTickets,
  parseQuota,
  parseRooms,
} from './parse';

export interface EazyConfig {
  baseUrl: string; // https://eazyhospitality.com
  email: string;
  password: string;
  propertyId: number; // 5 = Anagata Tanjung Benoa
  /** description sent as hidden field on search; harmless if blank */
  propertyName?: string;
  /** Debug hook: called with each response's raw HTML (for maintaining the parser) */
  onResponse?: (path: string, html: string) => void;
}

/** Minimal cookie jar: ci_session rotates on every response, so we re-read it each time. */
class CookieJar {
  private jar = new Map<string, string>();
  apply(headers: Headers) {
    const cookie = [...this.jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
    if (cookie) headers.set('cookie', cookie);
  }
  store(res: Response) {
    // Workers/undici expose getSetCookie(); fall back to single header
    const raw: string[] =
      typeof (res.headers as { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (res.headers as { getSetCookie: () => string[] }).getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')!]
          : [];
    for (const line of raw) {
      const [pair] = line.split(';');
      const eq = pair!.indexOf('=');
      if (eq > 0) this.jar.set(pair!.slice(0, eq).trim(), pair!.slice(eq + 1).trim());
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class EazyError extends Error {
  constructor(
    message: string,
    public kind: 'login' | 'session' | 'not_found' | 'network',
  ) {
    super(message);
  }
}

export class EazyClient {
  private jar = new CookieJar();
  private loggedIn = false;
  constructor(private cfg: EazyConfig) {}

  private async request(
    path: string,
    init: RequestInit & { form?: Record<string, string> } = {},
  ): Promise<{ status: number; url: string; html: string }> {
    const headers = new Headers(init.headers);
    headers.set('user-agent', 'Mozilla/5.0 (compatible; BookingManager/1.0)');
    this.jar.apply(headers);
    let body = init.body;
    if (init.form) {
      headers.set('content-type', 'application/x-www-form-urlencoded');
      body = new URLSearchParams(init.form).toString();
    }
    // The marketing host sometimes drops the first connection; retry once.
    let res: Response | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        res = await fetch(`${this.cfg.baseUrl}${path}`, { ...init, headers, body, redirect: 'manual' });
        break;
      } catch (e) {
        if (attempt === 1) throw new EazyError(`network: ${String(e)}`, 'network');
        await sleep(600);
      }
    }
    this.jar.store(res!);
    const html = await res!.text();
    this.cfg.onResponse?.(path, html);
    await sleep(600); // be gentle: 0.5–1s between requests
    return { status: res!.status, url: res!.headers.get('location') ?? path, html };
  }

  /** POST /login/logpros. Success = redirect target is "/", failure = "/login". */
  async login(): Promise<void> {
    await this.request('/login'); // seed ci_session
    const res = await this.request('/login/logpros', {
      method: 'POST',
      form: { email: this.cfg.email, password: this.cfg.password, loginSubmit: '1' },
    });
    // Verify via /home rather than the redirect code (both are 303)
    const home = await this.request('/home');
    if (isUnauthorized(home.html) || !isLoggedIn(home.html)) {
      throw new EazyError(
        res.url.includes('/login') ? 'Kredensial Eazy salah' : 'Login Eazy gagal diverifikasi',
        'login',
      );
    }
    this.loggedIn = true;
  }

  private async getAuthed(path: string, init?: RequestInit & { form?: Record<string, string> }) {
    if (!this.loggedIn) await this.login();
    let r = await this.request(path, init);
    if (isUnauthorized(r.html)) {
      // Session expired mid-run: log in again once
      this.loggedIn = false;
      await this.login();
      r = await this.request(path, init);
      if (isUnauthorized(r.html)) throw new EazyError('Sesi Eazy tidak bisa dipertahankan', 'session');
    }
    return r;
  }

  /** Reads Owned/Used/Entrusted/Available tickets from My Property. */
  async getQuota(): Promise<QuotaNumbers> {
    const r = await this.getAuthed('/myproperty');
    const q = parseQuota(r.html);
    if (!q) throw new EazyError('Gagal membaca sisa tiket di My Property', 'not_found');
    return q;
  }

  /** POST /cek/room — room types with member prices and availability. No ticket cost. */
  async searchRooms(input: {
    checkIn: string;
    checkOut: string;
    rooms?: number;
    adults?: number;
    children?: number;
  }): Promise<EazyRoom[]> {
    const r = await this.getAuthed('/cek/room', {
      method: 'POST',
      form: {
        start_date: input.checkIn,
        end_date: input.checkOut,
        room_count: String(input.rooms ?? 1),
        adult: String(input.adults ?? 2), // singular field name, intentional
        children: String(input.children ?? 0),
        prdproj: String(this.cfg.propertyId),
        prdprojnm: this.cfg.propertyName ?? '',
        prdprojloc: '',
      },
    });
    return parseRooms(r.html);
  }

  /**
   * GET /cek/checkout/{roomId} — loads the booking form (does NOT submit it).
   * Returns the ticket-max guard so callers can confirm the room is bookable.
   */
  async loadCheckout(roomId: number): Promise<{ maxTickets: number | null; checkoutUrl: string }> {
    const r = await this.getAuthed(`/cek/checkout/${roomId}`);
    if (isUnauthorized(r.html)) throw new EazyError('Checkout tidak bisa dibuka', 'session');
    return {
      maxTickets: parseCheckoutMaxTickets(r.html),
      checkoutUrl: `${this.cfg.baseUrl}/cek/checkout/${roomId}`,
    };
  }
}
