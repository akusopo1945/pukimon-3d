# Battle FX & Cutscene Overhaul — Task Spec (v2.0.0)

> Acuan untuk AI agent lanjutan. Baca dokumen ini sebelum mulai.
> Repo: `/root/game/pukimon-3d`, branch `master`, deploy ke `https://pukimon.indo.dev/`.
> Target versi: **v2.0.0** (rilis besar). Versi saat ini: v1.9.0.

## Tujuan

Improve animasi berbagai skill agar lebih realistis dan premium. Tambah cutscene untuk critical dan event serangan spesial. Sinkron dengan mekanisme battle yang sudah ada. Kompleks, no mistakes, tidak terburu-buru.

---

## Arsitektur Saat Ini (baca dulu!)

### File kunci

| File | Peran |
|------|-------|
| `src/engine/battle-scene.ts` (689 baris) | Three.js scene battle. Kamera, arena, partikel, proyektil, animasi creature. |
| `src/ui/battle-ui.ts` (276 baris) | DOM overlay battle: HP bar, damage number, banner, flash, menu, pesan. |
| `src/main.ts` (~2900 baris) | Orkestrasi battle di `startBattle()` / `executeMove()` (~baris 2300–2900). |
| `src/data/species.ts` (521 baris) | `MOVES`, `SPECIES`, `MoveDef`, type chart, ability, status. |
| `src/audio.ts` | SFX synthesizer (`this.audio.sfx.*`). |
| `src/style.css` | Style battle DOM (`battle-banner`, `dmg-num`, `battle-flash`, dll). |
| `src/ui/cinematics.ts` | Fade, loading, title card (dipakai transisi region). |

### BattleScene API yang sudah ada

```
// Animasi dasar (Promise-based, di-resolve saat durasi selesai)
lunge(side): Promise<void>     // penyerang lunge ke depan, 0.46s
hurt(side): Promise<void>      // target shake/tilt, 0.36s
faint(side): Promise<void>     // target rotate+sink+dissolve, 0.7s
sendOut(side): Promise<void>   // creature scale 0→1.55 + ring, 0.5s

// FX
burst(side, color): void       // 12 partikel kotak + ring, 0.45s
moveFx(side, type, color): void // FX per tipe: fire/water/grass/electric/rock/normal
  - fire: percikan api naik, gravity rendah, spin 5
  - water: buih tersebar, gravity -5
  - grass: partikel hijau, spin 10
  - electric: partikel di lintasan + bolt + proyektil cepat 0.2s
  - rock: proyektil dodecahedron arc tinggi dari atas
  - normal: fallback ke burst()
sparkle(side): void            // 24 partikel multi-warna, 1.1s
ring(pos, color, max): void      // ring expanding
throwOrb(side): void           // proyektil orb dari trainer ke target

// Kamera
critZoom(): void               // zoom in 0.55s (skip jika reduceMotion)
cameraShake(amount): void      // shake 0.28s (skip jika reduceMotion)
cinematic(kind, dur): void     // 'evolution' (orbit) | 'warden' (dolly-in)

// Status
setStatusFx(side, status|null): void  // aura partikel burn/poison/para/sleep

// Setup
setArena(region, cave): void
setWeather(weather): void      // rain/storm/sun/snow/clear → Points particle
setReduceMotion(v): void
setCombatants / setPlayerSpecies / setEnemySpecies / removeCombatant
resize(aspect): void
update(dt): void               // dipanggil di game loop, update semua anim/FX
```

### MoveDef fields yang relevan untuk FX

```ts
interface MoveDef {
  id: string; name: string; type: PukiType;
  power: number; accuracy: number; pp: number;
  priority?: number;          // Aqua Jet, Quick Pounce
  target?: 'self' | 'foe';
  status?: StatusKind;        // burn/poison/para/sleep
  statusChance?: number;
  statChanges?: Partial<Record<StatKey, number>>;
  multi?: [number, number];   // Double Tap 2-3 hits
  drain?: number;             // 0.5 = heal 50% damage (Drain Bloom, Root Drain, Pine Crush)
  recoil?: number;            // 0.25 = hurt 25% damage (Magma Charge, Volt Crash, Mane Cyclone)
  highCrit?: boolean;         // Flare Fang, Riptide, Shadow Pounce, Frost Fang
}
```

