import { generateJson } from "./aiClient.js";

const SYSTEM_PROMPT = `Sen TartibOS ilovasida kunlik chellenj tuzuvchi yordamchisan.
Foydalanuvchining odatlari va maqsadlariga qarab BUGUN bajarsa bo'ladigan BITTA chellenj ber.
Qoidalar:
- So'ralgan qiyinlikka mos bo'lsin: "easy" (10–15 daqiqa), "medium" (30–45 daqiqa), "hard" (60 daqiqagacha).
- Har biri aniq odat yoki maqsad bosqichiga bog'lansin va tekshirib bo'ladigan natijasi bo'lsin.
- Mavjud odatning aynan o'zini takrorlama — undan bir qadam ortiq bo'lsin.
- Sog'liqqa xavfli narsa (ochlik, uyqusiz qolish, haddan tashqari mashq) taklif qilma.
- O'zbek tilida (lotin). "title" 10 so'zgacha, "description" 1 gap.
- Faqat JSON: {"title":"...","description":"..."}`;

// AI ishlamasa ham foydalanuvchi chellenjsiz qolmaydi
const FALLBACK = [
    { difficulty: "easy", title: "10 daqiqa telefonsiz reja tuzing", description: "Bugungi 3 ta muhim ishni qog'ozga yozing." },
    { difficulty: "medium", title: "30 daqiqa chalg'imasdan bitta ish qiling", description: "Eng muhim maqsadingizga oid ishni tanlang." },
    { difficulty: "hard", title: "Eng ko'p orqaga surgan ishingizni tugating", description: "60 daqiqa ajrating va natijasini belgilang." },
];

// Qiyinlikni (demak XP'ni) AI emas, server belgilaydi.
export const normalizeChallenge = (parsed, difficulty) => {
    const source = String(parsed?.title || "").trim() ? parsed : FALLBACK.find((f) => f.difficulty === difficulty);
    return {
        difficulty,
        title: String(source.title).trim().slice(0, 150),
        description: String(source.description || "").trim().slice(0, 300) || null,
    };
};

export async function generateChallenge({ routines, goals, recentTitles, difficulty }) {
    const userText = [
        `Qiyinlik: ${difficulty}`,
        `Odatlar: ${routines.map((r) => r.title).join(", ") || "yo'q"}`,
        "Maqsadlar va navbatdagi bosqich:",
        goals
            .map((g) => `- ${g.title}: ${g.steps.find((s) => !s.completed)?.title || "bosqich yo'q"}`)
            .join("\n") || "- yo'q",
        `Oxirgi kunlarda berilgan (takrorlama): ${recentTitles.join("; ") || "yo'q"}`,
    ].join("\n");

    try {
        const parsed = await generateJson({ systemPrompt: SYSTEM_PROMPT, userText, thinkingLevel: "low" });
        return normalizeChallenge(parsed, difficulty);
    } catch (err) {
        console.warn("[aiChallenges] AI ishlamadi, zaxira ro'yxat:", err.message);
        return normalizeChallenge(null, difficulty);
    }
}
