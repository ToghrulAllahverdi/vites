// apps/backend/src/types/express/index.d.ts

// Tell TS we are extending the Request type from express-serve-static-core
import "express-serve-static-core";

declare module "express-serve-static-core" {
  interface Request {
    user?: {
      id: number;
      role: "USER" | "DEALER" | "ADMIN";
    };
  }
}
