import cron from "node-cron";
import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { getDateStr, getHHMM } from "../lib/date.js";
import { daysBetween } from "../lib/freezes.js";
import { isLeader } from "../lib/leader.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const tick = async () => {
    const freezes = await prisma.habitFreeze.findMany({
        where: { endDate: { not: null }, notifiedAt: null },
        include: { user: { select: { telegramChatId: true, timezone: true } } },
    });

    for (const f of freezes) {
        try {
            if (!f.user.telegramChatId) continue;
            const tz = f.user.timezone || "Asia/Tashkent";
            const today = getDateStr(tz);
            const left = daysBetween(today, f.endDate);
            if (today < f.startDate || left < 0 || left > f.notifyDaysBefore) continue;
            if (Number(getHHMM(tz).slice(0, 2)) < 9) continue; // tunda yubormaymiz

            const when = left === 0 ? "bugun tugaydi" : `${left} kundan keyin tugaydi`;
            await bot.sendMessage(
                f.user.telegramChatId,
                `🧊 <b>${esc(f.habitTitle)}</b> muzlatish muddati ${when} (${f.endDate}).\n` +
                    `Keyin odat o'zi qaytadi. Uzaytirish yoki o'chirish uchun ilovani oching.`,
                { parse_mode: "HTML" }
            );
            await prisma.habitFreeze.update({ where: { id: f.id }, data: { notifiedAt: new Date() } });
        } catch (err) {
            console.error(`[freeze] Eslatma xatosi (${f.id}):`, err.message);
        }
    }
};

export const startFreezeScheduler = () => {
    if (!bot) return;
    cron.schedule("10 * * * *", () => {
        if (!isLeader()) return;
        tick().catch((err) => console.error("[freeze] Scheduler xatosi:", err));
    });
};
