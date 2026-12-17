import env from "../../config/env.js";
import { createOpenAiCompatProvider } from "./openAiCompat.js";

// Bepul (kredit kartasiz) zaxira provayderlar. Hammasi ixtiyoriy: kalit
// kiritilmasa o'tkazib yuboriladi. Limitlar va modellar tez-tez o'zgaradi,
// shuning uchun model nomi env orqali beriladi.

// 20 so'rov/daqiqa, 50 so'rov/kun (hisobga kamida $10 solinsa 1000/kun)
export const openrouter = createOpenAiCompatProvider({
    providerName: "openrouter",
    config: () => ({
        apiKey: env.openrouterApiKey,
        model: env.openrouterModel,
        baseUrl: "https://openrouter.ai/api/v1",
        headers: { "X-Title": "TartibOS" },
    }),
});

// Kuniga 10 000 "neuron" bepul (kartasiz)
export const workersai = createOpenAiCompatProvider({
    providerName: "workersai",
    config: () => ({
        apiKey: env.workersAiToken,
        model: env.workersAiModel,
        baseUrl: env.workersAiAccountId
            ? `https://api.cloudflare.com/client/v4/accounts/${env.workersAiAccountId}/ai/v1`
            : null,
    }),
});

// Bepul sinov endpointlari, ro'yxatdan o'tishda telefon raqami tasdiqlanadi
export const nvidia = createOpenAiCompatProvider({
    providerName: "nvidia",
    config: () => ({
        apiKey: env.nvidiaApiKey,
        model: env.nvidiaModel,
        baseUrl: "https://integrate.api.nvidia.com/v1",
    }),
});

// Sinov kaliti: oyiga 1000 so'rov, daqiqasiga 20
export const cohere = createOpenAiCompatProvider({
    providerName: "cohere",
    config: () => ({
        apiKey: env.cohereApiKey,
        model: env.cohereModel,
        baseUrl: "https://api.cohere.ai/compatibility/v1",
    }),
});
