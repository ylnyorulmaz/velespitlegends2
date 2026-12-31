# Pro Cycling Manager 3D — Indie Oyun Yol Haritası

Bu doküman, projeyi insanların 3–5$ (ömür boyu erişim / aboneliksiz) ödeyerek severek oynayacağı gerçek bir indie oyun seviyesine taşımak için atılması gereken adımları detaylandırır.

Mevcut mimari ve çalıştırma bilgisi [README.md](README.md) içindedir.

## Bu oyunu 3–5 dolarlık (lifetime access) indie seviyesine çıkarmak için neler yapılmalı?

Oyuncular tek bir 5 km'lik yarışı 5 dakika keyifle dener ama 3–5$ ödeyip satın almak için "bir tur daha oynayayım" hissine, ilerleme duygusuna ve yüksek cila (polish) kalitesine ihtiyaç duyarlar.

Bu oyunun en güçlü ticari konumu şudur:

**Niş konumlandırma:** Pro Cycling Manager gibi 40$'lık ağır, karmaşık oyunların aksine; "Açması 3 saniye, öğrenmesi 2 dakika, ustalaşması saatler süren; sevimli 3D estetikli, reklamsız ve tek ödemeli (premium) bisiklet menajerliği" (Mini Motorways, Art of Rally ve Retro Bowl ruhu).

Bunu başarmak için 7 somut katman gerekiyor:

### 1. Meta-oyun ve kariyer döngüsü (satın alma sebebi #1)

Tek etap yerine anlamlı bir Sezon / Tur Döngüsü kurulmalı:

**Çok etaplı turlar (Mini Grand Tour):** 5 veya 7 etaplık turnuvalar:

- Düz Sprint Etabı
- Tepelik Klasik (Puncher etabı)
- Bireysel Zamana Karşı (Time Trial — ZK statı burada parlar)
- Kraliçe Dağ Etabı (2–3 büyük zirve)
- Arnavut Kaldırımlı / Rüzgarlı Klasik

**Mayolar ve puanlama:** Genel Klasman (Sarı Mayo), Dağların Kralı (Benekli Mayo), Sprint/Puan (Yeşil Mayo) ve Takım Klasmanı.

**Etap arası yönetim:**

- TOP (Recovery) statı artık ertesi etaba kaç Yeşil Bar ile başlanacağını belirler.
- Yarışlardan kazanılan ödül parasıyla yeni genç yetenek transferi, antrenman kampı veya ekipman yükseltme (Aero Kadro, Hafif Tırmanış Jantı, Özel Beslenme Jeli).

