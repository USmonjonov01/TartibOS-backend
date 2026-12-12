// Intizom darajasi matematikasi (bazaga bog'liq emas).
export const MAX_LEVEL = 100;
export const DAILY_CAP = 100; // bir kunda eng ko'pi bilan shuncha sabot
export const DAILY_PENALTY_CAP = 20;

const RANKS = [
    "Boshlovchi", "Harakatchan", "Izchil", "Tartibli", "Barqaror",
    "Qat'iyatli", "Intizomli", "Sabotli", "Ustoz", "Matonat sohibi",
];

// n-darajadan keyingisiga: 50 + 10n. 100-darajaga jami 54 450.
export const xpForLevel = (level) => 50 * (level - 1) + 5 * level * (level - 1);

export const levelForXp = (xp) => {
    let level = 1;
    while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level += 1;
    return level;
};

export const describeLevel = (xp) => {
    const level = levelForXp(xp);
    const current = xpForLevel(level);
    const next = level < MAX_LEVEL ? xpForLevel(level + 1) : null;
    return {
        xp,
        level,
        rank: RANKS[Math.min(RANKS.length - 1, Math.floor((level - 1) / 10))],
        levelXp: xp - current,
        levelNeed: next === null ? 0 : next - current,
        maxLevel: MAX_LEVEL,
    };
};

const mondayOf = (date) => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1));
    return d.toISOString().slice(0, 10);
};

// days: [{ date, plus, minus }]. Kunlik chegara qo'llanadi, daraja esa bir
// haftada 1 tadan ko'p tushmaydi.
export const totalXp = (days) => {
    let xp = 0;
    let week = null;
    let floor = 0;
    for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
        const monday = mondayOf(day.date);
        if (monday !== week) {
            week = monday;
            floor = xpForLevel(Math.max(1, levelForXp(xp) - 1));
        }
        const delta = Math.min(DAILY_CAP, day.plus) - Math.min(DAILY_PENALTY_CAP, day.minus);
        xp = Math.max(floor, xp + delta);
    }
    return xp;
};
