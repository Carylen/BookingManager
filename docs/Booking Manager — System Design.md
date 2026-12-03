# Booking Manager — System Design

Dec 2, 2026 · @serra

## Ringkasan

Booking Manager menangkap setiap email konfirmasi Agoda dalam hitungan detik. Data booking disimpan ke database, lalu pemilik diberi tahu lewat Telegram dan alarm yang terus berbunyi sampai dikonfirmasi. Tujuannya satu: tidak ada lagi booking tengah malam yang terlewat.

**Masalah.** Properti dikelola sendiri, beberapa unit dijual lewat Agoda, dan data tersebar di Agoda YCS, Eazy Hospitality, dan inbox email. Booking yang masuk pukul 00:47 tidak terlihat sampai pagi.

**Kenapa email.** API Agoda (BookingHint, GetBookingList) hanya untuk vendor channel manager. Yang pasti tersedia untuk pemilik properti hanyalah email konfirmasi, yang dikirim untuk setiap booking baru, perubahan, dan pembatalan, ke beberapa alamat sekaligus. Karena itu email jadi sumber kebenaran (*source of truth*) sistem ini.

**Mockup.** Prototipe UI ada di canvas *Booking Manager — Dashboard Mockup*. Dokumen ini adalah acuan teknis di belakangnya.

## Requirements

Semua booking Agoda harus tercatat dan diketahui pemilik dalam kurang dari 1 menit, dengan biaya infrastruktur mendekati Rp0.

**Fungsional**

| # | Kebutuhan | Prioritas |
| --- | --- | --- |
| F1 | Menangkap email Agoda (baru, ubah, batal) dan menyimpannya sebagai booking terstruktur | P0 |
| F2 | Notifikasi Telegram untuk setiap event booking | P0 |
| F3 | Pengingat berulang sampai ditandai dilihat, jika check-in ≤ 24 jam (Telegram dulu, alarm push menyusul) | P0 |
| F4 | Eskalasi ke orang kedua jika tidak dikonfirmasi dalam 15 menit | P1 |
| F5 | Dashboard: kuota terpakai malam ini per tipe kamar (plus stok Eazy), check-in/out hari ini, pendapatan bersih bulan berjalan, okupansi 14 hari, aktivitas | P0 |
| F6 | Kalender dikelompokkan per tipe kamar: baris sisa kamar per malam, lalu baris kuota dan baris stok Eazy × tanggal dengan bar booking | P0 |
| F7 | Daftar booking dengan filter status, plus detail booking dan jejak otomasinya | P0 |
| F8 | Booking manual (walk-in, WhatsApp) per tipe kamar, dengan cek bentrok dan pengingat mengurangi ketersediaan di YCS | P1 |
| F9 | Profil tamu, riwayat menginap, catatan internal | P1 |
| F10 | Laporan dengan dropdown periode (preset + kustom maks 31 hari) dan perbandingan vs periode sebelumnya atau tahun lalu: pendapatan bersih, okupansi, ADR, RevPAR, pembatalan, per sumber, per channel dan per tipe kamar, per bulan, ekspor CSV | P1 |
| F11 | Ringkasan pagi 07:00 dan heartbeat sistem | P1 |
| F12 | Pengguna dengan peran Pemilik dan Staf (staf tanpa angka pendapatan) | P2 |
| F13 | Master tipe kamar dan kuota per tipe (diisi manual, berperiode); booking otomatis memakai kuota sendiri, atau stok Eazy bila kuota habis. Nomor kamar dicatat bila Eazy memberikannya | P0 |
| F14 | Rekonsiliasi ketersediaan: sisa kamar Booking Manager vs angka yang diisi dari YCS dan Eazy per tipe per malam, selisih ditandai dengan tindakannya | P0 |
| F15 | Pendapatan bersih (setelah komisi Agoda) sebagai angka utama, dengan rincian kotor, komisi, dan sumber | P0 |
| F16 | Responsif di tiga ukuran: desktop (sidebar penuh), tablet (rail ikon), HP (drawer). F17 (P1): kalender interaktif, yaitu klik sel kosong di baris kuota untuk membuka booking manual yang sudah terisi tipe kamar dan tanggalnya. Kebersihan unit tidak termasuk cakupan karena sudah diurus otomatis oleh Eazy Hospitality | P0 |

**Non-fungsional**

- **Latensi:** dari email diterima sampai notif terkirim, target p95 < 30 detik.
- **Keandalan:** tidak boleh ada booking yang hilang diam-diam. Parsing yang gagal tetap memicu notif berisi email mentah.
- **Biaya:** free tier untuk semua komponen. Yang wajib dibayar hanya domain.
- **Skala:** 1 properti, kuota sekitar 5 kamar, kurang dari 300 email per bulan. Desain tetap aman sampai 50 kamar kuota dan beberapa properti.
- **Keamanan:** data tamu (nama, telepon) hanya bisa diakses pengguna yang login. Isi email mentah disimpan terbatas, lalu dihapus otomatis.

**Constraints dan asumsi**

- Dikerjakan sendiri oleh 1 engineer full-stack, jadi stack harus satu bahasa (TypeScript) dan ops-nya minim.
- Agoda adalah satu-satunya OTA untuk saat ini. Eazy Hospitality tidak punya API, jadi tetap sistem terpisah yang disinkronkan manual. Nama tipe kamarnya dicatat di Booking Manager sebagai acuan supaya ketiga sistem memakai pemetaan yang sama.
- Format email Agoda bisa berubah sewaktu-waktu tanpa pemberitahuan.
- Persentase komisi Agoda diisi manual di pengaturan (placeholder 15% di mockup).

## Peta fitur & alur pengguna

Aplikasi punya 11 menu dan 3 overlay (detail booking, booking manual, ubah kuota), semuanya bisa dicoba di prototipe.