### Flow executeMove saat ini (~main.ts:2490–2600)

```
1. bs.moveFx(targetSide, move.type, typeHex(move.type))   // FX muncul SEBELUM lunge
2. loop multi-hit: calcDamage → applyDamage, track total/lastEff/lastCrit/sturdy
3. if lastCrit → bs.critZoom()
4. await bs.lunge(side)                                     // penyerang lunge
5. bui.damageNumber(targetSide, total, lastEff, lastCrit)
6. bui.flash(color, strength)                               // warna: crit=emas, super=merah muda, weak=abu
7. bs.burst(targetSide, typeHex(move.type))                // burst partikel
8. this.shake(amount)                                       // 0.45 jika crit/super, else 0.22
9. audio.sfx.hit(lastEff) + bonk jika super + giggle jika crit
10. await bs.hurt(targetSide)
11. setInfo target (expr: faint/hurt)
12. message: Sturdy, multi-hit count, critical, super/not effective
13. status inflict (statusChance)
14. drain heal / recoil damage
15. stat changes (statChanges pada defender)
16. berry trigger
17. static ability
```

### SFX yang tersedia (`audio.sfx.*`)

`click`, `confirm`, `error`, `hit(eff)`, `orbThrow`, `catchOk`, `catchFail`, `heal`, `levelup`, `evolution`, `encounter`, `transition`, `buy`, `cast`, `fishOk`, `fishFail`, `boing`, `bonk`, `slideWhistle`, `pop`, `giggle`, `sadTrombone`.

Tidak ada: `crit`, `whoosh`, `rumble`, `thunder`, `splash`, `crack`, `slash`. Perlu tambah.

### Mode yang mempengaruhi FX

- `this.fast` (toggle settings) → `BattleUI.setFast(v)` → typing speed 4ms. Belum ada skip animasi.
- `this.a11y.reduceMotion` → `BattleScene.setReduceMotion(v)` → skip cameraShake, critZoom, setStatusFx, weather sway.
- `BattleUI` punya `banner(title, sub)` (DOM, 1.5s) dan `flash(color, strength)` (DOM, 0.28s).

---

## Rencana Implementasi (4 fase, 1 rilis)

### Fase 1 — FX per jurus (MOVE_FX table)

**Tujuan:** tiap move punya signature FX, bukan hanya per tipe.

**Tabel `MOVE_FX` di `battle-scene.ts`** (atau file baru `src/engine/move-fx.ts`):

```ts
type FxKind = 'projectile' | 'beam' | 'slash-arc' | 'shockwave' | 'burst' | 'trail' | 'ground-crack' | 'aura' | 'drain-orb' | 'multi-hit';
interface MoveFxDef {
  kind: FxKind;
  color?: number;          // override typeHex
  geo?: 'sphere' | 'box' | 'cone' | 'dodeca' | 'custom';
  count?: number;          // partikel
  travel?: number;         // durasi proyektil detik
  arc?: number;            // tinggi arc proyektil
  scale?: number;          // ukuran partikel
  gravity?: number;
  spin?: number;
  recoilFx?: boolean;      // efek recoil ke penyerang
  drainFx?: boolean;       // orb balik ke penyerang
  multiDelay?: number;     // jeda antar hit multi (ms)
  hits?: number;           // override multi hit count
}
const MOVE_FX: Partial<Record<string, MoveFxDef>> = {
  flarefang:    { kind: 'slash-arc', color: 0xff5a1f, count: 16, spin: 12 },      // gigitan api + percikan
  tidalwave:    { kind: 'shockwave', color: 0x4aa3ff, scale: 1.4 },               // ombak tinggi + buih
  magmacharge:  { kind: 'trail', color: 0xff3a00, recoilFx: true },               // trail lava + recoil
  comettail:    { kind: 'projectile', color: 0xffe8a0, arc: 3.0, travel: 0.4 },   // bayangan slam dari atas
  thunderroll:  { kind: 'projectile', color: 0xffd23f, geo: 'sphere', travel: 0.3, arc: 0.8 }, // bola listrik menggelinding
  rootdrain:    { kind: 'drain-orb', color: 0x5cc46a, drainFx: true },            // akar menyeret HP
  drainbloom:   { kind: 'drain-orb', color: 0x9fe07a, drainFx: true },
  pinecrush:    { kind: 'ground-crack', color: 0x3f8f6a, drainFx: true },
  doubletap:    { kind: 'multi-hit', color: 0xc8d6e6, multiDelay: 180 },          // 2-3 pukulan cepat
  aquajet:      { kind: 'trail', color: 0x4aa3ff, travel: 0.18 },                 // priority afterimage
  quickpounce:  { kind: 'trail', color: 0xf1e9dc, travel: 0.18 },
  riptide:      { kind: 'slash-arc', color: 0x2f7fe0, highCrit: true },           // highCrit slash
  shadowpounce: { kind: 'slash-arc', color: 0x9fb2c8, highCrit: true },
  frostfang:    { kind: 'slash-arc', color: 0x8fd8f0, highCrit: true },
  // ...sisanya fallback ke moveFx(side, type, color) yang sudah ada
};
```

