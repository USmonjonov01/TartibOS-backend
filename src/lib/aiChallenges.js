import { generateJson } from "./aiClient.js";

export const DIFFICULTIES = ["easy", "medium", "hard"];

const SYSTEM_PROMPT = `Sen TartibOS ilovasida kunlik chellenj tuzuvchi yordamchisan.
Foydalanuvchining odatlari va maqsadlariga qarab BUGUN bajarsa bo'ladigan 3 ta chellenj ber.
Qoidalar:
- Bittadan: "easy" (10–15 daqiqa), "medium" (30–45 daqiqa), "hard" (60 daqiqagacha).
- Har biri aniq odat yoki maqsad bosqichiga bog'lansin va tekshirib bo'ladigan natijasi bo'lsin.
- Mavjud odatning aynan o'zini takrorlama — undan bir qadam ortiq bo'lsin.
- Sog'liqqa xavfli narsa (ochlik, uyqusiz qolish, haddan tashqari mashq) taklif qilma.
- O'zbek tilida (lotin). "title" 10 so'zgacha, "description" 1 gap.
- Faqat JSON: {"challenges":[{"title":"...","description":"...","difficulty":"easy"}]}`;

// AI ishlamasa ham foydalanuvchi chellenjsiz qolmaydi
const FALLBACK = [
    { difficulty: "easy", title: "10 daqiqa telefonsiz reja tuzing", description: "Bugungi 3 ta muhim ishni qog'ozga yozing." },
    { difficulty: "medium", title: "30 daqiqa chalg'imasdan bitta ish qiling", description: "Eng muhim maqsadingizga oid ishni tanlang." },
    { difficulty: "hard", title: "Eng ko'p orqaga surgan ishingizni tugating", description: "60 daqiqa ajrating va natijasini belgilang." },
];

export const normalizeChallenges = (parsed) => {
    const raw = Array.isArray(parsed?.challenges) ? parsed.challenges : [];
    return DIFFICULTIES.map((difficulty) => {
        const found = raw.find((c) => c?.difficulty === difficulty && String(c.title || "").trim());
        const source = found || FALLBACK.find((f) => f.difficulty === difficulty);
        return {
            difficulty,
            title: String(source.title).trim().slice(0, 150),
            description: String(source.description || "").trim().slice(0, 300) || null,
        };
    });
};

export async function generateChallenges({ routines, goals, recentTitles }) {
    const userText = [
        `Odatlar: ${routines.map((r) => r.title).join(", ") || "yo'q"}`,
        "Maqsadlar va navbatdagi bosqich:",
        goals
            .map((g) => `- ${g.title}: ${g.steps.find((s) => !s.completed)?.title || "bosqich yo'q"}`)
            .join("\n") || "- yo'q",
        `Oxirgi kunlarda berilgan (takrorlama): ${recentTitles.join("; ") || "yo'q"}`,
    ].join("\n");

    try {
        return normalizeChallenges(await generateJson({ systemPrompt: SYSTEM_PROMPT, userText, thinkingLevel: "low" }));
    } catch (err) {
        console.warn("[aiChallenges] AI ishlamadi, zaxira ro'yxat:", err.message);
        return normalizeChallenges(null);
    }
}
