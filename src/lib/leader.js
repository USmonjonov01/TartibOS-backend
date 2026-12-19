import { randomUUID } from "node:crypto";
import prisma from "./prisma.js";

// Bir nechta deployment (Render, Fly.io, SnapDeploy, ...) BIR bazaga ulansa, quyidagilar
// faqat bitta nusxada ishlashi kerak: Telegram bot polling (aks holda 409
// Conflict) va cron/scheduler ishlari (aks holda foydalanuvchiga xabar ikki
// marta boradi). Buning uchun bazada "ijara" (lease) jadvali ishlatiladi:
// kim ijarani ushlab tursa — o'sha lider. Lider har 10 soniyada ijarani
// yangilaydi; u o'chsa yoki uxlab qolsa, ijara 30 soniyada tugaydi va
// boshqa nusxa avtomatik lider bo'ladi.
//
// Nega pg_advisory_lock emas: Supabase pooler (PgBouncer, transaction mode)
// sessiya darajasidagi lock'larni ishonchli saqlamaydi. Oddiy jadval esa
// har qanday pooler bilan ishlaydi.

const LEASE_NAME = "primary";
// Standart: ijara 30 soniya, yangilash har 10 soniyada. Env faqat testlar uchun.
const TTL_SECONDS = Number(process.env.LEADER_TTL_SECONDS) || 30;
const HEARTBEAT_MS = Number(process.env.LEADER_HEARTBEAT_MS) || 10 * 1000;

export const INSTANCE_ID = `${process.env.INSTANCE_NAME || "node"}-${randomUUID().slice(0, 8)}`;

let leader = false;
let timer = null;
const gainHandlers = [];
const loseHandlers = [];

export const isLeader = () => leader;
export const onGainLeadership = (fn) => gainHandlers.push(fn);
export const onLoseLeadership = (fn) => loseHandlers.push(fn);

const run = async (handlers, label) => {
    for (const fn of handlers) {
        try {
            await fn();
        } catch (err) {
            console.error(`[leader] ${label} handler xatosi:`, err?.message || err);
        }
    }
};

// Ijarani olish yoki yangilash. Faqat (a) ijara bizniki bo'lsa yoki (b) muddati
// tugagan bo'lsa yozadi. Vaqt bazaning o'z soatidan olinadi — nusxalar
// soatlari farq qilsa ham to'g'ri ishlaydi.
const acquire = async () => {
    const rows = await prisma.$executeRaw`
        INSERT INTO leader_leases ("name", "holder", "expiresAt")
        VALUES (${LEASE_NAME}, ${INSTANCE_ID}, timezone('utc', now()) + make_interval(secs => ${TTL_SECONDS}))
        ON CONFLICT ("name") DO UPDATE
            SET "holder" = EXCLUDED."holder", "expiresAt" = EXCLUDED."expiresAt"
            WHERE leader_leases."holder" = EXCLUDED."holder"
               OR leader_leases."expiresAt" < timezone('utc', now())
    `;
    return rows === 1;
};

let lastRenewedAt = 0;

const stepDown = async () => {
    leader = false;
    console.log(`[leader] ${INSTANCE_ID} liderlikni yo'qotdi`);
    await run(loseHandlers, "lose");
};

const beat = async () => {
    let got;
    try {
        got = await acquire();
    } catch (err) {
        console.error("[leader] ijarani yangilashda xato:", err?.message || err);
        // Baza vaqtincha javob bermasa ijara hali amal qilishi mumkin, shuning
        // uchun darhol o'zgartirmaymiz. Lekin ijara muddati tugash arafasida
        // (TTL ning 80%) yangilay olmasak, o'zimiz liderlikdan chiqamiz —
        // boshqa nusxa olgan bo'lishi mumkin va ikkalamiz bot yuritmaymiz.
        if (leader && Date.now() - lastRenewedAt > TTL_SECONDS * 800) await stepDown();
        return;
    }
    if (got) lastRenewedAt = Date.now();
    if (got && !leader) {
        leader = true;
        console.log(`[leader] ${INSTANCE_ID} LIDER bo'ldi`);
        await run(gainHandlers, "gain");
    } else if (!got && leader) {
        await stepDown();
    }
};

export const startLeaderElection = async () => {
    if (timer) return;
    await beat();
    timer = setInterval(() => {
        beat().catch((err) => console.error("[leader] beat xatosi:", err));
    }, HEARTBEAT_MS);
    // Jarayon faqat shu timer sababli tirik qolmasin
    timer.unref?.();
};

// Toza to'xtashda (deploy, SIGTERM) ijarani darhol qaytaramiz — boshqa nusxa
// 30 soniya kutmasdan lider bo'ladi.
export const releaseLeadership = async () => {
    if (timer) clearInterval(timer);
    timer = null;
    const was = leader;
    leader = false;
    if (!was) return;
    try {
        await prisma.$executeRaw`
            DELETE FROM leader_leases WHERE "name" = ${LEASE_NAME} AND "holder" = ${INSTANCE_ID}
        `;
        console.log(`[leader] ${INSTANCE_ID} ijarani qaytardi`);
    } catch (err) {
        console.error("[leader] ijarani qaytarishda xato:", err?.message || err);
    }
};
