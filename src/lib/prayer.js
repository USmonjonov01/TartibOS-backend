import { Coordinates, CalculationMethod, PrayerTimes, Madhab } from "adhan";
import env from "../config/env.js";

export const PRAYER_TIMEZONE = "Asia/Tashkent";

export const REGIONS = {
    toshkent: { name: "Toshkent", lat: 41.2995, lng: 69.2401 },
    andijon: { name: "Andijon", lat: 40.7821, lng: 72.3442 },
    buxoro: { name: "Buxoro", lat: 39.7747, lng: 64.4286 },
    fargona: { name: "Farg'ona", lat: 40.3864, lng: 71.7864 },
    jizzax: { name: "Jizzax", lat: 40.1158, lng: 67.8422 },
    namangan: { name: "Namangan", lat: 40.9983, lng: 71.6726 },
    navoiy: { name: "Navoiy", lat: 40.0844, lng: 65.3792 },
    qarshi: { name: "Qarshi", lat: 38.8606, lng: 65.7891 },
    nukus: { name: "Nukus", lat: 42.4531, lng: 59.6103 },
    samarqand: { name: "Samarqand", lat: 39.627, lng: 66.975 },
    guliston: { name: "Guliston", lat: 40.4897, lng: 68.7842 },
    termiz: { name: "Termiz", lat: 37.2242, lng: 67.2783 },
    urganch: { name: "Urganch", lat: 41.55, lng: 60.6333 },
};

const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: PRAYER_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

// Burchaklar va daqiqalik tuzatishlar env orqali sozlanadi — rasmiy taqvim bilan
// solishtirib moslang.
const params = () => {
    const p = CalculationMethod.Other();
    p.fajrAngle = env.prayer.fajrAngle;
    p.ishaAngle = env.prayer.ishaAngle;
    p.madhab = Madhab.Hanafi;
    const [fajr = 0, sunrise = 0, dhuhr = 0, asr = 0, maghrib = 0, isha = 0] = env.prayer.tune;
    Object.assign(p.adjustments, { fajr, sunrise, dhuhr, asr, maghrib, isha });
    return p;
};

export const timesFor = (regionKey, dateStr) => {
    const region = REGIONS[regionKey];
    const [y, m, d] = dateStr.split("-").map(Number);
    const t = new PrayerTimes(new Coordinates(region.lat, region.lng), new Date(y, m - 1, d), params());
    return {
        date: dateStr,
        fajr: fmt.format(t.fajr),
        sunrise: fmt.format(t.sunrise),
        dhuhr: fmt.format(t.dhuhr),
        asr: fmt.format(t.asr),
        maghrib: fmt.format(t.maghrib),
        isha: fmt.format(t.isha),
    };
};

const hijri = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
    timeZone: "UTC",
    month: "numeric",
    day: "numeric",
    year: "numeric",
});

const hijriParts = (date) =>
    Object.fromEntries(hijri.formatToParts(date).map((p) => [p.type, parseInt(p.value, 10)]));

const DAY_MS = 86400000;

// Joriy yoki keyingi Ramazon. Rasmiy sana e'lon qilingach RAMADAN_STARTS'ga yoziladi,
// bo'lmasa Umm al-Qura taqvimi bo'yicha taxmin qilinadi.
export const findRamadan = (today) => {
    const todayMs = Date.parse(`${today}T00:00:00Z`);
    for (let ms = todayMs - 31 * DAY_MS; ms < todayMs + 400 * DAY_MS; ms += DAY_MS) {
        const h = hijriParts(new Date(ms));
        if (h.month !== 9 || h.day !== 1) continue;

        const official = env.prayer.ramadanStarts.find((d) => Math.abs(Date.parse(`${d}T00:00:00Z`) - ms) <= 3 * DAY_MS);
        const start = official ? Date.parse(`${official}T00:00:00Z`) : ms;
        let length = 29;
        while (hijriParts(new Date(ms + length * DAY_MS)).month === 9) length += 1;
        if (start + length * DAY_MS <= todayMs) continue; // o'tib ketgan

        return {
            official: Boolean(official),
            days: Array.from({ length }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10)),
        };
    }
    return null;
};
