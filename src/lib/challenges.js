import prisma from "./prisma.js";
import { generateChallenge } from "./aiChallenges.js";
import { award, todayFor, getTimezone, XP, safely } from "./discipline.js";
import { getDateStr, getHHMM, getDayKey, addDays } from "./date.js";
import { pickAvailableAt, pickDifficulty } from "./activeTime.js";
import { loadFreezes, frozenKeysOn } from "./freeze.js";
import { habitKey } from "./date.js";

const ACTIVITY_SOURCES = ["habit", "mission", "step", "challenge", "pomodoro"];
const ACTIVITY_DAYS = 30;

export const TRANSITIONS = {
    accept: { from: ["offered", "declined"], to: "accepted" },
    decline: { from: ["offered", "accepted"], to: "declined" },
    complete: { from: ["accepted"], to: "completed" },
};

export const withXp = (c) => ({ ...c, xp: XP.challenge[c.difficulty] });

export const findToday = (userId, date) =>
    prisma.challenge.findMany({ where: { userId, date }, orderBy: { slot: "asc" } });

// Foydalanuvchi eng faol bo'ladigan vaqt ("HH:MM"). Bugungi amallar hisobga
// olinmaydi — shunda vaqt kun davomida o'zgarib ketmaydi.
export const getAvailableAt = async (userId) => {
    const timezone = await getTimezone(userId);
    const today = getDateStr(timezone);
    const [events, allRoutines, freezes] = await Promise.all([
        prisma.xpEvent.findMany({
            where: {
                userId,
                source: { in: ACTIVITY_SOURCES },
                date: { gte: addDays(today, -ACTIVITY_DAYS), lt: today },
            },
            select: { createdAt: true },
        }),
        prisma.routine.findMany({ where: { userId, retired: false, active: true } }),
        loadFreezes(userId),
    ]);
    // Muzlagan (ta'tildagi) odatlar vaqt tanlashga ta'sir qilmaydi
    const frozenToday = frozenKeysOn(freezes, today);
    const routines = allRoutines.filter((r) => !frozenToday.has(habitKey(r)));
    const dayKey = getDayKey(timezone);
    return pickAvailableAt({
        activityTimes: events.map((e) => getHHMM(timezone, e.createdAt)),
        habitStarts: routines.filter((r) => !r.days?.length || r.days.includes(dayKey)).map((r) => r.start),
    });
};

// Bugungi chellenj bo'lmasa bitta yaratadi. created — aynan shu chaqiruv yaratdimi
// (parallel so'rov yoki scheduler ikki marta yaratmaydi: userId+date+slot unique).
export const ensureTodayChallenge = async (userId) => {
    const date = await todayFor(userId);
    const existing = await findToday(userId, date);
    if (existing.length) return { date, challenges: existing, created: false };

    const [allRoutines, freezes, goals, recent] = await Promise.all([
        prisma.routine.findMany({ where: { userId, retired: false, active: true }, select: { title: true } }),
        loadFreezes(userId),
        prisma.goal.findMany({
            where: { userId, status: "active" },
            include: { steps: { orderBy: { order: "asc" } } },
            take: 3,
        }),
        prisma.challenge.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 9 }),
    ]);
    // AI muzlatilgan odatlar asosida chellenj taklif qilmasin
    const frozenToday = frozenKeysOn(freezes, date);
    const routines = allRoutines.filter((r) => !frozenToday.has(habitKey(r)));
    const generated = await generateChallenge({
        routines,
        goals,
        recentTitles: recent.map((c) => c.title),
        difficulty: pickDifficulty(recent),
    });
    const { count } = await prisma.challenge.createMany({
        data: [{ ...generated, slot: 0, date, userId }],
        skipDuplicates: true,
    });
    return { date, challenges: await findToday(userId, date), created: count === 1 };
};

// Faqat bugungi chellenj holati o'zgaradi. Mumkin bo'lmasa null.
export const changeStatus = async (userId, id, action) => {
    const { from, to } = TRANSITIONS[action];
    const date = await todayFor(userId);
    const { count } = await prisma.challenge.updateMany({
        where: { id, userId, date, status: { in: from } },
        data: { status: to, completedAt: to === "completed" ? new Date() : null },
    });
    if (count === 0) return null;

    const challenge = await prisma.challenge.findUnique({ where: { id } });
    if (to === "completed") {
        await safely(
            award({
                userId,
                source: "challenge",
                sourceKey: `challenge:${id}`,
                date,
                amount: XP.challenge[challenge.difficulty],
            })
        );
    }
    return withXp(challenge);
};