| Menu | Fitur | Requirement |
| --- | --- | --- |
| Ringkasan | 4 KPI hari ini (terisi malam ini per tipe kamar, pendapatan bersih bulan berjalan), okupansi 14 hari, feed aktivitas dengan tombol “Tandai dilihat” | F5, F3, F15 |
| Kalender | Dikelompokkan per tipe kamar: baris sisa kamar per malam (0 disorot), lalu baris kuota dan baris stok Eazy × 14 hari dengan bar per status; klik bar untuk detail, klik sel kosong di baris kuota untuk booking manual terisi tipe kamar dan tanggalnya | F6 |
| Booking | Tab status, tabel dengan ID (Agoda atau MAN-xxxx), channel, tipe kamar dan sumber stok, status order Eazy, buka detail | F7 |
| Tamu | Daftar tamu, profil, riwayat menginap, total belanja, catatan internal, ekspor CSV | F9 |
| Laporan | Dropdown periode (Bulan ini, Bulan lalu, 30 hari, 3 bulan, Tahun ini, Kustom maks 31 hari), pendapatan bersih, rincian per sumber, okupansi, ADR, RevPAR, pembatalan, bersih per bulan, tabel per channel dan per tipe kamar | F10, F15 |
| Rekonsiliasi | Status selisih, daftar “Perlu disesuaikan” dengan tindakan (kurangi/tambah X kamar di YCS atau Eazy), grid 12 malam: Booking Manager vs YCS vs Eazy, Tandai selesai dicek | F14 |
| Notifikasi | Saklar per saluran (alarm push masih “belum dipilih”), log pengiriman termasuk parsing gagal | F2–F4, F11 |
| Pengaturan | Tipe kamar dan kuota (jumlah dan periode berlaku), peran dan izin, aturan pengingat, jam tenang, integrasi, pengguna | F3, F12, F13, F15 |
| Overlay: Detail booking | Tipe kamar dari email, nomor kamar dari Eazy (bila ada), status order Eazy dan tombol Kirim ke Eazy, biaya stok Eazy, kotor, komisi, pendapatan bersih, permintaan khusus, jejak otomasi, Tandai dilihat, link ke YCS | F7, F13, F15 |
| Overlay: Booking manual | Sumber, data tamu, tipe kamar, cek kuota (kuota sendiri atau stok Eazy), mode order Eazy channel, tanggal, harga, status bayar, cek ketersediaan per tipe, pengingat mengurangi ketersediaan di YCS | F8 |
| Overlay: Ubah kuota | Jumlah kamar dan periode berlaku; langsung memperbarui kalender, sisa kuota, dan rekonsiliasi | F13 |

Menu tambahan sejak keputusan channel dan Eazy: **Antrean Eazy** (status order RPA per booking, Kirim ke Eazy, Coba lagi, Sudah dibuat manual, hasil baca kuota harian), **Pembayaran** (piutang dari agent per periode dengan Tandai diterima, utang biaya stok Eazy dan komisi), dan **Travel agent** (daftar channel; tab Umum dengan mode order Eazy, Aturan email draf → uji → terbitkan, Pemetaan kamar, Komisi dengan simulasi aturan).

**Responsif (F16).** Ada tiga breakpoint dengan komponen yang sama: **≥ 1101 px** sidebar penuh dengan label; **761–1100 px (tablet)** sidebar jadi rail ikon 84 px dengan indikator geser yang sama dan label sebagai tooltip; **≤ 760 px (HP)** sidebar tersembunyi jadi drawer kaca dari kiri. Tabel lebar dan grid kalender/rekonsiliasi bisa di-scroll horizontal di dalam kartunya. Mockup menyediakan artboard desktop, tablet (834 × 1194), dan HP (390 × 844).

**Alur 1 — Booking tengah malam (alur inti)**

1. Tamu booking di Agoda pukul 00:47, lalu Agoda mengirim email konfirmasi.
2. Email masuk ke inbox booking. Sistem mem-parsing dan menyimpannya dengan status `new`, belum dilihat.
3. Telegram terkirim ke semua penerima. Karena check-in ≤ 24 jam, alarm darurat juga berbunyi.
4. Pemilik membuka notif dan menekan “Tandai dilihat” (di Telegram, aplikasi alarm, atau dashboard). Alarm berhenti dan badge hilang.
5. Kalau 15 menit tidak ada konfirmasi, sistem mengeskalasi ke orang kedua.

**Alur 2 — Pembatalan atau perubahan:** email batal/ubah masuk, booking dengan ID Agoda yang sama diperbarui (tidak membuat baris baru), lalu notif biasa terkirim dan kalender ikut berubah.

**Alur 3 — Booking manual:** klik Booking manual, isi form, sistem mengecek sisa kuota tipe kamar di tanggal tersebut (bila habis, booking memakai stok Eazy). Pengguna wajib mencentang “Sudah ditutup di YCS”, lalu booking tersimpan dengan sumber `manual`.

**Alur 4 — Operasional harian:** pukul 07:00 ringkasan pagi terkirim. Staf membuka Kalender untuk melihat check-in dan check-out, lalu menandai booking sebagai menginap atau selesai.

**Alur 5 — Parsing gagal:** email Agoda yang tidak dikenali tetap memicu notif berisi subjek email mentah dengan label “cek manual”. Email itu masuk antrean review di Notifikasi, dan setelah pola parser diperbaiki bisa diproses ulang.

**Alur 6 — Rekonsiliasi mingguan (pengganti API):** buka Rekonsiliasi, lalu buka kalender ketersediaan di YCS dan Eazy berdampingan. Isi angka yang berbeda saja, karena kolom sudah terisi dengan angka terakhir yang disimpan. Booking Manager langsung menampilkan tindakannya, misalnya “Kurangi 1 kamar Family Room di Agoda YCS · 2 Des” untuk risiko overbooking, atau “Tambah 1 kamar Suite Room di Eazy” untuk kamar yang tidak terjual. Setelah disesuaikan di sistem asal, tekan “Sudah disesuaikan”, lalu “Tandai selesai dicek”. Ringkasan pagi mengingatkan kalau pengecekan terakhir sudah lebih dari 7 hari.

**Di luar cakupan — kebersihan unit:** status dan jadwal kebersihan diurus otomatis oleh Eazy Hospitality, jadi Booking Manager tidak menyimpan atau menampilkannya.

## Arsitektur

Semua komponen jalan di free tier Cloudflare. Satu-satunya sistem di luar adalah saluran notifikasi dan LLM cadangan.

&#91;embedded content: arsitektur · 11 komponen\]

Email Worker (disorot) adalah inti sistem: ia menyimpan email, mem-parsing, menulis booking, lalu menaruh notif di outbox. Cron mengambil apa pun dari outbox yang belum terkirim, dan dashboard membaca D1 lewat API Worker.

## Data model

Ada 11 tabel di D1 (SQLite): 9 di tabel bawah ini, ditambah audit\_log untuk perubahan kuota, tipe kamar, channel, dan aturan, serta reconciliation\_entries untuk rekonsiliasi. `bookings` menyimpan state terkini. Semua yang pernah terjadi dicatat append-only di `booking_events` dan `inbound_emails`, sehingga state bisa dibangun ulang kapan saja.

