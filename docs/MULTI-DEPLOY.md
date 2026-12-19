# Bir nechta deployment (Fly.io + Render + Railway) — bitta Supabase baza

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
| `PORT` | Fly: `8080` (`fly.toml` ichidagi `internal_port` bilan bir xil bo'lsin). Render va Railway o'zlari beradi |

Har bir serverda **farq qiladigan** bitta narsa:

| O'zgaruvchi | Qiymat |
|---|---|
| `INSTANCE_NAME` | `fly` / `render` / `railway` |

Qolgan ikkitasi (ixtiyoriy, hammasida bir xil bo'lishi mumkin):

| O'zgaruvchi | Qiymat |
|---|---|
| `PEER_SERVERS` | `fly=https://...,render=https://...,railway=https://...` (o'zingizni ham yozsangiz bo'ladi) |
| `PEER_CHECK_MINUTES` | `5` (standart). Tekshiruv bepul serverlarni uyg'otadi va soat sarflaydi |

## Fly.io

`fly.toml` va `Dockerfile` mavjud. `release_command` har deployda `prisma migrate deploy`
ni ishlatadi. `INSTANCE_NAME` `fly.toml` ichida. Boshqa o'zgaruvchilar:

```
fly secrets set DATABASE_URL=... JWT_SECRET=... TELEGRAM_BOT_TOKEN=... --app tartibos-backend
```

Bot va cronlar ishlashi uchun mashina uxlamasligi kerak (`auto_stop_machines = 'off'`,
`min_machines_running = 1`). Hozirgi `fly.toml`da mashina trafiksiz to'xtaydi.

## Railway (uchinchi server)

1. railway.com → New Project → Deploy from GitHub repo → `TartibOS-backend`.
2. Railway repodagi `Dockerfile` ni o'zi topadi.
3. Variables bo'limiga yuqoridagi jadvaldagi o'zgaruvchilarni kiriting, `INSTANCE_NAME=railway`.
4. Settings → Networking → Generate Domain. Hosil bo'lgan manzilni `PEER_SERVERS` ga yozing.
5. Migratsiyani Fly yoki Render allaqachon qo'llaydi; Railway'ning o'zida kerak emas.

## Tekshirish

- `https://<server>/health` → `{"status":"ok","instance":"fly","leader":true}`.
  Barcha serverlar ichida aynan bittasida `leader: true` bo'lishi kerak.
- `https://<server>/api/status` → barcha serverlar, oxirgi tekshiruv, lider kim.
