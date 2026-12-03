# Booking Manager

Menangkap setiap email konfirmasi Agoda dalam hitungan detik, mencatatnya sebagai booking terstruktur, dan memberi tahu pemilik lewat Telegram + alarm sampai dikonfirmasi — supaya tidak ada lagi booking tengah malam yang terlewat.

Spesifikasi lengkap: [`docs/Booking Manager — System Design.md`](docs/Booking%20Manager%20—%20System%20Design.md).
Aturan kerja untuk Claude Code: [`CLAUDE.md`](CLAUDE.md).

## Stack

Monorepo pnpm, TypeScript di semua lapisan, jalan di Cloudflare (free tier):

| Package | Isi |
|---|---|
| `apps/api` | Satu Cloudflare Worker: API Hono (`/api/*`), Email Worker, cron, sekaligus menyajikan SPA hasil build |
| `apps/web` | React + Vite SPA — TanStack Router + TanStack Query, UI dwibahasa (ID/EN) |
| `packages/db` | Schema Drizzle + migration untuk D1 (SQLite) |
| `packages/shared` | Skema Zod, tipe DTO API, enum, helper tanggal/uang, logika domain murni (sumber stok, komisi, rekonsiliasi) |

## Mulai cepat

```bash
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # isi minimal DEV_USER_EMAIL
pnpm db:migrate:local
pnpm db:seed:local
pnpm dev
```

Buka **http://localhost:5173** (Vite). API jalan terpisah di port 8787 (`wrangler dev`) dan di-proxy otomatis oleh Vite — backend dan frontend **dua proses berbeda** saat development, tapi satu Worker saat production.

### Isi `.dev.vars`

```bash
DEV_USER_EMAIL=owner@example.com   # wajib: harus cocok dengan user di tabel users (seed membuat ini)
# DEMO_TODAY=2026-12-02            # opsional: pin "hari ini" (WIB) untuk demo

# Opsional — mengaktifkan tombol "Cek ketersediaan di Eazy" (read-only, tidak pernah booking):
# EAZY_EMAIL=...
# EAZY_PASSWORD=...
# EAZY_PROPERTY_ID=5
```

Jangan commit `.dev.vars` (sudah di `.gitignore`).

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Jalankan API (`:8787`) + web (`:5173`) sekaligus |
| `pnpm build` | Build SPA untuk production |
| `pnpm test` | Jalankan semua unit test |
| `pnpm typecheck` | Typecheck semua package |
| `pnpm lint` | Biome check |
| `pnpm db:generate` | Generate migration baru setelah ubah `packages/db/src/schema.ts` |
| `pnpm db:migrate:local` | Terapkan migration ke D1 lokal |
| `pnpm db:seed:local` | Isi data contoh (meniru mockup), tanggal mengikuti hari ini |
| `pnpm --filter @bm/api eazy:probe -- --in=YYYY-MM-DD --out=YYYY-MM-DD` | Cek koneksi ke portal Eazy secara read-only (lihat di bawah) |
| `pnpm --filter @bm/api db:migrate:remote` | Terapkan migration ke D1 production |
| `pnpm deploy` | Build + `wrangler deploy` |

## Status implementasi

**Sudah jalan:** 11 menu dashboard penuh (Ringkasan, Kalender, Booking, Antrean Eazy, Tamu, Laporan, Pembayaran, Rekonsiliasi, Travel agent, Notifikasi, Pengaturan) di atas API Hono + D1 asli, dengan RBAC, optimistic locking, dan simulasi RPA Eazy (`EAZY_RPA_MODE=simulate`) untuk mencoba alur order tanpa kredensial asli.

**Integrasi Eazy Hospitality (read-only):** `apps/api/src/eazy/` berisi klien yang login ke portal anggota, baca sisa tiket, cari kamar, dan buka form checkout — **tidak pernah mengirim submit booking**, karena itu satu-satunya langkah yang memotong kuota. Pemesanan tetap tindakan manual oleh manusia. Validasi dengan:

```bash
EAZY_EMAIL=... EAZY_PASSWORD=... pnpm --filter @bm/api eazy:probe -- --in=2026-12-10 --out=2026-12-12
```

**Belum dibangun (Fase 1 menurut dokumen desain):**
- Parser email Agoda — `email/handler.ts` baru menyimpan email mentah (`status: pending`), belum mem-parsing jadi booking.
- Pengiriman & callback Telegram, pengingat berulang, eskalasi, ringkasan pagi.
- Submit booking otomatis ke Eazy (saat ini sengaja dihentikan sebelum titik commit demi keamanan kuota).

Detail lengkap ada di bagian "Not built yet" di [`CLAUDE.md`](CLAUDE.md).
