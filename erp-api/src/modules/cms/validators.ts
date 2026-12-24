import { body, type ContextRunner, param, query } from "express-validator";

const DEPARTMENTS = ["SALES", "PURCHASE"];

const stringField = (
  name: string,
  options: { min?: number; max?: number; nullable?: boolean; optional?: boolean } = {},
) => {
  const chain = body(name);
  const optional = options.optional ?? true;
  if (optional) chain.optional({ values: options.nullable ? "null" : undefined });
  return chain
    .isString()
    .trim()
    .isLength({
      ...(options.min !== undefined ? { min: options.min } : {}),
      ...(options.max !== undefined ? { max: options.max } : {}),
    });
};

const stringArray = (name: string, max = 120) => [
  body(name).optional().isArray({ max }),
  body(`${name}.*`).optional().isString().trim().isLength({ max: 200 }),
];

const paginationRules: ContextRunner[] = [
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  query("q").optional().isString().trim().isLength({ max: 200 }),
  query("sort").optional().isString().trim().isLength({ max: 40 }),
  query("order").optional().isIn(["asc", "desc"]),
];

/* -------------------------------- Websites -------------------------------- */

export const websiteIdRules = [param("websiteId").isString().trim().isLength({ min: 1, max: 64 })];

export const resourceIdRules = [
  param("websiteId").isString().trim().isLength({ min: 1, max: 64 }),
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
];

export const websiteListRules = [...paginationRules];

export const createWebsiteRules = [
  body("domain")
    .isString()
    .trim()
    .isLength({ min: 3, max: 255 })
    .withMessage("Enter the website domain")
    .matches(/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}$/i)
    .withMessage("Enter a valid domain"),
  body("title").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Title is required"),
  body("metaDescription").optional({ values: "null" }).isString().trim().isLength({ max: 160 }),
  body("isActive").optional().isBoolean().toBoolean(),
  body("logoUrl").optional({ values: "null" }).isString().trim().isLength({ max: 1000 }),
  body("logoPublicId").optional({ values: "null" }).isString().trim().isLength({ max: 500 }),
];

export const updateWebsiteRules = [
  ...websiteIdRules,
  body("domain")
    .optional()
    .isString()
    .trim()
    .isLength({ min: 3, max: 255 })
    .matches(/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}$/i)
    .withMessage("Enter a valid domain"),
  body("title").optional().isString().trim().isLength({ min: 1, max: 120 }),
  body("metaDescription").optional({ values: "null" }).isString().trim().isLength({ max: 160 }),
  body("isActive").optional().isBoolean().toBoolean(),
  body("logoUrl").optional({ values: "null" }).isString().trim().isLength({ max: 1000 }),
  body("logoPublicId").optional({ values: "null" }).isString().trim().isLength({ max: 500 }),
];

/* -------------------------------- Products -------------------------------- */

