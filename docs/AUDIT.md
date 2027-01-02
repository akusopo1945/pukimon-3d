# Audit Implementasi — PUKIMON 3D v2.14.0 (hotfix)

Tanggal audit: 2027-01-02 (diperbarui untuk v2.14.0 hotfix)
Cakupan: seluruh `src/`, `public/`, `docs/`, `README.md`, `index.html`, `.github/workflows/`.
Metode: pembacaan kode langsung + cross-check klaim dokumentasi terhadap data dan perilaku aktual.

## 1. Inventaris terverifikasi (sudah terealisasi)

| Area | Status | Bukti |
| --- | --- | --- |
| Spesies / jurus / ability / tipe | 26 spesies, 47 jurus, 11 ability, 6 tipe | `src/data/species.ts` |
| Region / peta | 5 region, 16 peta (6 Palmwind: Town, Route 29, Pond, Home, Puki Center, Hall + 4 region 64×64 + 6 lantai gua) | `src/data/maps.ts`, `worldgen.ts`, `dungeons.ts` |
| Battle | PP, STAB, priority, multi-hit, status, stat stage, cuaca, ability, held item, crit, cutscene, AI | `src/main.ts`, `src/game/battle.ts` |
| Progression | 4 Warden, keeper/guard gua, 3 Deep Warden, 3 shrine legendaris, Battle Tower endless (board lokal), 11 quest, 10 achievement, Bond bonus friendship ≥200 | `quests.ts`, `achievements.ts`, `tower.ts`, `worldgen.ts`, `dungeons.ts` |
| Ekonomi | 7 item toko (`orb 100`, `greatorb 300`, `potion 150`, `berry 80`, `band 600`, `shell 600`, `bike 1500`), relearn 250 | `src/game/economy.ts` |
| Dunia | Day/night, encounter malam, cuaca, fishing, hidden sparkle, garden, bike, fast travel, nursery/egg, move tutor, minigame harian | `src/main.ts`, `src/engine/world.ts` |
| UI/UX | Save 3 slot + 2 backup, `.puki`/JSON export-import, Box (sort/search/preset/drag-drop), Journal, World Map, i18n EN/ID/JV, a11y, key remap, quality preset | `src/ui/overlays.ts`, `settings.ts`, `i18n.ts` |
| Platform | PWA offline cache + icon PNG 192/512/maskable, auto-fullscreen + tombol, touch controls + pinch zoom, gamepad + fokus UI + sembunyi tombol touch + rumble/pilih controller/remap/deadzone, fallback WebGL + pemulihan context loss, modal internal, `npm test` di CI | `public/sw.js`, `public/manifest.webmanifest`, `src/ui/fullscreen.ts`, `src/ui/gamepad.ts`, `src/ui/settings.ts`, `src/main.ts`, `tests/run.ts` |
| Perbaikan v2.3.x | Bike kembali ke samping Home saat respawn; NPC gua tidak memblokir pintu; pintu kanan palsu lantai bawah dihapus | `src/main.ts`, `src/engine/world.ts`, `src/data/dungeons.ts` |
| Penambahan v2.6.0 | Pilih karakter ♀ **Loki** / ♂ **Ush** saat New Game + preview 3D, `gender` tersimpan di save; BGM MP3 per wilayah dengan crossfade & fallback prosedural; SFX preload/decode + trim leading silence, SFX dialog saat kotak dialog terbuka | `src/ui/overlays.ts`, `src/engine/models.ts`, `src/engine/title-scene.ts`, `src/game/state.ts`, `src/audio.ts`, `src/main.ts`, `public/bgm/` |
| Penambahan v2.7.0 | Main menu grid 2 kolom + toggle bahasa cepat, 3 kartu slot sejajar, Settings 4 tab, Pause Menu 6 tab dengan Resume pinned; seluruh panel menu tanpa scroll | `src/ui/overlays.ts`, `src/style.css`, `src/i18n.ts` |
| Penambahan v2.7.1 | Layar pembuka "Press SPACE or click anywhere to continue" sebelum Main Menu, sekaligus membuka audio (autoplay unlock) | `src/ui/overlays.ts`, `src/main.ts`, `src/style.css`, `src/i18n.ts` |
| Penambahan v2.7.2 | Peta dunia (TAB) tanpa scroll: layout 2 kolom, canvas menyesuaikan `dvh`, Fast Travel 2–4 kolom, tombol Close di-pin | `src/ui/overlays.ts`, `src/style.css` |
| Penambahan v2.8.0 | Journal panduan aktif (`Track`/langkah demi langkah/Fast Travel/penanda objective), label warp & legenda Cave di peta TAB, papan petunjuk + dialog NPC ke pintu gua, beacon 3D bercahaya di pintu `D` | `src/game/guide.ts`, `src/ui/overlays.ts`, `src/main.ts`, `src/style.css`, `src/data/worldgen.ts`, `src/data/dungeons.ts`, `src/engine/world.ts` |
| Penambahan v2.8.1 | Mulut gua/tambang 3D di overworld (lengkungan batu, penyangga kayu, lentera berkedip, beacon, rel kereta di Ember Mine) menghadap jalur masuk; papan Frost Hollow digeser agar tidak bertabrakan | `src/engine/world.ts`, `src/data/worldgen.ts`, `tests/run.ts` |
| Penambahan v2.8.2 | Semua warp gua / ruang bawah tanah tidak otomatis: harus menekan `E` (atau tombol interaksi gamepad/touch) di pintu masuk, dengan prompt `[E] Enter/Exit {name}`; langkah Journal diperbarui | `src/main.ts`, `src/game/guide.ts`, `src/i18n.ts`, `tests/run.ts` |
| Penambahan v2.8.3 | Radius prompt pintu gua diperlebar ke 1.3 tile dari titik warp agar cukup berdiri di depan mulut gua | `src/main.ts` |
| Penambahan v2.9.0 | Fast Travel jadi fitur berbayar: **World Map** 38.888 coins membuka teleport ke region yang sudah dikunjungi (+ hub Palmwind), **Return Charm** 5.000 coins (3× pulang ke Town); map basic & semua gua tetap wajib jalan kaki | `src/game/travel.ts`, `src/game/economy.ts`, `src/game/state.ts`, `src/game/guide.ts`, `src/ui/overlays.ts`, `src/main.ts`, `src/style.css` |
| Penambahan v2.9.1 | Peta TAB jadi dua langkah: pilih tujuan → pratinjau canvas + titik tiba + badge Preview → konfirmasi `Enter: {name}` | `src/ui/overlays.ts`, `src/style.css`, `src/i18n.ts`, `tests/run.ts` |
| Penambahan v2.10.0 | Rombak Palmwind Town (Paket A+B): **Palmwind Hall** baru (Clockkeeper Oren, papan quest, dinding piala, baling-baling cuaca, penginapan), Puki Center tetap satu-satunya, Home diperluas + kasur/alarm/dapur/lemari; jam kota + HUD `Day N · HH:MM` (ikon matahari/bulan), cutscene tidur, reset harian minigame per `dayCount`, jadwal malam NPC, resep masakan (Berry Tea, Energy Tart), gaya kamar (Meadow/Sunset/Ocean/Starry), cuaca Rain/Snow/Auto, lampu jalan & menara jam beranimasi | `src/game/time.ts`, `src/game/town.ts`, `src/data/maps.ts`, `src/engine/world.ts`, `src/engine/weather.ts`, `src/ui/overlays.ts`, `src/ui/icons.ts`, `src/main.ts`, `src/game/state.ts`, `src/game/guide.ts`, `src/style.css`, `src/i18n.ts`, `tests/run.ts` |
| Penambahan v2.11.0 | Chip party di HUD kiri-bawah jadi tombol interaktif (klik/tap atau tombol `1`–`6`): membuka kartu **Pukimon Details** (portrait, tipe, HP/XP/Friendship + Bond, ATK/DEF/SPD, Ability, Held Item, 4 jurus dengan PP), navigasi `◀`/`▶`, dan **Set as Lead** | `src/ui/overlays.ts`, `src/main.ts`, `src/style.css`, `src/i18n.ts`, `tests/run.ts` |
| Penambahan v2.12.0 | Paket inti mobile: tombol **Run** toggle di kanan-atas bawah Menu (hanya perangkat sentuh), tab **Settings → Touch** (transparansi tombol 25–100%, ukuran tombol S/M/L, ukuran teks HUD Compact/Normal/Large, getaran), ikut export/import settings | `src/ui/settings.ts`, `src/ui/overlays.ts`, `src/main.ts`, `src/style.css`, `src/i18n.ts`, `tests/run.ts` |
| Penambahan v2.13.0 | **Mobile Smooth**: deteksi kualitas otomatis (HP lemah → Low, perangkat sentuh lain → Medium, desktop → High; nilai `high` auto-save versi lama diabaikan di HP kecuali dipilih eksplisit di Settings → Graphics), tier Low/Medium render langsung tanpa composer + bayangan Basic + partikel cuaca 50%/75%, resolusi adaptif berbasis FPS, tombol sentuh fire di `pointerdown` (multi-touch instan, tanpa tap-highlight/zoom), tuas analog **Floating** (default, muncul di bawah jempol) / **Fixed** dengan deadzone, sensitivitas, pratinjau geser + Reset, mode **Left-handed**, tombol **Run** dipindah ke gugus tombol aksi kanan, tag NPC di-throttle ~10 Hz | `src/main.ts`, `src/ui/overlays.ts`, `src/ui/settings.ts`, `src/engine/weather.ts`, `src/style.css`, `src/i18n.ts`, `tests/run.ts` |
| Perbaikan v2.13.1 | Karakter berjalan sendiri setelah battle/dialog di mobile: `Game.animate()` mengosongkan `touchMove` setiap frame saat `mode !== 'world'`, `startBattle()` mengosongkan `touchMove`, `Overlays.hideHud()` melepas tuas yang sedang aktif sebelum HUD dihapus, `showDialog()` melepas tuas saat `.dialog-open`, ditambah listener jendela `pointerup`/`pointercancel`/`blur`/`visibilitychange` sebagai pengaman | `src/main.ts`, `src/ui/overlays.ts` |
| Optimasi v2.14.0 | **Performance Pass** untuk desktop & mobile: `Instancer` + `PartSet`/`adoptModel` menggabungkan seluruh world ke bucket `InstancedMesh` (Town 444 → 27 mesh, 12 → ≤5 PointLight yang dipool mengikuti posisi pemain, NPC/wild/animasi tetap berjalan lewat pivot tree), bayangan Medium 512/±12 @30 Hz, resolusi adaptif High (floor 0.75), bloom setengah resolusi, LRU 3 peta, prompt/target 10 Hz, render world 30 Hz di balik menu, cache DOM `setPrompt`/`positionEmote` | `src/engine/world-batch.ts`, `src/engine/world.ts`, `src/engine/models.ts`, `src/main.ts`, `src/ui/overlays.ts` |
| Hotfix v2.14.0 (`3801854`) | Error startup `Cannot read properties of undefined (reading 'shadow')`: `applyQuality()` dipanggil di constructor sebelum `this.sun` dibuat; `applySunShadow()` kini di-guard `if (!this.sun) return;` dan dipanggil ulang setelah sun dibuat | `src/main.ts` |
| Hotfix v2.14.0 (`71964f3`) | Badan NPC/Pukimon liar hilang setelah instancing: bagian root-level (`pivot = null`) ditulis tanpa `root.matrixWorld` sehingga menumpuk di origin; `PartSet.flush()` kini mengalikan `root.matrixWorld × local`, plus assertion regresi di `tests/run.ts` | `src/engine/world-batch.ts`, `tests/run.ts` |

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

