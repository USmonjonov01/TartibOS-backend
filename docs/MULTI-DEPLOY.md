# Bir nechta deployment (Fly.io + Render + SnapDeploy) — bitta Supabase baza

Bir xil kod bir necha hostda ishlaydi, hammasi **bitta** Supabase bazaga ulanadi.
Frontend ularni ro'yxat bo'yicha navbat bilan sinaydi (alohida PR).

## Backend nima qiladi

- **Lider.** Bazadagi `leader_leases` jadvali orqali faqat BITTA nusxa lider bo'ladi.
  Faqat lider: Telegram bot polling, eslatma/chellenj/haftalik xulosa/Fokus cronlari,
  va boshqa serverlarni tekshirish. Lider o'chsa yoki uxlab qolsa, ~30 soniyada
  boshqa nusxa avtomatik oladi. Toza to'xtashda (deploy, SIGTERM) darhol topshiradi.
- **HTTP so'rovlari** (login, odatlar, ...) har qanday nusxada ishlayveradi.
- **Holat.** `GET /health` — shu nusxa va u liderligi; `GET /api/status` — barcha
  serverlarning oxirgi tekshiruv natijasi.

## Muhim: eski kod bilan ikki nusxa ishlatmang

Lider mexanizmi YO'Q eski kod botni har doim ishga tushiradi. Ikkita bot bir tokenni
poll qilsa, Telegram 409 Conflict beradi. Shuning uchun **har bir serverda yangi
kod ishlaganidan keyingina** `TELEGRAM_BOT_TOKEN` bo'lsin.

Render hozir to'xtatilgan. 1-yanvarda tiklanganda u OXIRGI (eski) build bilan
ishga tushadi. Shuning uchun Render'dagi `TELEGRAM_BOT_TOKEN` ni hozir o'chirib
qo'ying (yoki nomini o'zgartiring), yangi kod deploy bo'lgach qaytaring.

## Har bir serverda bir xil bo'lishi kerak

| O'zgaruvchi | Izoh |
|---|---|
| `DATABASE_URL` | Supabase pooler (transaction) manzili — hammasida bir xil |
| `JWT_SECRET` | **Aynan bir xil.** Boshqacha bo'lsa, bir serverda olingan token boshqasida ishlamaydi |
| `CORS_ORIGIN`, `APP_URL`, `MINI_APP_URL` | bir xil |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | bir xil (faqat lider ishlatadi) |
| AI kalitlari (`GEMINI_API_KEY` va boshqalar), `BREVO_*`/SMTP, Google | bir xil |
| `PORT` | Fly: `8080` (`fly.toml` ichidagi `internal_port` bilan bir xil bo'lsin). Render va SnapDeploy o'zlari beradi (SnapDeploy'da `PORT` zaxiralangan, qo'lda yozilmaydi) |

Har bir serverda **farq qiladigan** bitta narsa:

| O'zgaruvchi | Qiymat |
|---|---|
| `INSTANCE_NAME` | `fly` / `render` / `snapdeploy` |

Qolgan ikkitasi (ixtiyoriy, hammasida bir xil bo'lishi mumkin):

| O'zgaruvchi | Qiymat |
|---|---|
| `PEER_SERVERS` | `fly=https://...,render=https://...,snapdeploy=https://<nom>.containers.snapdeploy.app` (o'zingizni ham yozsangiz bo'ladi) |
| `PEER_CHECK_MINUTES` | `5` (standart). Tekshiruv bepul serverlarni uyg'otadi va soat sarflaydi |

## Fly.io

`fly.toml` va `Dockerfile` mavjud. `release_command` har deployda `prisma migrate deploy`
ni ishlatadi. `INSTANCE_NAME` `fly.toml` ichida. Boshqa o'zgaruvchilar:

```
fly secrets set DATABASE_URL=... JWT_SECRET=... TELEGRAM_BOT_TOKEN=... --app tartibos-backend
```

Bot va cronlar ishlashi uchun mashina uxlamasligi kerak (`auto_stop_machines = 'off'`,
`min_machines_running = 1`). Hozirgi `fly.toml`da mashina trafiksiz to'xtaydi.

## SnapDeploy (uchinchi server)

1. snapdeploy.dev → email yoki GitHub bilan kirish (karta kerak emas).
2. New Container → Deploy from GitHub → `TartibOS-backend`, `main` branchi. Repodagi
   `Dockerfile` ishlatiladi; port `EXPOSE 3000` dan aniqlanadi va `PORT` o'zi beriladi.
3. Container sozlamalarida Environment variables: yuqoridagi jadvaldagilar,
   `INSTANCE_NAME=snapdeploy` (`PORT` ni yozmang).
4. Nomi `<nom>.containers.snapdeploy.app` manzilini beradi (sog'liq tekshiruvi `/health`
   ga o'tgach paydo bo'ladi). Shu manzilni boshqa serverlardagi `PEER_SERVERS` ga yozing.
5. Migratsiyani Fly (`release_command`) yoki Render qo'llaydi; SnapDeploy'da kerak emas.

Bilib qo'ying (SnapDeploy bepul reja):
- 15 daqiqa trafiksiz qolsa uxlaydi; sleep soatlari hisoblanmaydi, uyg'oq vaqti oyiga 100 soat.
- Uyg'onishi taxminan 60–90 soniya.
- Hujjatlariga ko'ra uni brauzer tashrifi uyg'otadi; skriptlar (cron, webhook, boshqa server
  tekshiruvi) uyg'otmasligi mumkin. Shuning uchun `/api/status` da SnapDeploy uxlab yotganda
  "ishlamayapti" ko'rinishi mumkin. Bu odatiy holat, xato emas.
- Doim uyg'oq turishi kerak bo'lsa, pullik "Always-On" kerak.

## Tekshirish

- `https://<server>/health` → `{"status":"ok","instance":"fly","leader":true}`.
  Barcha serverlar ichida aynan bittasida `leader: true` bo'lishi kerak.
- `https://<server>/api/status` → barcha serverlar, oxirgi tekshiruv, lider kim.
