import prisma from "./prisma.js";
import env from "../config/env.js";
import { INSTANCE_ID, isLeader } from "./leader.js";

// Lider nusxa boshqa deploymentlarning /health manzilini tekshirib, natijani
// bazaga (server_status) yozadi — shunda istalgan nusxadagi GET /api/status
// BARCHA serverlar holatini ko'rsata oladi. Tekshiruv so'rovi uxlab yotgan
// bepul serverni ham uyg'otadi (bu odatda kerak, lekin soat sarflaydi).

const TIMEOUT_MS = 70 * 1000; // bepul hostlar uyg'onishi ~1 daqiqa

const checkPeer = async ({ name, url }) => {
    const started = Date.now();
    const base = {
        name,
        url,
        checkedAt: new Date(),
    };
    try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        let body = null;
        try {
            body = await res.json();
        } catch {
            // JSON bo'lmasa (masalan Render "suspended" sahifasi) — ok=false
        }
        const ok = res.ok && body?.status === "ok";
        return {
            ...base,
            ok,
            httpStatus: res.status,
            latencyMs: Date.now() - started,
            isLeader: Boolean(body?.leader),
            error: ok ? null : `HTTP ${res.status}`,
        };
    } catch (err) {
        return {
            ...base,
            ok: false,
            httpStatus: null,
            latencyMs: Date.now() - started,
            isLeader: false,
            error: err?.name === "TimeoutError" ? "timeout" : err?.message || "xato",
        };
    }
};

const save = async (row) => {
    const data = {
        url: row.url,
        ok: row.ok,
        httpStatus: row.httpStatus,
        latencyMs: row.latencyMs,
        isLeader: row.isLeader,
        error: row.error,
        checkedAt: row.checkedAt,
        ...(row.ok ? { lastOkAt: row.checkedAt } : {}),
    };
    await prisma.serverStatus.upsert({
        where: { name: row.name },
        create: { name: row.name, ...data, lastOkAt: row.ok ? row.checkedAt : null },
        update: data,
    });
};

export const checkAllPeers = async () => {
    const peers = env.peerServers.filter((p) => p.name !== env.instanceName);
    const results = await Promise.all(peers.map(checkPeer));
    for (const row of results) {
        await save(row).catch((err) => console.error("[status] yozishda xato:", err?.message || err));
    }
    return results;
};

// O'z holatimizni ham yozib boramiz (lider bo'lsa) — ro'yxatda o'zimiz ham chiqsin.
const saveSelf = async () => {
    const now = new Date();
    await save({
        name: env.instanceName,
        url: "(shu server)",
        ok: true,
        httpStatus: 200,
        latencyMs: 0,
        isLeader: isLeader(),
        error: null,
        checkedAt: now,
    });
};

export const startStatusMonitor = () => {
    if (env.peerServers.length === 0) return;
    let running = false;
    const tick = async () => {
        // Faqat lider tekshiradi — boshqalari bir xil ishni takrorlamasin
        if (running || !isLeader()) return;
        running = true;
        try {
            await saveSelf();
            await checkAllPeers();
        } catch (err) {
            console.error("[status] tekshiruv xatosi:", err?.message || err);
        } finally {
            running = false;
        }
    };
    const timer = setInterval(tick, env.peerCheckMinutes * 60 * 1000);
    timer.unref?.();
    console.log(
        `[status] ${env.peerServers.map((p) => p.name).join(", ")} har ${env.peerCheckMinutes} daqiqada tekshiriladi (faqat lider)`
    );
};

export const readStatuses = async () => {
    const rows = await prisma.serverStatus.findMany({ orderBy: { name: "asc" } });
    const staleMs = (env.peerCheckMinutes * 2 + 1) * 60 * 1000;
    return rows.map((r) => ({
        name: r.name,
        ok: r.ok && Date.now() - r.checkedAt.getTime() < staleMs,
        httpStatus: r.httpStatus,
        latencyMs: r.latencyMs,
        isLeader: r.isLeader,
        error: r.error,
        checkedAt: r.checkedAt,
        lastOkAt: r.lastOkAt,
    }));
};

export { INSTANCE_ID };
