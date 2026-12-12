import { z } from "zod";
import prisma from "../lib/prisma.js";
import { REGIONS, PRAYER_TIMEZONE, timesFor, findRamadan } from "../lib/prayer.js";
import { getDateStr, addDays } from "../lib/date.js";

const settingsSchema = z.object({
    enabled: z.boolean(),
    region: z.enum(Object.keys(REGIONS)).optional().nullable(),
});

const monthSchema = z.object({
    year: z.coerce.number().int().min(2025).max(2100),
    month: z.coerce.number().int().min(1).max(12),
});

const getSettings = async (userId) => {
    const u = await prisma.user.findUnique({
        where: { id: userId },
        select: { prayerEnabled: true, prayerRegion: true },
    });
    return { enabled: u.prayerEnabled, region: u.prayerRegion };
};

// Hudud tanlanmagan bo'lsa 409 — frontend sozlash oynasini ko'rsatadi
const withRegion = (handler) => async (req, res, next) => {
    try {
        const { region } = await getSettings(req.user.id);
        if (!region || !REGIONS[region]) {
            return res.status(409).json({ message: "Avval hududni tanlang", code: "REGION_REQUIRED" });
        }
        await handler(req, res, region);
    } catch (err) {
        next(err);
    }
};

export const listRegions = (_req, res) =>
    res.json({ regions: Object.entries(REGIONS).map(([key, r]) => ({ key, name: r.name })) });

export const readSettings = async (req, res, next) => {
    try {
        res.json({ settings: await getSettings(req.user.id) });
    } catch (err) {
        next(err);
    }
};

export const updateSettings = async (req, res, next) => {
    try {
        const { enabled, region } = settingsSchema.parse(req.body);
        await prisma.user.update({
            where: { id: req.user.id },
            data: { prayerEnabled: enabled, ...(region !== undefined ? { prayerRegion: region } : {}) },
        });
        res.json({ settings: await getSettings(req.user.id) });
    } catch (err) {
        next(err);
    }
};

export const today = withRegion((req, res, region) => {
    const date = getDateStr(PRAYER_TIMEZONE);
    res.json({ region, today: timesFor(region, date), tomorrow: timesFor(region, addDays(date, 1)) });
});

export const month = withRegion((req, res, region) => {
    const { year, month: m } = monthSchema.parse(req.query);
    const count = new Date(Date.UTC(year, m, 0)).getUTCDate();
    const first = `${year}-${String(m).padStart(2, "0")}-01`;
    res.json({ region, days: Array.from({ length: count }, (_, i) => timesFor(region, addDays(first, i))) });
});

export const ramadan = withRegion((req, res, region) => {
    const today = getDateStr(PRAYER_TIMEZONE);
    const found = findRamadan(today);
    if (!found) return res.json({ region, ramadan: null });
    res.json({
        region,
        ramadan: {
            official: found.official,
            start: found.days[0],
            active: found.days.includes(today),
            days: found.days.map((date, i) => {
                const t = timesFor(region, date);
                return { day: i + 1, date, saharlik: t.fajr, iftorlik: t.maghrib };
            }),
        },
    });
});
