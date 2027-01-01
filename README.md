# Pro Cycling Manager 3D

Pro Cycling Manager 3D, Anadolu Pro takımını yönettiğin tarayıcı tabanlı bir 3D bisiklet menajerlik simülasyonudur. 3D arazi, kıvrımlı yol, organik bisikletçiler, takım arabası, doğa ve 10 statlı fizik motoru çalışma anında üretilir. Dışarıdan `.glb`, `.png` veya `.mp3` dosyası yüklenmez; görseller Three.js ve Canvas ile, sesler Web Audio API ile oluşturulur.

Ürün hedefleri ve satışa giden adımlar [ROADMAP.md](ROADMAP.md) içindedir. Ajanlar için kurallar [AGENTS.md](AGENTS.md) ve [CLAUDE.md](CLAUDE.md) dosyalarındadır.

## Bu proje nedir ve ne değildir?

### Nedir?

**Dikey kesit (vertical slice):** Tek bir 5 km'lik etapta taktik telsiz komutlarıyla yarış yönetilen, oynanabilir bir 3D prototiptir.

**Prosedürel motor:** Tarayıcı açıldığı anda araziyi, yolu, sürücüleri, takım arabasını ve canlı dünyayı bellekten üretir.

### Ne değildir?

**Tam bir oyun ürünü değildir:** Şu an tek bir 5 km'lik etap döngüsü vardır. Kayıt sistemi, sezon/kariyer ilerlemesi ve çoklu etaplar henüz yoktur.

**Eski tek dosya mimarisi değildir:** Fizik, yapay zeka, 3D sahne ve arayüz artık Vite + TypeScript modüllerinde yaşar. HUD işaretlemesi `index.html` içinde kalır.

## Çalıştırma

```bash
npm install
npm run dev
```

Üretim derlemesi:

```bash
npm run build
npm run preview
```

## GitHub Pages

Canlı adres: https://ylnyorulmaz.com/velespitlegends2/

GitHub Pages kaynak `index.html` dosyasını olduğu gibi yayınlamaz; tarayıcı TypeScript çalıştırmaz. `master` güncellenince `.github/workflows/pages.yml` `npm run build` çalıştırır ve `dist/` çıktısını yayınlar.

Depo ayarında Pages kaynağı **GitHub Actions** olmalı. Kaynak `master` kökü kalırsa sayfa HUD'u gösterir, 3D sahne açılmaz.

Aynı derleme `docs/` içine de konur. Actions kullanmak istemezsen Pages kaynağını `master` dalı ve `/docs` klasörü yap.

## Mevcut kod neyi, nasıl yapıyor?

### Parkur, yol ve 3D arazi

**Kıvrımlı yol (`buildRoadSpline`):** 46 kontrol noktasından geçen bir `CatmullRomCurve3` eğrisi oluşturulur. Bu eğri 600 noktada örneklenerek (`roadSamples`) her adımdaki konum (`pos`), ileri yön (`tan`), sağ eksen (`right`), eğim (`grade`) ve viraj sertliği (`curvature`) önceden hesaplanır.

**Yükseklik profili (`getElevationAtProgress`):** İki çan eğrisi (Gaussian) ile ~2.7 km'de ana tırmanış (KOM) ve ~4.1 km'de ikinci bir tepe üretilir.

**Dinamik geometri (`buildWorld`):** Asfalt şerit ve etrafındaki 380 birim genişliğindeki çayır arazi, `BufferGeometry` ile üçgen ağları olarak inşa edilir. Yolun iki kenarında koridor boşluğu bırakılarak arazinin asfalta taşması engellenir.

### Prosedürel dokular ve organik 3D modeller

**HTML5 Canvas dokuları:** Asfalt şeritleri, çok katmanlı çayır + mikro kır çiçeği zemini, sırt yarış numaralı takım formaları, Start/KOM/Finiş pankartları ve ineklerin "MÖÖÖ!" konuşma balonları çalışma anında `<canvas>` üzerine çizilip `CanvasTexture` olarak 3D yüzeylere giydirilir.

