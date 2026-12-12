import { z } from "zod";

export const startPomodoroSchema = z.object({
    plannedMin: z.number().int().min(5).max(90).default(25),
    label: z.string().trim().max(150).optional().nullable(),
});