const productBaseRules = (required: boolean): ContextRunner[] => {
  const fields: ContextRunner[] = [
    required
      ? stringField("partNumber", { min: 1, max: 120, optional: false })
      : stringField("partNumber", { min: 1, max: 120 }),
    required
      ? stringField("description", { min: 1, max: 10000, optional: false })
      : stringField("description", { min: 1, max: 10000 }),
    stringField("slug", { min: 1, max: 160 }),
    stringField("name", { max: 200 }),
    stringField("nsn", { max: 40, nullable: true }),
    stringField("cage", { max: 20, nullable: true }),
    stringField("shortDescription", { max: 500, nullable: true }),
    stringField("recordDescription", { max: 5000, nullable: true }),
    stringField("displayTitle", { max: 200, nullable: true }),
    stringField("fsg", { max: 20, nullable: true }),
    stringField("fsc", { max: 20, nullable: true }),
    stringField("type", { max: 120, nullable: true }),
    stringField("typeSlug", { max: 160, nullable: true }),
    stringField("manufacturer", { max: 160, nullable: true }),
    stringField("condition", { max: 80, nullable: true }),
    stringField("stockStatus", { max: 80, nullable: true }),
    stringField("currency", { min: 3, max: 3 }),
    stringField("keywords", { max: 500, nullable: true }),
    stringField("categoryId", { max: 64, nullable: true }),
    stringField("categorySlug", { max: 160, nullable: true }),
    stringField("brandId", { max: 64, nullable: true }),
    stringField("brandSlug", { max: 160, nullable: true }),
    stringField("datasheetUrl", { max: 1000, nullable: true }),
    stringField("datasheetPublicId", { max: 500, nullable: true }),
    stringField("imageUrl", { max: 1000, nullable: true }),
    stringField("imagePublicId", { max: 500, nullable: true }),
    body("quantityAvailable").optional().isInt({ min: 0 }).toInt(),
    body("unitPrice").optional({ values: "null" }).isFloat({ min: 0 }).toFloat(),
    body("specifications")
      .optional({ values: "null" })
      .isObject()
      .custom((value: unknown) => {
        if (Array.isArray(value)) throw new Error("Specifications must be a key/value object");
        return true;
      }),
  ];

  return [
    ...fields,
    ...stringArray("crossReferences"),
    ...stringArray("tags"),
    ...stringArray("aliases"),
  ];
};

export const productCreateRules = [...websiteIdRules, ...productBaseRules(true)];
export const productUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  ...productBaseRules(false),
];

export const productListRules = [
  ...websiteIdRules,
  query("categorySlug").optional().isString().trim().isLength({ max: 160 }),
  query("typeSlug").optional().isString().trim().isLength({ max: 160 }),
  query("brandSlug").optional().isString().trim().isLength({ max: 160 }),
  ...paginationRules,
];

/** Standalone catalogue routes: products can be listed and created across websites. */
export const productCollectionRules = [
  ...paginationRules,
  query("websiteId").optional().isString().trim().isLength({ max: 64 }),
  query("categoryId").optional().isString().trim().isLength({ max: 64 }),
  query("brandId").optional().isString().trim().isLength({ max: 64 }),
];

export const productGlobalCreateRules = [
  body("websiteId").isString().trim().isLength({ min: 1, max: 64 }).withMessage("Choose a website"),
  ...productBaseRules(true),
];

export const productGlobalUpdateRules = [
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("websiteId").optional().isString().trim().isLength({ min: 1, max: 64 }),
  ...productBaseRules(false),
];

/* -------------------------------- Categories ------------------------------- */

const categoryCreateFieldsRules: ContextRunner[] = [
  body("name").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Name is required"),
  stringField("slug", { min: 1, max: 160 }),
  stringField("group", { max: 120, nullable: true }),
  stringField("description", { max: 5000, nullable: true }),
  stringField("image", { max: 1000, nullable: true }),
  stringField("imageUrl", { max: 1000, nullable: true }),
  stringField("imagePublicId", { max: 500, nullable: true }),
  stringField("icon", { max: 160, nullable: true }),
  body("partCount").optional().isInt({ min: 0 }).toInt(),
  ...stringArray("features"),
];

const categoryUpdateFieldsRules: ContextRunner[] = [
  body("name").optional().isString().trim().isLength({ min: 1, max: 120 }),
  stringField("slug", { min: 1, max: 160 }),
  stringField("group", { max: 120, nullable: true }),
  stringField("description", { max: 5000, nullable: true }),
  stringField("image", { max: 1000, nullable: true }),
  stringField("imageUrl", { max: 1000, nullable: true }),
  stringField("imagePublicId", { max: 500, nullable: true }),
  stringField("icon", { max: 160, nullable: true }),
  body("partCount").optional().isInt({ min: 0 }).toInt(),
  ...stringArray("features"),
];

export const categoryCreateRules = [...websiteIdRules, ...categoryCreateFieldsRules];

export const categoryUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  ...categoryUpdateFieldsRules,
];

/** Standalone category routes: categories can be created and edited across websites. */
export const categoryGlobalCreateRules = [
  body("websiteId").isString().trim().isLength({ min: 1, max: 64 }).withMessage("Choose a website"),
  ...categoryCreateFieldsRules,
];

