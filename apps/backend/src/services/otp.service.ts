import { prisma } from "../prisma";
import { addMinutes, isBefore } from "date-fns";
import { OtpChannel, OtpPurpose } from "@prisma/client";

function random6() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function issueEmailOtp(email: string, purpose: OtpPurpose) {
  const code = random6();
  const expiresAt = addMinutes(new Date(), 5); // 5 minutes

  const otp = await prisma.otpRequest.create({
    data: {
      contact: email,
      channel: OtpChannel.EMAIL,
      purpose,
      code,
      expiresAt,
    },
  });

  return { code, otp };
}

export async function verifyEmailOtp(email: string, code: string, purpose: OtpPurpose) {
  const otp = await prisma.otpRequest.findFirst({
    where: {
      contact: email,
      channel: OtpChannel.EMAIL,
      purpose,
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });

  if (!otp) return { ok: false, reason: "No OTP found." };

  if (otp.code !== code) {
    await prisma.otpRequest.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return { ok: false, reason: "Invalid code." };
  }

  if (isBefore(otp.expiresAt, new Date())) {
    return { ok: false, reason: "Code expired." };
  }

  await prisma.otpRequest.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() },
  });

  return { ok: true };
}
