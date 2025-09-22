import { Router } from "express";
import { startRegister, verifyEmail, login, resendRegisterOtp } from "../controllers/auth.controller";

const router = Router();

// POST /auth/register  -> creates unverified user & emails OTP
router.post("/register", startRegister);

// POST /auth/verify-email -> verify OTP, set emailVerified=true, returns token
router.post("/verify-email", verifyEmail);

// POST /auth/resend -> resend the REGISTER OTP
router.post("/resend", resendRegisterOtp);

// POST /auth/login -> email+password login (only if emailVerified)
router.post("/login", login);

export default router;
