import prisma from "../lib/prisma.js";
import { bot } from "../lib/telegram.js";
import { generateRoadmap } from "../lib/aiRoadmap.js";
import { TIME_SLOTS } from "../lib/strategy.js";
import { createGoalSchema } from "../validators/goal.validators.js";
import { createGoalFor } from "../controllers/goal.controller.js";
import { escapeHtml, sendLong } from "./text.js";

// Suhbat holati xotirada: server qayta ishga tushsa, /maqsad qaytadan boshlanadi
const sessions = new Map();
const lastGeneration = new Map();
const TTL = 30 * 60 * 1000;
const COOLDOWN = 2 * 60 * 1000;

const button = (text, value) => ({ text, callback_data: `gf:${value}` });
const cancelRow = [button("✖️ Bekor qilish", "cancel")];
const ask = (chatId, text, rows = []) =>
    bot.sendMessage(chatId, text, { parse_mode: "HTML", reply_markup: { inline_keyboard: [...rows, cancelRow] } });

const getSession = (chatId) => {
    const s = sessions.get(chatId);
    if (s && Date.now() - s.at > TTL) {
        sessions.delete(chatId);
        return null;
    }
    if (s) s.at = Date.now();
    return s;
};

const slotRows = (chosen) => [
    ...Object.entries(TIME_SLOTS).map(([key, label]) => [button(`${chosen.includes(key) ? "✅ " : ""}${label}`, `slot:${key}`)]),
    [button("Davom etish ➡️", "slots-done")],
];

export const startGoalFlow = async (chatId) => {
    sessions.set(chatId, { step: "title", freeTimes: [], at: Date.now() });
    await ask(chatId, "🗺 <b>Yangi maqsad</b>\n\nMaqsadingiz nomini yozing (masalan: Fullstack dasturchi bo'lish).");
};

export const cancelGoalFlow = async (chatId) => {
    sessions.delete(chatId);
    await bot.sendMessage(chatId, "Bekor qilindi.");
};

const askDescription = (chatId) =>
    ask(chatId, "Hozirgi darajangizni qisqacha yozing.", [[button("O'tkazib yuborish", "skip")]]);
const askSlots = (chatId, s) => ask(chatId, "Kunning qaysi qismida bo'shsiz? Bir nechtasini tanlash mumkin.", slotRows(s.freeTimes));
const askHours = (chatId) =>
    ask(chatId, "Kuniga necha soat ajrata olasiz?", [[0.5, 1, 2, 3, 4].map((h) => button(`${h}`, `hours:${h}`))]);
const askDays = (chatId) => ask(chatId, "Haftada necha kun?", [[3, 4, 5, 6, 7].map((d) => button(`${d}`, `days:${d}`))]);
const askDeadline = (chatId) =>
    ask(chatId, "Muddat bormi? <code>2027-06-01</code> ko'rinishida yozing.", [[button("Muddatsiz", "skip")]]);

const preview = ({ title, steps, strategy }) =>
    [
        `Maqsad: ${title}`,
        strategy?.summary,
        strategy?.warning && `⚠️ ${strategy.warning}`,
        strategy?.approach?.length && `Yondashuv:\n${strategy.approach.map((a) => `• ${a}`).join("\n")}`,
        strategy?.phases?.length &&
            `Fazalar:\n${strategy.phases.map((p, i) => `${i + 1}. ${p.title} (${p.weeks}): ${p.milestone}`).join("\n")}`,
        strategy?.weeklyPlan?.length &&
            `Haftalik reja:\n${strategy.weeklyPlan.map((d) => `• ${d.day} ${d.time}: ${d.activity}`).join("\n")}`,
        strategy?.firstWeek?.length && `Birinchi hafta:\n${strategy.firstWeek.map((a) => `• ${a}`).join("\n")}`,
        strategy?.risks?.length && `Xavflar:\n${strategy.risks.map((r) => `• ${r.risk}: ${r.solution}`).join("\n")}`,
        `Bosqichlar:\n${steps.map((s, i) => `${i + 1}. ${s.title}`).join("\n")}`,
    ]
        .filter(Boolean)
        .join("\n\n");

