# Booking Manager

Menangkap setiap email konfirmasi Agoda dalam hitungan detik, mencatatnya sebagai booking terstruktur, dan memberi tahu pemilik lewat Telegram + alarm sampai dikonfirmasi — supaya tidak ada lagi booking tengah malam yang terlewat.

Spesifikasi lengkap: [`docs/Booking Manager — System Design.md`](docs/Booking%20Manager%20—%20System%20Design.md).

---

## 1. Arsitektur end-to-end

Semua komponen jalan di Cloudflare free tier. Satu-satunya hal di luar Cloudflare adalah Agoda (hanya lewat email, tidak ada API untuk pemilik properti), Telegram, dan portal Eazy Hospitality.

```
                         ┌──────────────────────────────────────────┐
  Agoda (email only) ──▶ │  Cloudflare Email Routing                 │
                         └───────────────┬────────────────────────────┘
                                          ▼
                         ┌──────────────────────────────────────────┐
                         │  apps/api — SATU Cloudflare Worker        │
                         │                                            │
                         │  • email handler  (simpan email mentah)   │
                         │  • Hono API       (/api/*)                │
                         │  • cron (tiap menit)                      │
                         │  • serve SPA (apps/web/dist)               │
                         └───────┬───────────────┬────────────────────┘
                                 │                │
                                 ▼                ▼
                         ┌──────────────┐  ┌──────────────┐
                         │ D1 (SQLite)  │  │ R2 (logo)    │
                         │ sumber data  │  │              │
                         └──────────────┘  └──────────────┘
                                 ▲
                                 │ fetch (polling 15 dtk)
                         ┌──────────────────────┐
                         │ apps/web — SPA React  │  ◀── pemilik/staf, lewat
                         │ (dibangun, disajikan  │      Cloudflare Access
                         │ oleh Worker yang sama)│
                         └──────────────────────┘

  Worker juga menghubungi secara keluar (outbound):
  → Telegram        (notifikasi — BELUM dibangun)
  → Eazy Hospitality (baca-saja: tiket, kamar, harga — SUDAH jalan)
```

**Kenapa satu Worker.** API, Email Worker, cron, dan SPA semuanya dalam satu deploy (`apps/api`). Ini berarti satu domain, satu aturan Cloudflare Access, tanpa CORS. SPA di-build jadi file statis (`apps/web/dist`) lalu disajikan Worker yang sama lewat Workers Static Assets.

**Alur booking (contoh end-to-end):**
1. Tamu booking di Agoda → Agoda kirim email konfirmasi ke inbox yang sudah di-forward ke `booking@domainmu.com`.
2. Cloudflare Email Routing meneruskan ke **Email Worker** (`apps/api/src/email/handler.ts`).
3. Email Worker simpan email mentah dulu (idempotent, kunci `message_id`) — *baru* kemudian diparsing jadi booking terstruktur. **Parsernya belum dibangun** (lihat bagian 2); saat ini baris email tersimpan dengan status `pending`.
4. Setelah ada booking: sistem menentukan sumber stok (kuota sendiri vs stok Eazy), hitung komisi, tulis `booking_events` (jejak otomasi), dan taruh notifikasi di tabel outbox.
5. Cron (tiap menit) mengirim notifikasi yang masih antre lewat Telegram — **juga belum dibangun**.
6. Dashboard (`apps/web`) polling `/api/summary` dkk tiap 15 detik, booking baru muncul di feed aktivitas + toast. Pemilik klik "Tandai dilihat" → `POST /api/bookings/:id/ack`.
7. Order ke Eazy Hospitality: baris `eazy_jobs` dibuat (status tergantung mode channel: otomatis/perlu konfirmasi), **disimulasikan** maju dari antre → berjalan → selesai (`EAZY_RPA_MODE=simulate`) karena submit booking otomatis ke Eazy sengaja tidak dibangun (lihat bagian 2). Sebelum itu, pemilik bisa cek ketersediaan asli lewat tombol "Cek ketersediaan di Eazy" (`GET /api/bookings/:id/eazy/verify`) yang membaca situs Eazy secara langsung, read-only.

**Komponen kode:**

| Package | Peran |
|---|---|
| `apps/api` | Hono API (`/api/*`), Email Worker, cron, serve SPA. Lapisan `routes → services → repositories → db` (lihat `CLAUDE.md`). |
| `apps/web` | SPA React + Vite — TanStack Router/Query, UI dwibahasa ID/EN, polling 15 dtk. |
| `packages/db` | Schema Drizzle untuk D1 + migration. `bookings` menyimpan state terkini; `booking_events`/`inbound_emails` append-only sehingga state bisa dibangun ulang. |
| `packages/shared` | Skema Zod (dipakai API untuk validasi, web untuk tipe DTO) + logika domain murni tanpa dependensi DB: penentuan sumber stok, resolusi komisi, perhitungan selisih rekonsiliasi — semuanya ada unit test. |

**Autentikasi:** production pakai Cloudflare Access di depan UI dan API (kecuali `/api/health`); dev lokal pakai `DEV_USER_EMAIL` di `.dev.vars` sebagai pengganti.

**Database:** Cloudflare D1 — SQLite, bukan Postgres/MySQL. Konsekuensinya: tidak ada transaksi interaktif, jadi penulisan multi-baris yang harus atomik memakai `db.batch()`, dan concurrency ditangani lewat optimistic locking (kolom `version`).

---

## 2. Sisi developer

### 2.1 Stack & runtime

