# AGENTS.md

Bu dosya, bu depoda çalışan kod ajanları içindir. Oyuncu dokümanı [README.md](README.md), ürün hedefleri [ROADMAP.md](ROADMAP.md) içindedir. Claude Code için aynı kurallar [CLAUDE.md](CLAUDE.md) dosyasındadır.

## Proje

Pro Cycling Manager 3D, tarayıcıda çalışan tek etaplık bir 3D bisiklet menajerlik oyunudur. Oyuncu Anadolu Pro takımını yönetir. Rakip takımlar Alpler Aero ve Zümrüt Velo'dur.

- Dil: TypeScript
- Bundler: Vite
- 3D: Three.js **0.128.0** (sürümü yükseltme)
- HUD: `index.html` + Tailwind CDN + `src/styles.css`
- Varsayılan dal: `master` (`main` yok)

## Çalıştırma

```bash
npm install
npm run dev
npm run build
npm run preview
```

`npm run build` önce `tsc --noEmit` çalıştırır. Tip hatası varken işi bitmiş sayma.

Yerel oyun: `http://127.0.0.1:5173/`

Canlı adres: https://ylnyorulmaz.com/velespitlegends2/

GitHub Pages kaynak `index.html` dosyasını çalıştırmaz. Yayın `npm run build` çıktısıdır. `master` güncellenince `.github/workflows/pages.yml` `dist/` yayınlar. Pages kaynağı GitHub Actions olmalı. Yedek yayın klasörü `docs/` içindedir; kaynak değişince `docs/` da güncellenmeli.

## Mimari

```
index.html                 HUD işaretlemesi
src/main.ts                sahne, döngü, hata kutusu
src/styles.css             HUD stilleri
src/data/constants.ts      etap, yol, KOM, ara sprint
src/data/teams.ts          10 stat, 3 takım, 18 sürücü
src/state/gameState.ts     paylaşılan yarış durumu
src/engine/math.ts         clamp, lerp
src/engine/orders.ts       oyuncu telsiz emirleri
src/engine/simulation.ts   fizik, enerji, rüzgar, akordeon
src/engine/tactics.ts      jel, kaçış rolü, sprint puanı
src/engine/race.ts         yarış spawn / sıfırlama
src/ai/teamAI.ts           rakip takım direktörü
src/scene/road.ts          spline ve yol örnekleme
src/scene/world.ts         arazi, kemerler, tabela
src/scene/cyclist.ts       sürücü modeli ve IK
src/scene/effects.ts       draft, matara, tebeşir, konfeti
src/scene/camera.ts        kamera
src/ui/hud.ts              roster, telemetri, minimap, finiş
src/ui/events.ts           klavye, fare, butonlar
src/audio/proceduralAudio.ts
```

Ana döngü sırası:

1. `updateSimulation(dt)`
2. `updateEffects(dt)`
3. `updateCamera(dt)`
4. 0.08 saniyede bir `updateHUD()`
5. `renderer.render(scene, camera)`

Bu sırayı değiştirme. Fizik önce, görsel efekt sonra, kamera ve HUD en sonda kalmalı.

## Korunacak oyun sözleşmesi

Davranışı bozmadan değiştir:

- Etap 5.0 km, `WORLD_LENGTH = 1550`, yol genişliği 11.5
- 3 takım, 18 sürücü, 10 stat: flat, mountain, punch, sprint, accel, stamina, resistance, recovery, tt, downhill
- Enerji barları: `greenStamina`, `yellowEffort`, `redExplosive`
- Oyuncu emirleri: conserve, pace, attack, breakaway, chase, bidon, protect, train, echelon
- Kaçış rolü: `relay` | `sit_on`
- Jel: yarış başında 2, etki 16 yarış saniyesi sonra
- Ara sprint: `progress = 0.36` (1.80 km)
- KOM: `progress = 0.54`
- Matara durum makinesi: `going` → `returning`
- Kamera: Kuş Bakışı, Helikopter, Yakın Takip
- Kısayollar: Space, C, H, 1–6

Bilinen mevcut davranışlar, “düzeltme” diye değiştirilmemeli:

- Finiş modalı `finishList.length >= 8` olunca açılır
- Draft araması ilk uygun sürücüde `break` eder
- Three.js r128 API’si kullanılır

## Kod kuralları

- Yeni kod TypeScript olsun. `strict` açık.
- Paylaşılan durum `gameState` üzerinden okunur/yazılır. Yeni global `let` ekleme.
- Three.js sürümünü ve import yolunu değiştirme: `three@0.128.0`.
- `animate` döngüsünde her kare `new THREE.Geometry`, `Material` veya `Mesh` üretme. Efektler `src/scene/effects.ts` içindeki havuzları kullanır.
- Oyuncu takımı yalnızca Anadolu Pro’dur. Rakip AI `src/ai/teamAI.ts` içinde kalır; oyuncu emir yolunu (`issueOrder`) rakibe bağlama.
- HUD kimlikleri `index.html` ile eşleşmeli. Yeni buton eklenirse `src/ui/events.ts` ve gerekirse `updateCommandButtonsUI` güncellenir.
- Görsel rastgelelik (`Math.random` doku, ağaç, AI zamanlaması) kabul edilir. Fizik formüllerini gerekçesiz değiştirme.
- `docs/` üretilmiş yayındır. Kaynak değişince `npm run build` sonrası `docs/` yenilenir.

## Dokunurken dikkat

| Değişiklik | Bakılacak yer |
|---|---|
| Fizik veya emir | `src/engine/simulation.ts`, `src/engine/orders.ts` |
| Rakip karar | `src/ai/teamAI.ts` |
| Jel, kaçış rolü, puan | `src/engine/tactics.ts` |
| 3D model / IK | `src/scene/cyclist.ts`, `src/scene/ik.ts` |
| Görsel efekt | `src/scene/effects.ts` |
| HUD | `index.html`, `src/ui/hud.ts`, `src/ui/events.ts` |
| Parkur | `src/scene/road.ts`, `src/data/constants.ts` |

## Doğrulama

Değişiklikten sonra:

1. `npm run build` sıfır hata
2. `npm run dev` ile yarış açılır, konsolda hata yok
3. İlgili akış denenir: seçim, telsiz emri, kamera, gerekirse 4x hız

UI değiştiyse tarayıcıda tıklayarak doğrula. Sadece ekran görüntüsü yeterli değildir.

## Yapılmayacaklar

- Three.js, Tailwind veya Vite’ı gerekçesiz yükseltme
- Oyunu tek `index.html` içine geri gömme
- Kariyer, kayıt, yeni etap veya biyom eklemeyi bu dosyanın kapsamı sanma; onlar [ROADMAP.md](ROADMAP.md) işidir
- `dist/` klasörünü commit etme
- Varsayılan dalı `main` sanma