| Tabel | Kolom utama | Catatan |
| --- | --- | --- |
| `properties` | id, name, timezone (`Asia/Jakarta`), commission\_pct | Disiapkan untuk banyak properti sejak awal |
| `room_types` | id, property\_id, name, agoda\_name (UNIQUE per properti), eazy\_name, capacity, base\_price, sort | Agoda menjual per **tipe kamar**. `agoda_name` adalah kunci pencocokan parser, `eazy_name` acuan sinkron manual |
| `quota_allocations` | id, room\_type\_id, n (jumlah kamar), valid\_from, valid\_to, created\_by | Kuota per tipe kamar yang berlaku per periode, diisi manual. Unit fisik tidak dicatat. |
| `guests` | id, name, phone, email\_masked, notes, first\_seen\_at | Deduplikasi berdasarkan nama dan telepon yang dinormalisasi |
| `bookings` | id, property\_id, room\_type\_id, channel\_id, stock\_source (own\_quota\|eazy\_stock), eazy\_order\_no?, eazy\_room\_no?, eazy\_cost, collection\_model, source (`agoda`\|`manual`), external\_id, status, guest\_id, check\_in, check\_out, pax, total\_amount, commission\_amount, special\_request, payment\_status, received\_at, acknowledged\_at, acknowledged\_by, version | UNIQUE(source, external\_id), INDEX(room\_type\_id, check\_in, check\_out) |
| `booking_events` | id, booking\_id, type, payload\_json, inbound\_email\_id?, actor, at | Sumber jejak otomasi di panel detail |
| `inbound_emails` | id, message\_id (UNIQUE), from, subject, received\_at, body, parse\_status, parser\_version, error, booking\_id? | Body dihapus otomatis setelah 30 hari |
| `notifications` | id, booking\_id, event\_id, channel, recipient, status, attempts, dedupe\_key (UNIQUE), sent\_at, acked\_at | Mencegah notif dobel saat retry |
| `users` / `settings` | users: email, name, role (`owner`\|`staff`). settings: key, value\_json | Penerima Telegram, aturan pengingat, jam tenang |

**Status booking:** `new` (belum dilihat), lalu `confirmed`, `in_house`, `checked_out`, atau `cancelled`. Label “Akan datang” dan “Menginap” di UI diturunkan dari tanggal, tetapi bisa ditimpa manual saat staf menandai check-in. Status `new` berlaku terpisah dari tanggal sampai `acknowledged_at` terisi.

**Tipe kamar dan sumber stok.** Email agent menyebut nama tipe kamar (misalnya “Premium Room”), yang dipetakan lewat `channel_room_mappings` ke `room_types`. Nama yang belum dipetakan membuat booking masuk antrean tinjau, bukan ditebak. Setelah tipe diketahui, sistem menentukan `stock_source`: `own_quota` bila di semua malamnya masih ada sisa kuota, selain itu `eazy_stock` dengan `eazy_cost` sebesar harga normal Eazy. Unit fisik tidak dicatat. Nomor kamar (`eazy_room_no`) diisi RPA bila Eazy memberikannya di detail order.

**Sisa kuota per tipe per malam** dihitung saat dibaca: jumlah dari `quota_allocations` yang berlaku pada malam itu, dikurangi booking non-batal dengan `stock_source = own_quota` yang menginap malam itu. Angka ini yang dibandingkan dengan YCS (diisi) dan Eazy (dibaca RPA) di Rekonsiliasi.

**Kuota diatur sendiri.** Mengubah kuota berarti menambah baris `quota_allocations` baru dengan periode berlaku, bukan menimpa angka lama, supaya riwayat dan laporan lama tetap benar. Aturannya:

- Periode kuota untuk tipe yang sama tidak boleh bertumpuk; API menolak dengan 409.
- Menurunkan kuota di bawah jumlah booking `own_quota` yang sudah ada pada suatu malam tidak memindahkan booking lama. Sistem memberi peringatan dan menandai malam itu di Rekonsiliasi.
- Booking yang sudah masuk tidak dihitung ulang sumber stoknya, kecuali admin memintanya untuk booking yang order Eazy-nya belum dibuat.
- Setiap perubahan dicatat di `audit_log`.

**Rekonsiliasi.** Tabel `reconciliation_entries` (id, room\_type\_id, night DATE, system `ycs`|`eazy`, value INT, entered\_by, entered\_at) menyimpan angka terakhir yang diisi per tipe, per malam, per sistem. UNIQUE(room\_type\_id, night, system), di-upsert setiap kali diubah. Selisih tidak disimpan, melainkan dihitung saat dibaca: `value − sisa_booking_manager`. Positif berarti risiko overbooking, negatif berarti kamar tidak terjual. Riwayat pengecekan disimpan di `settings` (`reconciliation.last_checked_at`, `last_checked_by`).

**Pendapatan bersih.** Per booking: `net = total_amount − commission_amount`. `commission_amount` diambil dari email Agoda jika tercantum. Jika tidak, dihitung `total_amount × properties.commission_pct` saat booking dibuat dan disimpan, supaya perubahan persentase di kemudian hari tidak mengubah laporan lama. Booking manual komisinya 0. Laporan menjumlahkan per malam menginap (bukan per tanggal booking), jadi booking yang melewati batas periode dibagi proporsional per malam.

**Perbandingan periode.** Setiap KPI laporan menampilkan selisih terhadap pembanding yang dipilih: **Periode sebelumnya** (default; rentang dengan panjang sama tepat sebelumnya) atau **Tahun lalu** (rentang yang sama setahun sebelumnya). Okupansi ditampilkan dalam *poin*, uang dalam *persen*, dan pembatalan dalam jumlah. Naik berarti baik kecuali untuk pembatalan. Untuk periode yang masih berjalan (misalnya “Bulan ini”), pembandingnya adalah posisi *on-the-books* pada tanggal yang sama, yaitu booking yang sudah masuk saat itu menurut `received_at`, supaya bulan yang belum selesai tidak tampak turun. API: `GET /api/reports?...&compare=prev|yoy` mengembalikan `current`, `comparison`, dan `delta` per metrik.

**Kebersihan unit** tidak dimodelkan karena diurus Eazy Hospitality.

**Nomor kamar** hanya informasi dari Eazy. RPA membacanya dari detail order setelah order dibuat, dan bisa memperbaruinya saat Eazy mengubah penempatan. Booking Manager tidak memindah tamu antar-kamar.