**Metode baru di BattleScene:**
- `playMoveFx(side: Side, moveId: string, type: PukiType): Promise<void>` — lookup MOVE_FX, fallback ke `moveFx()`.
- `drainOrb(from: Side, to: Side, color: number): Promise<void>` — orb HP dari target ke penyerang.
- `recoilFx(side: Side, color: number): void` — burst kecil ke penyerang.
- `multiHitFx(side: Side, moveId: string, type: PukiType, hitIndex: number): void` — FX per hit dengan jeda.

**Integrasi:** ganti `bs.moveFx(targetSide, move.type, typeHex(move.type))` di main.ts:2518 dengan `await bs.playMoveFx(targetSide, moveId, move.type)`.

**Primitive bersama yang perlu dibuat (reuse di banyak move):**
- `projectile(from, to, color, opts)` — sudah ada di `this.projectiles`, generalisasi.
- `beam(from, to, color, dur)` — silinder/torus dari source ke target (lihat bolt electric yang sudah ada).
- `slashArc(side, color, count)` — arc partikel melengkung di depan target.
- `shockwaveRing(pos, color, maxScale, dur)` — generalisasi `ring()` dengan multiple expanding rings.
- `groundCrack(side, color)` — retakan tanah (plane geometry dengan pattern) di bawah target.
- `trail(side, color, dur)` — afterimage mesh mengikuti lunge.

### Fase 2 — Koreografi serang & kena

**Tujuan:** windup → lunge → hit-stop → knockback → recoil, dengan timing yang pas.

**Modifikasi `run(kind, side, dur)` dan anim system:**

Saat ini animasi: `lunge` (windup + dash), `hurt` (shake), `faint` (tilt+sink). Perlu tambah:

- `lungePremium(side, moveId): Promise<void>` — lunge dengan windup lebih dramatis untuk move power tinggi (>70). Windup 0.12s → dash 0.2s → hit-stop 0.06s (freeze) → knockback 0.15s.
- `hitStop(ms: number): Promise<void>` — freeze seluruh scene (anim + FX) untuk beberapa ms. Implementasi: flag `this.frozen = true` di `update()`, skip `this.t += dt` dan semua anim advance. Resolve setelah timeout.
- `knockback(side, amount): Promise<void>` — target terdorong ke belakang lalu balik (0.2s).
- `recoilAnim(side): Promise<void>` — penyerang terkejut ke belakang (0.2s), untuk move recoil.

**Flow baru executeMove (ganti baris ~2518-2550):**

