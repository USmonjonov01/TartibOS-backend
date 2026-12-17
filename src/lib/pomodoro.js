import prisma from "./prisma.js";
import { award, todayFor, getTimezone, XP, safely } from "./discipline.js";
import { getDateStr } from "./date.js";

// Sayt va Telegram bot bir xil mantiqdan foydalanadi

export const GRACE_MS = 15 * 1000;

export const todayStats = async (userId) => {
    const timezone = await getTimezone(userId);
    const today = getDateStr(timezone);
    const recent = await prisma.pomodoroSession.findMany({
        where: { userId, status: "completed", startedAt: { gte: new Date(Date.now() - 48 * 3600 * 1000) } },
    });
    const sessions = recent.filter((s) => getDateStr(timezone, s.endedAt) === today);
    return { count: sessions.length, minutes: sessions.reduce((sum, s) => sum + s.plannedMin, 0) };
};

export const endsAt = (session) => new Date(session.startedAt.getTime() + session.plannedMin * 60000);

// Yangi seans boshlaydi, avvalgi faol seans bekor qilinadi
export const startSession = async (userId, { plannedMin = 25, label = null } = {}) => {
    const [, session] = await prisma.$transaction([
        prisma.pomodoroSession.updateMany({
            where: { userId, status: "running" },
            data: { status: "cancelled", endedAt: new Date() },
        }),
        prisma.pomodoroSession.create({ data: { plannedMin, label, userId } }),
    ]);
    return session;
};

// result.status: "notfound" | "early" | "ok"
export const finishSession = async (userId, sessionId) => {
    const session = await prisma.pomodoroSession.findFirst({
        where: { id: sessionId, userId, status: "running" },
    });
    if (!session) return { status: "notfound" };

    const remaining = endsAt(session).getTime() - Date.now();
    if (remaining > GRACE_MS) return { status: "early", remainingMs: remaining };

    const { count } = await prisma.pomodoroSession.updateMany({
        where: { id: session.id, status: "running" },
        data: { status: "completed", endedAt: new Date() },
    });
    const today = await todayStats(userId);
    let xp = 0;
    if (count && session.plannedMin >= XP.pomodoroMinMinutes) {
        const date = await todayFor(userId);
        const given = await prisma.xpEvent.count({ where: { userId, date, source: "pomodoro" } });
        if (given < XP.pomodoroDailyMax) {
            xp = XP.pomodoro;
            await safely(award({ userId, source: "pomodoro", sourceKey: `pomodoro:${session.id}`, date, amount: xp }));
        }
    }
    return { status: "ok", xp, today, session };
};

export const cancelSession = (userId, sessionId) =>
    prisma.pomodoroSession.updateMany({
        where: { id: sessionId, userId, status: "running" },
        data: { status: "cancelled", endedAt: new Date() },
    });