**Konkurensi.** Setiap update ke `bookings` memakai kolom `version` (optimistic locking), supaya email perubahan dan aksi manual yang datang bersamaan tidak saling menimpa.

## Pipeline email & parser

Setiap email disimpan mentah dulu, baru diproses. Parser memakai template deterministik, dengan LLM hanya sebagai cadangan. Hasil apa pun berakhir di notifikasi, karena yang paling berbahaya adalah gagal diam-diam.

**Jalur masuk**

1. Di YCS, tambahkan alamat Gmail kamu sebagai penerima konfirmasi (Contacts → Subscriptions → Reservations).
2. Buat filter Gmail `from:(agoda.com)` yang auto-forward ke `booking@[domainmu].com`. Salinan aslinya tetap ada di Gmail sebagai cadangan.
3. Cloudflare Email Routing meneruskan alamat itu ke **Email Worker**.

**Pemrosesan di Email Worker** (satu transaksi D1, idempoten)

1. **Simpan dulu.** Insert ke `inbound_emails` dengan `message_id` UNIQUE. Kalau duplikat, berhenti di sini. Kalau ada exception setelah langkah ini, email tetap tercatat dan bisa diproses ulang.
2. **Verifikasi pengirim.** Domain `From` harus agoda.com dan DKIM agoda.com harus lolos (DKIM tetap utuh saat di-forward Gmail, SPF tidak). Kalau tidak lolos, email ditandai `ignored` dan tidak memicu alarm.
3. **Klasifikasi** dari subjek dan isi: `created`, `amended`, `cancelled`, atau `other` (pesan tamu, permintaan waiver).
4. **Ekstraksi, berurutan:**
   - **Parser template v1**: selector HTML dan regex untuk booking ID, nama tamu, tipe kamar, check-in/out, jumlah tamu, total, dan permintaan khusus.
   - **Cadangan LLM** jika template gagal: model kecil dengan output JSON-schema yang sama dan `temperature 0`. Hasilnya ditandai `parsed_by=llm` dan butuh konfirmasi di UI.
   - **Validasi**: ID cocok pola angka, check-out > check-in, total > 0, tipe kamar dikenal. Kalau gagal, status jadi `failed` dan email dikirim mentah.
5. **Upsert booking** berdasarkan (source, external\_id), tambahkan `booking_events`, tentukan sumber stok (kuota sendiri atau stok Eazy), lalu insert baris `notifications` (*transactional outbox*).
6. **Kirim** notifikasi lewat `ctx.waitUntil`. Kalau gagal, baris tetap `queued` dan diambil Cron.

**Menjaga parser tetap benar**

- Simpan 10–20 email Agoda asli (sudah disamarkan) sebagai *fixture* dan jalankan sebagai unit test di CI. Setiap kali format berubah, email gagalnya jadi fixture baru.
- `parser_version` dicatat per email. Tombol “Proses ulang” di antrean gagal menjalankan parser terbaru atas `body` yang tersimpan.
- Pantau rasio `failed` atau `llm` per minggu. Kalau naik, itu tanda Agoda mengganti template.

## Notifikasi & alarm

Setiap event booking menghasilkan notif Telegram. Hanya booking yang mendesak dan belum dilihat yang memicu alarm berulang, dan alarm itu berhenti di semua saluran begitu salah satu saluran dikonfirmasi.

| Event | Telegram | Alarm darurat | Eskalasi |
| --- | --- | --- | --- |
| Booking baru, check-in ≤ 24 jam | Ya, dengan tombol “Tandai dilihat” | Ya, berulang tiap 2 menit | Ya, setelah 15 menit |
| Booking baru, check-in > 24 jam, di luar jam tenang | Ya | Tidak | Tidak |
| Booking baru, check-in > 24 jam, di jam tenang (23:00–06:00) | Ya, senyap | Tidak | Tidak |
| Kuota habis, booking memakai stok Eazy / order Eazy gagal (perlu manual) | Ya | Ya | Ya |
| Perubahan / pembatalan | Ya | Tidak | Tidak |
| Parsing gagal | Ya, dengan subjek mentah | Jika email terdeteksi sebagai booking baru | Tidak |
| Heartbeat gagal (parser > 10 menit tanpa aktivitas saat ada email) | Ya | Tidak | Tidak |

**Saluran**

- **Telegram Bot API (dipakai sekarang):** gratis dan bisa mengirim ke beberapa chat. Tombol inline “Tandai dilihat” memanggil webhook `/telegram/callback`, yang mengisi `acknowledged_at`. Sampai alarm push dipilih, kolom “Alarm” di tabel di atas dijalankan sebagai **pengingat Telegram berulang tiap 5 menit**. Supaya tetap terdengar saat mode senyap, beri chat bot itu nada khusus dan izinkan menembus Do Not Disturb di HP.
- **Alarm push (ditunda, masih pertanyaan terbuka):** kandidatnya ntfy (gratis, prioritas *urgent* di Android) atau Pushover (prioritas *emergency* dengan retry dan callback bawaan, aplikasi berbayar sekali). Interface `AlarmChannel` sudah disiapkan sejak awal, jadi saluran apa pun bisa dipasang nanti tanpa mengubah logika pengingat dan eskalasi.
- **Ringkasan pagi:** Cron pukul 07:00 WIB (00:00 UTC) mengirim check-in, check-out, sisa kuota per tipe, order Eazy yang tertunda, dan piutang yang jatuh tempo.

**Aturan konfirmasi.** Konfirmasi dari mana saja (tombol Telegram, dashboard, atau callback Pushover) memanggil satu fungsi `acknowledge(bookingId, actor)`. Fungsi ini mengisi `acknowledged_at`, menandai semua notif booking itu `acked`, membatalkan alarm yang masih aktif, lalu mencatat event. Semuanya idempoten, jadi dua klik bersamaan aman.

**Pengiriman.** Setiap notif punya `dedupe_key` = `{booking}:{event}:{channel}:{recipient}`. Retry memakai backoff 1, 2, 5, dan 10 menit, maksimal 6 kali. Setelah itu status jadi `failed`, muncul di log, dan dihitung di heartbeat.

## API & realtime

