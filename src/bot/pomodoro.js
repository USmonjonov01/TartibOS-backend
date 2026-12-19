import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { getHHMM } from "../lib/date.js";
import { getTimezone } from "../lib/discipline.js";
import { startPomodoroSchema } from "../validators/pomodoro.validators.js";
import { startSession, finishSession, cancelSession, endsAt, todayStats } from "../lib/pomodoro.js";
import { isLeader } from "../lib/leader.js";

const send = (chatId, text, extra = {}) => bot.sendMessage(chatId, text, { parse_mode: "HTML", ...extra });

const isUnreachable = (err) => {
    const code = err?.response?.statusCode ?? err?.response?.body?.error_code;
    return code === 403 || /bot was blocked|user is deactivated|chat not found/i.test(String(err?.message || ""));
};

// /fokus yoki /fokus 45 — davomiylik ixtiyoriy (5–90 daqiqa, odatda 25)
export const handleFokus = async (msg, user) => {
    const chatId = msg.chat.id;
    const asked = Number.parseInt((msg.text || "").replace(/\D+/g, " ").trim().split(" ")[0], 10);
    const parsed = startPomodoroSchema.safeParse({ plannedMin: Number.isFinite(asked) ? asked : 25 });
    if (!parsed.success) {
        return send(chatId, "⏱ Davomiylik 5 dan 90 daqiqagacha bo'lsin. Masalan: <code>/fokus 45</code>");
    }
    const session = await startSession(user.id, { plannedMin: parsed.data.plannedMin });
    const timezone = await getTimezone(user.id);
    const until = getHHMM(timezone, endsAt(session));
    await send(
        chatId,
        `⏱ <b>Fokus boshlandi:</b> ${session.plannedMin} daqiqa\n` +
            `Tugash vaqti: <b>${until}</b>. Shu vaqtgacha bitta ishga e'tibor bering, tugaganda xabar beraman.`,
        { reply_markup: { inline_keyboard: [[{ text: "✖️ Bekor qilish", callback_data: `fk:x:${session.id}` }]] } }
    );
};

// "fk:d:<id>" — yakunlash, "fk:x:<id>" — bekor qilish
export const handlePomodoroCallback = async (query, user) => {
    const [, action, id] = (query.data || "").split(":");
    const chatId = query.message.chat.id;
    const editText = (text) =>
        bot
            .editMessageText(text, { chat_id: chatId, message_id: query.message.message_id, parse_mode: "HTML" })
            .catch(() => {});

    if (action === "x") {
        await cancelSession(user.id, id);
        await bot.answerCallbackQuery(query.id, { text: "Bekor qilindi" });
        return editText("✖️ Fokus bekor qilindi.");
    }

    const result = await finishSession(user.id, id);
    if (result.status === "notfound") {
        await bot.answerCallbackQuery(query.id, { text: "Bu seans allaqachon yakunlangan" });
        return editText("✅ Fokus seansi yakunlangan.");
    }
    if (result.status === "early") {
        const min = Math.ceil(result.remainingMs / 60000);
        return bot.answerCallbackQuery(query.id, { text: `Yana taxminan ${min} daqiqa qoldi`, show_alert: true });
    }
    await bot.answerCallbackQuery(query.id, { text: "Yakunlandi ✅" });
    const { today, xp } = result;
    return editText(
        `✅ <b>Fokus yakunlandi</b>${xp ? ` · +${xp} sabot` : ""}\n` +
            `Bugun: <b>${today.count}</b> seans, <b>${today.minutes}</b> daqiqa`
    );
};

// Vaqti tugagan, hali xabar berilmagan seanslar. Har seans uchun faqat bir marta.
export const tick = async () => {
    const sessions = await prisma.pomodoroSession.findMany({
        where: {
            status: "running",
            telegramNotifiedAt: null,
            startedAt: { gte: new Date(Date.now() - 6 * 3600 * 1000) },
            user: { telegramChatId: { not: null } },
        },
        include: { user: { select: { id: true, telegramChatId: true } } },
    });

    for (const session of sessions) {
        if (endsAt(session).getTime() > Date.now()) continue;
        try {
            // Bir vaqtda ikkita jarayon yubormasligi uchun avval "egallab" olamiz
            const { count } = await prisma.pomodoroSession.updateMany({
                where: { id: session.id, telegramNotifiedAt: null },
                data: { telegramNotifiedAt: new Date() },
            });
            if (!count) continue;
            const today = await todayStats(session.userId);
            await send(
                session.user.telegramChatId,
                `⏰ <b>Fokus vaqti tugadi!</b> (${session.plannedMin} daqiqa)\n` +
                    `Yakunlash tugmasini bossangiz, sabot qo'shiladi. Bugun hozircha: ${today.count} seans.`,
                { reply_markup: { inline_keyboard: [[{ text: "✅ Yakunlash", callback_data: `fk:d:${session.id}` }]] } }
            );
        } catch (err) {
            if (isUnreachable(err)) {
                await prisma.user
                    .update({ where: { id: session.userId }, data: { telegramChatId: null } })
                    .catch(() => {});
            }
            console.error(`[telegram] Fokus xabari yuborilmadi (seans ${session.id}):`, err.message);
        }
    }
};

export const startPomodoroScheduler = () => {
    if (!bot) return;
    let running = false;
    setInterval(async () => {
        if (running || !isLeader()) return; // faqat lider nusxa (src/lib/leader.js)
        running = true;
        try {
            await tick();
        } catch (err) {
            console.error("[telegram] Fokus scheduler xatosi:", err.message);
        } finally {
            running = false;
        }
    }, 15 * 1000);
    console.log("[telegram] Fokus tugashi scheduler ishga tushdi (har 15 soniyada)");
};
