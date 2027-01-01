# Audit Implementasi — PUKIMON 3D v2.3.2

Tanggal audit: 2027-01-02
Cakupan: seluruh `src/`, `public/`, `docs/`, `README.md`, `index.html`, `.github/workflows/`.
Metode: pembacaan kode langsung + cross-check klaim dokumentasi terhadap data dan perilaku aktual.

## 1. Inventaris terverifikasi (sudah terealisasi)

| Area | Status | Bukti |
| --- | --- | --- |
| Spesies / jurus / ability / tipe | 26 spesies, 47 jurus, 11 ability, 6 tipe | `src/data/species.ts` |
| Region / peta | 5 region, 15 peta (5 Palmwind + 4 region 64×64 + 6 lantai gua) | `src/data/maps.ts`, `worldgen.ts`, `dungeons.ts` |
| Battle | PP, STAB, priority, multi-hit, status, stat stage, cuaca, ability, held item, crit, cutscene, AI | `src/main.ts`, `src/game/battle.ts` |
| Progression | 4 Warden, keeper/guard gua, 3 Deep Warden, 3 shrine legendaris, Battle Tower endless (board lokal), 10 quest, 10 achievement | `quests.ts`, `achievements.ts`, `tower.ts`, `worldgen.ts`, `dungeons.ts` |
| Ekonomi | 7 item toko (`orb 100`, `greatorb 300`, `potion 150`, `berry 80`, `band 600`, `shell 600`, `bike 1500`), relearn 250 | `src/game/economy.ts` |
| Dunia | Day/night, encounter malam, cuaca, fishing, hidden sparkle, garden, bike, fast travel, nursery/egg, move tutor, minigame harian | `src/main.ts`, `src/engine/world.ts` |
| UI/UX | Save 3 slot + 2 backup, `.puki`/JSON export-import, Box (sort/search/preset/drag-drop), Journal, World Map, i18n EN/ID/JV, a11y, key remap, quality preset | `src/ui/overlays.ts`, `settings.ts`, `i18n.ts` |
| Platform | PWA offline cache, auto-fullscreen + tombol, touch controls + pinch zoom, gamepad + fokus UI + sembunyi tombol touch | `public/sw.js`, `src/ui/fullscreen.ts`, `src/ui/gamepad.ts` |
| Perbaikan v2.3.x | Bike kembali ke samping Home saat respawn; NPC gua tidak memblokir pintu; pintu kanan palsu lantai bawah dihapus | `src/main.ts`, `src/engine/world.ts`, `src/data/dungeons.ts` |

## 2. Belum terealisasi (roadmap / non-goal)

| Fitur / mekanisme | Status | Catatan |
| --- | --- | --- |
| Trading Pukimon | Belum ada | Tidak ada kode/UI trade; dinyatakan non-goal. |
| Link battle / multiplayer | Belum ada | Battle hanya lokal 1 pemain. |
| Akun online / cloud save | Belum ada | Save hanya `localStorage`; tidak ada backend. |
| Leaderboard global | Belum ada | Battle Tower hanya menyimpan top-5 lokal di `pukimon3d_tower_lb` (`src/game/tower.ts`). |
| Region / dungeon tambahan | Belum ada | Roadmap; konten berhenti di Frostpeak + 3 gua (6 lantai). |
| QA browser manual menyeluruh | Belum tercatat | Tidak ada checklist/evidence QA di repo. |
| Tuning ekonomi/level lanjutan | Parsial | Angka sudah dipusatkan di `economy.ts`, belum ada laporan tuning berbasis data. |
| Polish animasi lanjutan | Berkelanjutan | Bergantung feedback browser; belum ada daftar backlog khusus. |

## 3. Mekanisme parsial / celah kecil

1. **Friendship belum punya efek gameplay.**
   - Data `friendship` (0–255) disimpan, ditampilkan sebagai `♥` di HUD/party/box, dan naik saat jalan/win/level-up/hatch (`src/main.ts:1924-1928`, `2267`, `2431`, `src/game/state.ts:195`).
   - Belum memengaruhi evolusi, damage, harga, atau item apa pun.
2. **Integrasi Frostpeak belum lengkap di quest/achievement.**
   - Quest `explore4` masih mengecek 4 region lama (`palmwind`, `mosswood`, `ember`, `tidal`) dan tidak menyertakan `frostpeak` (`src/game/quests.ts:41-47`).
   - Achievement `warden_trio` hanya mencakup Fern/Ignis/Coral, belum Bora (`src/game/achievements.ts:14`).
   - Tidak ada side quest khusus Warden Bora/Frostpeak; rantai legendaris berhenti di Tidal.
