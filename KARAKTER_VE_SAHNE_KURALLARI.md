# Tum senaryolarda gecerli karakter ve sahne kurallari

- Kanal adi: Iffinity World. Baslik altinda her zaman IFFINITY WORLD yazar; baslik stili montserrat.
- Ifadeler yumusak gecisli olur, karakterler dogal araliklarla goz kirpar (engine/src/expression.js).
- Alex (character_001) her zaman one cikar; hicbir karakter, esya veya arka plan onunla yarismaz.
- Uc onayli karakter (Alex, Maya, Eli) kendi cizimleriyle kullanilir.
- Ek karakterler ayni cizim dilinde (engine/src/extra.js): farkli cinsiyet, sac, kiyafet, aksesuar, boy, ten rengi.
  Kol, el, bacak, ayak her zaman siyah ve belirlenen formda. Turuncu vizor yok. Alex'ten buyuk degil.
- Her ten rengi arka plandan acikca ayrilmali.
- Arka planda mor agirlik ve yanip sonen mor isik yok; hikaye gerektirmiyorsa aydinlik, gunduz sahneleri.
- Hicbir karakter kadraj kenarinda yarim kalmaz. Kalabalik arkada ve kucuk.
- Kamera sabit; yakinlasma yalnizca hikaye gerektirdiginde.
- Meslek kiyafet ve arac ile anlatilir (doktor: beyaz onluk + steteskop, baslik yok).
- Gozler referanstaki gibi: dolu siyah uzun oval ve ustunde duz kas cizgisi; goz aki yok.
- Yuz ifadesi olaya gore degisir (neutral, surprised, determined, strain, worried, happy).
- Sinema bantlari: normalde 62 px; yalnizca ana karakterin gucu basindayken 128 px (engine/src/bars.js).

## 3 boyut, kamera ve sinema bandi (31 Aralik 2026 geri bildirimi)
- Karakterler ve arka plan 3 boyutlu. Onayli cizimler DEGISMEZ; hacim `engine/src/volume.js` ile cizimin kendisinden uretilir.
- Sinema bandi kapaninca fon koyulasir, acilinca aydinlanir; gecisler yumusak (kapanma 0,6 sn, acilma 0,8 sn). Karakterler kararmaz.
- Ana karakter on planda: yakin plan ve yumusak kamera hareketleri. Oranlar bozulmaz (karakter buyutulmez, kamera yaklasir).
- Arka plan orta tonda ve bulanik; ne cok aydinlik ne karakter kadar koyu veya mor.
- Acilis duzeni (analiz/script.md): guc is basinda, tanik, sayi karsilastirmasi (ekranda), baslik sorusu.
