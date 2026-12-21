import prisma from "./prisma.js";
import { addDays, dayKeyOfDate, weekIdOfDate, getDateStr, habitKey } from "./date.js";
import { describeLevel, totalXp, DAILY_CAP } from "./level.js";
import { loadFreezes, frozenKeysOn } from "./freeze.js";

export const XP = {
    habitDefault: 7, // baholanmagan odat; baholangan bo'lsa ball = sabot (1–10)
    perfectDay: 10,
    perfectDayMinHabits: 3,
    mission: { yuqori: 15, ortacha: 10, past: 5 },
    step: 25,
    challenge: { easy: 10, medium: 20, hard: 30 },
    pomodoro: 5,
    pomodoroMinMinutes: 25,
    pomodoroDailyMax: 8,
    penaltyPerHabit: 5,
};

const MAX_SETTLE_DAYS = 31;

export const getTimezone = async (userId) => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    return user?.timezone || "Asia/Tashkent";
};

export const todayFor = async (userId) => getDateStr(await getTimezone(userId));

// Bir xil sourceKey uchun sana birinchi berilgan kunda qoladi.
export const award = ({ userId, source, sourceKey, date, amount }) =>
    prisma.xpEvent.upsert({
        where: { userId_sourceKey: { userId, sourceKey } },
        update: { amount },
        create: { userId, source, sourceKey, date, amount },
    });

export const revoke = (userId, sourceKeys) =>
    prisma.xpEvent.deleteMany({ where: { userId, sourceKey: { in: [].concat(sourceKeys) } } });

// Berilgan sanada rejalashtirilgan odatlar (sarlavha bo'yicha takrorlanmas).
const scheduledHabits = async (userId, date, timezone) => {
    const [routines, freezes] = await Promise.all([
        prisma.routine.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
        loadFreezes(userId),
    ]);
    // Shu kuni muzlagan odatlar jadvaldan chiqariladi: jarima ham, "mukammal kun" ham hisoblanmaydi
    const frozen = frozenKeysOn(freezes, date);
    const firstSeen = new Map();
    const latest = new Map();
    for (const r of routines) {
        const key = habitKey(r);
        if (!firstSeen.has(key)) firstSeen.set(key, getDateStr(timezone, r.createdAt));
        if (!r.retired) latest.set(key, r);
    }
    const dayKey = dayKeyOfDate(date);
    return [...latest.entries()]
        .filter(([key, r]) => r.active && !frozen.has(key) && (!r.days?.length || r.days.includes(dayKey)))
        .map(([key]) => ({ key, since: firstSeen.get(key) }));
};

const getDayRecord = async (userId, date) => {
    const week = await prisma.week.findUnique({
        where: { userId_weekId: { userId, weekId: weekIdOfDate(date) } },
    });
    const dayKey = dayKeyOfDate(date);
    return {
        done: new Set(week?.completions?.[dayKey] || []),
        scores: week?.scores?.[dayKey] || {},
        reasons: week?.reasons?.[dayKey] || {},
    };
};

const applyPenalty = async (userId, date, timezone) => {
    const [habits, record] = await Promise.all([
        scheduledHabits(userId, date, timezone),
        getDayRecord(userId, date),
    ]);
    // O'sha kuni yaratilgan odat uchun jazo yo'q; "sababli" ham jazolanmaydi.
    const missed = habits.filter((h) => {
        const reason = record.reasons[h.key];
        const status = typeof reason === "string" ? reason : reason?.status;
        return h.since < date && !record.done.has(h.key) && status !== "excused";
    }).length;

    const sourceKey = `penalty:${date}`;
    if (missed === 0) return revoke(userId, sourceKey);
    return award({ userId, source: "penalty", sourceKey, date, amount: -missed * XP.penaltyPerHabit });
};

