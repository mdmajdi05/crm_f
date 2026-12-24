import { body, type ContextRunner, query } from "express-validator";

const paginationRules: ContextRunner[] = [
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  query("q").optional().isString().trim().isLength({ max: 200 }),
];

export const publicProductListRules = [
  ...paginationRules,
  query("categorySlug").optional().isString().trim().isLength({ max: 160 }),
  query("typeSlug").optional().isString().trim().isLength({ max: 160 }),
];

export const publicBlogListRules = [...paginationRules];

export const publicPageRules = [query("path").optional().isString().trim().isLength({ max: 200 })];

export const enquiryRules = [
  body("name").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Name is required"),
  body("email")
    .isEmail()
    .withMessage("Enter a valid email address")
    .bail()
    .customSanitizer((value: string) => value.trim().toLowerCase()),
  body("message")
    .isString()
    .trim()
    .isLength({ min: 1, max: 20000 })
    .withMessage("Message is required"),
  body("department").isIn(["SALES", "PURCHASE"]).withMessage("Unknown department"),
  body("subject").optional().isString().trim().isLength({ max: 200 }),
  body("company").optional({ values: "falsy" }).isString().isLength({ max: 200 }),
  body("honeypot").optional({ values: "falsy" }).isString().isLength({ max: 200 }),
];
