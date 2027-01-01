# Çekim planı: her video için kurallar

Metni yazan (Claude) her cümleyle birlikte o cümlenin çekim planını da yazar. Motor yalnız planı oynatır;
videoya özel sahne kodu yazılmaz. Kurallar `engine/src/plan-rules.js` içinde denetlenir: plan uymazsa render başlamaz.

## Metin
- İngilizce, izleyiciye **"you"** diye hitap edilir. Ana karakter (Alex) izleyicinin yerindedir.
- Cümle en çok 9 kelime. Video süresi cümleyi uzatarak değil, olay sayısını artırarak uzar (saniyede ~2 kelime).
- Bol diyalog (repliklerin en az %15'i), sözsüz anlar (planların en az %10'u).
- Açılış sırası: güç iş başında → şaşıran tanık → sayı karşılaştırması → başlık sorusu.

## Görüntü
- Her planda bir olay olur (`event` alanı zorunlu). Eşya ve el yakın planları sık kullanılır.
- Her çizim 3 boyutludur.
- El bir nesneyle etkileşiyorsa **değer**: parmaklar nesnenin yüzeyinden hesaplanır, nesne eğilir/ezilirse el de aynı hareketi yapar.
  "Mış gibi" yapılan temas kabul edilmez. Yeni yakın plan eklerken `gripBar` / yüzey fonksiyonu kullanılır.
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
- `shot.insert`: `wheel bumper shoes palm cup handle ruler` (yeni olay için `engine/src/inserts3d.js` içine yeni plan eklenir).
- `shot.cam`: `on` (you/eli/maya), `size` (close/medium/wide), isteğe bağlı `x y d yaw`.
- `hud.type`: `clock`, `counter`, `bubble`.

## Üretim
```bash
python tools/voice_plan.py stories/<ad> <kokoro.onnx> <voices.bin>
python tools/render_long.py <ad>
```
`stories/<ad>/story.js`, `stories/you-10x/story.js` kopyasıdır (yalnız ad değişir).
