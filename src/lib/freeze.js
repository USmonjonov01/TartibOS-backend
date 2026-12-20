import prisma from "./prisma.js";
import { addDays, dayKeyOfDate } from "./date.js";

// Odatni muzlatish (ta'til rejimi) yordamchilari. Muzlatish SANA ORALIG'I sifatida
// saqlanadi: startDate..endDate (ikkala kun ham muzlagan), endDate=null — muddatsiz.
// Shu sabab o'tmishdagi kunlar hech qachon o'zgarmaydi: har kun uchun
// "o'sha kuni odat muzlaganmidi?" deb alohida tekshiriladi.

export const MAX_NOTIFY_DAYS = 5;

// Foydalanuvchining barcha muzlatishlari (tugaganlari ham — tarix uchun kerak)
export const loadFreezes = (userId) =>
    prisma.habitFreeze.findMany({ where: { userId }, orderBy: { startDate: "asc" } });

// Sana (YYYY-MM-DD) bu muzlatish oralig'idami
export const freezeCoversDate = (freeze, date) =>
    freeze.startDate <= date && (freeze.endDate == null || date <= freeze.endDate);

// habitKey odati berilgan sanada muzlaganmi
export const isFrozenOn = (freezes, habitKey, date) =>
    (freezes || []).some((f) => f.habitKey === habitKey && freezeCoversDate(f, date));

// Berilgan sanada muzlagan odatlar kalitlari to'plami
export const frozenKeysOn = (freezes, date) =>
    new Set((freezes || []).filter((f) => freezeCoversDate(f, date)).map((f) => f.habitKey));

// Muzlatish tugashiga necha kun qolgani (bugun = 0). Muddatsiz bo'lsa null.
export const daysUntilEnd = (freeze, today) => {
    if (freeze.endDate == null) return null;
    const a = Date.parse(`${today}T00:00:00Z`);
    const b = Date.parse(`${freeze.endDate}T00:00:00Z`);
    return Math.round((b - a) / 86400000);
};

// Haftalik statistika uchun: weekId'ning dushanba sanasi berilsa, har dayKey
// ("mon".."sun") ning aniq sanasini qaytaradi.
export const weekDates = (mondayStr) => {
    const out = {};
    for (let i = 0; i < 7; i++) {
        const date = addDays(mondayStr, i);
        out[dayKeyOfDate(date)] = date;
    }
    return out;
};

// Yangi/yangilangan muzlatish allaqachon "tugashiga N kun qoldi" oynasida bo'lsa,
// foydalanuvchi buni hozirgina o'zi belgilagan — darhol xabar yubormaymiz.
export const initialNotifiedAt = (endDate, notifyDaysBefore, today) => {
    if (endDate == null) return null;
    const left = daysUntilEnd({ endDate }, today);
    return left <= notifyDaysBefore ? new Date() : null;
};
