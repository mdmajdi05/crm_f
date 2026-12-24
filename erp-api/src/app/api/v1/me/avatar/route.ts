import { auditRequest } from "@/lib/audit";
import { getSessionUser } from "@/lib/auth";
import { ApiError, json, route } from "@/lib/handler";
import { updateAvatar } from "@/modules/users/profile";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

export const PUT = route(async (req) => {
  const user = await getSessionUser(req);

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES * 2) {
    throw new ApiError(413, "FILE_TOO_LARGE");
  }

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

  const result = await updateAvatar(user.id, file);

  await auditRequest(req, {
    actorId: user.id,
    action: "profile.avatar",
    entity: "User",
    entityId: user.id,
  });

  return json(result);
});