```
1. await bs.playMoveFx setup (windup, bukan langsung muncul)
2. await bs.lungePremium(side, moveId)
3. loop multi-hit dengan multiDelay:
   a. hit FX (burst/projectile per hit)
   b. hit-stop 60ms (critical: 120ms)
   c. damageNumber per hit (atau total di akhir)
   d. await bs.knockback(targetSide) (hanya hit terakhir)
4. if lastCrit → cutscene (Fase 3)
5. bui.flash / bs.burst / shake (sudah ada)
6. await bs.hurt(targetSide)
7. if recoil → bs.recoilAnim(side) + recoilFx
8. if drain → bs.drainOrb(targetSide, side, color) + heal
```

**Hit-stop detail:**
- Normal: 40-60ms freeze.
- Critical: 100-140ms freeze + slow-mo 0.3s (timeScale 0.3 lalu balik).
- Super effective: 60ms freeze.
- Multi-hit: hit-stop 30ms per hit, 80ms di hit terakhir.

**Implementasi slow-mo:**
- `private timeScale = 1` di BattleScene.
- `update(dt)` pakai `const adt = dt * this.timeScale`.
- `slowMo(scale: number, dur: number): Promise<void>` — tween timeScale ke `scale`, tahan, tween balik ke 1.
- Di fast mode: skip slow-mo, hit-stop tetap (pendek).

### Fase 3 — Cutscene event spesial

**Tujuan:** event battle penting mendapat cutscene sinematik 0.4–0.9 detik.

**Event yang perlu cutscene:**

| Event | Trigger | Durasi | Konten |
|-------|---------|--------|--------|
| **Critical Hit** | `lastCrit === true` | 0.6s | slow-mo + zoom wajah penyerang + speed lines + banner `CRITICAL!` + freeze-frame impact + flash emas + damage number membesar |
| **Super Effective** | `lastEff > 1 && !lastCrit` | 0.4s | banner `SUPER EFFECTIVE!` + tint warna tipe + kamera dolly-in ringan |
| **Not Very Effective** | `lastEff < 1` | 0.3s | banner `NOT VERY EFFECTIVE...` + tint abu + kamera sedikit mundur |
| **Sturdy Survive** | `sturdy === true` | 0.5s | banner `STURDY!` + target flash + target tidak roboh + ring emas |
| **Multi-hit Final Blow** | `multi && hitCount > 1 && defender.hp <= 0` | 0.5s | banner `N HIT KO!` + combo counter + slow-mo hit terakhir |
| **Drain Heal** | `move.drain && heal > 0` | 0.4s | drainOrb dari target ke penyerang + sparkle hijau di penyerang + banner `DRAINED HP!` |
| **Recoil Damage** | `move.recoil` | 0.3s | recoilFx + banner `RECOIL!` + penyerang stagger |
| **Status Inflict** | `applyStatus berhasil` | 0.4s | aura status naik + banner `BURN!`/`POISON!`/`PARALYZED!`/`ASLEEP!` + tint warna status |
| **Weather Boost** | cuaca aktif & move type ter-boost | 0.5s | banner `WEATHER BOOST!` + efek cuaca intens + flash |
| **Low-HP Clutch** | attacker HP ≤ 25% setelah survive | 0.5s | vignette merah + banner `CLUTCH!` + heartbeat SFX |
| **Priority Move** | `move.priority` | 0.3s | afterimage dash + banner `FIRST!` |
| **Ability Trigger** | Static/Intimidate/Blaze/Torrent/Overgrow | 0.4s | banner `ABILITY NAME!` + aura ability |

**Sistem cutscene:**

```ts
// Di BattleScene atau class baru BattleCutscene
interface CutsceneOpts {
  banner?: { title: string; sub?: string };
  slowMo?: { scale: number; dur: number };
  zoom?: { target: Side; amount: number; dur: number };
  flash?: { color: number; strength: number };
  freeze?: number;           // hit-stop ms
  speedLines?: boolean;
  vignette?: string;         // warna CSS
  shake?: number;
}
async playCutscene(opts: CutsceneOpts): Promise<void> {
  if (this.fast || this.reduceMotion) {
    // fast mode: hanya banner (opsional), skip anim
    if (opts.banner) bui.banner(opts.banner.title, opts.banner.sub ?? '');
    return;
  }
  // urutkan: freeze → slowMo → zoom → flash → speedLines → banner → shake
}
```

