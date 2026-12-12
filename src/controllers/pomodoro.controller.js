import prisma from "../lib/prisma.js";
import { startPomodoroSchema } from "../validators/pomodoro.validators.js";
import { award, todayFor, getTimezone, XP, safely } from "../lib/discipline.js";
import { getDateStr } from "../lib/date.js";

const GRACE_MS = 15 * 1000;

const todayStats = async (userId) => {
    const timezone = await getTimezone(userId);
    const today = getDateStr(timezone);
    const recent = await prisma.pomodoroSession.findMany({
        where: { userId, status: "completed", startedAt: { gte: new Date(Date.now() - 48 * 3600 * 1000) } },
    });
    const sessions = recent.filter((s) => getDateStr(timezone, s.endedAt) === today);
    return { count: sessions.length, minutes: sessions.reduce((sum, s) => sum + s.plannedMin, 0) };
};

export const getCurrent = async (req, res, next) => {
    try {
        const [session, today] = await Promise.all([
            prisma.pomodoroSession.findFirst({
                where: { userId: req.user.id, status: "running" },
                orderBy: { startedAt: "desc" },
            }),
            todayStats(req.user.id),
        ]);
        // serverTime — frontend qolgan vaqtni qurilma soatidan mustaqil hisoblaydi
        res.json({ session, today, serverTime: new Date().toISOString() });
    } catch (err) {
        next(err);
    }
};

export const start = async (req, res, next) => {
    try {
        const data = startPomodoroSchema.parse(req.body ?? {});
        const userId = req.user.id;
        const [, session] = await prisma.$transaction([
            prisma.pomodoroSession.updateMany({
                where: { userId, status: "running" },
                data: { status: "cancelled", endedAt: new Date() },
            }),
            prisma.pomodoroSession.create({ data: { ...data, userId } }),
        ]);
        res.status(201).json({ session, serverTime: new Date().toISOString() });
    } catch (err) {
        next(err);
    }
};

export const finish = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const session = await prisma.pomodoroSession.findFirst({
            where: { id: req.params.id, userId, status: "running" },
        });
        if (!session) return res.status(404).json({ message: "Faol pomodoro topilmadi" });

        const remaining = session.startedAt.getTime() + session.plannedMin * 60000 - Date.now();
        if (remaining > GRACE_MS) {
            return res.status(409).json({ message: "Vaqt hali tugamagan", remainingMs: remaining });
        }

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
                await safely(
                    award({ userId, source: "pomodoro", sourceKey: `pomodoro:${session.id}`, date, amount: xp })
                );
            }
        }
        res.json({ xp, today });
    } catch (err) {
        next(err);
    }
};

export const cancel = async (req, res, next) => {
    try {
        await prisma.pomodoroSession.updateMany({
            where: { id: req.params.id, userId: req.user.id, status: "running" },
            data: { status: "cancelled", endedAt: new Date() },
        });
        res.status(204).end();
    } catch (err) {
        next(err);
    }
};
