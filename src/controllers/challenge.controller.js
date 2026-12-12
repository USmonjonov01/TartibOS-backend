import prisma from "../lib/prisma.js";
import { generateChallenges } from "../lib/aiChallenges.js";
import { award, todayFor, XP, safely } from "../lib/discipline.js";

const withXp = (c) => ({ ...c, xp: XP.challenge[c.difficulty] });

const findToday = (userId, date) =>
    prisma.challenge.findMany({ where: { userId, date }, orderBy: { slot: "asc" } });

// Kunning birinchi so'rovida 3 ta chellenj yaratiladi, keyin o'shalar qaytadi.
export const getToday = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const date = await todayFor(userId);
        let challenges = await findToday(userId, date);

        if (challenges.length === 0) {
            const [routines, goals, recent] = await Promise.all([
                prisma.routine.findMany({ where: { userId, retired: false, active: true }, select: { title: true } }),
                prisma.goal.findMany({
                    where: { userId, status: "active" },
                    include: { steps: { orderBy: { order: "asc" } } },
                    take: 3,
                }),
                prisma.challenge.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 9 }),
            ]);
            const generated = await generateChallenges({ routines, goals, recentTitles: recent.map((c) => c.title) });
            // skipDuplicates: ikki parallel so'rov ikki marta yaratib qo'ymaydi
            await prisma.challenge.createMany({
                data: generated.map((c, slot) => ({ ...c, slot, date, userId })),
                skipDuplicates: true,
            });
            challenges = await findToday(userId, date);
        }

        res.json({ date, challenges: challenges.map(withXp) });
    } catch (err) {
        next(err);
    }
};

// accept: offered|declined → accepted, decline: offered|accepted → declined,
// complete: accepted → completed. Faqat bugungi chellenj o'zgaradi.
const transition = (from, to) => async (req, res, next) => {
    try {
        const userId = req.user.id;
        const date = await todayFor(userId);
        const { count } = await prisma.challenge.updateMany({
            where: { id: req.params.id, userId, date, status: { in: from } },
            data: { status: to, completedAt: to === "completed" ? new Date() : null },
        });
        if (count === 0) {
            return res.status(409).json({ message: "Bu chellenjni hozir o'zgartirib bo'lmaydi" });
        }
        const challenge = await prisma.challenge.findUnique({ where: { id: req.params.id } });
        if (to === "completed") {
            await safely(
                award({
                    userId,
                    source: "challenge",
                    sourceKey: `challenge:${challenge.id}`,
                    date,
                    amount: XP.challenge[challenge.difficulty],
                })
            );
        }
        res.json({ challenge: withXp(challenge) });
    } catch (err) {
        next(err);
    }
};

export const accept = transition(["offered", "declined"], "accepted");
export const decline = transition(["offered", "accepted"], "declined");
export const complete = transition(["accepted"], "completed");
