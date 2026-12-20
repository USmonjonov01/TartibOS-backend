import prisma from "./prisma.js";
import { DAY_ORDER, getMondayOfISOWeek } from "./date.js";

export const loadFreezes = (userId) => prisma.habitFreeze.findMany({ where: { userId } });

// date "YYYY-MM-DD" kuni habitKey muzlatilganmi (endDate null = muddatsiz)
export const isFrozenOn = (freezes, key, date) =>
    (freezes || []).some((f) => f.habitKey === key && f.startDate <= date && (!f.endDate || date <= f.endDate));

export const daysBetween = (a, b) =>
    Math.round((new Date(`${b}T00:00:00Z`) - new Date(`${a}T00:00:00Z`)) / 86400000);

// weekId + dayKey -> "YYYY-MM-DD"
export const dateOfWeekDay = (weekId, dayKey) => {
    const monday = getMondayOfISOWeek(weekId);
    const idx = DAY_ORDER.indexOf(dayKey);
    if (!monday || idx < 0) return null;
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// Frontend uchun: holat, qolgan kun va "tugashiga oz qoldi" belgisi
export const describeFreeze = (f, today) => {
    const status = today < f.startDate ? "scheduled" : f.endDate && today > f.endDate ? "ended" : "active";
    const daysLeft = f.endDate ? daysBetween(today, f.endDate) : null;
    return {
        id: f.id,
        habitKey: f.habitKey,
        habitTitle: f.habitTitle,
        reason: f.reason,
        startDate: f.startDate,
        endDate: f.endDate,
        indefinite: !f.endDate,
        notifyDaysBefore: f.notifyDaysBefore,
        status,
        daysLeft,
        endingSoon: status === "active" && daysLeft !== null && daysLeft <= f.notifyDaysBefore,
    };
};
