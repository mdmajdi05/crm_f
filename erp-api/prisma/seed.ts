import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcrypt";
import { PrismaClient } from "../src/generated/prisma/client";

const DEFAULT_TEMPLATES = [
  {
    name: "Sales — quotation reply",
    subject: "Your quotation request",
    department: "SALES" as const,
    body: [
      "Hello,",
      "",
      "Thank you for your enquiry. We can quote the requested parts.",
      "",
      "Please confirm the quantities you need and we will send a formal quotation, including lead times and shipping.",
      "",
      "Kind regards,",
      "The sales team",
    ].join("\n"),
  },
  {
    name: "Sales — part number follow-up",
    subject: "We received your part number request",
    department: "SALES" as const,
    body: [
      "Hello,",
      "",
      "We have your request and are checking stock and the best available condition for each part number.",
      "",
      "We will reply with pricing shortly.",
      "",
      "Kind regards,",
      "The sales team",
    ].join("\n"),
  },
  {
    name: "Purchase — supplier enquiry",
    subject: "Purchase enquiry",
    department: "PURCHASE" as const,
    body: [
      "Hello,",
      "",
      "We would like to buy the following parts. Please share availability, condition, lead time and your best price.",
      "",
      "Kind regards,",
      "The purchasing team",
    ].join("\n"),
  },
];

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const email = process.env.SEED_SUPERADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("SEED_SUPERADMIN_EMAIL and SEED_SUPERADMIN_PASSWORD are required");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    const passwordHash = await hash(password, 12);

    const admin = await prisma.user.upsert({
      where: { email },
      create: {
        name: process.env.SEED_SUPERADMIN_NAME?.trim() || "Super Admin",
        email,
        passwordHash,
        isSuperAdmin: true,
        isDeveloper: true,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
      update: {
        isSuperAdmin: true,
        isDeveloper: true,
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
      },
      select: { id: true, email: true },
    });

    for (const template of DEFAULT_TEMPLATES) {
      await prisma.emailTemplate.upsert({
        where: { name: template.name },
        create: { ...template, isDefault: true },
        update: { isDefault: true },
      });
    }

    console.log(
      `Seeded super-admin ${admin.email} and ${DEFAULT_TEMPLATES.length} default templates.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
