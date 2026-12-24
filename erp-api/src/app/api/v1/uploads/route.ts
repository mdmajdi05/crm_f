import { auditRequest } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { destroyAsset, storeFile, type UploadFolder } from "@/lib/cloudinary";
import { ApiError, json, route } from "@/lib/handler";
import { validate } from "@/lib/validate";
import { requireCms } from "@/modules/cms/policy";
import { deleteUploadRules } from "@/modules/cms/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_FOLDERS = [
  "products",
  "categories",
  "blogs",
  "logos",
  "pages",
  "datasheets",
] as const;
type RouteFolder = (typeof ALLOWED_FOLDERS)[number];

export const POST = route(async (req) => {
  const actor = await getSessionUser(req);
  requireCms(actor);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "BAD_FORM_DATA");
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ApiError(422, "VALIDATION_ERROR", [{ field: "file", message: "File is required" }]);
  }

  const rawFolder = String(form.get("folder") ?? "");
  if (!(ALLOWED_FOLDERS as readonly string[]).includes(rawFolder)) {
    throw new ApiError(422, "VALIDATION_ERROR", [
      { field: "folder", message: `Folder must be one of: ${ALLOWED_FOLDERS.join(", ")}` },
    ]);
  }

  const stored = await storeFile(file, rawFolder as RouteFolder as UploadFolder);

  await auditRequest(req, {
    actorId: actor.id,
    action: "upload.create",
    entity: "Upload",
    entityId: stored.publicId,
    meta: { folder: rawFolder },
  });

  return json(stored, { status: 201 });
});

export const DELETE = route(async (req) => {
  const actor = await getSessionUser(req);
  requireCms(actor);

  const input = await validate<{ publicId: string }>(req, deleteUploadRules);
  await destroyAsset(input.publicId);

  await auditRequest(req, {
    actorId: actor.id,
    action: "upload.delete",
    entity: "Upload",
    entityId: input.publicId,
  });

  return json({ ok: true });
});
