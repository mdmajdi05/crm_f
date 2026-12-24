import { execFileSync } from "node:child_process";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";

/**
 * The API limits sign-in attempts per IP (5 per 15 minutes). Clear those
 * counters before every test so the suite can sign in several times and retry
 * safely against the local database.
 */
test.beforeEach(() => {
  execFileSync("pnpm", ["db:clear-rate-limits"], {
    cwd: path.resolve("..", "erp-api"),
    shell: true,
    stdio: "ignore",
  });
});

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("ChangeMe123!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => url.pathname === "/");
  await expect(page.getByRole("heading", { name: /Super/ })).toBeVisible();
}

async function apiRequest(page: Page, method: string, path: string, body?: unknown) {
  return page.evaluate(
    async ({ method, path, body }) => {
      const csrf =
        document.cookie
          .split("; ")
          .find((cookie) => cookie.startsWith("csrf_token="))
          ?.split("=")[1] ?? "";
      const response = await fetch(`/api/v1${path}`, {
        method,
        headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      return {
        status: response.status,
        code: payload?.error?.code as string | undefined,
        data: payload?.data as Record<string, unknown> | undefined,
        meta: payload?.meta as Record<string, unknown> | undefined,
      };
    },
    { method, path, body },
  );
}

test("redirects guests to login and shows an error for a bad password", async ({ page }) => {
  await page.goto("/crm/emails");
  await page.waitForURL((url) => url.pathname === "/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();

  await page.getByLabel("Email").fill("admin@example.com");
  await page.getByLabel("Password", { exact: true }).fill("NotThePassword1!");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "INVALID_CREDENTIALS" })).toBeVisible();
});

