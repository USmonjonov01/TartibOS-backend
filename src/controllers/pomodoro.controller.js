import prisma from "../lib/prisma.js";
import { startPomodoroSchema } from "../validators/pomodoro.validators.js";
import { todayStats, startSession, finishSession, cancelSession } from "../lib/pomodoro.js";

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
        const session = await startSession(req.user.id, data);
        res.status(201).json({ session, serverTime: new Date().toISOString() });
    } catch (err) {
        next(err);
    }
};

export const finish = async (req, res, next) => {
    try {
        const result = await finishSession(req.user.id, req.params.id);
        if (result.status === "notfound") return res.status(404).json({ message: "Faol pomodoro topilmadi" });
        if (result.status === "early") {
            return res.status(409).json({ message: "Vaqt hali tugamagan", remainingMs: result.remainingMs });
        }
        res.json({ xp: result.xp, today: result.today });
    } catch (err) {
        next(err);
    }
};

export const cancel = async (req, res, next) => {
    try {
        await cancelSession(req.user.id, req.params.id);
        res.status(204).end();
    } catch (err) {
        next(err);
    }
};