## 3. Mekanisme parsial / celah kecil (status v2.5.0)

1. **Penyimpanan lokal saja.**
   - Pindah perangkat/browser tidak membawa save kecuali export/import manual `.puki`/JSON.
2. **QA browser manual dan tuning lanjutan** masih berupa backlog (lihat bagian 5).

### Sudah diselesaikan di v2.5.0

- **WebGL resilience:** renderer mencoba opsi fallback (`antialias: false`, `low-power`); jika semua gagal tampil overlay lokal + Reload, bukan uncaught error. `webglcontextlost`/`webglcontextrestored` menjeda dan memulihkan render + kualitas.
- **Gamepad polish:** rumble (`vibrationActuator`), pilih controller (`pukimon3d_pad`), deadzone 8–60%, remap 8 aksi, UI di Settings → Controls dan Pause Menu, ikut export/import settings (v2).
- **Modal internal:** `showCopyModal` dan `promptTextarea` menggantikan seluruh `window.prompt` clipboard; dukungan navigasi/aktivasi gamepad untuk textarea.

### Sudah diselesaikan di v2.4.0

- **Friendship Bond bonus:** friendship ≥200 memberi +10% damage dan −10% damage diterima (`src/game/battle.ts`).
- **Integrasi Frostpeak:** `explore4` mencakup `frostpeak`; `warden_trio` mencakup Warden Bora; quest baru `guardian_frost`; achievement `warden_trio` jadi "Warden Quartet".
- **PWA icons:** PNG 192, PNG 512, maskable 512; manifest, `apple-touch-icon`, SW precache.
- **i18n prompt fallback:** 4 label `window.prompt` diterjemahkan ID/JV.
- **Test suite di repo:** `tests/run.ts`, `npm test`, dan langkah CI sebelum build.

## 4. Ketidaksesuaian dokumentasi yang diperbaiki dalam audit ini

- `README.md`:
  - Harga Puki Bike di bagian Content masih 300 (aktual 1500).
  - Jumlah achievement masih 8 (aktual 10), side quest masih 5 (aktual 11), gua masih "2 cave dungeons" (aktual 3 gua / 6 lantai).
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

1. ~~**Gamepad polish**~~ — selesai di v2.5.0.
2. ~~**Modal input internal**~~ — selesai di v2.5.0.
3. **QA browser manual** — checklist dan evidence untuk desktop/mobile/gamepad.
4. **Tuning ekonomi/level** — kumpulkan data sesi dan seimbangkan kurva.
5. **Backlog fitur besar** — trading/link battle, cloud save, leaderboard global, region/dungeon baru.
