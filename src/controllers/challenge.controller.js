import { ensureTodayChallenge, getAvailableAt, changeStatus, withXp, findToday } from "../lib/challenges.js";
import { todayFor } from "../lib/discipline.js";

// Bugungi chellenj bo'lmasa shu so'rovda yaratiladi. availableAt — foydalanuvchining
// faol vaqti; qachon ko'rsatishni frontend shu maydonga qarab hal qiladi.
export const getToday = async (req, res, next) => {
    try {
        const availableAt = await getAvailableAt(req.user.id);
        // ?existing=1 — Bosh sahifa uchun: bor chellenjni beradi, yangisini (AI bilan) tuzmaydi
        if (req.query.existing === "1") {
            const date = await todayFor(req.user.id);
            return res.json({ date, availableAt, challenges: (await findToday(req.user.id, date)).map(withXp) });
        }
        const { date, challenges } = await ensureTodayChallenge(req.user.id);
        res.json({ date, availableAt, challenges: challenges.map(withXp) });
    } catch (err) {
        next(err);
    }
};

const transition = (action) => async (req, res, next) => {
    try {
        const challenge = await changeStatus(req.user.id, req.params.id, action);
        if (!challenge) {
            return res.status(409).json({ message: "Bu chellenjni hozir o'zgartirib bo'lmaydi" });
        }
        res.json({ challenge });
    } catch (err) {
        next(err);
    }
};

export const accept = transition("accept");
export const decline = transition("decline");
export const complete = transition("complete");
