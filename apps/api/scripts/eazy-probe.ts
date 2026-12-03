// Safe, read-only probe of the Eazy portal: login → tickets → search → load checkout.
// It NEVER submits a booking (no POST /cek/checkout), so quota is not consumed.
// Usage (PowerShell):
//   $env:EAZY_EMAIL="you@example.com"; $env:EAZY_PASSWORD="…"; pnpm --filter @bm/api eazy:probe -- --in=2026-12-10 --out=2026-12-12
import { mkdirSync, writeFileSync } from 'node:fs';
import { EazyClient } from '../src/eazy/client';

const arg = (k: string, d?: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
// --dump saves raw HTML of each response to .wrangler/eazy-dump (gitignored) for fixing the parser
const dumpDir = process.argv.includes('--dump') ? '.wrangler/eazy-dump' : null;
if (dumpDir) mkdirSync(dumpDir, { recursive: true });
let n = 0;
const onResponse = dumpDir
  ? (path: string, html: string) => {
      n++;
      const safe = path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root';
      writeFileSync(`${dumpDir}/${String(n).padStart(2, '0')}-${safe}.html`, html);
    }
  : undefined;

async function main() {
  const email = process.env.EAZY_EMAIL;
  const password = process.env.EAZY_PASSWORD;
  if (!email || !password) {
    console.error('Set EAZY_EMAIL and EAZY_PASSWORD env vars first (never commit them).');
    process.exit(1);
  }
  const client = new EazyClient({
    baseUrl: (process.env.EAZY_BASE_URL ?? 'https://eazyhospitality.com').replace(/\/$/, ''),
    email,
    password,
    propertyId: Number(process.env.EAZY_PROPERTY_ID ?? arg('property', '5')),
    propertyName: 'Anagata Tanjung Benoa Bali',
    onResponse,
  });
  if (dumpDir) console.log(`Dumping raw HTML to ${dumpDir}/`);
  const checkIn = arg('in', '2026-12-10')!;
  const checkOut = arg('out', '2026-12-12')!;

  console.log('Logging in…');
  await client.login();
  console.log('OK. Reading tickets…');
  const quota = await client.getQuota();
  console.log('Tickets:', quota);

  console.log(`Searching rooms ${checkIn} → ${checkOut}…`);
  const rooms = await client.searchRooms({ checkIn, checkOut, rooms: 1, adults: 2 });
  for (const r of rooms)
    console.log(
      `  #${r.roomId} ${r.name} — member ${r.memberPrice ?? '?'} (was ${r.strikePrice ?? '-'}) · ${r.available ?? '?'} available`,
    );

  if (rooms[0]) {
    console.log(`Loading checkout for room ${rooms[0].roomId} (no booking submitted)…`);
    const co = await client.loadCheckout(rooms[0].roomId);
    console.log('  checkout:', co.checkoutUrl, '· ticket max:', co.maxTickets);
  }

  const after = await client.getQuota();
  console.log('Tickets after probe (must be unchanged):', after);
  if (after.available !== quota.available) console.error('WARNING: ticket count changed — investigate!');
  else console.log('Quota unchanged ✓ — probe is read-only.');
}

main().catch((e) => {
  console.error('Probe failed:', e);
  process.exit(1);
});
