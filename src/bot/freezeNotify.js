import cron from "node-cron";
import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import env from "../config/env.js";
import { getDateStr, getNowParts, addDays } from "../lib/date.js";
import { daysUntilEnd } from "../lib/freeze.js";
import { isLeader } from "../lib/leader.js";

// Xabar faqat kunduzi (mahalliy vaqt bo'yicha) yuboriladi: tunda uyg'otmaymiz, server
// kunduzgi oynada o'chiq bo'lgan bo'lsa ham keyingi tickda yetib boradi.
const SEND_FROM_HOUR = 9;
const SEND_UNTIL_HOUR = 21;

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const buildText = (freeze, daysLeft) => {
    const returnDate = addDays(freeze.endDate, 1);
    const when =
        daysLeft === 0
            ? "bugun oxirgi muzlagan kun, ertadan odat qaytadi"
            : `${daysLeft} kundan keyin tugaydi, ${returnDate} dan odat o'zi qaytadi`;
    return (
        `❄️ <b>Muzlatish tugayapti</b>\n\n` +
        `«${esc(freeze.title)}» odati: ${when}.\n\n` +
        `Muddatni uzaytirish, muddatsiz qoldirish yoki odatni o'chirish uchun <b>Kun tartibim</b> bo'limiga kiring.`
    );
};

const tick = async () => {
    // Faqat muddati bor va hali xabar yuborilmagan muzlatishlar
    const freezes = await prisma.habitFreeze.findMany({
        where: { endDate: { not: null }, notifiedAt: null },
        include: { user: { select: { id: true, timezone: true, telegramChatId: true } } },
    });

    for (const freeze of freezes) {
        try {
            const timezone = freeze.user.timezone || "Asia/Tashkent";
            const hour = Number(getNowParts(timezone).hour);
            if (hour < SEND_FROM_HOUR || hour >= SEND_UNTIL_HOUR) continue;

            const today = getDateStr(timezone);
            const daysLeft = daysUntilEnd(freeze, today);
            if (daysLeft === null || daysLeft < 0 || daysLeft > freeze.notifyDaysBefore) continue;

            // Avval belgilaymiz: yuborish xatosi bo'lsa ham xabar takrorlanib ketmasin
            const { count } = await prisma.habitFreeze.updateMany({
                where: { id: freeze.id, notifiedAt: null },
                data: { notifiedAt: new Date() },
            });
            if (count === 0) continue;

            if (bot && freeze.user.telegramChatId) {
                const buttons = env.miniAppUrl ? [[{ text: "📱 Kun tartibim", web_app: { url: env.miniAppUrl } }]] : [];
                await bot.sendMessage(freeze.user.telegramChatId, buildText(freeze, daysLeft), {
                    parse_mode: "HTML",
                    ...(buttons.length ? { reply_markup: { inline_keyboard: buttons } } : {}),
                });
            }
        } catch (err) {
            console.error(`[freeze] Xabar yuborishda xato (freeze ${freeze.id}):`, err.message);
        }
    }
};

export const startFreezeNotifyScheduler = () => {
    // Har 10 daqiqada; faqat lider nusxa (src/lib/leader.js) — aks holda xabar takrorlanardi
    cron.schedule("*/10 * * * *", () => {
        if (!isLeader()) return;
        tick().catch((err) => console.error("[freeze] Scheduler xatosi:", err));
    });
    console.log("[freeze] Muzlatish xabarlari scheduler ishga tushdi");
};
