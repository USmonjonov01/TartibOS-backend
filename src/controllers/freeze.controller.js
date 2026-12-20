import prisma from "../lib/prisma.js";
import { createFreezeSchema, updateFreezeSchema } from "../validators/freeze.validators.js";
import { habitKey, addDays, dayKeyOfDate, weekIdOfDate } from "../lib/date.js";
import { todayFor, syncHabitDay, safely } from "../lib/discipline.js";
import { describeFreeze } from "../lib/freezes.js";

const FAR = "9999-12-31";
const overlaps = (aStart, aEnd, bStart, bEnd) => aStart <= (bEnd || FAR) && bStart <= (aEnd || FAR);

// Bugungi XP (odat balli, "perfect day") muzlatishga mos qayta hisoblanadi
const resync = (userId, today) => safely(syncHabitDay(userId, weekIdOfDate(today), dayKeyOfDate(today)));

export const listFreezes = async (req, res, next) => {
    try {
        const [today, freezes] = await Promise.all([
            todayFor(req.user.id),
            prisma.habitFreeze.findMany({ where: { userId: req.user.id }, orderBy: { startDate: "desc" } }),
        ]);
        res.json({ today, freezes: freezes.map((f) => describeFreeze(f, today)) });
    } catch (err) {
        next(err);
    }
};

export const createFreeze = async (req, res, next) => {
    try {
        const data = createFreezeSchema.parse(req.body);
        const today = await todayFor(req.user.id);

        const routine = await prisma.routine.findFirst({ where: { id: data.routineId, userId: req.user.id } });
        if (!routine) return res.status(404).json({ message: "Odat topilmadi" });

        // Tarix o'zgarmasligi uchun o'tgan sanaga muzlatib bo'lmaydi
        if (data.startDate < today) {
            return res.status(400).json({ message: "Boshlanish sanasi bugundan oldin bo'lishi mumkin emas" });
        }

        const endDate = data.indefinite ? null : data.endDate;
        const key = habitKey(routine);

        const existing = await prisma.habitFreeze.findMany({ where: { userId: req.user.id, habitKey: key } });
        if (existing.some((f) => overlaps(data.startDate, endDate, f.startDate, f.endDate))) {
            return res.status(409).json({ message: "Bu odat uchun shu oraliqda muzlatish allaqachon bor" });
        }

        const freeze = await prisma.habitFreeze.create({
            data: {
                userId: req.user.id,
                habitKey: key,
                habitTitle: routine.title,
                reason: data.reason || null,
                startDate: data.startDate,
                endDate,
                notifyDaysBefore: data.notifyDaysBefore,
            },
        });
        await resync(req.user.id, today);
        res.status(201).json({ freeze: describeFreeze(freeze, today) });
    } catch (err) {
        next(err);
    }
};

// Muddatni uzaytirish/qisqartirish, muddatsiz qilish, sabab yoki eslatma kunini o'zgartirish
export const updateFreeze = async (req, res, next) => {
    try {
        const data = updateFreezeSchema.parse(req.body);
        const today = await todayFor(req.user.id);

        const freeze = await prisma.habitFreeze.findFirst({ where: { id: req.params.id, userId: req.user.id } });
        if (!freeze) return res.status(404).json({ message: "Muzlatish topilmadi" });
        if (freeze.endDate && freeze.endDate < today) {
            return res.status(400).json({ message: "Muddati tugagan muzlatishni o'zgartirib bo'lmaydi" });
        }

        const newEnd = data.indefinite === true ? null : data.endDate !== undefined ? data.endDate : freeze.endDate;
        if (newEnd && newEnd < (freeze.startDate > today ? freeze.startDate : today)) {
            return res.status(400).json({
                message: "Tugash sanasi bugundan (yoki boshlanishdan) oldin bo'lmasin. Erta qaytarish uchun 'qaytarish'ni ishlating",
            });
        }

        const others = await prisma.habitFreeze.findMany({
            where: { userId: req.user.id, habitKey: freeze.habitKey, id: { not: freeze.id } },
        });
        if (others.some((f) => overlaps(freeze.startDate, newEnd, f.startDate, f.endDate))) {
            return res.status(409).json({ message: "Bu oraliq boshqa muzlatish bilan kesishadi" });
        }

        const endChanged = newEnd !== freeze.endDate;
        const updated = await prisma.habitFreeze.update({
            where: { id: freeze.id },
            data: {
                reason: data.reason !== undefined ? data.reason || null : undefined,
                endDate: newEnd,
                notifyDaysBefore: data.notifyDaysBefore,
                // Muddat yoki eslatma kuni o'zgarsa, xabar qaytadan yuboriladi
                notifiedAt: endChanged || data.notifyDaysBefore !== undefined ? null : undefined,
            },
        });
        await resync(req.user.id, today);
        res.json({ freeze: describeFreeze(updated, today) });
    } catch (err) {
        next(err);
    }
};

// Odatni darhol qaytarish: bugundan faol. Muzlagan o'tgan kunlar o'z holicha qoladi.
export const returnFreeze = async (req, res, next) => {
    try {
        const today = await todayFor(req.user.id);
        const freeze = await prisma.habitFreeze.findFirst({ where: { id: req.params.id, userId: req.user.id } });
        if (!freeze) return res.status(404).json({ message: "Muzlatish topilmadi" });
        if (freeze.endDate && freeze.endDate < today) {
            return res.status(400).json({ message: "Muzlatish allaqachon tugagan" });
        }

        if (freeze.startDate >= today) {
            await prisma.habitFreeze.delete({ where: { id: freeze.id } });
            await resync(req.user.id, today);
            return res.json({ freeze: null, cancelled: true });
        }

        const updated = await prisma.habitFreeze.update({
            where: { id: freeze.id },
            data: { endDate: addDays(today, -1) },
        });
        await resync(req.user.id, today);
        res.json({ freeze: describeFreeze(updated, today), cancelled: false });
    } catch (err) {
        next(err);
    }
};