API-nya REST (Hono di Workers) dengan schema Zod yang dipakai bersama frontend. Data baru masuk ke UI lewat polling 15 detik, yang cukup untuk skala ini dan tanpa infrastruktur tambahan.

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/summary?date=` | KPI ringkasan, okupansi 14 hari, aktivitas |
| GET | `/api/calendar?from=&to=` | Per tipe kamar: sisa kuota per malam dan bar booking (kuota sendiri dan stok Eazy) |
| GET | `/api/bookings?status=&q=&cursor=` | Daftar booking dengan filter dan pencarian |
| GET | `/api/bookings/:id` | Detail booking dan `events` (jejak otomasi) |
| POST | `/api/bookings` | Booking manual. Body sesuai form, dengan cek bentrok di server |
| PATCH | `/api/bookings/:id` | Ubah status atau catatan. Wajib menyertakan `version` |
| POST | `/api/bookings/:id/ack` | Tandai dilihat (idempoten) |
| GET | `/api/guests`, `/api/guests/:id` | Daftar tamu dan profil dengan riwayat |
| GET | `/api/reports?period=` | Okupansi, ADR, RevPAR, pembatalan, per channel, per tipe kamar, per bulan |
| GET | `/api/reports/export.csv?period=` | Ekspor CSV |
| GET/PUT | `/api/settings`, `/api/quotas` | Pengaturan dan aturan pengingat |
| GET | `/api/inbound?status=failed` | Antrean email gagal, plus `POST /api/inbound/:id/reprocess` |
| POST | `/telegram/callback` | Webhook tombol Telegram, diverifikasi dengan secret token |

**Endpoint tipe kamar, kuota, dan channel** (hanya `owner`):

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET / POST / PATCH | `/api/room-types` | Nama, nama Eazy, kapasitas, harga dasar |
| GET / POST | `/api/quotas` | Alokasi kuota per tipe dengan `validFrom`/`validTo`. 409 bila periode bertumpuk |
| GET / POST / PATCH | `/api/channels` | Konfigurasi channel: aktif, tipe, penagihan, mode Eazy, pengenal email |
| POST | `/api/channels/:id/rules/draft`, `/test`, `/publish` | Aturan email berversi: simpan draf, uji ke contoh email, terbitkan |
| GET / POST | `/api/channels/:id/commission-rules` | Aturan komisi berperiode, plus `POST /simulate` |

**Endpoint rekonsiliasi dan laporan:**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/reconciliation?from=&to=` | Per tipe per malam: `bookingManager`, `ycs`, `eazy`, `diff`, dan daftar `issues` yang sudah diurutkan (overbooking dulu) |
| PUT | `/api/reconciliation/entries` | Batch upsert `[{ roomTypeId, night, system, value }]` |
| POST | `/api/reconciliation/checked` | Tandai selesai dicek, mencatat waktu dan pengguna |
| GET | `/api/reports?preset=` atau `?from=&to=` | Preset `this_month`, `last_month`, `last_30d`, `last_3m`, `this_year`. Rentang kustom ditolak 422 jika lebih dari 31 hari. Respons memuat `gross`, `commission`, `net`, `bySource`, `byRoomType`, `byMonth` |

**Endpoint order Eazy dan pembayaran:**

| Method | Endpoint | Fungsi |
| --- | --- | --- |
| GET | `/api/eazy-jobs?status=` | Antrean order Eazy per booking |
| POST | `/api/bookings/:id/eazy` | Kirim ke Eazy (mode konfirmasi) atau coba lagi. Idempoten |
| POST | `/api/eazy-jobs/:id/manual-done` | Tandai order sudah dibuat manual, isi nomor order |
| GET / POST | `/api/payouts`, `/api/payouts/:id/receive` | Piutang dari agent dan pencatatan transfer masuk |
| GET / POST | `/api/payables`, `/api/payables/:id/pay` | Utang biaya stok Eazy dan komisi |

**Contoh respons** `GET /api/bookings/:id`:

```json
{
  "id": "bk_01J...",
  "source": "agoda",
  "externalId": "14382207",
  "status": "new",
  "roomType": "Premium Room",
  "stockSource": "own_quota",
  "eazy": { "status": "done", "orderNo": "EZ-88213", "roomNo": null, "cost": 0 },
  "guest": { "id": "gs_...", "name": "Rizky Pratama" },
  "checkIn": "2026-12-03",
  "checkOut": "2026-12-05",
  "pax": 2,
  "total": 1180000,
  "commission": 177000,
  "acknowledgedAt": null,
  "version": 3,
  "events": [
    { "type": "email_received", "at": "2026-12-02T17:47:03Z" },
    { "type": "created", "at": "2026-12-02T17:47:05Z" },
    { "type": "notified", "channel": "telegram", "at": "2026-12-02T17:47:06Z" }
  ]
}
```

**Aturan umum:** tanggal booking disimpan sebagai `DATE` lokal properti (tanpa jam), timestamp dalam UTC dan ditampilkan dalam WIB. Uang disimpan sebagai integer rupiah. Error memakai format `{ code, message }` dengan kode HTTP yang sesuai, dan konflik `version` mengembalikan 409.

**Realtime nanti:** kalau polling terasa lambat, ganti dengan Server-Sent Events dari satu Durable Object per properti. Endpoint dan schema-nya tidak perlu berubah.

## Reliability, monitoring & keamanan

Risiko terbesar bukan downtime, melainkan booking yang lolos tanpa ketahuan. Setiap mode kegagalan di bawah punya cara deteksi dan jaring pengaman.

| Mode kegagalan | Deteksi | Jaring pengaman |
| --- | --- | --- |
| Forward Gmail berhenti (filter terhapus, akun bermasalah) | Heartbeat: tidak ada email Agoda > 7 hari saat okupansi > 0 | Notif Telegram dan salinan tetap ada di Gmail |
| Email Worker error | Exception tercatat setelah email tersimpan | Cron memproses ulang `inbound_emails` yang masih `pending` |
| Format email Agoda berubah | Rasio `failed`/`llm` naik | Notif email mentah, cadangan LLM, fixture test |
| Telegram/alarm gagal terkirim | `notifications.status = failed` | Retry dengan backoff, eskalasi, log di UI |
| Kuota habis | Sisa kuota 0 saat booking masuk | Booking memakai stok Eazy, biayanya tampil di Pembayaran, dan muncul di ringkasan pagi |
| Booking manual lupa ditutup di YCS | Checkbox wajib | Pengingat di ringkasan pagi untuk booking manual 7 hari ke depan |

**Monitoring.** Cron tiap menit menangani retry, pengulangan alarm, dan eskalasi. Cron harian 07:00 mengirim ringkasan sekaligus laporan kesehatan: jumlah email, parsing gagal, notif gagal, dan waktu email terakhir. Kalau ringkasan pagi tidak datang, itu sudah jadi sinyal bahwa sistem bermasalah. Sebagai lapisan luar, tambahkan uptime check gratis ke `/api/health`.

