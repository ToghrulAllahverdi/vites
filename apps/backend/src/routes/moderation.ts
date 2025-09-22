import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";
import { approveListing, rejectListing, archiveListing } from "../controllers/moderation.controller";

const router = Router();

router.post("/:id/approve", requireAuth, requireRole("ADMIN"), approveListing);
router.post("/:id/reject", requireAuth, requireRole("ADMIN"), rejectListing);
router.post("/:id/archive", requireAuth, requireRole("ADMIN"), archiveListing);

export default router;
