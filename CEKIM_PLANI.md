# Çekim planı: her video için kurallar

Metni yazan (Claude) her cümleyle birlikte o cümlenin çekim planını da yazar. Motor yalnız planı oynatır;
videoya özel sahne kodu yazılmaz. Kurallar `engine/src/plan-rules.js` içinde denetlenir: plan uymazsa render başlamaz.

## Metin
- İngilizce, izleyiciye **"you"** diye hitap edilir. Ana karakter (Alex) izleyicinin yerindedir.
- Cümle en çok 9 kelime. Video süresi cümleyi uzatarak değil, olay sayısını artırarak uzar (saniyede ~2 kelime).
- Bol diyalog (repliklerin en az %15'i), sözsüz anlar (planların en az %10'u).
- İzleyici kendini görmeli: her bölümde en az bir günlük hayat anı (alarm, kaybolan şarj aleti, son pizza dilimi, asansör,
  yavaş Wi-Fi, "sen al" / "yok sen al") ve "bu benim" ya da "ben de öyle yapardım" dedirten bir tepki. Arada izleyiciye soru sor.
- Büyük sayılar tanıdık bir ölçüye çevrilir (park yeri, yatak, sınıf) ve doğrulanır.
- Her senaryoyla `youtube.json` da yazılır: başlık, 2 anahtar kelime satırı, özet, her bölüme anahtar kelimeli alt başlık,
  kanal tanıtımı, hashtag ve etiketler. İlk videoda başka videoya yönlendirme yoktur.
- Sıra: senaryo onayı → karakter/sahne onayı → video onayı → YouTube'a gizli yükleme. Onaysız sonraki adıma geçilmez.
- Anlatıcı cümlelerinin en az yarısında "you/your" geçer; ana karakterden "he/Alex" diye söz edilmez.
- Açılış sırası: güç iş başında → şaşıran tanık → sayı karşılaştırması → başlık sorusu.

## Görüntü
- Her planda bir olay olur (`event` alanı zorunlu). Eşya ve el yakın planları sık kullanılır.
- Her çizim 3 boyutludur.
- El bir nesneyle etkileşiyorsa **değer**: parmaklar nesnenin yüzeyinden hesaplanır, nesne eğilir/ezilirse el de aynı hareketi yapar.
  "Mış gibi" yapılan temas kabul edilmez. Yeni yakın plan eklerken `gripBar` / yüzey fonksiyonu kullanılır.
- Parmaklar birbirine yapışık görünmez (ince parmak, aralık, komşu parmakta farklı ton, kontur).
- Ana karakter hep yandan görünmez: duran karakter motor tarafından çapraz (3/4) çizilir ve kamera etrafında hafif döner.
  Yürüyen, el hareketi yapan (`act`) ya da nesne tutan karakter yandan kalır. Uygun sahnede `"yaw": 24, "orbit": -18` ile dönüşü büyüt.
- Her senaryoda yeni olaylar için yakın plan kullanılır. Olay aşağıdaki kavramalara uymuyorsa `inserts3d.js`'e yeni 3B yakın plan yazılır;
  olmayan bir yakın plan adı uydurulmaz.
- Nesneler birden belirmez.
- Kalabalık varsa olaya tepki verir.
- Kamera **varsayılan olarak sabittir**. Yalnız gerekçe varsa `move: "push"` (ağır bir an) ya da `"shake"` (darbe).
- Zaman, mesafe, ağırlık, sayı geçiyorsa ekranda gösterilir: geri sayan kronometre, sayaç, büyüteçli cetvel.
- Ekrandaki kartlar sohbet balonu biçiminde, yazısı sarı ve parlaktır.

## plan.json
```json
{"title": ["WHAT IF YOU WERE", "10× STRONGER?"],
 "beats": [
  {"id": "h03", "who": "narrator", "text": "You have one second.", "event": "geri sayım",
   "shot": {"cam": {"size": "wide", "x": 0.3}}, "stage": {"eli": -1.4, "you": [-4.4, 0.2, 1.3]},
   "bus": [5.6, 2.6], "hud": {"type": "clock", "from": 1.0, "to": 0.0}, "sfx": [["beeps", 0.2, 1.5]]},
  {"id": "h05", "pause": 1.8, "event": "ayakkabılar sürtünüyor", "shot": {"insert": "shoes"}, "sfx": [["scrape"]]}
 ]}
```
- `who`: `narrator`, `you`, `eli`, `maya`. Sözsüz planda `text` yerine `pause` (sn).
- `shot.insert`:
  - `wheel` kayan araç tekerleği, `bumper` elin tamponu/çubuğu yakalaması, `shoes` kayan ayakkabılar, `ruler` 30 cm cetvel
  - `palm` kendi eline bakış, `handle` kapı kolu
  - `cup` elle sarma kavraması; `object`: `cup can bottle` (ezilir), `glass` (ezilmez). `at`: ezilme anı (sn)
  - `pinch` iki parmakla yakalama; `object`: `fly` (uçar, yakalanır), `coin`. `at`: yakalama anı
  - `press` tek parmakla düğmeye basma. `at`: basış anı
- `shot.cam`: `on` (you/eli/maya), `size` (close/medium/wide), isteğe bağlı `x y d yaw orbit` (derece).
- `move`: `push`, `shake`, `punch` (elden yüze sert geçiş), `still` (dönmesin).
- `view: {"you": "side"}` ile çapraz çizim kapatılır. `sfx`: `skid impact scrape screech crunch creak whoosh beeps heart gasp boom buzz`.
- `hud.type`: `clock`, `counter`, `bubble`.

## Üretim
```bash
node tools/write_plan.mjs "<konu>" --name=<ad> --minutes=8 --print     # istemi yazdır (ücretsiz)
python tools/new_story.py <ad> plan.json
python tools/voice_plan.py stories/<ad> --elevenlabs --dry-run         # kredi hesabı
bash tools/uret.sh <ad> --elevenlabs                                   # ses + görüntü + miks
```
ElevenLabs: anahtar `.env` dosyasında `ELEVENLABS_API_KEY` (depoya girmez), ses kimlikleri `tools/voices.elevenlabs.json`.
