import { body, param, query } from "express-validator";

export const DEPARTMENTS = ["SALES", "PURCHASE"];
export const EMAIL_CATEGORIES = ["LEAD", "ENQUIRY", "UNCLASSIFIED"];
export const EMAIL_LABELS = ["UNREVIEWED", "VALID", "SPAM"];
export const LEAD_STATUSES = ["NEW", "CONTACTED", "QUOTED", "WON", "LOST"];
export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE"];
export const PRIORITIES = ["LOW", "MEDIUM", "HIGH"];

const idRule = (field: string) => param(field).isString().trim().isLength({ min: 1, max: 64 });

const optionalId = (path: string) =>
  body(path).optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 });

const dateOnlyQuery = (name: string) =>
  query(name)
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage("Use the YYYY-MM-DD format");

const paginationRules = [
  query("page").optional().isInt({ min: 1 }).toInt(),
  query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
  query("q").optional().isString().trim().isLength({ max: 200 }),
];

const idsRules = [
  body("ids").isArray({ min: 1, max: 100 }).withMessage("Provide between 1 and 100 email ids"),
  body("ids.*").isString().trim().isLength({ min: 1, max: 64 }).withMessage("Invalid email id"),
];

/* --------------------------------- Dashboard -------------------------------- */

export const dashboardRules = [
  query("websiteId").optional().isString().trim().isLength({ max: 64 }),
  query("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
  dateOnlyQuery("from"),
  dateOnlyQuery("to"),
];

/* ----------------------------------- Teams ---------------------------------- */

export const teamListRules = [
  query("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
];

export const createTeamRules = [
  body("name").isString().trim().isLength({ min: 2, max: 80 }).withMessage("Team name is required"),
  body("department").isIn(DEPARTMENTS).withMessage("Unknown department"),
  body("leaderId")
    .isString()
    .trim()
    .isLength({ min: 1, max: 64 })
    .withMessage("Leader is required"),
];

export const updateTeamRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 80 }),
  body("leaderId").optional().isString().trim().isLength({ min: 1, max: 64 }),
  body("isActive").optional().isBoolean().toBoolean(),
];

export const teamIdRules = [idRule("id")];

export const addTeamMembersRules = [
  idRule("id"),
  body("userIds").isArray({ min: 1, max: 100 }).withMessage("Provide between 1 and 100 user ids"),
  body("userIds.*").isString().trim().isLength({ min: 1, max: 64 }).withMessage("Invalid user id"),
];

export const teamMemberRules = [idRule("id"), idRule("userId")];

/* ---------------------------------- Emails ---------------------------------- */

export const emailListRules = [
  query("websiteId").optional().isString().trim().isLength({ max: 64 }),
  query("category").optional().isIn(EMAIL_CATEGORIES).withMessage("Unknown category"),
  query("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
  query("label").optional().isIn(EMAIL_LABELS).withMessage("Unknown label"),
  query("leadStatus").optional().isIn(LEAD_STATUSES).withMessage("Unknown lead status"),
  query("teamId").optional().isString().trim().isLength({ max: 64 }),
  query("assigneeId").optional().isString().trim().isLength({ max: 64 }),
  query("from")
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage("Use YYYY-MM-DD"),
  query("to")
    .optional()
    .matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage("Use YYYY-MM-DD"),
  query("sort")
    .optional()
    .isIn(["receivedAt", "subject", "fromAddress", "category", "label", "department", "leadStatus"])
    .withMessage("Unsupported sort field"),
  query("order").optional().isIn(["asc", "desc"]),
  ...paginationRules,
];

export const emailIdRules = [idRule("id")];

export const updateEmailRules = [
  idRule("id"),
  body("category").optional().isIn(EMAIL_CATEGORIES).withMessage("Unknown category"),
  body("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
  body("leadStatus").optional({ values: "null" }).isIn(LEAD_STATUSES).withMessage("Unknown lead"),
];

export const bulkLabelRules = [
  ...idsRules,
  body("label").isIn(EMAIL_LABELS).withMessage("Unknown label"),
];

export const bulkAssignRules = [...idsRules, optionalId("teamId"), optionalId("assigneeId")];

export const manualEmailRules = [
  body("websiteId")
    .isString()
    .trim()
    .isLength({ min: 1, max: 64 })
    .withMessage("Website is required"),
  body("fromName").isString().trim().isLength({ min: 1, max: 120 }).withMessage("Name is required"),
  body("fromAddress")
    .isEmail()
    .withMessage("Enter a valid email")
    .bail()
    .customSanitizer((v: string) => v.trim().toLowerCase()),
  body("subject")
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Subject is required"),
  body("textBody")
    .isString()
    .trim()
    .isLength({ min: 1, max: 20000 })
    .withMessage("Message is required"),
  body("department").isIn(DEPARTMENTS).withMessage("Unknown department"),
];

/** Manual lead form (phone or email) used by the CRM "Add lead" dialog. */
export const manualLeadRules = [
  body("websiteId")
    .isString()
    .trim()
    .isLength({ min: 1, max: 64 })
    .withMessage("Website is required"),
  body("contactName")
    .isString()
    .trim()
    .isLength({ min: 1, max: 120 })
    .withMessage("Name is required"),
  body("company")
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Company is required"),
  body("email")
    .optional({ values: "falsy" })
    .isEmail()
    .withMessage("Enter a valid email")
    .bail()
    .customSanitizer((v: string) => v.trim().toLowerCase()),
  body("phone")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ min: 6, max: 40 })
    .matches(/^[+()\-.\s\d]+$/)
    .withMessage("Enter a valid phone number"),
  body("email").custom((value, { req }) => {
    const email = typeof value === "string" ? value.trim() : "";
    const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";
    if (!email && !phone) throw new Error("Provide an email address or phone number");
    return true;
  }),
  body("notes").optional({ values: "falsy" }).isString().trim().isLength({ max: 2000 }),
  body("department").isIn(DEPARTMENTS).withMessage("Unknown department"),
];

