import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { saveListing, unsaveListing, getMySaved } from "../controllers/saved.controller";

const router = Router();

router.get("/", requireAuth, getMySaved);            // my saved
router.post("/:listingId", requireAuth, saveListing);   // save
router.delete("/:listingId", requireAuth, unsaveListing); // unsave

export default router;
