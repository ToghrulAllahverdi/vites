import { Request, Response } from "express";
import { prisma } from "../prisma";

// POST /saved/:listingId  (save)
export async function saveListing(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const listingId = Number(req.params.listingId);
  if (Number.isNaN(listingId)) return res.status(400).json({ error: "Invalid listingId" });

  try {
    // Ensure listing exists & is published (optional rule)
    const listing = await prisma.listing.findUnique({ where: { id: listingId } });
    if (!listing) return res.status(404).json({ error: "Listing not found" });

    await prisma.savedListing.create({
      data: { userId: req.user.id, listingId },
    });

    return res.json({ ok: true });
  } catch (e: any) {
    // Unique constraint -> already saved
    if (e?.code === "P2002") {
      return res.json({ ok: true, alreadySaved: true });
    }
    console.error(e);
    return res.status(500).json({ error: "Failed to save listing" });
  }
}

// DELETE /saved/:listingId  (unsave)
export async function unsaveListing(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const listingId = Number(req.params.listingId);
  if (Number.isNaN(listingId)) return res.status(400).json({ error: "Invalid listingId" });

  try {
    await prisma.savedListing.delete({
      where: { userId_listingId: { userId: req.user.id, listingId } },
    });
    return res.json({ ok: true });
  } catch (e) {
    // If not found, treat as idempotent
    return res.json({ ok: true });
  }
}

// GET /saved  (my saved listings)
export async function getMySaved(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });

  const page = Math.max(parseInt((req.query.page as string) || "1"), 1);
  const pageSize = Math.min(Math.max(parseInt((req.query.pageSize as string) || "20"), 1), 100);
  const skip = (page - 1) * pageSize;

  try {
    const [items, total] = await Promise.all([
      prisma.savedListing.findMany({
        where: { userId: req.user.id },
        include: {
          listing: {
            include: {
              images: { orderBy: { position: "asc" }, take: 1 },
              specs: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.savedListing.count({ where: { userId: req.user.id } }),
    ]);

    // unwrap to array of listings for convenience
    const listings = items.map((s) => s.listing);

    return res.json({
      page,
      pageSize,
      total,
      pages: Math.ceil(total / pageSize),
      items: listings,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch saved listings" });
  }
}
