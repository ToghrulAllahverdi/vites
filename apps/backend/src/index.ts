import "dotenv/config";
import express from "express";
import cors from "cors";
import { prisma } from "./prisma";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, name: "vites-backend" });
});

// Quick DB check: counts users (table exists + connection works)
app.get("/health/db", async (_req, res) => {
  try {
    const count = await prisma.user.count();
    res.json({ db: "ok", users: count });
  } catch (e) {
    console.error(e);
    res.status(500).json({ db: "error", message: (e as Error).message });
  }
});

const port = process.env.PORT || 8080;

// Graceful shutdown
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});

app.listen(port, () => console.log(`vites-backend listening on :${port}`));
