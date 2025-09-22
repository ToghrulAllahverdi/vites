import { Request, Response } from "express";
import { prisma } from "../prisma";
import { z } from "zod";
import { Currency, ListingStatus, ListingType } from "@prisma/client";
import { MODERATION } from "../config";

// ---------- Validation Schemas ----------
const specSchema = z.object({
  make: z.string().min(1),
  model: z.string().min(1),
  trim: z.string().optional(),
  year: z.number().int().min(1900).max(new Date().getFullYear() + 1),
  mileage: z.number().int().min(0).optional(),
  mileageUnitKm: z.boolean().optional().default(true),
  engineCc: z.number().int().min(0).optional(),
  horsePower: z.number().int().min(0).optional(),
  fuel: z.enum(["PETROL", "DIESEL", "ELECTRIC", "HYBRID", "LPG", "CNG", "OTHER"]),
  transmission: z.enum(["MANUAL", "AUTOMATIC", "SEMI_AUTO"]),
  body: z.enum([
    "SEDAN",
    "HATCHBACK",
    "SUV",
    "COUPE",
    "CONVERTIBLE",
    "WAGON",
    "MINIVAN",
    "PICKUP",
    "VAN",
    "OTHER",
  ]),
  drivetrain: z.enum(["FWD", "RWD", "AWD", "FOUR_WD"]).optional(),
  condition: z.enum(["NEW", "USED"]).optional().default("USED"),
  color: z.string().optional(),
  doors: z.number().int().min(1).max(6).optional(),
  seats: z.number().int().min(1).max(9).optional(),
  vin: z.string().optional(),
  features: z.array(z.string()).optional().default([]),
});

const createSchema = z.object({
  title: z.string().min(3),
  description: z.string().min(10),
  city: z.string().min(2),
  district: z.string().optional(),
  country: z.string().optional().default("KKTC"),
  latitude: z.number().optional(),
  longitude: z.number().optional(),

  type: z.enum(["SALE", "RENT"]),
  currency: z.enum(["TRY", "USD", "EUR", "GBP"]).optional().default("TRY"),
  // Use strings for decimals to avoid float issues on the wire
  price: z.string().optional(),
  rentPerDay: z.string().optional(),
  rentDeposit: z.string().optional(),
  rentalMinDays: z.number().int().optional(),
  rentalMaxDays: z.number().int().optional(),

  images: z.array(z.string().url()).min(1),
  specs: specSchema,
});

const updateSchema = createSchema.partial();

// ---------- Helpers ----------
type Role = "USER" | "DEALER" | "ADMIN";

function isOwnerOrAdmin(userId: number, ownerId: number, role: Role) {
  return userId === ownerId || role === "ADMIN";
}

function pagingParams(req: Request) {
  const page = Math.max(parseInt((req.query.page as string) || "1"), 1);
  const pageSize = Math.min(Math.max(parseInt((req.query.pageSize as string) || "20"), 1), 100);
  const skip = (page - 1) * pageSize;
  return { page, pageSize, skip };
}

// ---------- Controllers ----------
export async function createListing(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const data = parsed.data;

  // Enforce type-specific pricing
  if (data.type === "SALE" && !data.price) {
    return res.status(400).json({ error: "price is required for SALE listings" });
  }
  if (data.type === "RENT" && !data.rentPerDay) {
    return res.status(400).json({ error: "rentPerDay is required for RENT listings" });
  }

  try {
    const listing = await prisma.listing.create({
      data: {
        title: data.title,
        description: data.description,
        city: data.city,
        district: data.district,
        country: data.country ?? "KKTC",
        latitude: data.latitude,
        longitude: data.longitude,

        type: data.type as ListingType,
        // NOTE: later we can switch to PENDING + add moderation
        status: MODERATION ? ListingStatus.PENDING : ListingStatus.PUBLISHED,

        currency: (data.currency ?? "TRY") as Currency,
        price: data.price ?? null,
        rentPerDay: data.rentPerDay ?? null,
        rentDeposit: data.rentDeposit ?? null,
        rentalMinDays: data.rentalMinDays,
        rentalMaxDays: data.rentalMaxDays,
        rentalAvailable: data.type === "RENT",

        ownerId: req.user.id,

        specs: { create: data.specs },
        images: { create: data.images.map((url, i) => ({ url, position: i })) },
      },
      include: { specs: true, images: true },
    });

    return res.status(201).json(listing);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to create listing" });
  }
}

/**
 * PUBLIC: Get global feed of PUBLISHED listings (with filters)
 * Query: page, pageSize, type, city, q, min, max
 */
export async function getListings(req: Request, res: Response) {
  const { page, pageSize, skip } = pagingParams(req);

  const type = req.query.type as "SALE" | "RENT" | undefined;
  const city = (req.query.city as string) || undefined;
  const q = (req.query.q as string) || undefined;
  const min = (req.query.min as string) || undefined;
  const max = (req.query.max as string) || undefined;

  const where: any = { status: "PUBLISHED" };
  if (type) where.type = type;
  if (city) where.city = { contains: city, mode: "insensitive" };
  if (q) where.title = { contains: q, mode: "insensitive" };
  if (min || max) {
    where.price = {};
    if (min) where.price.gte = min;
    if (max) where.price.lte = max;
  }

  try {
    const [items, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        include: { images: { orderBy: { position: "asc" }, take: 1 } },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.listing.count({ where }),
    ]);

    return res.json({ page, pageSize, total, pages: Math.ceil(total / pageSize), items });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch listings" });
  }
}