**Organik bisikletçi ve 2-kemikli ters kinematik (`Cyclist` + `solveTwoBoneIK`):**

- Kollar ve bacaklar basit küpler değil, kas kıvrımı verilmiş organik uzuvlardır.
- Her karede 180° zıt fazlı pedalların 3D konumu hesaplanır; Two-Bone IK algoritması kalça–diz–pedal ve omuz–dirsek–gidon üçgenlerini çözerek bacakların ve kolların bisikletten kopmadan bükülmesini sağlar.
- Atak yaparken veya dik yokuşta (`standBlend`), sürücü seleden kalkar, gövdesini doğrultur ve her pedal basışında bisikleti sağa-sola yatırır.

**3D takım arabası:** Tavanında 2 yedek bisiklet, dönen tekerlekler ve yanıp sönen çakar lambasıyla pelotonu takip eder.

### 10 statlı fizik, 3'lü enerji barı ve taktik sistemi

Her bisikletçinin 0–99 arası 10 özelliği doğrudan fizik formüllerine bağlıdır:

- **Yeşil bar (genel dayanıklılık):** Yarış boyunca DAY (Stamina) ve DÜZ (Flat) statlarına göre yavaşça erir; %25 altına inince genel hız düşer.
- **Sarı bar (anlık efor):** Yokuşta (DAĞ), tempoda ve rüzgarda (DİR) harcanır; pelotonda veya inişte TOP (Recovery) statına göre yenilenir.
- **Kırmızı bar (patlayıcı güç):** Atak ve final sprintinde (SPR, HIZ, TEP) harcanır, çok yavaş dolar.

**Drafting ve rüzgar:** Önündeki sürücüye yakın olanlar rüzgardan korunur (`windExposed = false`). Yan rüzgarda Eşelon Kur taktiği takımı diyagonal dizilime sokup rakipleri yıpratır.

**Durum makinesi:** Matara Al emri verildiğinde uygun domestik takım arabasına geri düşer (`going`), mataraları alıp hedef sürücüye geri döner (`returning`) ve enerji takviyesi yapar. Sprint Treni yorulan çekiciyi kenara alıp son 550 m'de sprinteri otomatik fırlatır.

### Canlı doğa ve prosedürel ses

**İnekler ve Web Audio "Möö!":** Ses dosyası olmadan, sawtooth + triangle osilatörleri ve hareketli lowpass formant filtresi kullanılarak gerçek zamanlı sentezlenmiş inek/buzağı möö sesi üretilir.

**Seyirciler:** Start, KOM ve Finiş çevresindeki seyirciler peloton yaklaşınca alkışlayıp zıplar; tırmanış bölgesindeki koşucu seyirciler yolun kenarından bisikletçilerin yanında birkaç saniye koşar.

## Mimari

```
index.html              HUD kabuğu (Tailwind + Inter CDN)
src/main.ts             Sahne kurulumu, ana döngü, hata kutusu
src/styles.css          HUD stilleri
src/data/               Sabitler, 10 stat, 3 takım / 18 sürücü
src/state/gameState.ts  Paylaşılan yarış ve sahne durumu
src/engine/             Yol örnekleme, telsiz emirleri, fizik, jel, ara sprint
src/ai/                 Rakip takım sportif direktörü
src/scene/              Dokular, dünya, IK, Cyclist, takım arabası, kamera, efektler
src/ui/                 Roster, HUD, minimap, olay bağlama
src/audio/              Prosedürel möö sesi
```

Three.js **0.128.0** ile sabitlenmiştir. Tailwind ve Inter CDN üzerinden yüklenir; HUD sınıfları çalışma anında stillenir.

Ana döngü sırası: `updateSimulation` → `updateEffects` → `updateCamera` → 0.08 saniyede bir `updateHUD` → `renderer.render`.
