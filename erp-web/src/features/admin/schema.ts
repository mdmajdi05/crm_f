import { z } from "zod";

export const createUserSchema = z
  .object({
    name: z.string().min(2, "Enter the full name"),
    email: z.email("Enter a valid email address"),
    role: z.enum(["ADMIN", "DEVELOPER", "TEAM_LEADER", "MEMBER"]),
    modules: z.array(z.enum(["HRMS", "CMS", "CRM"])).optional(),
    teamId: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (
      (values.role === "ADMIN" || values.role === "DEVELOPER") &&
      (!values.modules || values.modules.length === 0)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["modules"],
        message: "Select at least one module",
      });
    }
    if ((values.role === "TEAM_LEADER" || values.role === "MEMBER") && !values.teamId) {
      ctx.addIssue({ code: "custom", path: ["teamId"], message: "Choose a team" });
    }
  });

export type CreateUserValues = z.infer<typeof createUserSchema>;
