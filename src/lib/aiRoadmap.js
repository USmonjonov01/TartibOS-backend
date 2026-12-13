import { generateJson } from "./aiClient.js";
import { describePlanInput, normalizeStrategy, deadlineWarning } from "./strategy.js";

const STRATEGY_RULES = `"strategy" — bosqichlar ro'yxatidan ALOHIDA, maqsadga QANDAY yetishni tushuntiruvchi reja.
Umumiy gaplar ("tirishqoq bo'ling", "har kuni mashq qiling") YOZMA — faqat shu maqsad va shu
foydalanuvchining vaqtiga mos aniq qarorlar:
- "summary": hozirgi nuqta, yakuniy natija va tanlangan yo'l (2–3 gap).
- "approach": 3–5 ta asosiy tamoyil: nimaga ko'proq vaqt beriladi, nima ataylab keyinga qoldiriladi
  va NEGA, vaqt nazariya/amaliyot/takrorlash o'rtasida necha foizda bo'linadi.
- "phases": 3–5 ta faza: {"title","weeks" (masalan "1–6-hafta"),"focus","milestone" (faza oxirida
  o'lchab bo'ladigan natija)}.
- "weeklyPlan": namunaviy bir hafta. Faqat foydalanuvchining BO'SH VAQTI ichida, kunlik soatidan
  oshirmay, haftalik ish kunlari soniga teng: {"day" (o'zbekcha hafta kuni),"time" ("19:00–21:00"),"activity"}.
- "firstWeek": shu haftaning o'zida boshlash uchun 3–5 ta aniq ish.
- "resources": 3–6 ta haqiqiy, mashhur manba yoki vosita. Ishonching komil bo'lmasa havola yozma.
- "risks": 2–4 ta {"risk" (odam odatda qayerda to'xtab qoladi),"solution"}.
- "warning": muddat yoki vaqt real bo'lmasa, halol ogohlantirish. Aks holda bo'sh satr.`;

// Yo'l xaritasi uzunligi. Avval 5–8 bosqich edi — foydalanuvchiga "yo'l aniq"
// degan ishonch bermasdi. Endi 15–20: boshidan oxirigacha to'liq yo'l.
export const TARGET_MIN = 15;
export const MIN_STEPS = TARGET_MIN; // shundan kam kelsa, bir marta qayta so'raymiz
export const MAX_STEPS = 20;