// Odat holati o'zgargandan keyin chaqiriladi. Ball brauzer yuborgan songa emas,
// bazadagi odatlarga qarab hisoblanadi. Faqat bugun va kecha uchun beriladi.
export const syncHabitDay = async (userId, weekId, dayKey) => {
    const timezone = await getTimezone(userId);
    const today = getDateStr(timezone);
    const date = [today, addDays(today, -1)].find(
        (d) => weekIdOfDate(d) === weekId && dayKeyOfDate(d) === dayKey
    );
    if (!date) return;

    const [habits, record, user] = await Promise.all([
        scheduledHabits(userId, date, timezone),
        getDayRecord(userId, date),
        prisma.user.findUnique({ where: { id: userId }, select: { disciplineSettledDate: true } }),
    ]);
    const done = habits.filter((h) => record.done.has(h.key));

    await prisma.xpEvent.deleteMany({
        where: {
            userId,
            date,
            source: "habit",
            sourceKey: { notIn: done.map((h) => `habit:${date}:${h.key}`) },
        },
    });
    for (const h of done) {
        const score = record.scores[h.key];
        const amount = Number.isInteger(score) && score >= 1 && score <= 10 ? score : XP.habitDefault;
        await award({ userId, source: "habit", sourceKey: `habit:${date}:${h.key}`, date, amount });
    }

    if (habits.length >= XP.perfectDayMinHabits && done.length === habits.length) {
        await award({ userId, source: "perfect", sourceKey: `perfect:${date}`, date, amount: XP.perfectDay });
    } else {
        await revoke(userId, `perfect:${date}`);
    }

    // Kecha allaqachon hisob-kitob qilingan bo'lsa, jazoni qayta hisoblaymiz
    if (user?.disciplineSettledDate && date <= user.disciplineSettledDate) {
        await applyPenalty(userId, date, timezone);
    }
};

// Tugagan kunlar uchun jazoni hisoblaydi. Birinchi chaqiruvda o'tmish jazolanmaydi.
const settlePenalties = async (userId) => {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { timezone: true, disciplineSettledDate: true },
    });
    const timezone = user?.timezone || "Asia/Tashkent";
    const yesterday = addDays(getDateStr(timezone), -1);
    const last = user?.disciplineSettledDate;
    if (last && last >= yesterday) return;

    if (last) {
        let date = addDays(last, 1);
        const oldest = addDays(yesterday, -(MAX_SETTLE_DAYS - 1));
        if (date < oldest) date = oldest;
        for (; date <= yesterday; date = addDays(date, 1)) {
            await applyPenalty(userId, date, timezone);
        }
    }
    await prisma.user.update({ where: { id: userId }, data: { disciplineSettledDate: yesterday } });
};

export const getDisciplineSummary = async (userId) => {
    await settlePenalties(userId);
    const [events, today] = await Promise.all([
        prisma.xpEvent.findMany({
            where: { userId },
            select: { date: true, amount: true, source: true },
        }),
        todayFor(userId),
    ]);

    const byDate = new Map();
    const todayBySource = {};
    for (const e of events) {
        const day = byDate.get(e.date) || { date: e.date, plus: 0, minus: 0 };
        if (e.amount > 0) day.plus += e.amount;
        else day.minus -= e.amount;
        byDate.set(e.date, day);
        if (e.date === today) todayBySource[e.source] = (todayBySource[e.source] || 0) + e.amount;
    }

    const day = byDate.get(today) || { plus: 0, minus: 0 };
    return {
        ...describeLevel(totalXp([...byDate.values()])),
        today: {
            earned: Math.min(DAILY_CAP, day.plus),
            penalty: day.minus,
            cap: DAILY_CAP,
            bySource: todayBySource,
        },
        history: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-30),
    };
};

// XP xatosi asosiy amalni (odat/missiya saqlash) buzmasligi kerak.
export const safely = async (promise) => {
    try {
        await promise;
    } catch (err) {
        console.error("[discipline]", err.message);
    }
};