Monorepo pnpm, TypeScript di semua lapisan. Runtime produksi **`workerd`** (Cloudflare Workers, bukan Node.js — lihat `wrangler.jsonc` → `compatibility_flags: ["nodejs_compat"]` untuk polyfill sebagian API Node). Node.js tetap dipakai untuk tooling lokal (pnpm, Vite, `wrangler` CLI, script `tsx`).

### 2.2 Mulai cepat (as-is)

```bash
pnpm install
cp apps/api/.dev.vars.example apps/api/.dev.vars   # isi minimal DEV_USER_EMAIL
pnpm db:migrate:local
pnpm dev
```

Buka **http://localhost:5173**. API jalan terpisah di `:8787` (`wrangler dev`) dan di-proxy otomatis oleh Vite — dua proses berbeda saat dev, satu Worker saat production.

**Isi `.dev.vars`:**
```bash
DEV_USER_EMAIL=owner@example.com   # wajib; dibuat otomatis sebagai Pemilik saat login pertama
# DEMO_TODAY=2026-12-02            # opsional: pin "hari ini" (WIB) untuk demo

# Opsional — mengaktifkan tombol "Cek ketersediaan di Eazy" (read-only, tidak pernah booking):
# EAZY_EMAIL=...
# EAZY_PASSWORD=...
# EAZY_PROPERTY_ID=5
```
Tidak ada data contoh: setelah login pertama, isi tipe kamar & kuota di **Pengaturan**, lalu channel di **Travel agent**. Di production, set `OWNER_EMAIL` (`wrangler secret put OWNER_EMAIL`) — email itu jadi Pemilik saat login pertama lewat Cloudflare Access; tanpa itu tidak ada akun yang dibuat otomatis.

Jangan commit `.dev.vars` (sudah di `.gitignore`). Di production, rahasia masuk lewat `wrangler secret put NAMA` (tersimpan terenkripsi di Cloudflare, bukan file).

**Perintah:**

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | API (`:8787`) + web (`:5173`) sekaligus |
| `pnpm build` | Build SPA untuk production |
| `pnpm test` / `pnpm typecheck` / `pnpm lint` | Unit test / typecheck / Biome check semua package |
| `pnpm db:generate` | Generate migration baru setelah ubah `packages/db/src/schema.ts` |
| `pnpm db:migrate:local` / `pnpm --filter @bm/api db:migrate:remote` | Terapkan migration ke D1 lokal / production |
| `pnpm --filter @bm/api eazy:probe -- --in=YYYY-MM-DD --out=YYYY-MM-DD` | Cek koneksi ke portal Eazy secara read-only |
| `pnpm deploy` | Build + `wrangler deploy` |

### 2.3 Status as-is

**Sudah jalan:** 11 menu dashboard penuh (Ringkasan, Kalender, Booking, Antrean Eazy, Tamu, Laporan, Pembayaran, Rekonsiliasi, Travel agent, Notifikasi, Pengaturan) di atas API Hono + D1 asli, dengan RBAC, optimistic locking, i18n ID/EN, dan simulasi RPA Eazy (`EAZY_RPA_MODE=simulate`) untuk mencoba alur order tanpa kredensial asli.

**Integrasi Eazy Hospitality (read-only):** `apps/api/src/eazy/` berisi klien yang login ke portal anggota, baca sisa tiket, cari kamar, dan buka form checkout — **tidak pernah mengirim submit booking** (itu satu-satunya langkah yang memotong kuota). Parser sudah divalidasi terhadap HTML live lewat `eazy:probe` (bukan cuma tebakan dari dokumentasi).

**Belum dibangun (Fase 1 menurut dokumen desain):**
- **Parser email Agoda** — `email/handler.ts` baru menyimpan email mentah (`status: pending`), belum mem-parsing jadi booking. Ini blocker utama supaya data di dashboard berhenti dummy.
- **Pengiriman & callback Telegram**, pengingat berulang, eskalasi ke orang kedua, ringkasan pagi.
- **Submit booking otomatis ke Eazy** — sengaja dihentikan sebelum titik commit (`POST /cek/checkout`) demi keamanan kuota; order Eazy saat ini selalu disimulasikan atau diselesaikan manual oleh pemilik.
- Domain + Cloudflare Email Routing belum diatur (prasyarat supaya email Agoda beneran sampai ke Email Worker).

### 2.4 Keberlanjutan — urutan yang disarankan

1. **Domain + Email Routing**: siapkan domain yang DNS-nya dikelola Cloudflare, aktifkan Email Routing ke alamat yang diteruskan dari Gmail (lihat bagian "Pipeline email & parser" di dokumen desain).
2. **Parser email** (`packages/parser`, belum ada): kumpulkan 10–20 email Agoda asli (disamarkan) jadi fixture test, baru tulis parser template + fallback LLM sesuai spesifikasi.
3. **Telegram**: pasang bot, isi tabel `notifications` sebagai outbox, cron kirim + retry. Interface `AlarmChannel` sudah disiapkan di desain untuk alarm push menyusul.
4. **Produksi**: `wrangler d1 create`, isi `database_id` di `wrangler.jsonc`, pasang Cloudflare Access, `wrangler secret put` untuk semua rahasia, `pnpm deploy`.

Aturan kerja detail (lapisan kode, konvensi, apa yang boleh/tidak) ada di [`CLAUDE.md`](CLAUDE.md) — baca itu sebelum mengubah struktur yang sudah ada.
