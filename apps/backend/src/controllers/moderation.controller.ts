import { Request, Response } from "express";
import { prisma } from "../prisma";
import { ListingStatus } from "@prisma/client";

// POST /admin/listings/:id/approve
export async function approveListing(req: Request, res: Response) {
  if (!req.user || req.user.role !== "ADMIN") return res.status(403).json({ error: "Forbidden" });
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const updated = await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.update({
        where: { id },
        data: { status: ListingStatus.PUBLISHED },
      });
      await tx.moderationAction.create({
        data: { listingId: id, adminId: req.user!.id, action: ListingStatus.PUBLISHED, reason: "Approved" },
      });
      return listing;
    });

    return res.json(updated);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to approve listing" });
  }
}

// POST /admin/listings/:id/reject
export async function rejectListing(req: Request, res: Response) {
  if (!req.user || req.user.role !== "ADMIN") return res.status(403).json({ error: "Forbidden" });
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const reason = (req.body?.reason as string) || "Rejected";

  try {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const updated = await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.update({
        where: { id },
        data: { status: ListingStatus.REJECTED },
      });
      await tx.moderationAction.create({
        data: { listingId: id, adminId: req.user!.id, action: ListingStatus.REJECTED, reason },
      });
      return listing;
    });

    return res.json(updated);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to reject listing" });
  }
}

// POST /admin/listings/:id/archive
export async function archiveListing(req: Request, res: Response) {
  if (!req.user || req.user.role !== "ADMIN") return res.status(403).json({ error: "Forbidden" });
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Not found" });

    const updated = await prisma.$transaction(async (tx) => {
      const listing = await tx.listing.update({
        where: { id },
        data: { status: ListingStatus.ARCHIVED },
      });
      await tx.moderationAction.create({
        data: { listingId: id, adminId: req.user!.id, action: ListingStatus.ARCHIVED, reason: "Archived" },
      });
      return listing;
    });

    return res.json(updated);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to archive listing" });
  }
}
