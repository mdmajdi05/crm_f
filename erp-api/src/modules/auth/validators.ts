import { body } from "express-validator";

const emailRule = body("email")
  .isEmail()
  .withMessage("Enter a valid email address")
  .bail()
  .customSanitizer((value: string) => value.trim().toLowerCase());

const purposeRule = body("purpose")
  .isIn(["VERIFY_EMAIL", "RESET_PASSWORD"])
  .withMessage("Unknown OTP purpose");

export const loginRules = [
  emailRule,
  body("password")
    .isString()
    .withMessage("Password is required")
    .isLength({ min: 1, max: 72 })
    .withMessage("Password is required"),
];

export const otpSendRules = [emailRule, purposeRule];

export const otpVerifyRules = [
  emailRule,
  purposeRule,
  body("code")
    .isString()
    .withMessage("Enter the six-digit code")
    .matches(/^\d{6}$/)
    .withMessage("Enter the six-digit code"),
];

export const setPasswordRules = [
  body("setupToken").isString().isLength({ min: 10 }).withMessage("Setup token is required"),
  body("password").custom((value: unknown) => {
    if (typeof value !== "string") throw new Error("Password is required");
    const bytes = Buffer.byteLength(value, "utf8");
    if (bytes < 10 || bytes > 72) throw new Error("Password must be between 10 and 72 bytes");
    return true;
  }),
];
