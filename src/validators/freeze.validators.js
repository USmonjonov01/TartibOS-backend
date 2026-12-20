import { z } from "zod";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana YYYY-MM-DD formatida bo'lsin");
const notify = z.number().int().min(1, "Kamida 1 kun").max(5, "Ko'pi bilan 5 kun");

export const createFreezeSchema = z
    .object({
        routineId: z.string().min(1),
        reason: z.string().trim().max(300).optional().nullable(),
        startDate: dateStr,
        endDate: dateStr.optional().nullable(),
        indefinite: z.boolean().optional().default(false),
        notifyDaysBefore: notify.optional().default(3),
    })
    .refine((d) => d.indefinite || d.endDate, { message: "Tugash sanasi yoki 'muddatsiz' tanlanishi shart", path: ["endDate"] })
    .refine((d) => d.indefinite || !d.endDate || d.endDate >= d.startDate, {
        message: "Tugash sanasi boshlanishdan oldin bo'lmasin",
        path: ["endDate"],
    });

export const updateFreezeSchema = z
    .object({
        reason: z.string().trim().max(300).optional().nullable(),
        endDate: dateStr.optional(),
        indefinite: z.boolean().optional(),
        notifyDaysBefore: notify.optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: "Hech narsa o'zgartirilmadi" });
