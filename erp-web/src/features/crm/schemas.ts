import { z } from "zod";

export const addLeadSchema = z
  .object({
    contactName: z
      .string()
      .min(1, "Enter the contact name")
      .max(120, "Keep the name under 120 characters"),
    company: z
      .string()
      .min(1, "Enter the company")
      .max(200, "Keep the company under 200 characters"),
    email: z.union([z.literal(""), z.email("Enter a valid email address")]),
    phone: z.union([
      z.literal(""),
      z
        .string()
        .min(6, "Enter a valid phone number")
        .max(40, "Keep the phone under 40 characters")
        .regex(/^[+()\-.\s\d]+$/, "Enter a valid phone number"),
    ]),
    websiteId: z.string().min(1, "Choose a website"),
    department: z.enum(["SALES", "PURCHASE"]),
    notes: z.string().max(2000, "Keep notes under 2000 characters").optional(),
  })
  .refine((values) => values.email.trim() !== "" || values.phone.trim() !== "", {
    message: "Add an email address or a phone number",
    path: ["email"],
  });

export type AddLeadValues = z.infer<typeof addLeadSchema>;

export const taskSchema = z.object({
  title: z.string().min(1, "Enter a task title").max(160, "Keep the title under 160 characters"),
  description: z.string().max(5000, "Keep the description under 5000 characters").optional(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  dueDate: z.string().min(1, "Pick a due date"),
  assigneeId: z.string().min(1, "Choose an assignee"),
  emailId: z.string().optional(),
});

export type TaskValues = z.infer<typeof taskSchema>;

export const teamSchema = z.object({
  name: z.string().min(2, "Enter a team name").max(80, "Keep the name under 80 characters"),
  type: z.enum(["SALES", "PURCHASE"]),
  leaderId: z.string().min(1, "Choose a team leader"),
});

export type TeamValues = z.infer<typeof teamSchema>;

export const templateSchema = z.object({
  name: z.string().min(2, "Enter a template name").max(80, "Keep the name under 80 characters"),
  subject: z.string().min(2, "Enter a subject").max(200, "Keep the subject under 200 characters"),
  body: z.string().min(5, "Enter the template body").max(20000, "Template body is too long"),
  department: z.union([z.literal(""), z.enum(["SALES", "PURCHASE"])]),
});

export type TemplateValues = z.infer<typeof templateSchema>;
