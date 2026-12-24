export async function ensureCsrfCookie() {
  const response = await fetch("/api/v1/auth/csrf", { credentials: "same-origin" });
  if (!response.ok) throw new Error("Unable to initialize request security.");
}
