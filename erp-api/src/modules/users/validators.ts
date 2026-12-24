import { body, param, query } from "express-validator";

const MODULES = ["HRMS", "CMS", "CRM"];
const ROLES = ["ADMIN", "TEAM_LEADER", "MEMBER"];

const membershipRules = [
  body("memberships").isArray({ min: 1 }).withMessage("At least one module membership is required"),
  body("memberships.*.module").isIn(MODULES).withMessage("Unknown module"),
  body("memberships.*.role").isIn(ROLES).withMessage("Unknown role"),
];

export const listUsersRules = [
  query("module").optional().isIn(MODULES).withMessage("Unknown module"),
  query("role").optional().isIn(ROLES).withMessage("Unknown role"),
  query("status").optional().isIn(["PENDING", "ACTIVE", "DISABLED"]).withMessage("Unknown status"),
  query("q").optional().isString().trim().isLength({ max: 100 }),
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
];

export const createUserRules = [
  body("name").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Name is required"),
  body("email")
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .customSanitizer((value: string) => value.trim().toLowerCase()),
  ...membershipRules,
  body("teamId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
  body("isDeveloper").optional().isBoolean().toBoolean(),
];

export const updateUserRules = [
  param("id").isString().isLength({ min: 1, max: 64 }),
  body("name").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("status").optional().isIn(["PENDING", "ACTIVE", "DISABLED"]).withMessage("Unknown status"),
];

export const updateMembershipsRules = [
  param("id").isString().isLength({ min: 1, max: 64 }),
  ...membershipRules,
];

export const userIdRules = [param("id").isString().isLength({ min: 1, max: 64 })];

export const profileRules = [
  body("name").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("phone").optional({ values: "null" }).isString().trim().isLength({ max: 40 }),
];

export const changePasswordRules = [
  body("currentPassword")
    .isString()
    .withMessage("Current password is required")
    .isLength({ min: 1, max: 72 })
    .withMessage("Current password is required"),
  body("newPassword").custom((value: unknown) => {
    if (typeof value !== "string") throw new Error("New password is required");
    const bytes = Buffer.byteLength(value, "utf8");
    if (bytes < 10 || bytes > 72) throw new Error("Password must be between 10 and 72 bytes");
    return true;
  }),
];
