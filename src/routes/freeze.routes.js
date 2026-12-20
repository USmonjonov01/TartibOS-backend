import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { listFreezes, createFreeze, updateFreeze, returnFreeze } from "../controllers/freeze.controller.js";

const router = Router();

router.use(requireAuth);
router.get("/", listFreezes);
router.post("/", createFreeze);
router.put("/:id", updateFreeze);
router.post("/:id/return", returnFreeze);

export default router;
