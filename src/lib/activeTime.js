// Faol vaqt va qiyinlik tanlash (bazaga bog'liq emas).
const EARLIEST = "07:00";
const LATEST = "21:00";
const DEFAULT_TIME = "18:00";
const MIN_ACTIVITY = 5;

const clamp = (time) => (time < EARLIEST ? EARLIEST : time > LATEST ? LATEST : time);

// 1) oxirgi amallarda eng ko'p uchragan soat, 2) ma'lumot kam bo'lsa bugungi
// odatlar boshlanishining medianasi, 3) 18:00.
export const pickAvailableAt = ({ activityTimes = [], habitStarts = [] }) => {
    if (activityTimes.length >= MIN_ACTIVITY) {
        const counts = new Map();
        for (const t of activityTimes) {
            const hour = t.slice(0, 2);
            counts.set(hour, (counts.get(hour) || 0) + 1);
        }
        const [hour] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
        return clamp(`${hour}:00`);
    }
    const starts = habitStarts.filter((s) => /^\d{2}:\d{2}$/.test(s || "")).sort();
    return clamp(starts[Math.floor(starts.length / 2)] || DEFAULT_TIME);
};

const LEVELS = ["easy", "medium", "hard"];

// recent — yangidan eskiga. Oxirgi 3 tasi bajarilgan bo'lsa bir pog'ona qiyinroq,
// oxirgi 2 tasi qabul qilinmagan bo'lsa osonroq.
export const pickDifficulty = (recent = []) => {
    if (!recent.length) return "medium";
    const index = Math.max(0, LEVELS.indexOf(recent[0].difficulty));
    const all = (n, statuses) => recent.length >= n && recent.slice(0, n).every((c) => statuses.includes(c.status));
    if (all(3, ["completed"])) return LEVELS[Math.min(2, index + 1)];
    if (all(2, ["declined", "offered"])) return LEVELS[Math.max(0, index - 1)];
    return LEVELS[index];
};
