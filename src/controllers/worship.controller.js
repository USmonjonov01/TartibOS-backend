import { z } from "zod";
import prisma from "../lib/prisma.js";
import { PRAYER_TIMEZONE, timesFor, findRamadan } from "../lib/prayer.js";
import { getDateStr } from "../lib/date.js";
import { award, revoke } from "../lib/discipline.js";

// Ibodat faqat foydalanuvchi o'zi belgilasa ball beradi. Jazo yo'q.
const XP = { fajr: 3, dhuhr: 3, asr: 3, maghrib: 3, isha: 3, fast: 15 };
const schema = z.object({ item: z.enum(Object.keys(XP)), done: z.boolean() });

const state = async (userId) => {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { prayerRegion: true } });
    const date = getDateStr(PRAYER_TIMEZONE);
    const events = await prisma.xpEvent.findMany({
        where: { userId, date, source: "worship" },
        select: { sourceKey: true },
    });
    const times = user.prayerRegion ? timesFor(user.prayerRegion, date) : null;
    const now = new Date().toLocaleTimeString("en-GB", { timeZone: PRAYER_TIMEZONE, hour: "2-digit", minute: "2-digit" });
    const ramadan = Boolean(findRamadan(date)?.days.includes(date));
    const open = times
        ? Object.keys(XP).filter((k) => (k === "fast" ? ramadan && now >= times.maghrib : now >= times[k]))
        : [];
    return { date, ramadan, open, done: events.map((e) => e.sourceKey.split(":")[2]) };
};

export const readWorship = async (req, res, next) => {
    try {
        res.json(await state(req.user.id));
    } catch (err) {
        next(err);
    }
};

export const markWorship = async (req, res, next) => {
    try {
        const { item, done } = schema.parse(req.body);
        const { date, open } = await state(req.user.id);
        const sourceKey = `worship:${date}:${item}`;
        if (!done) await revoke(req.user.id, sourceKey);
        else if (open.includes(item)) {
            await award({ userId: req.user.id, source: "worship", sourceKey, date, amount: XP[item] });
        } else return res.status(409).json({ message: "Vaqti hali kirmagan yoki hudud tanlanmagan" });
        res.json(await state(req.user.id));
    } catch (err) {
        next(err);
    }
};
