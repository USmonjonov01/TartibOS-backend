// Strategiya bilan ishlovchi sof funksiyalar (bazaga va AI'ga bog'liq emas).
export const TIME_SLOTS = {
    morning: "ertalab (05:00–09:00)",
    noon: "kunning birinchi yarmi (09:00–13:00)",
    afternoon: "tushdan keyin (13:00–17:00)",
    evening: "kechqurun (17:00–21:00)",
    night: "tunda (21:00–23:00)",
};

export const describePlanInput = ({ dailyHours, daysPerWeek, freeTimes, deadline } = {}) =>
    [
        `Bugungi sana: ${new Date().toISOString().slice(0, 10)}`,
        `Kunlik ajratiladigan vaqt: ${dailyHours ?? 2} soat`,
        `Haftada ishlaydigan kunlar: ${daysPerWeek ?? 6}`,
        `Bo'sh vaqti: ${freeTimes?.length ? freeTimes.map((k) => TIME_SLOTS[k]).filter(Boolean).join(", ") : "ko'rsatilmagan"}`,
        deadline ? `Muddat: ${deadline}` : "Muddat belgilanmagan",
    ].join("\n");

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const list = (v, max, map) => (Array.isArray(v) ? v : []).map(map).filter(Boolean).slice(0, max);

// AI javobini cheklangan, bir xil shaklga keltiradi. Yaroqsiz bo'lsa null.
export const normalizeStrategy = (raw) => {
    const strategy = {
        summary: text(raw?.summary, 600),
        approach: list(raw?.approach, 5, (a) => text(a, 300)),
        phases: list(raw?.phases, 6, (p) =>
            text(p?.title, 100)
                ? {
                      title: text(p.title, 100),
                      weeks: text(p.weeks, 40),
                      focus: text(p.focus, 300),
                      milestone: text(p.milestone, 300),
                  }
                : null
        ),
        weeklyPlan: list(raw?.weeklyPlan, 7, (d) =>
            text(d?.activity, 300)
                ? { day: text(d.day, 40), time: text(d.time, 40), activity: text(d.activity, 300) }
                : null
        ),
        firstWeek: list(raw?.firstWeek, 7, (a) => text(a, 300)),
        resources: list(raw?.resources, 6, (a) => text(a, 200)),
        risks: list(raw?.risks, 5, (r) =>
            text(r?.risk, 200) ? { risk: text(r.risk, 200), solution: text(r.solution, 300) } : null
        ),
        warning: text(raw?.warning, 400),
    };
    return strategy.summary && strategy.phases.length ? strategy : null;
};

// Bosqichlar muddatga sig'masa, AI'ga ishonmasdan server o'zi ogohlantiradi.
export const deadlineWarning = (steps, deadline, today = new Date().toISOString().slice(0, 10)) => {
    if (!deadline) return "";
    const available = Math.round((Date.parse(deadline) - Date.parse(today)) / 86400000);
    const needed = steps.reduce((sum, s) => sum + (s.estimateDays || 0), 0);
    if (!needed || needed <= available) return "";
    return `Bosqichlar taxminan ${needed} kun oladi, muddatgacha esa ${Math.max(0, available)} kun bor. Muddatni uzaytiring yoki kunlik vaqtni oshiring.`;
};