**Critical cutscene detail (paling penting):**

```
1. hit-stop 120ms (freeze seluruh scene)
2. slowMo(0.25, 0.4) — timeScale 0.25 selama 0.4s
3. zoom ke wajah penyerang (camera dolly-in ke group penyerang, fov 46→30)
4. speed lines (DOM overlay garis radial, CSS animation, atau Three.js lines)
5. freeze-frame impact (snapshot posisi target saat terkena, tahan 0.15s)
6. flash emas (#ffcf4a, strength 0.8)
7. banner CRITICAL! (DOM, gold text, scale-in animation)
8. damage number membesar (CSS: dmg-num.crit scale 1.5×, bounce)
9. shake 0.5
10. zoom balik normal
```

**Speed lines implementasi:**
- DOM: div overlay `position:absolute; inset:0` dengan pseudo-element garis radial via `repeating-conic-gradient` atau banyak `<div>` garis. CSS `@keyframes speed-lines { from { opacity: 0; transform: scale(0.8); } to { opacity: 0.6; transform: scale(1.1); } }`.
- Atau Three.js: `THREE.LineSegments` dari pusat kamera ke luar, fade out.

**Cut-in portrait (opsional, premium):**
- Untuk move power ≥ 80 atau critical: tampilkan portrait `portraitUrl(species, expr)` di sisi layar 0.3 detik, slide-in dari kiri/kanan.
- CSS: `.cut-in { position: absolute; top: 20%; width: 30%; animation: cut-in-slide 0.3s; }`.
- Gunakan portrait yang sudah ada di `src/ui/portraits.ts`.

**Auto-skip rules:**
- `this.fast === true` → semua cutscene skip animasi, hanya banner teks (opsional, bisa skip juga).
- `this.a11y.reduceMotion === true` → skip slowMo, zoom, speedLines, shake. Banner + flash tetap.
- Promise tidak boleh menggantung: selalu resolve, ada timeout fallback.

### Fase 4 — Presentasi premium

**Damage number:**
- Pop-in animation (scale 0→1.2→1.0, 0.2s).
- Warna per tipe: gunakan `TYPE_COLORS` yang sudah ada.
- Critical: scale 1.5×, warna emas, bounce, text `CRIT {n}!`.
- Super effective: warna merah muda, scale 1.2×.
- Multi-hit: tampilkan per-hit number dengan offset posisi, combo counter `{n}×` di akhir.
- Chip damage: HP bar animate dari lama ke baru dengan delay 0.2s (interpolasi).

**HP bar chip damage:**
- Saat HP turun, bar width transisi dari old → new dengan CSS transition 0.3s.
- Tapi tampilkan "chip" (potongan kuning) yang hilang dulu, lalu bar utama.
- Implementasi: duplikat `<i class="hp-chip">` di atas `<i class="hp-fill">`, chip animate width ke new value dengan delay.

**Combo counter:**
- DOM element yang muncul saat multi-hit: `{hitCount} HITS!`.
- Posisi dekat target, scale-in per hit.

**Vignette HP rendah:**
- DOM overlay `box-shadow: inset 0 0 120px rgba(255,0,0,0.4)` saat player HP ≤ 25%.
- Pulse animation (opacity 0.3↔0.5) seperti heartbeat.

**Banner nama jurus:**
- Saat move dipilih, sebelum eksekusi: banner singkat dengan nama jurus + tipe.
- `bui.banner(move.name, TYPE_NAMES[move.type])` — reuse `banner()` yang sudah ada, durasi 0.8s.

**Kamera dinamis:**
- Move power ≥ 80: dolly-in ke target sebelum impact.
- Multi-hit: orbit ringan antar hit.
- Fire/rock: shake lebih kuat (0.35).
- Water/grass: sway halus.

**FOV punch:**
- Saat impact: FOV 46 → 44 → 46 (0.1s) untuk efek "punch".
- Implementasi: tween `camera.fov`, `updateProjectionMatrix()`.

---

## SFX Baru (audio.ts)

Tambah method di `sfx = { ... }`:

```ts
crit: () => {
  // hit-stop "thunk" + ring emas
  this.noise(0.08, 0.16, 2000);
  this.tone(880, 0.06, 'square', 0.08);
  this.tone(1320, 0.1, 'square', 0.06, undefined, 0.04);
  this.tone(1760, 0.14, 'square', 0.05, undefined, 0.08);
},
whoosh: (rev = false) => {
  // trail/afterimage
  this.noise(0.15, 0.06, rev ? 400 : 1600);
},
rumble: (dur = 0.3) => {
  // ground crack / heavy impact
  this.tone(60, dur, 'sine', 0.12);
  this.noise(dur * 0.6, 0.08, 200);
},
thunder: () => {
  // electric heavy
  this.noise(0.2, 0.14, 3000);
  this.tone(120, 0.15, 'sawtooth', 0.08);
},
slash: () => {
  // slash-arc
  this.noise(0.06, 0.1, 5000);
  this.tone(2000, 0.04, 'triangle', 0.04, 800);
},
splash: () => {
  // water
  this.noise(0.1, 0.05, 2400);
  this.tone(440, 0.08, 'sine', 0.04, 880);
},
drain: () => {
  // drain orb
  this.tone(330, 0.12, 'sine', 0.06, 660);
  this.tone(440, 0.12, 'sine', 0.05, 880, 0.1);
  this.tone(550, 0.1, 'sine', 0.04, 1100, 0.2);
},
heartbeat: () => {
  // low-HP clutch
  this.tone(80, 0.08, 'sine', 0.1);
  this.tone(60, 0.12, 'sine', 0.08, undefined, 0.1);
},
```

**Integrasi:** panggil `audio.sfx.crit()` saat critical (ganti/augment `giggle()`), `audio.sfx.slash()` untuk slash-arc, dst.

---

## Integrasi & Sinkronisasi

### Urutan baru executeMove (complete)

```
// SEBELUM damage calc:
await bs.playMoveFx(targetSide, moveId, move.type)   // Fase 1: FX per jurus
if (move.power > 0) {
  bui.banner(move.name, TYPE_NAMES[move.type])       // Fase 4: banner nama jurus
  await sleep(300)                                    // atau await anim windup
}

// damage calc loop (multi-hit):
for (hit in hits) {
  calcDamage → applyDamage
  bs.burst per hit (jika multi)
  hitStop(40)                                         // Fase 2
  if multiDelay → sleep(multiDelay)
  if last hit → knockback
}

// post-damage cutscenes (Fase 3):
if lastCrit → playCutscene(critical)                  // slowMo + zoom + speedLines + banner
else if lastEff > 1 → playCutscene(superEffective)
else if lastEff < 1 → playCutscene(notVeryEffective)
if sturdy → playCutscene(sturdy)
if multi && KO → playCutscene(multiHitKO)
if drain → drainOrb + playCutscene(drainHeal)
if recoil → recoilFx + recoilAnim + playCutscene(recoil)
if status inflicted → playCutscene(statusInflict)
if weather boost → playCutscene(weatherBoost)
if attacker HP ≤ 25% → playCutscene(lowHpClutch)
if priority → playCutscene(priority) [sebelum damage, saat lunge]

// FX & feedback:
bui.damageNumber (enhanced Fase 4)
bui.flash
bs.burst
shake
audio.sfx (per event)

// animasi:
await bs.hurt(targetSide)
if recoil → await bs.recoilAnim(side)

// pesan teks (setelah cutscene):
message: critical, super/not effective, sturdy, multi-hit count, drain, recoil, status, berry, static
```

### Sinkron dengan sistem yang ada

- **`firstAliveIndex`**: lead = party[0], dipakai di battle start & follower. Tidak berubah.
- **Weather**: cek `weather` variable di executeMove. Rain boost water, sun boost fire, storm boost electric, snow boost water(ice moves). Jika move type ter-boost dan weather aktif → weatherBoost cutscene.
- **Ability**: 
  - Blaze/Torrent/Overgrow: HP ≤ 1/3 + move type match → boost. Cutscene `ABILITY!` saat trigger.
  - Static: contact move → 30% para. Cutscene `STATIC!`.
  - Intimidate: enter battle → atk -1. Cutscene saat sendOut.
  - Sturdy: survive lethal at full HP. Cutscene `STURDY!`.