**Rekonsiliasi.** Setiap minggu, bandingkan daftar YCS → Reservations dengan Booking Manager secara manual (5 menit). Untuk otomasi lebih lanjut, Gmail API bisa dipakai menghitung email Agoda per hari dan membandingkannya dengan `inbound_emails`.

**Keamanan**

- **Akses dashboard:** Cloudflare Access (login email OTP atau Google) di depan Pages dan API, tanpa perlu menulis kode auth. Peran `owner`/`staff` diperiksa di API dari email pengguna.
- **Webhook Telegram:** wajib header `X-Telegram-Bot-Api-Secret-Token`. Callback hanya menerima chat ID yang terdaftar.
- **Secret** (token bot, kunci ntfy/Pushover, kunci LLM) disimpan di Workers Secrets, tidak pernah di repo.
- **Data pribadi:** telepon tamu hanya terlihat oleh `owner`. Body email dihapus setelah 30 hari. Prompt LLM hanya berisi body email, tanpa data lain, dan memakai penyedia yang tidak melatih model dengan data API.
- **Email palsu:** hanya domain agoda.com dengan DKIM lolos yang bisa membuat booking.

## Channel, komisi, kuota & order ke Eazy Hospitality

Semua sumber booking adalah **channel** yang dikonfigurasi admin tanpa deploy. Agoda hanya salah satunya, dan walk-in serta WhatsApp juga channel. Booking dari channel mana pun diteruskan ke **Eazy Hospitality** sebagai tempat order dieksekusi. Eazy memotong kuotamu dulu, lalu memakai stoknya sendiri kalau kuotamu habis.

**Alur booking end-to-end**

1. Tamu memesan di OTA atau travel agent, lalu email masuk.
2. Channel dikenali dari aturan pengenal email (domain, DKIM, pola subjek), lalu email diekstraksi dengan aturan channel itu (template, dengan LLM sebagai cadangan).
3. Tipe kamar dari agent dipetakan ke tipe internal, komisi dihitung dari aturan komisi, dan booking disimpan.
4. Sesuai mode Eazy di channel: *Otomatis* membuat job RPA, *Perlu konfirmasi* membuat draf dan menunggu tombol “Kirim ke Eazy”, *Mati* dilewati.
5. RPA membuat order di Eazy, lalu mencatat nomor order, sumber stok (kuota sendiri atau stok Eazy), dan biaya stok Eazy bila ada.
6. Notifikasi dan pengingat berjalan seperti sebelumnya. Kegagalan RPA juga memicu notif.

**Konfigurasi per channel** (tabel `channels`): nama, kode, tipe (`ota`|`travel_agent`|`direct`), aktif/nonaktif, model penagihan default (`agent_collect`|`property_collect`), mode Eazy (`auto`|`confirm`|`off`), dan override notifikasi. Channel yang punya booking tidak bisa dihapus, hanya dinonaktifkan.

**Logo channel:** diunggah admin dari modal channel. Format yang diterima hanya PNG, JPG, atau WebP, maksimal 512 KB. SVG ditolak karena bisa berisi skrip. File disimpan di Cloudflare R2 (`logos/{channel_id}/{hash}.webp`) setelah diperkecil ke 256 × 256, lalu disajikan Worker lewat `/media/logos/...` dengan cache panjang. Kolom `channels.logo_key` menyimpan kuncinya. Tanpa logo, UI memakai inisial dengan warna channel (`channels.color`). Endpoint: `PUT /api/channels/:id/logo` dan `DELETE /api/channels/:id/logo`, izin `channel.manage`.

**UI admin channel:** halaman Travel agent berupa daftar kartu (logo, status, mode Eazy, komisi, versi aturan email, jumlah booking). Klik kartu membuka modal lebar (di HP berupa sheet) berisi tab Umum (termasuk logo), Aturan email, Pemetaan kamar, dan Komisi.

**Aturan email yang bisa diubah tanpa deploy** (`channel_email_rules`, berversi):

- Isinya data, bukan kode: pengenal pengirim, pola subjek per event (baru/ubah/batal), dan per field berupa selector HTML atau pola teks, ditambah instruksi dan contoh untuk ekstraksi LLM. Workers tidak menjalankan kode dinamis, dan pola dibatasi panjang serta waktu eksekusinya supaya tidak bisa membuat Worker hang.
- Alurnya **draf → uji → terbitkan**. Draf dijalankan ke semua contoh email channel itu (`channel_sample_emails`) dan hasilnya ditampilkan per field. Draf hanya bisa diterbitkan kalau semua contoh lolos. Versi lama bisa dikembalikan dengan satu klik.
- Channel baru bisa langsung jalan dengan LLM saja. Aturan template ditambahkan belakangan untuk channel bervolume tinggi.

**Pemetaan tipe kamar** (`channel_room_mappings`): nama tipe kamar di tiap agent dipetakan ke `room_types` internal. Nama yang belum dipetakan membuat booking berstatus “perlu ditinjau”, tidak ditebak.

**Aturan komisi** (`commission_rules`):

- Model: `percent`, `net_rate`, `fixed_per_booking`, `fixed_per_night`. Dasar perhitungan: harga kamar saja atau termasuk pajak dan biaya.
- Cakupan: channel (wajib), dengan tipe kamar dan rate plan opsional. Ada `valid_from` dan `valid_to`. Program tambahan disimpan sebagai baris terpisah yang ditumpuk.
- Penentuan: override manual di booking (wajib alasan), lalu komisi yang tertulis di email, lalu aturan yang paling spesifik, lalu yang `valid_from`-nya paling baru. Hasil dan ID aturannya disalin ke booking, jadi laporan lama tidak berubah.
- Komisi bertingkat berdasarkan volume masuk fase berikutnya, sebagai penyesuaian bulanan.

**Kuota per tipe kamar:**

- **Alokasi diisi manual** oleh owner/admin (`quota_allocations`: tipe kamar, jumlah, `valid_from`, `valid_to`). Ini kontrak bisnis dan menjadi pegangan.
- **Sisa kuota per malam dihitung otomatis**: alokasi dikurangi booking yang memakai kuota sendiri. Kalau sisa 0, booking berikutnya diberi tanda “akan memakai stok Eazy”.
- **Dicek otomatis ke Eazy**: RPA membaca sisa kuota di Eazy setiap pagi, dan selisihnya muncul di Rekonsiliasi. Untuk Eazy, rekonsiliasi tidak lagi diisi tangan.

