import cron from "node-cron";
import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { ensureTodayChallenge, getAvailableAt, changeStatus, withXp } from "../lib/challenges.js";
import { getHHMM } from "../lib/date.js";
import { isLeader } from "../lib/leader.js";

const STOP_AFTER = "22:00"; // kechasi xabar yuborilmaydi

const escapeHtml = (text) => String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const render = (c, note) =>
    [
        `🎯 <b>Bugungi chellenj</b> (+${c.xp} sabot)`,
        `<b>${escapeHtml(c.title)}</b>`,
        c.description ? escapeHtml(c.description) : null,
        note ? `\n${note}` : null,
    ]
        .filter(Boolean)
        .join("\n");

const button = (text, action, id) => ({ text, callback_data: `ch:${action}:${id}` });

const keyboard = (c) => {
    if (c.status === "offered") return [[button("✅ Qabul qilaman", "accept", c.id), button("Bugun emas", "decline", c.id)]];
    if (c.status === "accepted") return [[button("🏁 Bajardim", "complete", c.id), button("Voz kechaman", "decline", c.id)]];
    return [];
};

const NOTES = { accept: "Qabul qilindi.", decline: "Bugun o'tkazib yuborildi.", complete: "✅ Bajarildi!" };

export const handleChallengeCallback = async (query, user) => {
    const [, action, id] = query.data.split(":");
    const challenge = NOTES[action] ? await changeStatus(user.id, id, action) : null;
    if (!challenge) {
        await bot.answerCallbackQuery(query.id, { text: "Bu chellenjni endi o'zgartirib bo'lmaydi", show_alert: true });
        return;
    }
    await bot.answerCallbackQuery(query.id, { text: NOTES[action] });
    try {
        await bot.editMessageText(render(challenge, NOTES[action]), {
            chat_id: query.message.chat.id,
            message_id: query.message.message_id,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: keyboard(challenge) },
        });
    } catch {
        // Eski xabarni tahrirlab bo'lmasa — muhim emas
    }
};

const tick = async () => {
    const users = await prisma.user.findMany({
        where: { telegramChatId: { not: null } },
        select: { id: true, timezone: true, telegramChatId: true },
    });
    for (const user of users) {
        try {
            const timezone = user.timezone || "Asia/Tashkent";
            const now = getHHMM(timezone);
            if (now >= STOP_AFTER) continue;
            if (now < (await getAvailableAt(user.id))) continue;

            // Ilovada allaqachon yaratilgan bo'lsa ham, javob berilmagan chellenj botga bir marta boradi
            const { challenges } = await ensureTodayChallenge(user.id);
            const first = challenges[0];
            if (!first || first.status !== "offered" || first.telegramSentAt) continue;
            const challenge = withXp(first);
            await bot.sendMessage(user.telegramChatId, render(challenge), {
                parse_mode: "HTML",
                reply_markup: { inline_keyboard: keyboard(challenge) },
            });
            await prisma.challenge.update({ where: { id: first.id }, data: { telegramSentAt: new Date() } });
        } catch (err) {
            // Foydalanuvchi botni bloklagan yoki chat yo'q — har 5 daqiqada qayta urinmaslik uchun ulanishni uzamiz
            if (isUnreachable(err)) {
                await prisma.user
                    .update({ where: { id: user.id }, data: { telegramChatId: null } })
                    .catch(() => {});
                console.warn(`[telegram] Foydalanuvchi ${user.id} botga yetib bo'lmaydi, Telegram ulanishi o'chirildi`);
                continue;
            }
            console.error(`[telegram] Chellenj yuborishda xato (user ${user.id}):`, err.message);
        }
    }
};

const isUnreachable = (err) => {
    const code = err?.response?.statusCode ?? err?.response?.body?.error_code;
    const msg = String(err?.message || "");
    return code === 403 || /bot was blocked|user is deactivated|chat not found/i.test(msg);
};

export const startChallengeScheduler = () => {
    if (!bot) return;
    let running = false;
    // AI chaqiruvi sekin bo'lishi mumkin — ustma-ust ishga tushmaydi
    cron.schedule("*/5 * * * *", async () => {
        if (running || !isLeader()) return; // faqat lider nusxa (src/lib/leader.js)
        running = true;
        try {
            await tick();
        } catch (err) {
            console.error("[telegram] Chellenj scheduler xatosi:", err);
        } finally {
            running = false;
        }
    });
};