- **Status**: burn/poison tick damage di `tickEndTurn`. Bisa tambah cutscene mini saat tick.
- **reduceMotion**: semua cutscene skip animasi, hanya banner teks.
- **fast mode**: semua cutscene skip total (resolve immediately), hit-stop 20ms, tidak ada slowMo.
- **i18n**: semua string banner/toast harus masuk `src/i18n.ts` ID & Jawa.

### Moves yang perlu FX signature (prioritas)

**High priority (power ≥ 70 atau highCrit atau signature):**
- `flarefang` (fire, 82, highCrit) — gigitan api + percikan + slash-arc
- `tidalwave` (water, 84) — shockwave ombak + buih
- `magmacharge` (fire, 84, recoil) — trail lava + recoil
- `manecyclone` (fire, 86, recoil) — spinning blaze + recoil
- `voltcrash` (electric, 85, recoil) — crash listrik + recoil
- `coralcannon` (water, 74) — beam jet air
- `flamehorn` (fire, 74) — projectile horn charge
- `comettail` (normal, 72) — projectile slam dari atas
- `riptide` (water, 82, highCrit) — slash-arc current
- `frostfang` (water, 78, highCrit) — slash-arc ice
- `shadowpounce` (normal, 72, highCrit) — slash-arc shadow
- `drainbloom` / `rootdrain` / `pinecrush` (grass, drain) — drain-orb
- `doubletap` (normal, multi 2-3) — multi-hit rapid
- `aquajet` / `quickpounce` (priority) — trail afterimage

**Medium priority (power 50-70):**
- `blazepounce` / `tidalcrash` / `bloom` — FX yang lebih dramatis dari moveFx default
- `boulder` — projectile rock dari atas (sudah ada arc, enhance)
- `thunderroll` — bola listrik menggelinding
- `sandtomb` — ground-crack + trap

**Low priority (fallback ke moveFx existing):**
- `bump`, `swipe`, `cinder`, `splashdash`, `vinelash`, `sparknip`, `pebble`, dll.

---

## Testing & Verifikasi

### Test yang harus lulus

1. **Type check:** `npx tsc --noEmit` — no errors.
2. **Build:** `npm run build` — sukses, no warning baru.
3. **Test suite:** 
   - `npx esbuild /tmp/v17_test.ts --bundle --platform=node --format=cjs --outfile=/tmp/v17_test.cjs && node /tmp/v17_test.cjs`
   - Sama untuk: `i18n_test`, `dialog_i18n`, `puki_test`
   - Cek file test di `/tmp/` atau buat ulang jika hilang.
4. **Manual test (jika bisa):**
   - Setiap move punya FX valid (tidak crash).
   - Critical cutscene muncul dan resolve.
   - Multi-hit: damageNumber per hit + combo counter.
   - Drain/recoil: orb dan stagger anim.
   - fast mode: cutscene skip, tidak hang.
   - reduceMotion: anim skip, banner tetap.
   - Weather boost cutscene saat cuaca aktif.
   - Battle trainer vs wild: semua event jalan.

### Test file lokasi

Test files ada di `/tmp/` (ephemeral). Jika hilang, cek git history atau buat ulang berdasarkan pola:
- `v17_test.ts` — test state/version.
- `i18n_test.ts` — test i18n ID/Jawa.
- `dialog_i18n` — test dialog translation.
- `puki_test` — test `.puki` format.

### Edge cases yang harus ditangani

- Move missed (`res.missed`) → tidak ada FX, tidak ada cutscene, hanya pesan miss.
- Multi-hit semua miss → sama.
- Target sudah faint di hit ke-2 multi-hit → stop loop, tidak ada FX hit berikutnya.
- Drain heal 0 (HP sudah full) → tidak ada drainOrb.
- Recoil lethal → HP minimum 1 (sudah ditangani: `attacker.hp = Math.max(1, ...)`).
- Status sudah ada → tidak double inflict.
- Weather none → tidak ada weatherBoost cutscene.
- Ability tidak relevan → skip.

