import prisma from "../lib/prisma.js";
import { habitKey, addDays } from "../lib/date.js";
import { todayFor } from "../lib/discipline.js";
import { loadFreezes, initialNotifiedAt } from "../lib/freeze.js";
import { createFreezeSchema, updateFreezeSchema } from "../validators/freeze.validators.js";

// Ikki oraliq kesishadimi (endDate=null — cheksiz davom etadi)
const overlaps = (aStart, aEnd, bStart, bEnd) => aStart <= (bEnd ?? "9999-12-31") && bStart <= (aEnd ?? "9999-12-31");

const findOverlap = async (userId, key, startDate, endDate, excludeId) => {
    const others = await prisma.habitFreeze.findMany({
        where: { userId, habitKey: key, ...(excludeId ? { id: { not: excludeId } } : {}) },
    });
    return others.find((f) => overlaps(f.startDate, f.endDate, startDate, endDate));
};

export const listFreezes = async (req, res, next) => {
    try {
        res.json({ freezes: await loadFreezes(req.user.id) });
    } catch (err) {
        next(err);
    }
};

export const createFreeze = async (req, res, next) => {
    try {
        const data = createFreezeSchema.parse(req.body);
        const userId = req.user.id;

        // Odat shu foydalanuvchiniki va hali o'chirilmagan (retired emas) bo'lishi shart
        const routines = await prisma.routine.findMany({ where: { userId, retired: false } });
        const routine = routines.find((r) => (data.routineId ? r.id === data.routineId : habitKey(r) === data.habitKey));
        if (!routine) return res.status(404).json({ message: "Odat topilmadi" });
        const key = habitKey(routine);

        // O'tgan kunlarni muzlatib bo'lmaydi: bu tarixni (statistikani) o'zgartirib yuborardi
        const today = await todayFor(userId);
        if (data.startDate < today) {
            return res.status(400).json({ message: "Muzlatish bugundan oldingi sanadan boshlanishi mumkin emas" });
        }

        const endDate = data.endDate ?? null;
        if (await findOverlap(userId, key, data.startDate, endDate)) {
            return res.status(409).json({ message: "Bu odat ko'rsatilgan davrda allaqachon muzlatilgan" });
        }

        const freeze = await prisma.habitFreeze.create({
            data: {
                userId,
                habitKey: key,
                title: routine.title,
                reason: data.reason || null,
                startDate: data.startDate,
                endDate,
                notifyDaysBefore: data.notifyDaysBefore,
                notifiedAt: initialNotifiedAt(endDate, data.notifyDaysBefore, today),
            },
        });
        res.status(201).json({ freeze });
    } catch (err) {
        next(err);
    }
};

// Muddatni uzaytirish/qisqartirish yoki muddatsiz qilish (endDate: null)
export const updateFreeze = async (req, res, next) => {
    try {
        const data = updateFreezeSchema.parse(req.body);
        const userId = req.user.id;
        const existing = await prisma.habitFreeze.findFirst({ where: { id: req.params.id, userId } });
        if (!existing) return res.status(404).json({ message: "Muzlatish topilmadi" });

        const today = await todayFor(userId);
        if (existing.endDate != null && existing.endDate < today) {
            return res.status(409).json({ message: "Muzlatish muddati tugagan, uni o'zgartirib bo'lmaydi" });
        }

        const patch = {};
        if (data.reason !== undefined) patch.reason = data.reason || null;
        if (data.notifyDaysBefore !== undefined) patch.notifyDaysBefore = data.notifyDaysBefore;

        if (data.endDate !== undefined) {
            const nextEnd = data.endDate;
            if (nextEnd !== null) {
                if (nextEnd < today || nextEnd < existing.startDate) {
                    return res.status(400).json({ message: "Tugash sanasi bugundan va boshlanishdan oldin bo'lishi mumkin emas" });
                }
            }
            if (await findOverlap(userId, existing.habitKey, existing.startDate, nextEnd, existing.id)) {
                return res.status(409).json({ message: "Bu davr boshqa muzlatish bilan kesishadi" });
            }
            patch.endDate = nextEnd;
        }
        // Muddat yoki xabar kunlari o'zgarsa, xabar yangi shartlar bo'yicha qaytadan hisoblanadi
        if (data.endDate !== undefined || data.notifyDaysBefore !== undefined) {
            patch.notifiedAt = initialNotifiedAt(
                patch.endDate !== undefined ? patch.endDate : existing.endDate,
                patch.notifyDaysBefore ?? existing.notifyDaysBefore,
                today
            );
        }

        const freeze = await prisma.habitFreeze.update({ where: { id: existing.id }, data: patch });
        res.json({ freeze });
    } catch (err) {
        next(err);
    }
};

// Odatni darhol qaytarish. O'tgan kunlar o'zgarmaydi: muzlatish kechagi kun bilan
// yopiladi. Hali kuchga kirmagan (bugun yoki kelajakda boshlanadigan) muzlatish o'chiriladi.
export const endFreeze = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const existing = await prisma.habitFreeze.findFirst({ where: { id: req.params.id, userId } });
        if (!existing) return res.status(404).json({ message: "Muzlatish topilmadi" });

        const today = await todayFor(userId);
        if (existing.endDate != null && existing.endDate < today) {
            return res.status(409).json({ message: "Muzlatish allaqachon tugagan" });
        }

        if (existing.startDate >= today) {
            await prisma.habitFreeze.delete({ where: { id: existing.id } });
            return res.json({ freeze: null, removed: true });
        }

        const freeze = await prisma.habitFreeze.update({
            where: { id: existing.id },
            data: { endDate: addDays(today, -1), notifiedAt: new Date() },
        });
        res.json({ freeze, removed: false });
    } catch (err) {
        next(err);
    }
};
