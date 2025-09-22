import { Router } from "express";
import { requireAuth } from "../middlewares/requireAuth";
import { requireRole } from "../middlewares/requireRole";
import {
  createListing,
  getListings,
  getListingById,
  updateListing,
  deleteListing,
  getMyListings,
  getUserListings,
  adminGetAllListings,
} from "../controllers/listing.controller";

const router = Router();

// PUBLIC feeds
router.get("/", getListings);                 // global PUBLISHED feed (filters supported)
router.get("/user/:userId", getUserListings); // PUBLISHED listings for a specific user

// AUTH: current user's own listings (any status)
router.get("/me", requireAuth, getMyListings);

// ADMIN: all listings in DB (any status)
router.get("/admin", requireAuth, requireRole("ADMIN"), adminGetAllListings);

// Single listing must come after the above routes
router.get("/:id", getListingById);

// Write operations
router.post("/", requireAuth, createListing);
router.patch("/:id", requireAuth, updateListing);
router.delete("/:id", requireAuth, deleteListing);

export default router;
