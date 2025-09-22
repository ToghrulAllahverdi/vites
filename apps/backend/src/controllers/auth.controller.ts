import { Request, Response } from "express";
import { prisma } from "../prisma";
import { z } from "zod";
import { hashPassword, comparePassword, signJwt } from "../utils/auth";
import { issueEmailOtp, verifyEmailOtp } from "../services/otp.service";
import { sendEmail, otpEmailTemplate } from "../utils/mailer";
import { OtpPurpose } from "@prisma/client";

// ---------- Schemas ----------
const registerSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  email: z.string().email(),
  mobile: z.string().min(5).max(32).optional(), // capture mobile at registration
  password: z.string().min(6),
});

const verifySchema = z.object({
  email: z.string().email(),
  code: z.string().length(6),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const resendSchema = z.object({
  email: z.string().email(),
});

// ---------- Controllers ----------
export async function startRegister(req: Request, res: Response) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { name, email, mobile, password } = parsed.data;

  // duplicates
  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) return res.status(400).json({ error: "Email already in use." });

  if (mobile) {
    const existingMobile = await prisma.user.findUnique({ where: { mobile } });
    if (existingMobile) return res.status(400).json({ error: "Mobile already in use." });
  }

  const hashed = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      mobile,
      password: hashed,
      role: "USER",
      emailVerified: false,
    },
    select: { id: true, email: true, emailVerified: true },
  });

  const { code } = await issueEmailOtp(email, OtpPurpose.REGISTER);
  await sendEmail(email, "Verify your email — Vites", otpEmailTemplate(code));

  return res.json({
    message: "Registration started. Check your email for the verification code.",
    userId: user.id,
    email: user.email,
  });
}

export async function verifyEmail(req: Request, res: Response) {
  const parsed = verifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { email, code } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(404).json({ error: "User not found." });

  if (user.emailVerified) {
    // already verified -> return token directly
    const token = signJwt({ userId: user.id, role: user.role });
    return res.json({
      message: "Email already verified.",
      token,
      user: { id: user.id, email: user.email, role: user.role },
    });
  }

  const result = await verifyEmailOtp(email, code, OtpPurpose.REGISTER);
  if (!result.ok) return res.status(400).json({ error: result.reason });

  await prisma.user.update({
    where: { id: user.id },
    data: { emailVerified: true },
  });

  const token = signJwt({ userId: user.id, role: user.role });
  return res.json({
    message: "Email verified successfully.",
    token,
    user: { id: user.id, email: user.email, role: user.role },
  });
}

export async function login(req: Request, res: Response) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(400).json({ error: "Invalid credentials." });

  if (!user.emailVerified) {
    return res.status(403).json({ error: "Email not verified. Please verify to continue." });
  }

  if (!user.password) {
    return res.status(400).json({ error: "Password login not available for this account." });
  }

  const valid = await comparePassword(password, user.password);
  if (!valid) return res.status(400).json({ error: "Invalid credentials." });

  const token = signJwt({ userId: user.id, role: user.role });
  return res.json({
    token,
    user: { id: user.id, email: user.email, role: user.role },
  });
}

export async function resendRegisterOtp(req: Request, res: Response) {
  const parsed = resendSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { email } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(404).json({ error: "User not found." });
  if (user.emailVerified) return res.status(400).json({ error: "Already verified." });

  const { code } = await issueEmailOtp(email, OtpPurpose.REGISTER);
  await sendEmail(email, "Verify your email — Vites", otpEmailTemplate(code));

  return res.json({ message: "Verification code resent." });
}
