import { z } from "zod";

const slug = z
  .string()
  .min(2, "Enter a slug")
  .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers and hyphens only");

export const websiteSettingsSchema = z.object({
  domain: z
    .string()
    .min(4, "Enter a domain")
    .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/i, "Enter a valid domain, for example example.com"),
  title: z.string().min(2, "Enter a site title"),
  metaDescription: z.string().max(160, "Keep it under 160 characters").optional().or(z.literal("")),
});

export type WebsiteSettingsValues = z.infer<typeof websiteSettingsSchema>;

export const productSchema = z.object({
  partNumber: z.string().min(2, "Enter a part number"),
  nsn: z.string().max(30, "Keep the NSN under 30 characters").optional(),
  name: z.string().min(2, "Enter a product name"),
  slug,
  description: z.string().min(10, "Add a short description"),
  brandId: z.string().optional(),
  categoryId: z.string().optional(),
  price: z.number().min(0, "Price cannot be negative"),
  stock: z.number().int("Use whole units").min(0),
  features: z.string().optional(),
  imageUrl: z.string().optional(),
  datasheetUrl: z.string().optional(),
});

export type ProductValues = z.infer<typeof productSchema>;

export const productImportSchema = z.object({
  partNumber: z.string().min(1, "Part number is required"),
  name: z.string().min(2, "Name is required"),
  nsn: z.string().optional(),
  description: z.string().optional(),
  price: z.number().min(0).default(0),
  stock: z.number().min(0).default(0),
});

export type ProductImportValues = z.infer<typeof productImportSchema>;

export const productImportListSchema = z
  .array(productImportSchema)
  .min(1, "Add at least one product to the array");

export const categorySchema = z.object({
  name: z.string().min(2, "Enter a category name"),
  slug,
  group: z.string().optional(),
  description: z.string().optional(),
  partCount: z.number().int("Use whole numbers").min(0),
  icon: z.string().optional(),
  features: z.string().optional(),
  imageUrl: z.string().optional(),
});

export type CategoryValues = z.infer<typeof categorySchema>;

export const blogSchema = z.object({
  title: z.string().min(3, "Enter a title"),
  slug,
  excerpt: z.string().min(10, "Add an excerpt").max(200, "Keep it under 200 characters"),
  content: z.string().min(20, "Write at least 20 characters"),
  status: z.enum(["DRAFT", "PUBLISHED"]),
});

export type BlogValues = z.infer<typeof blogSchema>;

export const pageSchema = z.object({
  path: z
    .string()
    .min(1, "Enter a path")
    .regex(/^\/[a-z0-9/_-]*$/i, "Start with / and use URL-safe characters"),
  title: z.string().min(3, "Enter a page title"),
  metaDescription: z.string().max(160, "Keep it under 160 characters").optional().or(z.literal("")),
});

export type PageValues = z.infer<typeof pageSchema>;

export const mailboxSchema = z.object({
  address: z.email("Enter a valid receiving address"),
  type: z.enum(["SALES", "PURCHASE"]),
});

export type MailboxValues = z.infer<typeof mailboxSchema>;

export const contactSchema = z
  .object({
    kind: z.enum(["EMAIL", "PHONE", "ADDRESS", "SOCIAL"]),
    label: z.string().min(2, "Add a label"),
    value: z.string().optional(),
    line1: z.string().optional(),
    line2: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    postalCode: z.string().optional(),
    country: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.kind === "ADDRESS") {
      if (!values.line1?.trim()) {
        ctx.addIssue({ code: "custom", path: ["line1"], message: "Address line 1 is required" });
      }
      if (!values.city?.trim()) {
        ctx.addIssue({ code: "custom", path: ["city"], message: "City is required" });
      }
      if (!values.country?.trim()) {
        ctx.addIssue({ code: "custom", path: ["country"], message: "Country is required" });
      }
      return;
    }
    const value = values.value?.trim() ?? "";
    if (values.kind === "SOCIAL") {
      if (!/^https?:\/\//i.test(value)) {
        ctx.addIssue({
          code: "custom",
          path: ["value"],
          message: "Enter a full profile URL starting with https://",
        });
      }
      return;
    }
    if (!value) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "Add a value" });
    }
  });

export type ContactValues = z.infer<typeof contactSchema>;

export const brandSchema = z.object({
  name: z.string().min(2, "Enter a brand name"),
  slug,
  group: z.string().optional(),
  description: z.string().optional(),
  aliases: z.string().optional(),
  websiteIds: z.array(z.string()).optional(),
  categoryIds: z.array(z.string()).optional(),
});

export type BrandValues = z.infer<typeof brandSchema>;
