import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

prisma.$connect()
  .then(() => console.log("✅ Prisma connected to DB"))
  .catch((e) => console.error("❌ Prisma connection error:", e));