3. **PWA icon belum lengkap.**
   - `public/manifest.webmanifest` hanya punya `icon.svg` (`sizes: any`), tanpa PNG 192/512 atau `maskable`.
   - `index.html:27` memakai SVG untuk `apple-touch-icon` (iOS umumnya butuh PNG).
   - Offline cache tetap berfungsi (`public/sw.js`).
4. **Gamepad belum punya fitur lanjutan.**
   - Hanya membaca controller pertama (`src/ui/gamepad.ts:31-34`), tanpa rumble, tanpa remap tombol gamepad, tanpa pengaturan deadzone.
   - Navigasi UI, dialog, battle, fishing, dan auto-hide tombol mobile sudah jalan.
5. **i18n belum 100% untuk fallback browser.**
   - Empat string `window.prompt` fallback masih Inggris: `Copy your save JSON:`, `Paste save JSON:`, `Copy your settings JSON:`, `Paste settings JSON:` (`src/main.ts:686,696,981,990`).
   - Semua key `t()`/`i18nT()`/`showToast()` literal yang dicek ada di kamus ID/JV; nama NPC/dialog/quest/achievement lolos test i18n.
6. **Otomasi test belum masuk repo.**
   - `package.json` hanya punya `dev`, `build`, `preview`; tidak ada `test`.
   - CI `.github/workflows/pages.yml` hanya menjalankan `npm ci` + `npm run build`.
   - Test logika (map, dungeon, ekonomi, i18n, battle FX, dll.) dijalankan ad-hoc dengan esbuild di luar repo, jadi tidak otomatis menjaga regresi.
7. **Penyimpanan lokal saja.**
   - Pindah perangkat/browser tidak membawa save kecuali export/import manual `.puki`/JSON.

## 4. Ketidaksesuaian dokumentasi yang diperbaiki dalam audit ini

- `README.md`:
  - Harga Puki Bike di bagian Content masih 300 (aktual 1500).
  - Jumlah achievement masih 8 (aktual 10), side quest masih 5 (aktual 10), gua masih "2 cave dungeons" (aktual 3 gua / 6 lantai).
  - Loop region masih menyebut 4 region tanpa Frostpeak.
  - Baris kontrol gamepad/touch/menu/fullscreen diperbarui; nomor daftar gameplay dirapikan (ada nomor 17 ganda); heading `## Content` ganda dihapus.
  - Kalimat NPC "gather near doors at night" tidak lagi benar setelah v2.3.2 (night spot menjauhi pintu; gua tidak ikut jadwal malam).
  - Project structure diperbarui (Frost Hollow, Frostpeak, `economy.ts`, `tower.ts`, `fullscreen.ts`, `gamepad.ts`, lokasi `i18n.ts`, `docs/AUDIT.md`).
- `docs/PRD.md`:
  - Non-goals masih menyebut mobile touch, audio, animasi, dan post-processing sebagai non-goal padahal sudah diimplementasikan.
  - Section 5 Core experience dan Section 6 Content spec masih versi awal (10 spesies, 5 peta, 2 item, 2 trainer) — diperbarui ke 26 spesies, 15 peta, 12 trainer/bos utama, item dan mekanik terkini.
  - Roadmap diperluas dengan daftar fitur belum terealisasi + mekanisme parsial + link ke audit ini.
- `docs/WORKFLOW.md`:
  - Jumlah peta/spesies di gate verifikasi diperbarui (15 peta, 26 spesies) dan dicatat bahwa test otomasi belum ada di repo.
- Section historis `5.10`–`5.34` di PRD dan entri lama CHANGELOG dipertahankan sebagai catatan rilis; angka terkini ada di Section 6 dan audit ini.

## 5. Rekomendasi prioritas berikutnya

1. **Test suite di repo + `npm test` di CI** — cegah regresi map/dungeon/i18n/ekonomi/battle.
2. **Lengkapi integrasi Frostpeak** — masukkan Frostpeak ke quest eksplorasi/achievement Warden atau tambah quest khusus.
3. **Beri efek pada friendship** — mis. syarat evolusi alternatif, bonus kecil, atau item khusus.
4. **PWA icons PNG 192/512 + maskable** — tingkatkan kompatibilitas install iOS/Android.
5. **Gamepad polish** — rumble, pilih controller, remap/deadzone.
6. **Rapikan i18n fallback prompt** dan pertimbangkan modal input internal pengganti `window.prompt`.
