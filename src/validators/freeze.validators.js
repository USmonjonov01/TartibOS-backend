import { z } from "zod";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana formati YYYY-MM-DD bo'lishi kerak");
const notifySchema = z.number().int().min(1, "Kamida 1 kun").max(5, "Ko'pi bilan 5 kun");

export const createFreezeSchema = z
    .object({
        // Odat Routine versiyalansa ham bir xil qoladi, shuning uchun routineId emas,
        // habitKey (sarlavha) bo'yicha ishlaymiz. routineId berilsa, undan habitKey olinadi.
        routineId: z.string().trim().min(1).max(80).optional(),
        habitKey: z.string().trim().min(1).max(200).optional(),
        reason: z.string().trim().max(300).optional().nullable(),
        startDate: dateSchema,
        endDate: dateSchema.nullable().optional(), // null yoki yo'q = muddatsiz
        notifyDaysBefore: notifySchema.default(3),
    })
    .refine((d) => d.routineId || d.habitKey, { message: "routineId yoki habitKey kerak", path: ["routineId"] })
    .refine((d) => !d.endDate || d.endDate >= d.startDate, {
        message: "Tugash sanasi boshlanish sanasidan oldin bo'lishi mumkin emas",
        path: ["endDate"],
    });

// Muddatni o'zgartirish: yangi tugash sanasi yoki muddatsiz (null)
export const updateFreezeSchema = z
    .object({
        endDate: dateSchema.nullable().optional(),
        reason: z.string().trim().max(300).optional().nullable(),
        notifyDaysBefore: notifySchema.optional(),
    })
    .refine((d) => Object.keys(d).length > 0, { message: "O'zgartirish uchun maydon yuboring" });
