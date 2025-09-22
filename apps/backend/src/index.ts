import "dotenv/config";
import express from "express";
import cors from "cors";
import { prisma } from "./prisma";
import authRoutes from "./routes/auth";
import listingsRoutes from "./routes/listings";
import savedRoutes from "./routes/saved";
import moderationRoutes from "./routes/moderation";



const app = express();
app.use(cors());
app.use(express.json());

// root health
app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "vites-backend" });
});

// db health
app.get("/health/db", async (_req, res) => {
  try {
    const count = await prisma.user.count();
    res.json({ db: "ok", users: count });
  } catch (e) {
    console.error(e);
    res.status(500).json({ db: "error", message: (e as Error).message });
  }
});

// auth
app.use("/auth", authRoutes);
app.use("/listings", listingsRoutes);
app.use("/saved", savedRoutes);
app.use("/admin/listings", moderationRoutes);




const port = process.env.PORT || 8080;

// graceful shutdown
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

app.listen(port, () => console.log(`vites-backend listening on :${port}`));