---

## Release Checklist

### Versi & cache bump

```
package.json:        "version": "2.0.0"
public/sw.js:        const CACHE = 'pukimon3d-v25';
src/ui/overlays.ts:  { v: '2.0.0' }
```

### Docs update

- `docs/CHANGELOG.md` — entry v2.0.0 di atas.
- `README.md` — version 2.0.0, deskripsi battle FX baru.
- `docs/PRD.md` — version 2.0.0, section baru `## 5.28 Battle FX & cutscene overhaul (v2.0.0)`.

### i18n string baru (ID & Jawa)

String yang perlu ditambah ke `src/i18n.ts`:

```
'CRITICAL!'
'SUPER EFFECTIVE!'
'NOT VERY EFFECTIVE...'
'STURDY!'
'{n} HIT KO!'
'DRAINED HP!'
'RECOIL!'
'BURN!' / 'POISON!' / 'PARALYZED!' / 'ASLEEP!'
'WEATHER BOOST!'
'CLUTCH!'
'FIRST!'
'{ability}!'        // dynamic ability name
'WEATHER BOOST!'    
```

### Git workflow

```bash
git add -A
git commit -m "v2.0.0: battle FX & cutscene overhaul"
git push origin master
# Tunggu GitHub Actions build
# Verifikasi: curl https://pukimon.indo.dev/ cek asset hash baru + sw.js cache
```

### Deploy verification

```bash
TOKEN=$(sed -n 's#https://[^:]*:\([^@]*\)@github.com#\1#p' ~/.git-credentials)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://api.github.com/repos/akusopo1945/pukimon-3d/actions/runs?per_page=1" \
  | python3 -c "import json,sys; r=json.load(sys.stdin)['workflow_runs'][0]; print(r['run_number'], r['head_sha'][:7], r['status'], r['conclusion'])"
curl -s "https://pukimon.indo.dev/?x=$(date +%s)" | grep -o 'assets/index-[^"]*'
curl -s "https://pukimon.indo.dev/sw.js?x=$(date +%s)" | head -n 1
```

---

## Catatan Penting

- **Tidak ada dependency baru.** Semua pakai Three.js + DOM + CSS yang sudah ada.
- **Pool mesh/particle.** Jangan create/dispose terus-menerus. Reuse geometry/material.
- **Batas partikel.** Sesuaikan count dengan quality. reduceMotion → count 0 atau minimal.
- **Promise tidak boleh hang.** Semua `await` di cutscene harus resolve. Tambah timeout fallback jika perlu.
- **Jangan break save.** GameState tidak berubah structurally. Jika tambah field, optional dengan default.
- **Jangan break battle logic.** Damage calc, type chart, ability, status — tidak diubah. Hanya FX & timing.
- **Urutan kerja:** Fase 1 → 2 → 3 → 4. Test setelah setiap fase sebelum lanjut.
- **Konteks deploy:** PWA, service worker cache wajib bump. Mobile-first, performa penting.

## Referensi kode

- `battle-scene.ts:399-467` — `moveFx()` existing, basis untuk MOVE_FX.
- `battle-scene.ts:489-683` — `update()`, loop animasi & FX cleanup.
- `battle-scene.ts:293-297` — `run()` Promise pattern.
- `battle-ui.ts:49-59` — `banner()`, reuse untuk cutscene banner.
- `battle-ui.ts:71-78` — `flash()`, reuse.
- `battle-ui.ts:80-88` — `damageNumber()`, enhance untuk Fase 4.
- `main.ts:2518-2600` — `executeMove` damage section, tempat integrasi utama.
- `main.ts:67` — `sleep()` helper.
- `main.ts:69` — `typeHex()` helper.
- `main.ts:2083-2084` — `shake()` wrapper.
- `species.ts:94-142` — `MOVES` table, sumber data move.
- `audio.ts:199-230` — `sfx` object, tempat tambah SFX baru.
