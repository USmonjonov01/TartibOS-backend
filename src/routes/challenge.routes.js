import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getToday, accept, decline, complete } from "../controllers/challenge.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/today", getToday);
router.post("/:id/accept", accept);
router.post("/:id/decline", decline);
router.post("/:id/complete", complete);

export default router;