**Kalıcı kayıt:** IndexedDB / localStorage (Steam'de Steam Cloud) ile sezon ilerlemesi ve rekorlar saklanmalı.

### 2. Gerçekçi rakip yapay zekası (AI) ve yarış draması

Şu anki AI bireysel kararlar veriyor; gerçek bisiklet yarışı takım satrancıdır:

**Takım bazlı AI:** Alpler Aero'nun sprinteri güçlüyse kendi sprint trenini kurmalı; sen kaçışa adam soktuğunda rakip takımlar domestiklerini öne sürüp kovalama temposu yapmalı.

**Yarış içi beklenmedik olaylar (dynamic events):**

- **Lastik patlaması / mekanik arıza:** Bir sürücün durur, 3D takım arabası yanına gelip 3 saniyede teker değiştirir; ardından pelotona yetişmek için domestik gönderme kararı verirsin.
- **Hava durumu değişimi:** Yağmur başladığında virajlarda kayma/düşme riski doğar (İNİ - Downhill statı hayati olur); sıcak havada matara tüketimi 2 katına çıkar.
- **Foto-finiş (photo finish):** Son 100 metrede başa baş bitişlerde otomatik ağır çekim + kamera flaşları + milisaniye farkı gösterimi.

### 3. Ses tasarımı ve "game feel" (oyunu canlı hissettiren katman)

Bir oyunun "amatör prototip" mi yoksa "paralı indie oyun" mu olduğunu kullanıcı ilk 10 saniyede seslerden anlar:

- **Ortam sesleri:** Pelotonun tekerlek/zincir uğultusu (hıza göre tonu değişen), yan rüzgar uğultusu, tırmanışta inek çanları ve seyirci tezahüratı.
- **Telsiz efektleri:** Komut verdiğinde gerçek yarış telsizi "kırt-tık" efekti ve kısa sürücü onayları ("Anlaşıldı patron, çıkıyorum!" tarzı sesli veya kısa ses efektli tepki).
- **Geri bildirim (juice):** Atak anında kısa kamera sarsıntısı/hız çizgileri, KOM kapısından geçerken konfeti ve zafer akoru, kritik enerji uyarısında kalp atışı sesi.

### 4. Görsel çeşitlilik (biyomlar) ve performans optimizasyonu

**En az 3–4 farklı biyom/tema:**

- **Akdeniz / Anadolu:** Çayırlar, serviler, ayçiçeği tarlaları, taş evler, inekler.
- **Alpler:** Karlı kayalık tepeler, çam ormanları, taş tüneller, virajlı saç tokası (hairpin) yolları.
- **Kuzey Klasikleri (Flanders):** Kapalı/yağmurlu gökyüzü, Arnavut kaldırımlı dar yollar, rüzgar değirmenleri.

**Performans (InstancedMesh):** Şu an ağaçlar, çiçekler ve çalılar yüzlerce ayrı 3D nesne (draw call) olarak çiziliyor. Bunları `THREE.InstancedMesh` ile tek bir çizim çağrısında toplamak, hem eski telefonlarda hem dizüstü bilgisayarlarda sabit 60 FPS ve düşük pil tüketimi sağlar.

**Görsel cila:** Gökyüzü kubbesi (bulutlu gradyan skybox), yumuşak güneş parlaması ve etap saatine göre ışık (sabah sisi, öğle güneşi, altın saat finişi).

### 5. Arayüz (UX), mobil uyum ve ilk 2 dakika (onboarding)

**Etkileşimli 60 saniyelik eğitim:** İlk açılışta oyuncu 9 farklı telsiz butonunu görünce afallayabilir. Kısa bir 3 adımlık rehber ("1. Kaan'ı seç -> 2. Tırmanışta Atak ver -> 3. Mert'i matara almaya gönder") oyunu anında öğretir.

**Duyarlı (responsive) mobil arayüz:** Masaüstünde tüm paneller açık kalabilir ama dikey/yatay mobil ekranlarda sol kadro ve sağ telemetri panelleri çekmece (drawer) veya kompakt alt şerit şeklinde açılıp kapanmalı ki 3D yarış alanı tamamen ferah kalsın.

**Zengin yarış sonu ekranı:** Sadece sıralama tablosu değil; etap özeti, kazanılan mayolar, en yüksek hız, en uzun kaçış ve ödül puanı ekranı.

### 6. Teknik altyapı: tek HTML'den satılabilir ürüne geçiş

Büyüyen oyunu sürdürülebilir kılmak için:

**Modüler kod yapısı:** Vite + TypeScript yapısına geçildi. Kod şu modüllere ayrılır:

- `src/engine/` (fizik, 10 stat, enerji, rüzgar)
- `src/ai/` (rakip takım stratejileri)
- `src/scene/` (Three.js, biyomlar, InstancedMesh, IK bisikletçi)
- `src/career/` (sezon, turlar, ekonomi, save/load)
- `src/ui/` (Preact/React veya temiz modüler HUD)

Mevcut refactor `src/engine/`, `src/scene/`, `src/ui/` ve `src/audio/` katmanlarını kurar. `src/ai/` ve `src/career/` bu yol haritasının sonraki işleridir.

**Çoklu platform paketleme (tek kod tabanıyla):**

- **PC / Mac (Steam & itch.io — 4.99$):** Tauri (sadece ~15 MB boyutunda, çok hızlı) veya Electron ile masaüstü uygulaması + Steam Başarımları (Achievements) & Steam Cloud.
- **iOS & Android (App Store / Google Play — 2.99$–3.99$ Premium):** Capacitor ile doğrudan yerel mobil uygulama paketleme (çevrimdışı tam çalışma, sıfır reklam, sıfır abonelik).

### 7. Öncelikli uygulama sırası (MVP → satışa hazır sürüm)

**Aşama 1 (oynanabilirlik ve his):** InstancedMesh optimizasyonu + Mobil uyumlu HUD + Ses atmosferi (peloton, rüzgar, telsiz, seyirci) + Rakip Takım AI'ı.

**Aşama 2 (içerik ve tekrar oynanabilirlik):** 5 farklı etap / 3 biyom + Mini Grand Tour (Sarı/Benekli/Yeşil mayo) + Otomatik kayıt sistemi.

**Aşama 3 (ürünleştirme):** 60 saniyelik eğitim + Takım düzenleme / ekipman yükseltme + itch.io'da ücretsiz demo (Etap 1) ve 3.99$ tam sürüm (Lifetime Access) yayını.
