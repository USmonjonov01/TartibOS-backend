import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { getSummary } from "../controllers/discipline.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/", getSummary);

export default router;
