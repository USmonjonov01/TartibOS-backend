import cron from "node-cron";
import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { getNowParts, getISOWeekIdFromDate } from "../lib/date.js";
import { buildAndSaveWeeklyConclusion } from "../controllers/week.controller.js";
import { sendLong } from "./text.js";
import { isLeader } from "../lib/leader.js";

// Xulosa kechasi tuziladi, Telegram'ga esa dushanba ertalab to'liq yuboriladi.
const notifyTelegram = async (user, weekId, conclusion) => {
    if (!bot || !user.telegramChatId) return;
    try {
        await sendLong(user.telegramChatId, `📊 <b>Haftalik xulosangiz tayyor</b> (${weekId})`, conclusion);
    } catch (err) {
        console.error(`[weeklyReview] Telegram xabarini yuborishda xato (user ${user.id}):`, err.message);
    }
};

// Har bir foydalanuvchi uchun ALOHIDA tekshiriladi — chunki timezone har xil
// bo'lishi mumkin, "hafta tugadi" signali ham har biriga o'z mahalliy
// vaqtida kelishi kerak (bot/reminders.js:tick bilan bir xil printsip).
const tick = async () => {
    const users = await prisma.user.findMany();

    for (const user of users) {
        try {
            const timezone = user.timezone || "Asia/Tashkent";
            const parts = getNowParts(timezone, new Date());

            // Faqat Dushanba, kun boshlangandan keyingi ilk 15 daqiqada ishga
            // tushadi — bu "o'tgan hafta yakunlandi" signalini bir marta,
            // ishonchli ushlab qolish uchun yetarli oyna (tick har 10 daqiqada
            // ishlaydi, shuning uchun bu oyna hech qachon butunlay o'tkazib
            // yuborilmaydi).
            const generateNow = parts.hour === "00" && Number(parts.minute) < 15;
            // cron har 10 daqiqada — bu oynaga faqat bir marta tushadi
            const sendNow = parts.hour === "08" && Number(parts.minute) < 10;
            if (parts.dayKey !== "mon" || (!generateNow && !sendNow)) continue;

            const localMidnight = new Date(`${parts.year}-${parts.month}-${parts.day}T00:00:00`);
            const yesterday = new Date(localMidnight);
            yesterday.setDate(yesterday.getDate() - 1);
            const justEndedWeekId = getISOWeekIdFromDate(yesterday);

            const week = await prisma.week.findUnique({
                where: { userId_weekId: { userId: user.id, weekId: justEndedWeekId } },
            });
            // Bu hafta hech qanday faollik kuzatilmagan (Week yozuvi yo'q) yoki
            // AI xulosasi allaqachon yaratilgan bo'lsa — o'tkazib yuboramiz.
            if (!week) continue;

            if (generateNow && !week.conclusion) {
                await buildAndSaveWeeklyConclusion({ userId: user.id, weekId: justEndedWeekId });
            }
            if (sendNow && week.conclusion) await notifyTelegram(user, justEndedWeekId, week.conclusion);
        } catch (err) {
            // Bitta foydalanuvchida xato (masalan AI vaqtincha ishlamasa) bo'lsa
            // ham, qolganlar uchun scheduler davom etadi — keyingi 10 daqiqalik
            // tick'da shu hafta yana urinib ko'riladi (conclusion hali bo'sh
            // qolgani uchun).
            console.error(`[weeklyReview] Xato (user ${user.id}):`, err.message);
        }
    }
};

export const startWeeklyReviewScheduler = () => {
    // Har 10 daqiqada tekshiradi — har bir foydalanuvchi o'z timezone'ida
    // Dushanba 00:00 ga yetganda, o'tgan haftaning AI xulosasi AVTOMATIK
    // yaratiladi (foydalanuvchi so'ramasdan) va Week.conclusion'ga saqlanadi;
    // Telegram bot ulangan bo'lsa, qisqa xabar ham yuboriladi.
    cron.schedule("*/10 * * * *", () => {
        if (!isLeader()) return; // faqat lider nusxa (src/lib/leader.js)
        tick().catch((err) => console.error("[weeklyReview] Scheduler xatosi:", err));
    });

    console.log("[weeklyReview] Haftalik AI xulosa scheduleri ishga tushdi (har 10 daqiqada tekshiradi)");
};
