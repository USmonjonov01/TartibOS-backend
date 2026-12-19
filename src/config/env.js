import "dotenv/config";

const required = ["DATABASE_URL", "JWT_SECRET"];

for (const key of required) {
    if (!process.env[key]) {
        console.error(`[config] Muhim environment o'zgaruvchisi yo'q: ${key}. .env faylini tekshiring.`);
        process.exit(1);
    }
}

if (process.env.JWT_SECRET.length < 32) {
    console.warn("[config] OGOHLANTIRISH: JWT_SECRET 32 belgidan qisqa. Uzun tasodifiy qiymatga almashtiring (node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\").");
}

export const env = {
    port: Number(process.env.PORT) || 4000,
    databaseUrl: process.env.DATABASE_URL,
    jwtSecret: process.env.JWT_SECRET,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "30d",
    // Bir nechta manzilga ruxsat berish uchun vergul bilan ajratiladi, masalan:
    // "http://localhost:5173,https://tartib-os.vercel.app"
    corsOrigins: (process.env.CORS_ORIGIN || "http://localhost:5173")
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean),
    nodeEnv: process.env.NODE_ENV || "development",
    // Bir nechta deployment (Render, Fly.io, SnapDeploy, ...) bir bazaga ulansa, bu nusxaning
    // nomi (masalan "fly", "render", "snapdeploy"). /health va /api/status'da ko'rinadi.
    instanceName: process.env.INSTANCE_NAME || "node",
    // Boshqa deploymentlar ro'yxati: "render=https://x.onrender.com,snapdeploy=https://y.containers.snapdeploy.app".
    // Lider nusxa ularning /health manzilini tekshirib turadi. O'zingizni (INSTANCE_NAME)
    // ro'yxatga qo'shsangiz ham bo'ladi — o'tkazib yuboriladi.
    peerServers: (process.env.PEER_SERVERS || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
        .map((item) => {
            const idx = item.indexOf("=");
            if (idx < 1) return null;
            return { name: item.slice(0, idx).trim(), url: item.slice(idx + 1).trim().replace(/\/+$/, "") };
        })
        .filter(Boolean),
    // Tekshirish oralig'i (daqiqa). Bepul serverlar 15 daqiqa trafiksiz uxlaydi — tekshiruv
    // ularni UYG'OTADI va soat limitini sarflaydi, shuning uchun faqat kerakli peer'larni yozing.
    peerCheckMinutes: Math.max(1, Number(process.env.PEER_CHECK_MINUTES) || 5),
    // Telegram bot — ixtiyoriy. Token bo'lmasa, bot shunchaki ishga tushmaydi,
    // web API'ga hech qanday ta'sir qilmaydi.
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || null,
    telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || null,
    // Telegram Mini App ochiladigan sahifa manzili (frontend'dagi /telegram-app route'i)
    miniAppUrl: process.env.MINI_APP_URL || null,
    // Yo'l xaritasi bosqichlarini AI orqali generatsiya qilish uchun (Google AI Studio /
    // Gemini API, bepul reja). Bo'lmasa, foydalanuvchi faqat qo'lda bosqich qo'sha oladi
    // (xato bermaydi — goal.controller.js buni tutib, tushunarli xabar qaytaradi).
    // Model nomi Google tomonidan tez-tez yangilanadi — joriy bepul modelni
    // https://aistudio.google.com'dan tekshirib, GEMINI_MODEL orqali sozlang.
    geminiApiKey: process.env.GEMINI_API_KEY || null,
    geminiModel: process.env.GEMINI_MODEL || "gemini-2.5-flash",

    // Frontend'ning to'liq manzili — parolni tiklash va email tasdiqlash
    // havolalari shu manzil ustiga quriladi (masalan
    // `${appUrl}/reset-password?token=...`). CORS_ORIGIN'dagi birinchi
    // manzilga tushadi, lekin alohida sozlash ham mumkin.
    appUrl: process.env.APP_URL || (process.env.CORS_ORIGIN || "http://localhost:5173").split(",")[0].trim(),

    // Email yuborish (SMTP) — ixtiyoriy. Sozlanmagan bo'lsa, parolni tiklash
    // va email tasdiqlash havolalari xato bermaydi, faqat server logiga
    // yoziladi (dev rejimida qulay) — mailer.js'ga qarang.
    smtp: {
        host: process.env.SMTP_HOST || null,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === "true",
        user: process.env.SMTP_USER || null,
        pass: process.env.SMTP_PASS || null,
        from: process.env.SMTP_FROM || "TartibOS <no-reply@tartibos.uz>",
    },

    // Brevo transactional email API (HTTPS orqali, SMTP EMAS) — Render kabi
    // hostinglar chiquvchi SMTP portlarini bloklaganda ISHLAYDIGAN yagona
    // yo'l. Sozlangan bo'lsa, mailer.js har doim shuni ustun qo'yadi (SMTP
    // sozlamalaridan qat'iy nazar). brevo.com'da ro'yxatdan o'tib, "SMTP &
    // API" bo'limidan olinadi.
    brevoApiKey: process.env.BREVO_API_KEY || null,

    // Google Sign-In — Google Cloud Console'dagi OAuth 2.0 Client ID
    // (frontenddagi Google tugmasi ishlatadigan bilan BIR XIL bo'lishi kerak,
    // aks holda token audience tekshiruvi rad etadi).
    googleClientId: process.env.GOOGLE_CLIENT_ID || null,

    googleClientId: process.env.GOOGLE_CLIENT_ID || null,

    // Cloudflare AI Gateway — Gemini ishlamay qolganda ikkinchi zaxira
    // (haqiqiy OpenAI GPT-5.5'ga Cloudflare hisobi orqali proksi, pullik —
    // Cloudflare dashboard'da yetarli kredit borligini tekshiring).
    cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN || null,
    cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID || null,
    cloudflareModel: process.env.CLOUDFLARE_MODEL || "openai/gpt-5.5",

    // Namoz vaqtlari hisoblash parametrlari. TUNE: "bomdod,quyosh,peshin,asr,shom,xufton" daqiqada.
    prayer: {
        fajrAngle: Number(process.env.PRAYER_FAJR_ANGLE) || 15.5,
        ishaAngle: Number(process.env.PRAYER_ISHA_ANGLE) || 15.5,
        tune: (process.env.PRAYER_TUNE || "").split(",").map((n) => Number(n) || 0),
        ramadanStarts: (process.env.RAMADAN_STARTS || "").split(",").map((d) => d.trim()).filter(Boolean),
    },

    // Groq — uchinchi (oxirgi) zaxira, bepul va juda tez.
    groqApiKey: process.env.GROQ_API_KEY || null,
    groqModel: process.env.GROQ_MODEL || "llama-3.3-70b-versatile",

    // Qo'shimcha bepul zaxira provayderlar (hammasi ixtiyoriy)
    openrouterApiKey: process.env.OPENROUTER_API_KEY || null,
    openrouterModel: process.env.OPENROUTER_MODEL || "openrouter/free",
    workersAiToken: process.env.WORKERS_AI_API_TOKEN || null,
    workersAiAccountId: process.env.WORKERS_AI_ACCOUNT_ID || null,
    workersAiModel: process.env.WORKERS_AI_MODEL || null,
    nvidiaApiKey: process.env.NVIDIA_API_KEY || null,
    nvidiaModel: process.env.NVIDIA_MODEL || null,
    cohereApiKey: process.env.COHERE_API_KEY || null,
    cohereModel: process.env.COHERE_MODEL || null,

};

export default env;