const SYSTEM_PROMPT = `Sen TartibOS ilovasidagi shaxsiy rivojlanish yordamchisisan. Foydalanuvchi
o'ziga bir maqsad qo'yadi (masalan "Fullstack developer bo'lish", "Gitara chalishni
o'rganish", "Yugurish orqali sog'lom bo'lish"), va ixtiyoriy ravishda o'zining hozirgi
holati haqida qisqa izoh yozishi mumkin (masalan "hozir junior frontend developerman").
Sening vazifang — shu MAQSADNING O'ZIGA mos, hozirgi nuqtadan maqsadga yetguncha bo'lgan
TO'LIQ, batafsil va aniq yo'l xaritasini tuzish. Foydalanuvchi shu xaritaga qarab "mening
yo'lim aniq ekan, hech qanday muhim narsa tashlab ketilmagan" degan ishonchga kelishi kerak.

Qat'iy qoidalar:
- Bosqichlar FAQAT foydalanuvchi yozgan maqsadga oid bo'lsin. Agar maqsad "gitara
  chalish" bo'lsa, bosqichlar dasturlash yoki sport haqida BO'LMASIN.
- ${TARGET_MIN} tadan ${MAX_STEPS} tagacha bosqich yarat. Yo'lni qisqartirma: har bir bosqich
  kichik, aniq qadam bo'lsin (odatda 1–4 haftalik ish), katta sakrashlar bo'lmasin.
- Boshlanish nuqtasini foydalanuvchining IZOHIDAN (berilgan bo'lsa) va maqsad matnidan
  aniqla: agar hozirgi daraja ko'rsatilgan bo'lsa (masalan izohda "hozir junior frontend
  developerman" yoki maqsadda "Frontend'dan Fullstack'ga"), o'sha darajadan boshla —
  foydalanuvchi allaqachon biladigan asosiy narsalarni (masalan HTML/CSS'ni frontend
  developer allaqachon biladi) qaytadan o'rgatishga vaqt sarflama, to'g'ridan-to'g'ri
  KEYINGI daraja bosqichlaridan boshla. Hozirgi daraja ko'rsatilmagan bo'lsa, noldan
  (mutlaqo boshlang'ich) boshla.
- Tartib: eng oddiy/poydevor narsadan boshlab, eng murakkab va yakuniy natijaga qarab.
  Yo'l ichida bo'lishi kerak: poydevor → amaliyot → birinchi haqiqiy natija/loyiha →
  chuqurlashish → murakkab vazifalar → isbot (portfolio, imtihon, musobaqa, o'lchanadigan
  natija) → maqsadga erishish. Oxirgi bosqich — maqsadning o'zi yoki uning isboti.
- MUHIM — FUNDAMENTAL/AMALIYOT BOSQICHLARINI TASHLAB KETMA: ko'p hollarda AI faqat "qaysi
  texnologiya/vosita o'rganiladi" degan bosqichlarni ketma-ket yozib, ular orasidagi ASOSIY
  ko'nikmalarni (mantiqiy fikrlash, muammo yechish, amaliy kichik mashqlar, tajriba
  orttirish) tashlab ketadi — bu YARAMAYDI. Har bir yo'l xaritasida, mavzuga mos holda,
  quyidagilar ALOHIDA bosqichlar sifatida albatta bo'lishi kerak:
  * Dasturlash/texnik maqsadlar uchun: mantiqiy fikrlashni mustahkamlash va muammo yechish
    amaliyoti (masalan Codewars/LeetCode/HackerRank kabi platformalarda masalalar yechish),
    bir nechta KICHIK mustaqil loyihalar (katta portfolio loyihasidan OLDIN, har bir yangi
    texnologiyadan keyin — shu texnologiyani mustahkamlash uchun), va "endi bilganlaringizni
    birlashtiring" turidagi amaliy oraliq bosqichlar. Faqat "React va freymvorklar bilan
    loyiha qurish" deb bitta katta sakrash qilib qo'yish YETARLI EMAS — undan oldin va orasida
    mantiqiy fikrlash/muammo yechish va kichik mashqlar bosqichlari bo'lishi SHART.
  * Jismoniy/sport maqsadlar uchun: texnika o'rganish bilan bir qatorda, kuch/chidamlilik
    asta-sekin oshirish, dam olish/tiklanish va o'z-o'zini nazorat qilish (masalan progress
    kuzatish) bosqichlari ham bo'lsin.
  * Til/ijodiy maqsadlar uchun: nazariya bilan bir qatorda, muntazam amaliy mashq va kichik
    "sinov" vazifalari (masalan qisqa suhbat, kichik ijro, mini-loyiha) bosqichlari bo'lsin.
  Xulosa: yo'l xaritasi faqat "nima o'rganish kerak" ro'yxati emas, balki "qanday
  mustahkamlash va sinab ko'rish kerak" jarayonini ham o'z ichiga olishi kerak.
- Har bir bosqich TEKSHIRIB BO'LADIGAN natijaga ega bo'lsin: shunchaki "X ni o'rganish"
  emas, balki "X ni o'rganib, Y ni qilib ko'rsatish". Bosqichlar bir-birini takrorlamasin.
- "title" — o'zbek tilida (lotin yozuvi), aniq harakat + natija, 14 so'zdan oshmasin.
- "stageLabel" — foydalanuvchining shu bosqichdagi "unvoni", 2–4 so'z (masalan
  "Boshlang'ich gitarachi", "Junior Backend"). Unvonlar yo'l bo'ylab o'sib borsin;
  qo'shni bosqichlar bir xil unvonga ega bo'lishi mumkin, lekin oxirgisi eng yuqori bo'lsin.
- Javobni FAQAT quyidagi JSON formatida qaytar, boshqa hech qanday matn, izoh yoki
  markdown belgisisiz:
{"strategy":{...},"steps":[{"title":"...","stageLabel":"...","estimateDays":14,"successCriteria":"...","tasks":["...","..."]}]}
Qo'shimcha maydonlar:
- "estimateDays" — ko'rsatilgan kunlik vaqt bilan shu bosqichga ketadigan kunlar (butun son).
  Muddat berilgan bo'lsa, barcha bosqichlar yig'indisi muddatga sig'sin. Sig'masa, bosqichlarni
  sun'iy qisqartirma — real kunlarni yoz.
- "successCriteria" — "bajarildi" deyish uchun aniq, o'lchanadigan mezon (1 gap).
- "tasks" — bosqich ichidagi 2–4 ta kichik, aniq vazifa.

${STRATEGY_RULES}`;

