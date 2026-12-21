import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { listFreezes, createFreeze, updateFreeze, endFreeze } from "../controllers/freeze.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/", listFreezes);
router.post("/", createFreeze);
router.patch("/:id", updateFreeze);
router.post("/:id/end", endFreeze);

export default router;