/**
 * PUBLIC: Get single listing by id
 */
export async function getListingById(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const listing = await prisma.listing.findUnique({
      where: { id },
      include: {
        specs: true,
        images: { orderBy: { position: "asc" } },
        owner: { select: { id: true, name: true, email: true, role: true } },
      },
    });
    if (!listing) return res.status(404).json({ error: "Not found" });
    return res.json(listing);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch listing" });
  }
}

/**
 * AUTH: Get listings for CURRENT user (any status)
 * Query: page, pageSize, status (optional)
 */
export async function getMyListings(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const { page, pageSize, skip } = pagingParams(req);
  const status = (req.query.status as string) || undefined;

  const where: any = { ownerId: req.user.id };
  if (status) where.status = status;

  try {
    const [items, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        include: {
          images: { orderBy: { position: "asc" }, take: 1 },
          specs: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.listing.count({ where }),
    ]);

    return res.json({ page, pageSize, total, pages: Math.ceil(total / pageSize), items });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch my listings" });
  }
}

/**
 * PUBLIC: Get PUBLISHED listings for a specific user
 * Route param: :userId
 */
export async function getUserListings(req: Request, res: Response) {
  const userId = Number(req.params.userId);
  if (Number.isNaN(userId)) return res.status(400).json({ error: "Invalid userId" });

  const { page, pageSize, skip } = pagingParams(req);

  try {
    const [items, total] = await Promise.all([
      prisma.listing.findMany({
        where: { ownerId: userId, status: "PUBLISHED" },
        include: { images: { orderBy: { position: "asc" }, take: 1 } },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.listing.count({ where: { ownerId: userId, status: "PUBLISHED" } }),
    ]);

    return res.json({ page, pageSize, total, pages: Math.ceil(total / pageSize), items });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch user listings" });
  }
}

/**
 * ADMIN: Get ALL listings in DB (any status, any owner)
 * Query: page, pageSize, status?, ownerId?
 */
export async function adminGetAllListings(req: Request, res: Response) {
  if (!req.user || req.user.role !== "ADMIN") {
    return res.status(403).json({ error: "Forbidden" });
  }

  const { page, pageSize, skip } = pagingParams(req);
  const status = (req.query.status as string) || undefined;
  const ownerId = req.query.ownerId ? Number(req.query.ownerId) : undefined;

  const where: any = {};
  if (status) where.status = status;
  if (ownerId) where.ownerId = ownerId;

  try {
    const [items, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        include: {
          images: { orderBy: { position: "asc" }, take: 1 },
          owner: { select: { id: true, email: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.listing.count({ where }),
    ]);

    return res.json({ page, pageSize, total, pages: Math.ceil(total / pageSize), items });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to fetch all listings" });
  }
}

/**
 * AUTH: Update listing (owner or admin)
 */
export async function updateListing(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const data = parsed.data;

  try {
    const existing = await prisma.listing.findUnique({ where: { id }, include: { specs: true } });
    if (!existing) return res.status(404).json({ error: "Not found" });
    if (!isOwnerOrAdmin(req.user.id, existing.ownerId, req.user.role as Role)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const imagesOps = data.images
      ? {
          deleteMany: { listingId: id },
          create: data.images.map((url, i) => ({ url, position: i })),
        }
      : undefined;

    const specsOps = data.specs
      ? {
          upsert: {
            create: { ...data.specs },
            update: { ...data.specs },
          },
        }
      : undefined;

    const updated = await prisma.listing.update({
      where: { id },
      data: {
        title: data.title,
        description: data.description,
        city: data.city,
        district: data.district,
        country: data.country,
        latitude: data.latitude,
        longitude: data.longitude,
        type: (data.type as ListingType) ?? undefined,
        currency: (data.currency as Currency) ?? undefined,
        price: data.price ?? undefined,
        rentPerDay: data.rentPerDay ?? undefined,
        rentDeposit: data.rentDeposit ?? undefined,
        rentalMinDays: data.rentalMinDays,
        rentalMaxDays: data.rentalMaxDays,
        rentalAvailable: data.type ? data.type === "RENT" : undefined,
        images: imagesOps as any,
        specs: specsOps as any,
      },
      include: { specs: true, images: true },
    });

    return res.json(updated);
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to update listing" });
  }
}

/**
 * AUTH: Delete listing (owner or admin)
 */
export async function deleteListing(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ error: "Unauthorized" });
  const id = Number(req.params.id);
  if (Number.isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  try {
    const existing = await prisma.listing.findUnique({ where: { id } });
    if (!existing) return res.status(404).json({ error: "Not found" });
    if (!isOwnerOrAdmin(req.user.id, existing.ownerId, req.user.role as Role)) {
      return res.status(403).json({ error: "Forbidden" });
    }

    await prisma.listing.delete({ where: { id } });
    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to delete listing" });
  }
}
