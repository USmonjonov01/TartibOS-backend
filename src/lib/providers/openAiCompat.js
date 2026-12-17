const MAX_RETRIES = 1;
const RETRY_DELAY_MS = 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function stripCodeFence(text) {
    const trimmed = text.trim();
    const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return fenced ? fenced[1] : trimmed;
}

// OpenAI-compatible (/chat/completions) har qanday provayder uchun umumiy qolip.
// Yangi bepul provayder qo'shish: shu funksiyani chaqirib, aiClient.js ro'yxatiga qo'shing.
//  - config() { apiKey, model, baseUrl, headers? } qaytaradi; kalit yoki model
//    yo'q bo'lsa provayder "sozlanmagan" hisoblanadi va jimgina o'tkazib yuboriladi
//  - ba'zi modellar response_format: json_object ni rad etadi (400) — shunda
//    shu so'rov uni olib tashlab, bir marta qayta yuboriladi
export function createOpenAiCompatProvider({ providerName, config }) {
    async function generateJson({ systemPrompt, userText }) {
        const { apiKey, model, baseUrl, headers = {} } = config();
        if (!apiKey || !model || !baseUrl) {
            const err = new Error(`${providerName} sozlanmagan (kalit yoki model yo'q)`);
            err.code = "AI_NOT_CONFIGURED";
            throw err;
        }

        const send = (withJsonMode) =>
            fetch(`${baseUrl}/chat/completions`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}`, ...headers },
                body: JSON.stringify({
                    model,
                    messages: [
                        { role: "system", content: systemPrompt },
                        { role: "user", content: userText },
                    ],
                    ...(withJsonMode ? { response_format: { type: "json_object" } } : {}),
                }),
            });

        let withJsonMode = true;
        let lastErr;
        for (let attempt = 0; attempt <= MAX_RETRIES + 1; attempt++) {
            const response = await send(withJsonMode);

            if (response.ok) {
                const data = await response.json();
                const rawText = data?.choices?.[0]?.message?.content || "";
                try {
                    return JSON.parse(stripCodeFence(rawText));
                } catch {
                    const err = new Error(`${providerName} javobini o'qib bo'lmadi`);
                    err.code = "AI_PARSE_FAILED";
                    throw err;
                }
            }

            const text = await response.text().catch(() => "");
            lastErr = new Error(`${providerName} xizmatidan xato: ${response.status} ${text.slice(0, 300)}`);
            lastErr.code = "AI_REQUEST_FAILED";

            if (response.status === 400 && withJsonMode) {
                withJsonMode = false;
                continue;
            }
            const isRetryable = response.status === 503 || response.status === 429;
            if (!isRetryable || attempt >= MAX_RETRIES + 1) throw lastErr;
            await sleep(RETRY_DELAY_MS * (attempt + 1));
        }
        throw lastErr;
    }

    return { generateJson, providerName };
}
