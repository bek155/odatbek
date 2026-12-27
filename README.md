# Odatbek · 1

O‘zbek tilidagi odatlar kundaligi. Mehmon rejimi qurilmada ishlaydi. Bir serverga ulangan foydalanuvchilar bir-birini kuzatishi va umumiy daraxt o‘stirishi mumkin.

## Ishga tushirish

Python 3.11+ va IANA vaqt zonalari bazasi talab qilinadi. Windows tizimida zarur bo‘lsa, `py -m pip install tzdata` ni bajaring.

```sh
python server.py
```

Brauzerda [Odatbek](http://127.0.0.1:8080/) manzilini oching. Windows uchun `py server.py` ham ishlaydi. Ilovani bir marta onlayn ochgach, mehmon rejimi localhost yoki HTTPS orqali oflayn ishlaydi. Oddiy statik hostingda faqat mahalliy imkoniyatlar ishlaydi. GitHub Pages Python serverini ishga tushirmaydi.

## Birinchi sinov

1. **Odatlar** bo‘limida kitob o‘qishni qo‘shing, maqsadni belgilang. Nom ustiga bossangiz taymer va tahrirlash ochiladi. Haftalik jadval oxirgi yetti kunni ko‘rsatadi.
2. **Marra** bo‘limida bog‘ni surib aylantiring. Markaziy daraxt to‘liq bajarilgan kunlar ketma-ketligiga, kichik daraxtlar alohida odat kunlariga bog‘liq. Canvas aylanuvchi fazoviy nuqtalarni chizadi. Maketdagi tayyor 3D modellar ishlatilmagan.
3. **Profil** orqali hisob oching. Ikkinchi brauzerda boshqa hisob yarating. **Tarmoq → Do‘stlar** orqali so‘rov yuboring va birinchi hisobda qabul qiling. Yangilash tugmasi oxirgi holatni oladi. Odatiy ko‘rinish yopiq. Alohida odat ruxsati profil chegarasidan kengroq bo‘la olmaydi.
4. **Marafon** bo‘limida taklif yuboring. Ikkala tomon ham bajarganini alohida belgilaydi. Hisoblash Toshkent vaqti bo‘yicha. Postga bitta JPEG, PNG, WebP, MP4 yoki WebM faylini biriktirish mumkin (5 MB gacha).
5. **Nurina** qurilmada haftalik tahlil, reja va qadamlar bo‘yicha qoida asosida maslahat beradi. Ixtiyoriy AI suhbat uchun server muhitida `AI_URL` (Chat Completions bilan mos to‘liq URL), `AI_MODEL` va kerak bo‘lsa `AI_KEY` ni belgilang. Kalitni GitHub yoki brauzer kodiga kiritmang. Hisobga kirib, AI tugmasini belgilaganda suhbat va tahlil tanlangan modelga yuboriladi.

## Saqlash va cheklovlar

- Mehmon ma’lumotlari localStorage ichida. Profil orqali JSON nusxasini yuklab olish mumkin. Hisobga kirganda saqlash uchun aloqa kerak. Oflayn qayta ochilsa mehmon rejimi ishga tushadi. Eslatma ilova ochiq turganda tekshiriladi.
- Server SQLite faylini yaratadi. `ODAT_DB`, `HOST`, `PORT` o‘zgaruvchilari bilan sozlanadi. Gitga bazani qo‘shmang. Statik fayllarni tarqatishda faqat ilova fayllarini tarqating.
- Mahalliy sinov versiyasi. Ommaviy foydalanishdan oldin HTTPS, `HTTPS=1`, so‘rov va fayl kvotalari, post moderatsiyasi, hisobni tiklash va zaxiralashni sozlang. Tangalar brauzerda hisoblanadi, pul qiymatiga ega emas. AI xizmati biriktirilmagan.
- Mehmon sifatida hisobga kirishdan oldin o‘z qurilmangizdan foydalaning. Avvaldan mavjud hisobga kirish mahalliy mehmon ma’lumotlarini o‘chirmaydi.

## Avtomatik sinov

```sh
python -m pip install playwright
python -m playwright install chromium
python test_ui.py
```

Sinov vaqtinchalik SQLite bazasi va ikkita izolyatsiyalangan brauzer profilidan foydalanadi. Mahalliy Chromium yo‘lini `CHROME` orqali ko‘rsatish mumkin.

## Dastlabki dizayn va funksional reja

## Odatlar va Marra

Haftalik jadvalda har bir odatni belgilash, vaqt yoki miqdor bo‘yicha maqsad qo‘yish va natijalarni kuzatish mumkin bo‘ladi. Alohida daraxt bitta odatning, markaziy daraxt umumiy natijaning o‘sishini ko‘rsatadi.

![Odatlar jadvali, bog‘ va taymer](design/habits.png)

## Do‘stlik daraxti

Birinchi foydalanuvchi odat, kunlik maqsad va muddatni tanlaydi. Do‘sti taklifni qabul qilgach, marafon boshlanadi. Masalan, ikkalasi ham kuniga 20 daqiqadan kitob o‘qisa, umumiy daraxt bir bosqich o‘sadi. Kuniga ko‘pi bilan bir bosqich hisoblanadi.

![3D uslubdagi bog‘, marafon va umumiy daraxt](design/garden.png)

## Tarmoq va maxfiylik

Odatlar, kundalik ishlar, bog‘ va statistika boshida yopiq bo‘ladi. Har birini tanlangan insonlar yoki do‘stlarga ochish mumkin. Kuzatish so‘rovini qabul qilish va bekor qilish, matn, rasm hamda video ulashish, izoh va reaksiyalar rejalashtirilgan.

![Do‘stlar lentasi, profil va maxfiylik](design/social.png)

## Mukofotlar va do‘kon

Taklif etilgan qiymatlar virtual tangalarda. Bitta odat uchun 10, to‘liq kun uchun qo‘shimcha 50, ketma-ket 7, 30 va 100 kun uchun mos ravishda 100, 500 va 2 000 tanga. Belgini qayta bosish takroriy mukofot bermaydi.

| Mahsulot | Tanga |
|---|---:|
| Muz | 100 |
| Kapalaklar | 300 |
| Sakura | 500 |
| Favvora | 1 000 |
| Uycha | 2 000 |
| Ajdarho | 10 000 |

## Nurina

AI murabbiy foydalanuvchi roziligi bilan odatlar tarixini tahlil qiladi, haftalik hisobot va kun tartibini taklif qiladi. Maqsadni kichik vazifalarga ajratish va suhbat rejalashtirilgan.

## Navigatsiya

Odatlar · Marra · Tarmoq · Statistika · Profil

Maketlardagi “Do‘stlar” bo‘limining yangi nomi “Tarmoq”. Do‘kon Marra ichidan, Nurina esa barcha bo‘limlardan ochiladi.

## Avtomatik yangilanish · 1.1.0

HTTPS yoki localhost orqali oching. Ilova ishga tushganda, tarmoqqa qaytganda, oynaga qaytilganda va ochiq oynada har 5 daqiqada yangi versiyani tekshiradi. Profil → Yangilash orqali qo‘lda tekshirish ham mumkin. Yangi fayllar to‘liq olinmasa eski versiya ishlaydi. Taymer, ochiq dialog, yozilayotgan matn yoki saqlanmagan ma’lumot bo‘lsa avtomatik qayta ochish kechiktiriladi. Eski 1.0 versiyasidan birinchi o‘tishda ilovani yopib qayta ochish kerak bo‘lishi mumkin.

Har bir yangi nashrda release.js boshiga yangi noyob versiya va izoh qo‘shing. Fayllarni birgalikda tarqating. GitHub va onlayn sayt alohida joylanadi. Chromium sinovi uchun python test_updates.py buyrug‘ini ishga tushiring.

## 1.2.0 · Rasmlar va bildirishnomalar

Profil yoki odatni tahrirlash oynasida rasm tanlang. Surat kvadrat ko‘rinishda kichraytiriladi. Hisob bilan ishlaganda rasm hisobning shaxsiy ma’lumotlari tarkibida saqlanadi. Mehmon va APK rasmlari qurilmada qoladi.

Profil → Bildirishnomalar orqali sinov yuboring. Odatga vaqt va hafta kunlarini qo‘ying. Veb-eslatmalar uchun sahifani ochiq qoldiring. Android APK telefondagi AlarmManager xizmatidan foydalanadi. Quvvat tejash rejimida vaqt siljishi mumkin.
