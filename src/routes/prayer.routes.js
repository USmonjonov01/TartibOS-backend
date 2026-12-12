import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
    listRegions,
    readSettings,
    updateSettings,
    today,
    month,
    ramadan,
} from "../controllers/prayer.controller.js";
import { readWorship, markWorship } from "../controllers/worship.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/regions", listRegions);
router.get("/settings", readSettings);
router.put("/settings", updateSettings);
router.get("/today", today);
router.get("/month", month);
router.get("/ramadan", ramadan);
router.get("/worship", readWorship);
router.post("/worship", markWorship);

export default router;