test("signs in, launches a workspace and signs out", async ({ page }) => {
  await signIn(page);

  await expect(page.getByRole("button", { name: "Open CRM" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open CMS" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open HRMS" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "HRMS", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Open HRMS" }).click();
  await page.waitForURL((url) => url.pathname === "/workspace/hrms");
  await expect(page.getByRole("heading", { name: "HRMS overview" })).toBeVisible();

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL((url) => url.pathname === "/login");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("runs the CRM, templates, CMS and users screens against the live API", async ({ page }) => {
  test.setTimeout(180_000);
  await signIn(page);

  const stamp = Date.now();
  const domain = `e2e-${stamp}.example.com`;
  const subject = `E2E seal kit ${stamp}`;

  const website = await apiRequest(page, "POST", "/cms/websites", {
    domain,
    title: `E2E Site ${stamp}`,
    metaDescription: "Created by Playwright",
  });
  expect(website.status, JSON.stringify(website)).toBe(201);
  const websiteId = website.data?.id as string;

  const mailbox = await apiRequest(page, "POST", `/cms/websites/${websiteId}/mailboxes`, {
    address: `sales@${domain}`,
    department: "SALES",
  });
  expect(mailbox.status, JSON.stringify(mailbox)).toBe(201);

  const email = await apiRequest(page, "POST", "/crm/emails", {
    websiteId,
    fromName: "E2E Buyer",
    fromAddress: "e2e.buyer@example.com",
    subject,
    textBody: "Please quote five seal kits with delivery to Oslo.",
    department: "SALES",
  });
  expect(email.status, JSON.stringify(email)).toBe(201);

  // CRM dashboard from the module catalog
  await page.getByRole("button", { name: "Open CRM" }).click();
  await page.waitForURL((url) => url.pathname === "/workspace/crm/dashboard");
  await expect(page.getByRole("heading", { name: "CRM dashboard" })).toBeVisible();

  // Emails list filtered to the created message
  await page.goto(`/workspace/crm/emails?q=${encodeURIComponent(subject)}`);
  await expect(page.getByRole("heading", { name: "Emails", exact: true })).toBeVisible();
  const row = page.locator("tbody tr", { hasText: subject });
  await expect(row).toBeVisible();

  // Bulk label keeps the coloured row and text signal
  await row.getByRole("checkbox").check();
  await expect(page.getByText("1 selected")).toBeVisible();
  await page.getByRole("button", { name: "Mark valid" }).click();
  await expect(page.getByText("1 email marked valid")).toBeVisible();
  await expect(page.locator("tbody tr").first()).toHaveAttribute("data-label", "VALID");
  await expect(page.locator("tbody tr").first().getByText("Valid", { exact: true })).toBeVisible();

  // Email detail
  await page.locator("tbody tr").first().click();
  await page.waitForURL(/\/workspace\/crm\/emails\/[^/]+$/);
  await expect(page.getByRole("heading", { name: subject })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Lead status")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add lead" })).toBeVisible();
  await expect(page.getByLabel("Write a reply")).toBeVisible();

  // CRM templates: seeded data, department filter and full CRUD
  await page.goto("/workspace/crm/templates");
  await expect(page.getByRole("heading", { name: "Email templates" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sales - stock and lead time check" }),
  ).toBeVisible();
  await page.getByLabel("Filter templates by department").selectOption("PURCHASE");
  await expect(
    page.getByRole("heading", { name: "Purchase - supplier availability request" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sales - stock and lead time check" }),
  ).toHaveCount(0);
  await page.getByLabel("Filter templates by department").selectOption("");
  await expect(
    page.getByRole("heading", { name: "Sales - stock and lead time check" }),
  ).toBeVisible();

  const templateName = `E2E template ${stamp}`;
  await page.getByRole("button", { name: "New template" }).click();
  const templateDialog = page.getByRole("dialog");
  await expect(templateDialog.getByRole("heading", { name: "New template" })).toBeVisible();
  await templateDialog.getByLabel("Template name").fill(templateName);
  await templateDialog.getByLabel("Department").selectOption("SALES");
  await templateDialog.getByLabel("Subject").fill("E2E subject");
  await templateDialog.getByLabel("Body").fill("Hello {{contactName}}, this is an E2E template.");
  await templateDialog.getByRole("button", { name: "Create template" }).click();
  await expect(page.getByText("Template created")).toBeVisible();
  await expect(page.getByRole("heading", { name: templateName })).toBeVisible();

  await page.getByRole("button", { name: `Actions for ${templateName}` }).click();
  await page.getByRole("menuitem", { name: "Edit template" }).click();
  const editDialog = page.getByRole("dialog");
  await expect(editDialog.getByRole("heading", { name: "Edit template" })).toBeVisible();
  await editDialog.getByLabel("Subject").fill("E2E subject updated");
  await editDialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Template updated")).toBeVisible();
  const templateCard = page.locator("article", { hasText: templateName });
  await expect(templateCard.getByText("E2E subject updated")).toBeVisible();

  await page.getByRole("button", { name: `Actions for ${templateName}` }).click();
  await page.getByRole("menuitem", { name: "Delete template" }).click();
  const deleteTemplateDialog = page.getByRole("dialog");
  await expect(
    deleteTemplateDialog.getByRole("heading", { name: `Delete "${templateName}"?` }),
  ).toBeVisible();
  await deleteTemplateDialog.getByRole("button", { name: "Delete template" }).click();
  await expect(page.getByText("Template deleted")).toBeVisible();
  await expect(page.getByRole("heading", { name: templateName })).toHaveCount(0);

  // CMS websites list, demo sites and website workspace
  await page.goto("/workspace/cms");
  await expect(page.getByRole("heading", { name: "Websites", exact: true })).toBeVisible();
  await expect(page.getByText("negbuy.com").first()).toBeVisible();
  await expect(page.getByText("negbuy.ae").first()).toBeVisible();
  const websiteCard = page.getByRole("link", { name: new RegExp(domain) });
  await expect(websiteCard).toBeVisible();

  // Create and delete a website from the UI
  const uiDomain = `e2e-ui-${stamp}.example.com`;
  await page.getByRole("button", { name: "Add website" }).click();
  const siteDialog = page.getByRole("dialog");
  await expect(siteDialog.getByRole("heading", { name: "Add website" })).toBeVisible();
  await siteDialog.getByLabel("Domain").fill(uiDomain);
  await siteDialog.getByLabel("Site title").fill(`E2E UI Site ${stamp}`);
  await siteDialog.getByLabel("Meta description").fill("Created from the websites page");
  await siteDialog.getByRole("button", { name: "Create website" }).click();
  await expect(page.getByText("Website created").first()).toBeVisible();
  const uiCard = page.locator("div.group", { hasText: uiDomain }).first();
  await expect(uiCard).toBeVisible();
  await uiCard.getByRole("button", { name: "Delete", exact: true }).click();
  const siteDeleteDialog = page.getByRole("dialog");
  await expect(
    siteDeleteDialog.getByRole("heading", { name: `Delete ${uiDomain}?` }),
  ).toBeVisible();
  await siteDeleteDialog.getByRole("button", { name: "Delete website" }).click();
  await expect(page.getByText("Website deleted").first()).toBeVisible();
  await expect(page.getByText(uiDomain)).toHaveCount(0);

  // Website workspace
  await websiteCard.click();
  await page.waitForURL((url) => url.pathname === `/workspace/cms/websites/${websiteId}/settings`);
  await expect(page.getByRole("heading", { name: `E2E Site ${stamp}` })).toBeVisible();
  await page.getByRole("link", { name: "Products", exact: true }).click();
  await page.waitForURL((url) => url.pathname === `/workspace/cms/websites/${websiteId}/products`);
  await expect(page.getByRole("button", { name: "Add product" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Import JSON" })).toBeVisible();

  // Standalone catalogue pages (all websites)
  await page.goto("/workspace/cms/products");
  await expect(page.getByRole("heading", { name: "Products", exact: true })).toBeVisible();
  await page.getByLabel("Search products").fill("6205");
  await expect(page.getByText("SKF 6205-2RS Deep Groove Ball Bearing")).toBeVisible();
  await page.getByLabel("Search products").fill("");
  await page.getByLabel("Filter by website").selectOption({ label: "negbuy.ae" });
  await expect(page.getByText("Honeywell BW Solo Carbon Monoxide Detector")).toBeVisible();
  await expect(page.getByText("SKF 6205-2RS Deep Groove Ball Bearing")).toHaveCount(0);
  await page.getByLabel("Search products").fill("Fluke");
  await expect(page.getByText("Fluke 62 MAX+ Infrared Thermometer")).toBeVisible();
  await expect(page.getByText("Fluke 87V Industrial True-RMS Multimeter")).toHaveCount(0);

  await page.goto("/workspace/cms/categories");
  await expect(page.getByRole("heading", { name: "Categories", exact: true })).toBeVisible();
  await page.getByLabel("Search categories").fill("Bearings");
  await expect(page.getByText("Bearings & Power Transmission").first()).toBeVisible();
  await page.getByLabel("Search categories").fill("");
  await page.getByLabel("Filter by website").selectOption({ label: "negbuy.ae" });
  await expect(page.getByText("Spare Parts").first()).toBeVisible();
  await expect(page.getByText("Bearings & Power Transmission")).toHaveCount(0);

  await page.goto("/workspace/cms/brands");
  await expect(page.getByRole("heading", { name: "Shared brands" })).toBeVisible();
  await page.getByLabel("Search brands").fill("SKF");
  await expect(page.getByText("SKF").first()).toBeVisible();

  // Users administration
  await page.goto("/workspace/admin/users");
  await expect(page.getByRole("heading", { name: "Users", exact: true })).toBeVisible();
  await page.getByLabel("Search users").fill("admin@example.com");
  await expect(page.getByText("admin@example.com").first()).toBeVisible();
  await page.getByRole("button", { name: "Create user" }).click();
  await expect(page.getByRole("button", { name: "Send invite" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Profile
  await page.goto("/profile");
  await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sessions" })).toBeVisible();
  await expect(page.getByText("This device", { exact: true })).toBeVisible();
  await expect(page.getByText("admin@example.com").first()).toBeVisible();

  // Clean up the API-created website (and its inbound email)
  const cleanup = await apiRequest(page, "DELETE", `/cms/websites/${websiteId}`);
  expect(cleanup.status, JSON.stringify(cleanup)).toBe(200);
});

test("lists and revokes another signed-in device from the profile", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page);

  // Start from a clean session list: sign out of every device, then sign in again.
  await page.goto("/profile");
  await page.getByRole("button", { name: "Sign out of all devices" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Revoke sessions", exact: true })
    .click();
  await page.waitForURL((url) => url.pathname === "/login");
  await signIn(page);

  const second = await browser.newContext();
  const secondPage = await second.newPage();
  try {
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
    await expect(page.getByText("This device", { exact: true })).toBeVisible();
    await expect(page.getByText("Signed-in device", { exact: true })).toHaveCount(0);

    await signIn(secondPage);

    await page.reload();
    await expect(page.getByText("This device", { exact: true })).toBeVisible();
    await expect(page.getByText("Signed-in device", { exact: true })).toBeVisible();

    const otherDevice = page.locator("li", { hasText: "Signed-in device" });
    await otherDevice.getByRole("button", { name: "Sign out device" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out device", exact: true })
      .click();
    await expect(page.getByText("Device signed out")).toBeVisible();
    await expect(page.getByText("Signed-in device", { exact: true })).toHaveCount(0);

    // The revoked device loses API access even before its access token expires.
    await secondPage.goto("/profile");
    await secondPage.waitForURL((url) => url.pathname === "/login");

    // This device is still signed in.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
    await expect(page.getByText("This device", { exact: true })).toBeVisible();
  } finally {
    await second.close();
  }
});