export const categoryGlobalUpdateRules = [
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  ...categoryUpdateFieldsRules,
];

export const categoryListRules = [
  ...websiteIdRules,
  query("group").optional().isString().trim().isLength({ max: 120 }),
  ...paginationRules,
];

/** List categories across every website (standalone CMS and brand pickers). */
export const categoryCollectionRules = [
  ...paginationRules,
  query("websiteId").optional().isString().trim().isLength({ max: 64 }),
];

/* ---------------------------------- Blogs ---------------------------------- */

export const blogCreateRules = [
  ...websiteIdRules,
  body("title").isString().trim().isLength({ min: 1, max: 200 }).withMessage("Title is required"),
  stringField("slug", { min: 1, max: 160 }),
  stringField("excerpt", { max: 200, nullable: true }),
  body("content").isString().isLength({ min: 1, max: 100000 }).withMessage("Content is required"),
  stringField("coverUrl", { max: 1000, nullable: true }),
  stringField("coverPublicId", { max: 500, nullable: true }),
  body("status").optional().isIn(["DRAFT", "PUBLISHED"]).withMessage("Unknown status"),
  body("publishedAt").optional({ values: "null" }).isISO8601().withMessage("Use an ISO date"),
];

export const blogUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("title").optional().isString().trim().isLength({ min: 1, max: 200 }),
  stringField("slug", { min: 1, max: 160 }),
  stringField("excerpt", { max: 200, nullable: true }),
  body("content").optional().isString().isLength({ min: 1, max: 100000 }),
  stringField("coverUrl", { max: 1000, nullable: true }),
  stringField("coverPublicId", { max: 500, nullable: true }),
  body("status").optional().isIn(["DRAFT", "PUBLISHED"]).withMessage("Unknown status"),
  body("publishedAt").optional({ values: "null" }).isISO8601().withMessage("Use an ISO date"),
];

export const blogListRules = [
  ...websiteIdRules,
  query("status").optional().isIn(["DRAFT", "PUBLISHED"]),
  ...paginationRules,
];

/* ---------------------------------- Pages ---------------------------------- */

export const pageCreateRules = [
  ...websiteIdRules,
  body("path")
    .isString()
    .trim()
    .matches(/^\/[a-z0-9\-/]*$/i)
    .withMessage("Path must start with /")
    .isLength({ max: 200 }),
  body("title").isString().trim().isLength({ min: 1, max: 200 }),
  stringField("description", { max: 160, nullable: true }),
  stringField("ogImage", { max: 1000, nullable: true }),
];

export const pageUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("path")
    .optional()
    .isString()
    .trim()
    .matches(/^\/[a-z0-9\-/]*$/i)
    .isLength({ max: 200 }),
  body("title").optional().isString().trim().isLength({ min: 1, max: 200 }),
  stringField("description", { max: 160, nullable: true }),
  stringField("ogImage", { max: 1000, nullable: true }),
];

export const pageListRules = [...websiteIdRules, ...paginationRules];

/* --------------------------------- Socials --------------------------------- */

export const socialCreateRules = [
  ...websiteIdRules,
  body("platform")
    .isString()
    .trim()
    .isLength({ min: 1, max: 60 })
    .withMessage("Platform is required"),
  body("url").isURL({ require_protocol: true }).withMessage("Enter the profile URL"),
];

export const socialUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("platform").optional().isString().trim().isLength({ min: 1, max: 60 }),
  body("url").optional().isURL({ require_protocol: true }),
];

export const socialListRules = [...websiteIdRules, ...paginationRules];

/* -------------------------------- Contacts --------------------------------- */

export const contactCreateRules = [
  ...websiteIdRules,
  body("type").isIn(["EMAIL", "PHONE"]).withMessage("Unknown contact type"),
  stringField("label", { max: 80, nullable: true }),
  body("value").isString().trim().isLength({ min: 1, max: 200 }).withMessage("Value is required"),
];

