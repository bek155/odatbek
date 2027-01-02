# Odatbek 1.2.5 — kengaytirilgan odatlar

- Kamida / ko‘pi bilan miqdor maqsadi, maxsus birlik, aniq 0 qiymati (yozuv yo‘qligidan alohida).
- 7, 14 yoki 30 kunlik jadval; sana tanlash, holat filtri, kunlik hisoblagichlar.
- Ranglar, odat ta’rifi, shablonlar, mahkamlash, qo‘lda tartiblash, tezkor holat menyusi.
- 30 kunlik natijalar xaritasi, limit oshgan kunlar, miqdor jami va o‘rtacha; CSV eksportda yo‘nalish saqlanadi.
- Oldingi jadval va natijalar saqlanadi. Supabase va APK ushbu veb relizda o‘zgarmaydi.

# Odatbek 1.2.4 — odatlar jadvali

- Ha/yo‘q va miqdorli odatlar; hafta kunlari, har N kunda yoki N kunda X marta.
- Moslashuvchan davrlar jadval kuchga kirgan sanadan boshlanadi (masalan 3/7). Kunlik ko‘rsatkich faqat bajarilgan kunni yoki maqsad bajarilmagan davrning oxirini hisoblaydi; davr tugashigacha majburiy kun yo‘q.
- Odat kuchi: oxirgi 90 kunning og‘irliklangan natijasi, eski natijalar asta-sekin kamroq vazn oladi. Haftalik davrda bajarilgan maqsad ulushi hisoblanadi; bugungi tugamagan davr baholanmaydi.
- Oylik taqvim, tarix, o‘tkazilgan kun, eng uzun ketma-ketlik (davriy odatda davr bilan), CSV eksport.
- Odat jadvali o‘zgarganda yangi qoida ertadan kuchga kiradi; eski tarix saqlanadi.
- Supabase integratsiyasi ushbu versiyada yo‘q. Native Android APK yangilanmagan; murakkab jadval eslatmalari veb ilova ochiq bo‘lganda tekshiriladi.

# Odatbek 1.2.3 — tuzatishlar paketi

O‘zbek tilidagi odatlar kundaligi. Ushbu manba kodi `bek155/odatbek` repozitoriysining `4fca2fdd209b57e0aca6f09edbef7ecc1c9e869b` (1.2.2) holatidan tayyorlangan. GitHub main branchiga hali yuborilmagan. Bu Android APK emas.

## Ishga tushirish

Python 3.11+ bilan ushbu papkada:

```sh
python server.py
```

Brauzerda http://127.0.0.1:8080/ manzilini oching. Windows uchun `py server.py` ham ishlaydi. Windows tizimida IANA vaqt mintaqalari bo‘lmasa `py -m pip install tzdata` kerak bo‘lishi mumkin.

Oflayn mehmon rejimi birinchi muvaffaqiyatli onlayn ochilishdan keyin localhost yoki HTTPS da ishlaydi. Akkaunt bilan qurilmadagi kesh ham ishlaydi. Bir qurilmada mahalliy hisob ma’lumotlari saqlanadi; faqat ishonchli shaxsiy qurilmangizdan foydalaning.

## Nimalar o‘zgardi