const generate = async (chatId, user, s) => {
    const wait = COOLDOWN - (Date.now() - (lastGeneration.get(user.id) || 0));
    if (wait > 0) {
        await ask(chatId, `AI hozirgina ishlatildi. ${Math.ceil(wait / 1000)} soniyadan keyin urinib ko'ring.`, [
            [button("Qayta urinish", "retry")],
        ]);
        return;
    }
    lastGeneration.set(user.id, Date.now());
    s.step = "busy";
    await bot.sendMessage(chatId, "⏳ Strategiya tuzilmoqda, 1 daqiqagacha vaqt olishi mumkin...");
    try {
        const { title, description, freeTimes, dailyHours, daysPerWeek, deadline } = s;
        const result = await generateRoadmap(title, { description, freeTimes, dailyHours, daysPerWeek, deadline });
        if (!result.steps.length) throw new Error("AI bo'sh javob qaytardi");
        // Kutish paytida bekor qilingan yoki qayta boshlangan bo'lsa — natija tashlanadi
        if (sessions.get(chatId) !== s) return;
        Object.assign(s, result, { step: "confirm" });
        await sendLong(chatId, "🗺 <b>Taklif</b> (hali saqlanmadi)", preview(s));
        await ask(chatId, "Saqlaymizmi?", [[button("✅ Saqlash", "save"), button("🔄 Qayta tuzish", "retry")]]);
    } catch (err) {
        console.error(`[telegram] Maqsad strategiyasi xatosi (user ${user.id}):`, err.message);
        if (sessions.get(chatId) !== s) return;
        s.step = "failed";
        await ask(chatId, "AI strategiya tuza olmadi.", [[button("Qayta urinish", "retry")]]);
    }
};

// Sessiya davomidagi oddiy matn. Buyruqlar va menyu tugmalari bu yerga kelmaydi.
export const handleGoalText = async (chatId, text) => {
    const s = getSession(chatId);
    if (!s) return;
    const value = text.trim();
    if (s.step === "title") {
        if (value.length < 2 || value.length > 150) return ask(chatId, "Nom 2 dan 150 belgigacha bo'lsin.");
        s.title = value;
        s.step = "description";
        return askDescription(chatId);
    }
    if (s.step === "description") {
        s.description = value.slice(0, 600);
        s.step = "slots";
        return askSlots(chatId, s);
    }
    if (s.step === "deadline") {
        const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && Date.parse(value) > Date.now();
        if (!valid) return askDeadline(chatId);
        s.deadline = value;
        return generate(chatId, await prisma.user.findUnique({ where: { telegramChatId: String(chatId) } }), s);
    }
};

export const handleGoalCallback = async (query, user) => {
    const chatId = query.message.chat.id;
    const [, action, arg] = query.data.split(":");
    const s = getSession(chatId);
    await bot.answerCallbackQuery(query.id);
    if (action === "cancel") return cancelGoalFlow(chatId);
    if (!s) return bot.sendMessage(chatId, "Suhbat muddati tugagan. /maqsad bilan qayta boshlang.");

    if (action === "skip" && s.step === "description") {
        s.step = "slots";
        return askSlots(chatId, s);
    }
    if (action === "slot" && s.step === "slots" && TIME_SLOTS[arg]) {
        s.freeTimes = s.freeTimes.includes(arg) ? s.freeTimes.filter((k) => k !== arg) : [...s.freeTimes, arg];
        return bot.editMessageReplyMarkup(
            { inline_keyboard: [...slotRows(s.freeTimes), cancelRow] },
            { chat_id: chatId, message_id: query.message.message_id }
        );
    }
    if (action === "slots-done" && s.step === "slots") {
        s.step = "hours";
        return askHours(chatId);
    }
    if (action === "hours" && s.step === "hours") {
        s.dailyHours = Number(arg);
        s.step = "days";
        return askDays(chatId);
    }
    if (action === "days" && s.step === "days") {
        s.daysPerWeek = Number(arg);
        s.step = "deadline";
        return askDeadline(chatId);
    }
    if (action === "skip" && s.step === "deadline") return generate(chatId, user, s);
    if (action === "retry" && ["deadline", "confirm", "failed"].includes(s.step)) return generate(chatId, user, s);
    if (action === "save" && s.step === "confirm") {
        s.step = "busy";
        try {
            const data = createGoalSchema.parse({
                title: s.title,
                description: s.description,
                freeTimes: s.freeTimes,
                dailyHours: s.dailyHours,
                daysPerWeek: s.daysPerWeek,
                deadline: s.deadline,
                steps: s.steps,
                strategy: s.strategy,
            });
            await createGoalFor(user.id, data);
            sessions.delete(chatId);
            await bot.sendMessage(chatId, "✅ Maqsad saqlandi. Uni ilovadagi Yo'l xaritasi sahifasida ko'rasiz.");
        } catch (err) {
            s.step = "confirm";
            console.error(`[telegram] Maqsadni saqlash xatosi (user ${user.id}):`, err.message);
            await ask(chatId, "Saqlab bo'lmadi.", [[button("Qayta urinish", "save")]]);
        }
    }
};
