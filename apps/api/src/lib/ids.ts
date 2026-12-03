// Prefixed ULIDs: bk_01J…
const ENC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulid(time = Date.now()): string {
  let t = time;
  let ts = '';
  for (let i = 0; i < 10; i++) {
    ts = ENC[t % 32] + ts;
    t = Math.floor(t / 32);
  }
  const rnd = crypto.getRandomValues(new Uint8Array(16));
  let r = '';
  for (const b of rnd) r += ENC[b % 32];
  return ts + r;
}

export type IdPrefix =
  | 'bk'
  | 'ev'
  | 'gs'
  | 'rt'
  | 'qa'
  | 'ch'
  | 'er'
  | 'se'
  | 'rm'
  | 'cr'
  | 'ej'
  | 'po'
  | 'pa'
  | 're'
  | 'us'
  | 'ro'
  | 'au'
  | 'nt'
  | 'ie';

export const newId = (prefix: IdPrefix) => `${prefix}_${ulid()}`;
