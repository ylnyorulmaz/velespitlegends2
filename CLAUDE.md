# CLAUDE.md

Bu dosya Claude Code ve benzeri ajanlar içindir. Genel ajan kuralları [AGENTS.md](AGENTS.md) ile aynı sözleşmeyi paylaşır. Çelişki olursa bu dosya ve `AGENTS.md` birlikte okunur; oyun davranışı için kaynak kod esas alınır.

## Ne bu proje?

Pro Cycling Manager 3D, Vite + TypeScript ile yazılmış tarayıcı oyunudur. Tek bir 5 km etap vardır. Oyuncu Anadolu Pro’nun sportif direktörüdür. 3D sahne, fizik, rakip AI, HUD ve prosedürel ses ayrı modüllerde durur.

İnsan için giriş: [README.md](README.md)  
Sonraki ürün adımları: [ROADMAP.md](ROADMAP.md)

## İlk bakılacak yerler

1. `src/main.ts` — kurulum ve kare döngüsü
2. `src/state/gameState.ts` — paylaşılan durum
3. `src/engine/simulation.ts` — fizik ve enerji
4. `src/engine/orders.ts` — oyuncu telsizi
5. `src/ai/teamAI.ts` — rakip takım kararları
6. `src/engine/tactics.ts` — jel, sit-on, ara sprint
7. `src/scene/cyclist.ts` — model ve IK
8. `src/ui/hud.ts` ve `index.html` — arayüz

## Komutlar

```bash
npm install
npm run dev
npm run build
```

`npm run build` = `tsc --noEmit && vite build`.

Geliştirme sunucusu varsayılan olarak `5173` portundadır. Üretim `base` değeri `./` olmalıdır; oyun GitHub Pages’te `/velespitlegends2/` altında açılır.

## Sabitler

- `STAGE_KM = 5.0`
- `WORLD_LENGTH = 1550`
- `ROAD_WIDTH = 11.5`
- `KOM_PROGRESS = 0.54`
- `INTERMEDIATE_SPRINT_PROGRESS = 0.36`
- Three.js `0.128.0`

Bu sayıları değiştirmek parkur, HUD ve AI eşiklerini birlikte bozar. Değişecekse hepsi birlikte güncellenir.

## Döngü

```
updateSimulation → updateEffects → updateCamera → updateHUD (0.08s) → render
```

`dt` en fazla 0.05 saniyedir. Simülasyon `dt * simSpeed` ile ilerler. Duraklatınca fizik durur; efekt güncellemesi sahneyi bozmamalıdır.

## Oyuncu ve AI sınırı

- Oyuncu emirleri yalnızca seçili Anadolu Pro sürücüsüne gider.
- Rakip kararları `updateTeamAI` ile yaklaşık 0.85 yarış saniyesinde bir alınır.
- Rakip sürücüde `aiDecisionCooldown` vardır. Enerji krizi, lider atağı ve final sprinti bu kilidi kırabilir.
- Oyuncu sprint treni sol şeritte kalır. Rakip trenler kendi şeritlerini kullanır. Oyuncu tren fiziğini rakip şeridine taşıma.

## Enerji ve taktik

- Yeşil: dayanıklılık. %25 altında hız düşer.
- Sarı: anlık efor. Draft, tempo, tırmanış ve akordeon bunu etkiler.
- Kırmızı: atak ve sprint.
- Jel anında dolmaz. `gelDigestTimer` bitince `yellowEffort +32`, `redExplosive +26`, `greenStamina +8` olur; ardından 10 saniye sarı tüketim %15 azalır.
- Kaçışta `sit_on` daha az sarı harcar. Oyuncu uzun süre oturursa rakip kaçışçılar tepki verir.

## 3D kuralları

- Sürücü pozu `Cyclist.updatePose` ve two-bone IK ile kurulur. IK’yı efekt koduna taşıma.
- Yol konumu `sampleRoad(progress)` ile alınır.
- Efektler `initEffects`, `bindRiderEffects`, `updateEffects`, `resetEffects` üzerinden yürür.
- Kare döngüsünde yeni mesh/materyal üretme.

## HUD

`index.html` kimlikleri sabittir. Telemetri seçili sürücüyü gösterir; rakibe tıklanınca da aynı panel açılır. Emir rozetleri: `PEL`, `TMP`, `ATK`, `KAÇ`, `KOV`, `MAT`, `KOR`, `TRN`, `EŞL`, `MRK`, `BEK`.

## Değişiklik yaparken

- Küçük ve yerel kal. Çalışan yarış akışını yeniden yazma.
- Fizik sabitlerini “daha gerçekçi” diye sessizce değiştirme.
- `docs/` klasörünü kaynak sanma; kaynak `src/` ve `index.html` içindedir.
- İş bitince `npm run build` çalıştır. UI değiştiyse oyunu tarayıcıda dene.
- Varsayılan dal `master`dır.

## Kapsam dışı

Kariyer, kayıt, çoklu etap, biyom ve mağaza bu depodaki mevcut oynanışın parçası değildir. Bunlar [ROADMAP.md](ROADMAP.md) içindedir; istenmeden eklenmez.