- Hisobdagi oxirgi mahalliy nusxa va jo‘natilmagan o‘zgarishlar doimiy localStorage ichida saqlanadi. Internet qaytganda qayta jo‘natiladi. Qarama-qarshi tahrirlar bo‘lsa avtomatik almashtirilmaydi: Profil orqali avval mahalliy JSON nusxasini yuklab, so‘ng serverdagi nusxani tanlash mumkin. Ikki qurilmadagi yozuvlarning avtomatik birlashtirilishi hali yo‘q.
- Maqsad va hafta kunlarining samarali sanasi bo‘yicha tarixi saqlanadi; o‘zgartirish ertadan kuchga kiradi. Arxivdan tiklash paytida tanaffus tarixi saqlanadi. 1.2.2 versiyasida avval yo‘qolgan maqsad tarixi qayta yaratib bo‘lmaydi.
- Kalendarning barcha yetti ustuni saqlangan, tor telefonlarda gorizontal suriladi. Qidiruv, kategoriya, saralash va yorug‘/tungi/tizimga mos mavzu qo‘shilgan.
- Taymer pauza va davom ettirish, bo‘limlar orasida yurish va qayta ochilgandan keyin vaqtni tiklashni qo‘llaydi. Android platformasida haqiqiy fon servis sinovi bajarilmagan.
- Server tanga va mukofotlar hisobini qayta tekshiradi, takroriy mukofotlarni oldini oladi, xarid narxini tekshiradi. Oldingi hisobdagi balanslar migratsiyada saqlanadi. Odatlarni bajarish foydalanuvchining o‘z belgilashiga asoslangan; tangalar pul qiymatiga ega emas.
- Profil orqali mehmon JSON nusxasini tiklash, hisobning bir martalik parol tiklash kodi, parol bilan hisob o‘chirish.
- Post shikoyati, foydalanuvchini bloklash, moderatsiya navbati, server so‘rov limitlari, ma’lumot modelini tekshirish va origin tekshiruvi.
- APK versiyasi `apk-release.json` orqali aniqlanadi. Hozirgi e’lon qilingan APK 1.2.2. 1.2.3 imzolanmagan va yangi APK yaratilmagan; GitHubdagi eski APKni saqlab qolsin.

## GitHubga qo‘llash

Avval ma’lumotlar bazasini zaxiralang, GitHub reposining joriy holatini tekshiring. Ushbu ZIP tarkibidagi fayllarni repo ildiziga ko‘chiring. Mavjud `downloads/` APK fayllari va `design/` materiallarini o‘chirmang. `main`ga birlashtirishdan oldin test branchida sinang. Yangi APK yaratish uchun asl Android loyiha manbasi va asl signing keystore egasida bo‘lishi kerak. Hech qanday maxfiy kalitni Gitga joylamang. APK tayyor va tekshirilgandan keyingina `apk-release.json` ichidagi versiyani yangilang.

## Server: ommaviy chiqarishdan oldin

GitHub Pages statik fayllar uchun. Tarmoq, hisob va marafonlar uchun Python backendni alohida HTTPS serverda joylashtirish zarur. `ODAT_DB`, `HOST`, `PORT`, `HTTPS=1` muhit sozlamalarini ishlating; reverse proxy, TLS, monitoring va per-IP limitlarni sozlang. Ilovaning ichki limitlari bir jarayondagi IP bo‘yicha; proxy ortidagi ommaviy foydalanishda alohida himoya talab etiladi.

`python server.py backup /private/path/odat-backup.sqlite` — SQLite bazasidan xavfsiz yangi nusxa olish. Zaxirani avtomatlashtirish va davriy tiklash sinovi server egasiga bog‘liq.

`python server.py moderate` — shikoyatlar ro‘yxati. `python server.py moderate POST_ID` — operator tomonidan tekshirilgan postni o‘chirish. Buni faqat ishonchli server operatori ishlatadi. Tiklash kodi foydalanuvchiga faqat bir marta ko‘rsatiladi, email xizmati ulanmagan.

Nurina mahalliy qoidalar asosida ishlaydi. Ixtiyoriy AI uchun serverda `AI_URL`, `AI_MODEL`, `AI_KEY` ni belgilang. Kalitni frontendga yoki GitHubga yuklamang. AI xizmatidan foydalanish tanlanganda so‘nggi suhbat va haftalik tahlil server orqali tanlangan modelga yuboriladi. AI konfiguratsiyasi va haqiqiy 3D bog‘ ushbu tuzatish paketiga kirmaydi; mavjud Canvas bog‘i ishlatiladi.

## Sinovlar

```sh
python test_regression.py
node test_core.js
```

Yangi 7 ta server regression sinovi (shu jumladan real localhost HTTP) va JavaScript tarix/oflayn/sinxronizatsiya hisoblash sinovlari o‘tdi. JavaScript hamda Python sintaksisi tekshirildi. To‘liq brauzer/Android sinovi uchun Playwright Chromium va haqiqiy APK kerak:

```sh
python -m pip install playwright
python -m playwright install chromium
python test_ui.py
python test_alerts.py
python test_updates.py
python test_download.py  # repo downloads/ papkasidagi 1.2.2 APK kerak
```

Chromium binari test muhitida yo‘q, shu sabab real brauzer va telefon sinovlari yakunlanmagan. Ommaviy nashrdan oldin ularni o‘tkazish kerak.