// Xom AI javobini tozalaydi: bo'sh/takror bosqichlarni tashlaydi, uzunlikni
// cheklaydi va MAX_STEPS'dan ortig'ini kesadi.
export function normalizeSteps(parsed) {
    const raw = Array.isArray(parsed?.steps) ? parsed.steps : [];
    const seen = new Set();
    const steps = [];

    for (const s of raw) {
        const title = s?.title ? String(s.title).trim().slice(0, 200) : "";
        if (!title) continue;
        const key = title.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        steps.push({
            title,
            stageLabel: s.stageLabel ? String(s.stageLabel).trim().slice(0, 80) : null,
            estimateDays:
                Number(s.estimateDays) >= 1 ? Math.min(365, Math.round(Number(s.estimateDays))) : null,
            successCriteria: s.successCriteria ? String(s.successCriteria).trim().slice(0, 300) : null,
            tasks: (Array.isArray(s.tasks) ? s.tasks : [])
                .map((t) => String(t || "").trim().slice(0, 200))
                .filter(Boolean)
                .slice(0, 4),
        });
        if (steps.length === MAX_STEPS) break;
    }
    return steps;
}

// goalTitle — foydalanuvchi kiritgan maqsad matni.
// description — ixtiyoriy: foydalanuvchining hozirgi holati haqida qo'shimcha
// izoh (masalan "hozir junior frontend developerman"). Berilsa, AI boshlanish
// nuqtasini va bosqichlar chuqurligini shunga moslaydi.
// Muvaffaqiyatli bo'lsa, [{ title, stageLabel }] massivini qaytaradi.
// AI juda qisqa xarita (MIN_STEPS'dan kam) qaytarsa, bir marta qayta so'raydi.
// API kaliti yo'q yoki chaqiruv muvaffaqiyatsiz bo'lsa, xato tashlaydi — controller
// buni tutib, foydalanuvchiga tushunarli xabar qaytaradi.
export async function generateRoadmap(goalTitle, { description, ...plan } = {}) {
    const planLine = describePlanInput(plan);
    let best = [];
    let strategy = null;
    const trimmedDescription = String(description || "").trim().slice(0, 600);
    const contextLine = trimmedDescription
        ? `--- FOYDALANUVCHI YOZGAN IZOH (hozirgi holati) ---\n${trimmedDescription}\n--- IZOH TUGADI ---\nMUHIM: yuqoridagi izohni albatta o'qib, boshlanish nuqtasi va bosqichlar chuqurligini SHUNGA moslashtiring — bu shunchaki qo'shimcha ma'lumot emas, aynan shu yo'l xaritasi kimga mo'ljallanganini belgilaydi.`
        : "Foydalanuvchi hozirgi holati haqida izoh yozmagan — noldan boshlang'ich deb hisobla.";

    for (let attempt = 0; attempt < 2; attempt++) {
        const hint =
            attempt === 0
                ? ""
                : `\n\nDIQQAT: oldingi javobda bosqichlar yetarli emas edi. Aynan ${TARGET_MIN}–${MAX_STEPS} ta batafsil bosqich yarat.`;

        // VAQTINCHALIK DIAGNOSTIKA LOGI — AI'ga borayotgan matnning AYNAN
        // o'zi (contextLine bilan birga) shu yerda ko'rinadi. Muammo hal
        // bo'lgach, bu qatorni olib tashlashingiz mumkin.
        console.log(`[aiRoadmap] contextLine="${contextLine}"`);
        const parsed = await generateJson({
            systemPrompt: SYSTEM_PROMPT,
            userText: `Maqsad: ${goalTitle}\n${contextLine}\n${planLine}\nBosqichlar soni: ${TARGET_MIN}–${MAX_STEPS} ta (kamida ${TARGET_MIN} ta). Yo'lni qisqartirma, har bir qadamni alohida yoz — texnologiya/vosita bosqichlari bilan bir qatorda mantiqiy fikrlash, amaliyot va kichik loyiha/sinov bosqichlarini ham unutma.${hint}`,
            // "low" (standart) tez, lekin izohni "chuqur o'ylab" hisobga olish
            // o'rniga sarlavhaga mos "yodlab olingan" andoza javob berishga
            // moyil bo'lib qoladi — bu aynan shu funksiya uchun noto'g'ri
            // moslashuvga olib kelgan edi. Roadmap generatsiyasi context'ga
            // qarab chindan moslashishni talab qiladigan vazifa, shu sabab
            // "high" so'raladi.
            thinkingLevel: "high",
        });

        const steps = normalizeSteps(parsed);
        const parsedStrategy = normalizeStrategy(parsed?.strategy);
        if (steps.length > best.length) {
            best = steps;
            strategy = parsedStrategy || strategy;
        }
        if (best.length >= MIN_STEPS) break;
    }

    if (best.length < TARGET_MIN) {
        // Render loglarida ko'rinishi uchun: AI ikki urinishda ham qisqa xarita bergan
        console.warn(`[aiRoadmap] AI ${best.length} ta bosqich qaytardi (kutilgan ${TARGET_MIN}–${MAX_STEPS}): "${goalTitle}"`);
    }
    const warning = deadlineWarning(best, plan.deadline);
    if (strategy && warning) strategy.warning = warning;
    return { steps: best, strategy };
}