**Order ke Eazy lewat RPA** (`eazy_jobs`):

- Status: `queued → running → done`, atau `failed` (retry dengan backoff), lalu `needs_manual` setelah 3 kali gagal. Status `needs_manual` memicu notif dan muncul di daftar tugas.
- Idempoten: sebelum membuat order, RPA mencari order dengan ID booking agent yang sama di Eazy. Booking menyimpan `eazy_order_no`, `stock_source` (`own_quota`|`eazy_stock`), dan `eazy_cost`.
- Setiap langkah menyimpan screenshot dan log. Kredensial Eazy disimpan sebagai secret.
- Pembatalan atau perubahan dari agent juga membuat job RPA yang sesuai.
- Tempat menjalankan browser (Cloudflare Browser Rendering atau server kecil terpisah) diputuskan setelah cara login Eazy diketahui.

**Penagihan dan pembayaran:**

- Per booking disimpan `collection_model` (default dari channel, bisa ditimpa oleh email atau manual).
- `agent_collect` (misalnya Agoda): menjadi **piutang dari agent** sebesar total dikurangi komisi.
- `property_collect`: menjadi **utang komisi ke agent**.
- Menu **Pembayaran** mencatat yang seharusnya diterima per agent per periode (`payouts`, `payout_items`), lalu kamu menandai transfer yang diterima beserta nominalnya, dan selisihnya terlihat. Biaya stok Eazy tampil di menu yang sama sebagai utang ke Eazy.
- **Pendapatan bersih = harga dari tamu − komisi agent − biaya stok Eazy.**

**RBAC:**

- Peran bawaan: Pemilik, Admin (konfigurasi channel, komisi, kuota, tipe kamar), Operasional (booking dan kalender, tanpa angka keuangan), Pembaca laporan.
- Peran adalah kumpulan izin berbentuk string (`channel.manage`, `commission.manage`, `quota.manage`, `eazy.order.send`, `report.finance.view`, …), jadi peran baru bisa dibuat dari admin (`roles`, `permissions`, `role_permissions`, `user_roles`).
- Semua tabel bisnis memakai `property_id`.

**Masih terbuka:** apakah login Eazy memakai CAPTCHA atau OTP (kalau ya, RPA tidak bisa dan tidak boleh melewatinya, jadi alternatifnya perlu dicari bersama pihak Eazy), dan apakah Eazy mengizinkan otomasi atau punya impor/API untuk mitra. Unit fisik tidak dicatat; nomor kamar diambil dari Eazy bila ada.

## Struktur kode & konvensi

Satu monorepo TypeScript (pnpm workspaces). Ada satu Worker yang melayani API, email, cron, dan sekaligus file SPA, supaya cukup satu deploy, satu domain, dan satu aturan Cloudflare Access. Logika bisnis ada di `services` yang bisa dites tanpa HTTP.

```text
<repo>/
├─ apps/
│  ├─ api/                         # Cloudflare Worker
│  │  ├─ src/
│  │  │  ├─ index.ts               # export default { fetch, email, scheduled }
│  │  │  ├─ app.ts                 # Hono app + middleware, export type AppType
│  │  │  ├─ env.ts                 # tipe binding: DB, ASSETS, secrets
│  │  │  ├─ routes/                # bookings, calendar, room-types, quotas,
│  │  │  │                         # reports, reconciliation, settings,
│  │  │  │                         # telegram (webhook), health
│  │  │  ├─ services/              # booking, stock-source, ack, report,
│  │  │  │                         # reconciliation, notification
│  │  │  ├─ repositories/          # semua query Drizzle, satu file per tabel
│  │  │  ├─ email/handler.ts       # simpan → verifikasi → parse → upsert → outbox
│  │  │  ├─ jobs/                  # outbox, reminder, escalation, digest, heartbeat
│  │  │  ├─ channels/              # telegram.ts, alarm.ts (interface AlarmChannel)
│  │  │  ├─ middleware/            # access-jwt, role, error, request-id
│  │  │  └─ lib/                   # clock (WIB), ids, errors
│  │  ├─ test/                     # vitest + @cloudflare/vitest-pool-workers
│  │  └─ wrangler.jsonc            # D1, assets (dist web), cron, email
│  └─ web/                         # React + Vite SPA
│     └─ src/
│        ├─ app/                   # router, layout (sidebar/rail/drawer), providers
│        ├─ features/              # ringkasan, kalender, booking, tamu, laporan,
│        │                         # rekonsiliasi, notifikasi, pengaturan
│        │                         # → masing-masing: components/, hooks/, api.ts
│        ├─ components/ui/         # Glass, Card, Segmented, Sheet, Drawer, Switch
│        ├─ lib/api.ts             # hc<AppType> (Hono RPC client)
│        └─ styles/tokens.css      # warna, radius, shadow, easing dari mockup
├─ packages/
│  ├─ db/                          # schema.ts (Drizzle) + migrations/
│  ├─ shared/                      # schema Zod, enum status, helper tanggal & rupiah
│  └─ parser/                      # parser email Agoda
│     ├─ src/                      # classify, extract-template, extract-llm, validate
│     └─ fixtures/                 # .eml asli yang disamarkan + hasil yang diharapkan
├─ docs/                           # system-design.md, design/ (hasil handoff)
├─ CLAUDE.md                       # aturan untuk Claude Code
├─ biome.json · tsconfig.base.json · pnpm-workspace.yaml
└─ .github/workflows/ci.yml        # typecheck, lint, test, migrasi dry-run
```

**Pilihan library:** Hono (routing, validator Zod, RPC), Drizzle ORM untuk D1 (schema bertipe dan migrasi), Zod, Vitest, TanStack Query dan TanStack Router di web, Biome untuk lint dan format.

**Aturan lapisan** (dicek di code review dan ditulis di `CLAUDE.md`):

