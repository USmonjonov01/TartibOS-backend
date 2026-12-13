import { z } from "zod";
import { TIME_SLOTS } from "../lib/strategy.js";

const planFields = {
    freeTimes: z.array(z.enum(Object.keys(TIME_SLOTS))).max(5).optional(),
    daysPerWeek: z.number().int().min(1).max(7).optional().nullable(),
    dailyHours: z.number().min(0.5).max(12).optional().nullable(),
    deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
};

const stepDetails = {
    estimateDays: z.number().int().min(1).max(365).optional().nullable(),
    successCriteria: z.string().trim().max(300).optional().nullable(),
    tasks: z.array(z.string().trim().min(1).max(200)).max(6).optional(),
};

export const createGoalSchema = z.object({
    ...planFields,
    // /generate qaytargan strategiya; server qayta tozalaydi (normalizeStrategy)
    strategy: z.record(z.unknown()).optional().nullable(),
    title: z.string().trim().min(2, "Maqsad nomi kamida 2 ta belgidan iborat bo'lishi kerak").max(150),
    // Ixtiyoriy: foydalanuvchining hozirgi holati/qo'shimcha konteksti
    // (masalan "hozir junior frontend developerman"). AI yo'l xaritasi va
    // kun tartibi shu kontekstga qarab moslashadi.
    description: z.string().trim().max(600).optional().nullable(),
    // Andozadan boshlash uchun (masalan "frontend-to-fullstack"). Bo'sh
    // qoldirilsa, bosqichsiz Goal yaratiladi — foydalanuvchi o'zi qo'shadi.
    templateKey: z.string().trim().max(80).optional().nullable(),
    // AI generatsiya qilib bergan (yoki foydalanuvchi tahrirlagan) bosqichlar.
    // Berilsa, templateKey'dan ustun turadi.
    steps: z
        .array(
            z.object({
                title: z.string().trim().min(2).max(200),
                stageLabel: z.string().trim().max(80).optional().nullable(),
                ...stepDetails,
            })
        )
        // AI endi 15–20 bosqich beradi (lib/aiRoadmap.js — MAX_STEPS)
        .max(25)
        .optional(),
});

export const generateStepsSchema = z.object({
    ...planFields,
    title: z.string().trim().min(2, "Maqsad nomi kamida 2 ta belgidan iborat bo'lishi kerak").max(150),
    // Ixtiyoriy: foydalanuvchi o'z hozirgi holatini yozib qo'ysa (masalan
    // "hozir junior frontend developerman"), AI boshlanish nuqtasini va
    // bosqichlar chuqurligini shunga moslaydi.
    description: z.string().trim().max(600).optional().nullable(),
});

// Maqsad uchun AI kun tartibi tuzish. dailyHours — foydalanuvchi kuniga maqsadga
// qancha vaqt ajrata olishi (ixtiyoriy; berilmasa AI 2 soat deb oladi).
export const generateRoutineSchema = z.object({
    dailyHours: z.number().min(0.5).max(8).optional(),
});

export const strategySchema = z.object(planFields);

export const updateGoalSchema = z.object({
    title: z.string().trim().min(2).max(150).optional(),
    status: z.enum(["active", "completed", "archived"]).optional(),
    order: z.number().int().min(0).optional(),
});

export const createStepSchema = z.object({
    ...stepDetails,
    title: z.string().trim().min(2, "Bosqich nomi kamida 2 ta belgidan iborat bo'lishi kerak").max(200),
    stageLabel: z.string().trim().max(80).optional().nullable(),
    order: z.number().int().min(0).optional(),
});

export const updateStepSchema = z.object({
    ...stepDetails,
    title: z.string().trim().min(2).max(200).optional(),
    stageLabel: z.string().trim().max(80).optional().nullable(),
    order: z.number().int().min(0).optional(),
});