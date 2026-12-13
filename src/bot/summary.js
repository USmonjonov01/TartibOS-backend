import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { getDateStr, weekIdOfDate } from "../lib/date.js";
import { buildAndSaveWeeklyConclusion } from "../controllers/week.controller.js";
import { sendLong } from "./text.js";

const lastRun = new Map();
const COOLDOWN = 10 * 60 * 1000;

// /xulosa — shu hafta uchun yangi AI tahlil; yaqinda tuzilgan bo'lsa yoki
// ma'lumot yo'q bo'lsa, oxirgi saqlangan xulosa to'liq yuboriladi.
export const sendSummary = async (chatId, user) => {
    const weekId = weekIdOfDate(getDateStr(user.timezone || "Asia/Tashkent"));
    const current = await prisma.week.findUnique({ where: { userId_weekId: { userId: user.id, weekId } } });

    if (current && Date.now() - (lastRun.get(user.id) || 0) > COOLDOWN) {
        lastRun.set(user.id, Date.now());
        await bot.sendMessage(chatId, "⏳ Shu hafta tahlil qilinmoqda...");
        try {
            const { ai } = await buildAndSaveWeeklyConclusion({ userId: user.id, weekId });
            return await sendLong(chatId, `📊 <b>Haftalik xulosa</b> (${weekId})`, ai.text);
        } catch (err) {
            lastRun.delete(user.id);
            console.error(`[telegram] /xulosa xatosi (user ${user.id}):`, err.message);
            await bot.sendMessage(chatId, "Yangi tahlil tuzib bo'lmadi, oxirgi saqlanganini ko'rsataman.");
        }
    }

    const saved = await prisma.week.findFirst({
        where: { userId: user.id, conclusion: { not: null } },
        orderBy: { weekId: "desc" },
    });
    if (!saved) return bot.sendMessage(chatId, "Hali haftalik xulosa yo'q. Bir necha kun odatlarni belgilab boring.");
    return sendLong(chatId, `📊 <b>Haftalik xulosa</b> (${saved.weekId})`, saved.conclusion);
};
