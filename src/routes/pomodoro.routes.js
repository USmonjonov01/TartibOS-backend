import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getCurrent, start, finish, cancel } from "../controllers/pomodoro.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/", getCurrent);
router.post("/", start);
router.post("/:id/finish", finish);
router.post("/:id/cancel", cancel);

export default router;
