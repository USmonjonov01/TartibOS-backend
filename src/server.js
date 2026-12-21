import app from "./app.js";
import env from "./config/env.js";
import { registerBotCommands } from "./bot/commands.js";
import { startReminderScheduler } from "./bot/reminders.js";
import { startWeeklyReviewScheduler } from "./bot/weeklyReview.js";
import { startChallengeScheduler } from "./bot/challenges.js";
import { startPomodoroScheduler } from "./bot/pomodoro.js";
import { startFreezeNotifyScheduler } from "./bot/freezeNotify.js";
import { startBotPolling, stopBotPolling } from "./lib/telegram.js";
import {
    startLeaderElection,
    releaseLeadership,
    onGainLeadership,
    onLoseLeadership,
    INSTANCE_ID,
} from "./lib/leader.js";
import { startStatusMonitor } from "./lib/serverStatus.js";

const server = app.listen(env.port, () => {
    console.log(`[server] TartibOS API ${env.port}-portda ishlamoqda (${env.nodeEnv})`);
});

registerBotCommands();
startReminderScheduler();
startWeeklyReviewScheduler();
startChallengeScheduler();
startPomodoroScheduler();
startFreezeNotifyScheduler();
startStatusMonitor();

// Bir nechta deployment bir bazaga ulanganda faqat LIDER nusxa bot polling va
// cron ishlarini yuritadi (qarang: src/lib/leader.js). Schedulerlar yuqorida
// har bir nusxada ro'yxatdan o'tgan, lekin har tickda isLeader() ni tekshiradi.
onGainLeadership(startBotPolling);
onLoseLeadership(stopBotPolling);
startLeaderElection().catch((err) => console.error("[leader] boshlashda xato:", err?.message || err));
console.log(`[server] nusxa: ${INSTANCE_ID}`);

// Graceful shutdown — server to'xtaganda (Ctrl+C, `node --watch` qayta
// ishga tushirishi, yoki Render'ning deploy vaqtidagi restart'i) botning
// getUpdates ulanishini toza yopamiz. Aks holda eski ulanish Telegram
// tomonida bir muddat "faol" hisoblanib qolishi mumkin va yangi process
// ishga tushganda qisqa muddatli 409 xatolariga sabab bo'ladi.
const shutdown = async (signal) => {
    console.log(`[server] ${signal} qabul qilindi, to'xtatilmoqda...`);
    try {
        await stopBotPolling();
    } catch (err) {
        console.error("[telegram] stopPolling xatosi:", err?.message || err);
    }
    // Ijarani darhol qaytaramiz — boshqa nusxa 30 soniya kutmasdan lider bo'ladi
    await releaseLeadership();
    server.close(() => {
        console.log("[server] to'xtatildi.");
        process.exit(0);
    });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));