export const contactUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("type").optional().isIn(["EMAIL", "PHONE"]).withMessage("Unknown contact type"),
  stringField("label", { max: 80, nullable: true }),
  body("value").optional().isString().trim().isLength({ min: 1, max: 200 }),
];

export const contactListRules = [...websiteIdRules, ...paginationRules];

/* -------------------------------- Addresses -------------------------------- */

export const addressCreateRules = [
  ...websiteIdRules,
  stringField("label", { max: 80, nullable: true }),
  body("line1")
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Address line 1 is required"),
  stringField("line2", { max: 200, nullable: true }),
  body("city").isString().trim().isLength({ min: 1, max: 120 }).withMessage("City is required"),
  stringField("state", { max: 120, nullable: true }),
  stringField("postalCode", { max: 40, nullable: true }),
  body("country")
    .isString()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage("Country is required"),
];

export const addressUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  stringField("label", { max: 80, nullable: true }),
  body("line1").optional().isString().trim().isLength({ min: 1, max: 200 }),
  stringField("line2", { max: 200, nullable: true }),
  body("city").optional().isString().trim().isLength({ min: 1, max: 120 }),
  stringField("state", { max: 120, nullable: true }),
  stringField("postalCode", { max: 40, nullable: true }),
  body("country").optional().isString().trim().isLength({ min: 1, max: 120 }),
];

export const addressListRules = [...websiteIdRules, ...paginationRules];

/* -------------------------------- Mailboxes -------------------------------- */

export const mailboxCreateRules = [
  ...websiteIdRules,
  body("address")
    .isEmail()
    .withMessage("Enter a valid mailbox address")
    .bail()
    .customSanitizer((value: string) => value.trim().toLowerCase()),
  body("department").isIn(DEPARTMENTS).withMessage("Unknown department"),
];

export const mailboxUpdateRules = [
  ...websiteIdRules,
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("address")
    .optional()
    .isEmail()
    .customSanitizer((value: string) => value.trim().toLowerCase()),
  body("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
];

export const mailboxListRules = [...websiteIdRules, ...paginationRules];

/* --------------------------------- Brands ---------------------------------- */

export const brandListRules = [...paginationRules];

export const brandCreateRules = [
  body("name").isString().trim().isLength({ min: 1, max: 160 }).withMessage("Name is required"),
  stringField("slug", { max: 160 }),
  stringField("group", { max: 120, nullable: true }),
  stringField("description", { max: 5000, nullable: true }),
  ...stringArray("categories"),
  ...stringArray("aliases"),
  body("websiteIds").optional().isArray({ max: 100 }),
  body("websiteIds.*").optional().isString().trim().isLength({ min: 1, max: 64 }),
];

export const brandUpdateRules = [
  param("id").isString().trim().isLength({ min: 1, max: 64 }),
  body("name").optional().isString().trim().isLength({ min: 1, max: 160 }),
  stringField("slug", { max: 160 }),
  stringField("group", { max: 120, nullable: true }),
  stringField("description", { max: 5000, nullable: true }),
  ...stringArray("categories"),
  ...stringArray("aliases"),
  body("websiteIds").optional().isArray({ max: 100 }),
  body("websiteIds.*").optional().isString().trim().isLength({ min: 1, max: 64 }),
];

export const brandIdRules = [param("id").isString().trim().isLength({ min: 1, max: 64 })];

/* --------------------------------- Uploads --------------------------------- */

export const uploadFolders = ["products", "categories", "blogs", "logos", "datasheets"] as const;

export const uploadRules = [
  body("folder").isIn(uploadFolders).withMessage("Unknown upload folder"),
];

export const deleteUploadRules = [
  body("publicId")
    .isString()
    .trim()
    .isLength({ min: 1, max: 500 })
    .withMessage("publicId is required")
    .custom((value: string) => {
      if (!value.startsWith("erp/")) throw new Error("Only assets inside erp/ can be deleted");
      if (value.includes("..")) throw new Error("Invalid publicId");
      return true;
    }),
];