export const replyRules = [
  ...emailIdRules,
  body("body")
    .isString()
    .trim()
    .isLength({ min: 1, max: 20000 })
    .withMessage("Message is required"),
];

export const sendEmailRules = [
  body("websiteId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
  body("to")
    .isEmail()
    .withMessage("Enter a valid recipient")
    .bail()
    .customSanitizer((v: string) => v.trim().toLowerCase()),
  body("templateId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
  body("subject")
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Subject is required"),
  body("body")
    .isString()
    .trim()
    .isLength({ min: 1, max: 20000 })
    .withMessage("Message is required"),
  optionalId("parentEmailId"),
];

export const attachmentRules = [idRule("id"), idRule("attachmentId")];

/* --------------------------------- Templates -------------------------------- */

export const templateListRules = [
  query("department").optional().isIn(DEPARTMENTS).withMessage("Unknown department"),
];

export const createTemplateRules = [
  body("name").isString().trim().isLength({ min: 2, max: 80 }).withMessage("Name is required"),
  body("subject")
    .isString()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage("Subject is required"),
  body("body").isString().trim().isLength({ min: 1, max: 20000 }).withMessage("Body is required"),
  body("department")
    .optional({ values: "null" })
    .isIn(DEPARTMENTS)
    .withMessage("Unknown department"),
];

export const updateTemplateRules = [
  idRule("id"),
  body("name").optional().isString().trim().isLength({ min: 2, max: 80 }),
  body("subject").optional().isString().trim().isLength({ min: 1, max: 200 }),
  body("body").optional().isString().trim().isLength({ min: 1, max: 20000 }),
  body("department")
    .optional({ values: "null" })
    .isIn(DEPARTMENTS)
    .withMessage("Unknown department"),
];

export const templateIdRules = [idRule("id")];

/* ----------------------------------- Tasks ---------------------------------- */

export const taskListRules = [
  query("status").optional().isIn(TASK_STATUSES).withMessage("Unknown status"),
  query("assigneeId").optional().isString().trim().isLength({ max: 64 }),
  query("sort")
    .optional()
    .isIn(["dueAt", "createdAt", "priority", "status", "title"])
    .withMessage("Unsupported sort field"),
  query("order").optional().isIn(["asc", "desc"]),
  ...paginationRules,
];

export const createTaskRules = [
  body("title").isString().trim().isLength({ min: 1, max: 160 }).withMessage("Title is required"),
  body("description").optional({ values: "null" }).isString().trim().isLength({ max: 5000 }),
  body("assigneeId")
    .isString()
    .trim()
    .isLength({ min: 1, max: 64 })
    .withMessage("Assignee is required"),
  body("dueAt").optional({ values: "null" }).isISO8601().withMessage("Use an ISO date"),
  body("priority").optional().isIn(PRIORITIES).withMessage("Unknown priority"),
  body("emailId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
  body("teamId").optional({ values: "null" }).isString().trim().isLength({ min: 1, max: 64 }),
];

export const updateTaskRules = [
  idRule("id"),
  body("title").optional().isString().trim().isLength({ min: 1, max: 160 }),
  body("description").optional({ values: "null" }).isString().trim().isLength({ max: 5000 }),
  body("status").optional().isIn(TASK_STATUSES).withMessage("Unknown status"),
  body("priority").optional().isIn(PRIORITIES).withMessage("Unknown priority"),
  body("dueAt").optional({ values: "null" }).isISO8601().withMessage("Use an ISO date"),
  body("assigneeId").optional().isString().trim().isLength({ min: 1, max: 64 }),
];

export const taskIdRules = [idRule("id")];
