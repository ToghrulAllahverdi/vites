import jwt, { type Secret, type SignOptions } from "jsonwebtoken";
import bcrypt from "bcryptjs";

const JWT_SECRET: Secret = (process.env.JWT_SECRET as string) || "dev-secret";

export const hashPassword = async (password: string) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

export const comparePassword = (password: string, hash: string) => {
  return bcrypt.compare(password, hash);
};

/**
 * Sign a JWT. Default expiry "7d".
 * We type `expiresIn` using SignOptions['expiresIn'] to satisfy @types/jsonwebtoken v9.
 */
export function signJwt(
  payload: Record<string, unknown>,
  expiresIn: SignOptions["expiresIn"] = "7d"
) {
  const options: SignOptions = {};
  if (typeof expiresIn !== "undefined") {
    options.expiresIn = expiresIn;
  }
  return jwt.sign(payload as any, JWT_SECRET, options);
}
