# GitHub Pages Deployment & Custom Domain

Alur publikasi PUKIMON 3D: source di GitHub → GitHub Actions build → GitHub Pages → custom domain `pukimon.indo.dev`.

## 1. Arsitektur

- **Repo:** `https://github.com/akusopo1945/pukimon-3d` (branch `master`).
- **CI/CD:** `.github/workflows/pages.yml` — `npm ci` → `npm run build` → upload `dist/` → deploy ke GitHub Pages.
- **Domain:** `public/CNAME` berisi `pukimon.indo.dev`; ikut ter-build ke `dist/CNAME`.
- **DNS:** dikelola di OpenIndo (`openindo.com/dev/`) untuk `pukimon.indo.dev`.
- **Tidak ada backend.** Semua aset relatif (`vite base: './'`), jadi situs jalan di root custom domain maupun subpath Pages.

## 2. Setup awal (sudah dilakukan)

1. Buat repo GitHub kosong, lalu push branch `master`:
   ```bash
   cd /root/game/pukimon-3d
   git remote add origin https://github.com/akusopo1945/pukimon-3d.git
   git push -u origin master
   ```
2. Di repo → **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Pastikan `public/CNAME` berisi `pukimon.indo.dev`.
4. Di OpenIndo, atur DNS `pukimon.indo.dev`:
   - **CNAME** `@` (atau `pukimon`) → `akusopo1945.github.io`
   - Jangan pakai record A `185.199.108–111.153` (itu untuk apex domain) dan jangan proxy.
5. Di repo → **Settings → Pages → Custom domain**, isi `pukimon.indo.dev`, Save.
6. Tunggu GitHub menyelesaikan **DNS Check** dan menerbitkan sertifikat Let's Encrypt untuk `pukimon.indo.dev` (biasanya menit–jam, maks 24 jam).
7. Setelah sertifikat aktif, centang **Enforce HTTPS**.
   - Via API: `PUT /repos/akusopo1945/pukimon-3d/pages` body `{"https_enforced":true}`.
   - Jika API membalas `"The certificate does not exist yet"`, sertifikat belum terbit — tunggu.

## 3. Alur update rutin

```bash
cd /root/game/pukimon-3d
npm run build                 # cek lokal: strict TS + Vite harus lolos
git add -A
git commit -m "feat: ..."
git push origin master
```

Push ke `master` otomatis memicu workflow **Deploy to GitHub Pages**. Tidak perlu build `dist/` manual dan tidak perlu restart server.

- Jika build gagal, workflow merah dan situs tetap menyajikan versi terakhir yang sukses.
- Untuk rilis besar, naikkan konstanta `CACHE` di `public/sw.js` (misal `pukimon3d-v12` → `pukimon3d-v13`) agar cache service worker lama dibersihkan.
- `dist/` di-`.gitignore`; jangan commit hasil build.

## 4. Verifikasi setelah deploy

1. Cek tab **Actions** di repo: workflow harus hijau.
2. Cek HTTPS + sertifikat:
   ```bash
   curl -sI https://pukimon.indo.dev/ | head -4
   echo | openssl s_client -connect pukimon.indo.dev:443 -servername pukimon.indo.dev 2>/dev/null | grep subject=
   ```
   Hasil benar: HTTP 200 dan `subject=CN=pukimon.indo.dev`.
3. Cek DNS:
   ```bash
   curl -s "https://cloudflare-dns.com/dns-query?name=pukimon.indo.dev&type=CNAME" -H 'accept: application/dns-json'
   ```
   Harus mengarah ke `akusopo1945.github.io.`.
4. Hard refresh browser jika konten lama masih muncul (service worker stale-while-revalidate).

## 5. Rollback

- Revert commit lalu push ke `master`, atau
- Actions → pilih run yang sukses sebelumnya → **Re-run all jobs**.

## 6. Troubleshooting

| Gejala | Penyebab / solusi |
| --- | --- |
| `https://pukimon.indo.dev/` gagal, cert `CN=*.github.io` | Sertifikat custom domain belum terbit. Tunggu DNS Check GitHub selesai; jangan ubah DNS. |
| Settings → Pages: `DNS Check in Progress` | Normal. DNS sudah benar bila resolver publik menunjuk `akusopo1945.github.io`. Tunggu hingga 24 jam; jika stuck, hapus lalu isi ulang custom domain. |
| `https://akusopo1945.github.io/pukimon-3d/` redirect 301 ke custom domain | Perilaku normal selama custom domain terpasang. |
| HTTP 200 tapi konten lama | Service worker cache. Refresh sekali/hard refresh; bump `CACHE` di `public/sw.js` untuk rilis besar. |
| Workflow merah | Lihat log job `build`; jalankan `npm run build` lokal dan perbaiki error TypeScript/Vite. |
| `502`/tidak ada perubahan setelah push | Pastikan push ke `master` (atau `main`, sesuai trigger workflow) dan workflow selesai sukses. |

## 7. Keamanan

- Jangan pernah commit token/PAT, API key, atau kredensial DNS ke repo.
- Token GitHub yang pernah dibagikan di chat harus segera di-revoke: GitHub → Settings → Developer settings → Personal access tokens.
- Custom domain diverifikasi otomatis lewat DNS; tidak perlu TXT kecuali GitHub meminta `_github-pages-challenge-akusopo1945.pukimon.indo.dev`.

## 8. Catatan hosting lama

Deployment lama via VPS Altare (`tmux` + `altr tunnel 8080`, URL `https://t-tvnq5v9j.go.altare.global`) sudah tidak dipakai dan boleh dimatikan:
```bash
tmux kill-session -t pukimon-tunnel
tmux kill-session -t pukimon-web
```
