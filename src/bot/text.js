import { bot } from "../lib/telegram.js";

export const escapeHtml = (text) => String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Telegram bitta xabarda 4096 belgigacha qabul qiladi — qator chegarasidan bo'lamiz.
// Matn oldindan escape qilinmaydi: har bir bo'lak alohida escape qilinadi.
export const sendLong = async (chatId, title, body) => {
    let rest = String(body || "");
    let head = `${title}\n\n`;
    do {
        let cut = rest.length > 3000 ? rest.lastIndexOf("\n", 3000) : rest.length;
        if (cut <= 0) cut = 3000;
        await bot.sendMessage(chatId, head + escapeHtml(rest.slice(0, cut)), { parse_mode: "HTML" });
        rest = rest.slice(cut).trimStart();
        head = "";
    } while (rest);
};
