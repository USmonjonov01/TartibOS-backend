import { getDisciplineSummary, XP } from "../lib/discipline.js";

export const getSummary = async (req, res, next) => {
    try {
        res.json({ discipline: await getDisciplineSummary(req.user.id), rules: XP });
    } catch (err) {
        next(err);
    }
};
