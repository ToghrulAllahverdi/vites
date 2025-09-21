import { PrismaClient } from "@prisma/client";

export const prisma = new PrismaClient();

// (optional) helpful for Windows dev: log on connect
prisma.$connect().then(() => {
  console.log("✅ Prisma connected to DB");
}).catch((e) => {
  console.error("❌ Prisma connection error:", e);
});