const STRATEGY_PROMPT = `Sen TartibOS ilovasida strategiya tuzuvchi maslahatchisan. Foydalanuvchining maqsadi
va mavjud bosqichlari berilgan. Bosqichlarni o'zgartirma — ularga mos strategiya tuz.
O'zbek tilida (lotin). Faqat JSON: {"strategy":{...}}

${STRATEGY_RULES}`;

// Avval yaratilgan maqsadlar uchun: bosqichlarga tegmasdan strategiya qo'shadi.
export async function generateStrategy(goal, plan) {
    const userText = [
        `Maqsad: ${goal.title}`,
        goal.description ? `Hozirgi holati: ${goal.description}` : null,
        describePlanInput(plan),
        "Bosqichlar:",
        goal.steps.map((s, i) => `${i + 1}. ${s.title}${s.completed ? " (bajarilgan)" : ""}`).join("\n") || "yo'q",
    ]
        .filter(Boolean)
        .join("\n");
    const parsed = await generateJson({ systemPrompt: STRATEGY_PROMPT, userText, thinkingLevel: "high" });
    const strategy = normalizeStrategy(parsed?.strategy);
    if (!strategy) {
        const err = new Error("AI yaroqli strategiya qaytarmadi");
        err.code = "AI_PARSE_FAILED";
        throw err;
    }
    return strategy;
}