- Arah dependensi hanya `routes → services → repositories → db`. Route hanya memvalidasi input dan memanggil service, tanpa query D1 langsung.
- Service menerima dependensinya lewat parameter (`db`, `clock`, `channels`), supaya bisa dites dengan D1 lokal dan jam palsu, misalnya untuk mensimulasikan pukul 00:47.
- Tidak ada state di variabel global Worker. Semua state ada di D1.
- D1 tidak mendukung transaksi interaktif (BEGIN/COMMIT). Perubahan yang harus atomik, misalnya booking + `booking_events` + outbox, dikirim dalam satu `db.batch()`. Optimistic locking dilakukan dengan `UPDATE … WHERE id = ? AND version = ?`, lalu jumlah baris yang berubah dicek.
- Tanggal menginap disimpan sebagai `DATE` lokal properti, timestamp disimpan dalam UTC, dan semua konversi WIB lewat `lib/clock`. Uang disimpan sebagai integer rupiah.
- ID memakai ULID dengan prefiks (`bk_`, `un_`, `rt_`, `gs_`). Error dilempar sebagai `AppError(code)` dan dipetakan ke HTTP di satu middleware.

**Konvensi lain:** nama file kebab-case, satu fitur satu folder di `web/features`, string UI berbahasa Indonesia ditaruh di file fitur masing-masing, commit memakai Conventional Commits.

**Test minimum sebelum merge:** parser lolos semua fixture; service sumber stok (kuota atau Eazy), rekonsiliasi, komisi, dan acknowledge punya unit test; satu test integrasi untuk alur email → booking → outbox → Telegram (Telegram di-mock).

**Perintah utama:** `pnpm dev` (wrangler dev + vite), `pnpm db:generate`, `pnpm db:migrate:local`, `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm deploy`.

Catatan perubahan dari desain awal: SPA tidak lagi di Pages terpisah, tetapi disajikan oleh Worker yang sama (Workers Static Assets). Dengan begitu tidak perlu CORS, dan satu aturan Cloudflare Access sudah melindungi UI dan API. Pengecualiannya hanya `/telegram/callback` dan `/api/health`.

## Trade-off & keputusan

Semuanya di Cloudflare: satu vendor, satu bahasa, biaya Rp0, dan Email Worker memproses email begitu tiba tanpa polling. Harga yang dibayar adalah SQLite (D1) yang lebih terbatas dibanding Postgres, ditambah lock-in ke runtime Workers.

| Keputusan | Dipilih | Alternatif | Alasan / harga yang dibayar |
| --- | --- | --- | --- |
| Sumber data | Email Agoda | Scraping YCS, API channel manager | Email satu-satunya jalur resmi tanpa kontrak. Bergantung pada format email |
| Penerima email | Cloudflare Email Worker | Gmail API polling, Apps Script | Push dalam hitungan detik, tanpa OAuth Gmail. Butuh domain sendiri |
| Compute | Workers + Hono | Supabase Edge Functions, VPS + n8n | Gratis, dekat dengan Email Routing dan Cron. Ada batas CPU per request |
| Database | D1 (SQLite) | Supabase Postgres | Satu vendor, tanpa jeda. Tanpa realtime dan RLS bawaan, cukup untuk volume < 1.000 booking per tahun |
| Auth | Cloudflare Access | Supabase Auth, Clerk | Nol kode, gratis untuk tim kecil. Peran dikelola sendiri di API |
| Realtime UI | Polling 15 detik | SSE / Durable Objects, Supabase Realtime | Paling sederhana. Notif ke HP tetap instan karena lewat Telegram, bukan UI |
| Parser | Template + cadangan LLM | Hanya LLM, hanya regex | Template murah dan deterministik. LLM menutup celah saat format berubah, dengan validasi |
| Alarm | ntfy atau Pushover di balik interface | Panggilan telepon (Twilio) | Gratis atau murah. Panggilan telepon jadi opsi kalau alarm aplikasi masih kurang |
| Frontend | React + Vite, disajikan Worker yang sama | Next.js | SPA di balik login tidak butuh SSR, build lebih sederhana |

**Kalau lebih suka Postgres:** Supabase (Postgres, Auth, Realtime) bisa menggantikan D1, Access, dan polling sekaligus. Email Worker tetap di Cloudflare dan menulis ke Supabase lewat REST. Yang dibayar: dua vendor, dan proyek free tier dijeda kalau lama tidak aktif. Karena Cron harian menulis ke DB, proyek tetap terhitung aktif.

## Roadmap & yang direvisit saat tumbuh

Kerjakan Fase 1 dulu: hanya pipeline dan notifikasi, tanpa UI. Masalah utama selesai di sini, dan dashboard bisa dibangun di atas data yang sudah terkumpul.

&#91;embedded content: roadmap · 4 fase, 3 syarat lanjut\]

Tiap belah ketupat adalah syarat sebelum lanjut ke fase berikutnya.

**Direvisit kalau sistem tumbuh**

- **Jual di lebih dari 1 OTA:** email tidak bisa menyinkronkan ketersediaan antar-kanal, jadi risiko overbooking naik. Saat itu pertimbangkan channel manager berbayar dan jadikan webhook-nya sumber data, dengan email sebagai cadangan.
- **Volume naik pesat atau perlu query analitik berat:** pindah dari D1 ke Postgres (Supabase atau Neon). Schema-nya sudah relasional, jadi migrasinya mekanis.
- **Lebih dari beberapa pengguna aktif bersamaan:** ganti polling dengan SSE dari Durable Object per properti.
- **Direct booking:** butuh payment gateway (Midtrans/Xendit), hold inventaris, dan sinkronisasi ke OTA. Itu proyek tersendiri, jangan ditumpuk di sini.

**Pertanyaan terbuka**

- [ ] Contoh email Agoda asli (konfirmasi, perubahan, pembatalan) untuk fixture parser v1, termasuk nama tipe kamar persis seperti di email
- [ ] Berapa persen komisi Agoda yang berlaku untuk properti ini?
- [ ] Tipe kamar di Agoda sudah diketahui dari listing Anagata Tanjung Benoa Bali: Premium Room (40 m²), Family Room (49 m²), Suite Room (47 m²), semuanya maks 3 dewasa. Yang masih dibutuhkan: jumlah kuota per tipe sesuai kontrak dengan Eazy, dan nama tipe yang sama di Eazy Hospitality
- [ ] Saluran alarm push: ntfy atau Pushover (ditunda, sementara memakai pengingat Telegram berulang)
- [x] Eazy Hospitality punya API? Tidak. Tetap disinkronkan manual, dan nama tipe kamarnya dicatat sebagai acuan

**Infrastruktur (ditahan sampai kamu siap)**

- [ ] Domain: belum ada. Dibutuhkan untuk Cloudflare Email Routing (`booking@domain`). Domain murah apa pun cukup, asalkan DNS-nya dikelola Cloudflare
- [ ] Lokasi kode: repo GitHub atau dibuat di workspace lalu diunduh
