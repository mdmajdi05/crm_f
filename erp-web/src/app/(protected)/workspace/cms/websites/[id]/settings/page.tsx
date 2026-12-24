"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, Globe, Save, Send, Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type WebsiteSettingsValues, websiteSettingsSchema } from "@/features/cms/schemas";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useDeleteWebsiteMutation,
  useGetWebsiteQuery,
  useUpdateWebsiteMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";

export default function WebsiteSettingsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: website, isLoading, isError } = useGetWebsiteQuery(id);
  const [updateWebsite] = useUpdateWebsiteMutation();
  const [deleteWebsite] = useDeleteWebsiteMutation();
  const [uploadCmsFile] = useUploadCmsFileMutation();
  const [saving, setSaving] = useState(false);
  const [logo, setLogo] = useState<string | undefined>();
  const [logoPublicId, setLogoPublicId] = useState<string | undefined>();
  const [status, setStatus] = useState<"LIVE" | "DRAFT">("DRAFT");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = can(currentUser.me, "cms.manage");

  const form = useForm<WebsiteSettingsValues>({
    resolver: zodResolver(websiteSettingsSchema),
    defaultValues: {
      domain: website?.domain ?? "",
      title: website?.title ?? "",
      metaDescription: website?.metaDescription ?? "",
    },
  });

  const title = form.watch("title");
  const domain = form.watch("domain");
  const metaDescription = form.watch("metaDescription");

  useEffect(() => {
    if (!website) return;
    form.reset({
      domain: website.domain,
      title: website.title,
      metaDescription: website.metaDescription,
    });
    setLogo(website.logoUrl);
    setLogoPublicId(website.logoPublicId);
    setStatus(website.status);
  }, [form, website]);

  if (!can(currentUser.me, "cms.access")) {
    return (
      <AccessDenied
        title="CMS is not available"
        description="CMS screens need a CMS admin grant or super-admin access."
      />
    );
  }

  if (isError)
    return (
      <p role="alert" className="py-10 text-center text-sm text-danger-700">
        Could not load website settings.
      </p>
    );

  if (isLoading || !website)
    return <p className="py-10 text-center text-sm text-muted">Loading website settings…</p>;

  async function save(values: WebsiteSettingsValues) {
    setSaving(true);
    try {
      await updateWebsite({
        id,
        ...values,
        logoUrl: logo ?? "",
        logoPublicId: logoPublicId ?? "",
      }).unwrap();
      dispatch(pushToast({ tone: "success", title: "Site settings saved" }));
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save settings",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus() {
    const next = status === "LIVE" ? "DRAFT" : "LIVE";
    try {
      await updateWebsite({ id, isActive: next === "LIVE" }).unwrap();
      setStatus(next);
      dispatch(
        pushToast({
          tone: "success",
          title: next === "LIVE" ? "Website published" : "Website moved to draft",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update publishing status",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function removeWebsite() {
    setDeleting(true);
    try {
      await deleteWebsite(id).unwrap();
      setDeleteOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Website deleted",
          description: `${website?.domain ?? "The website"} and its content were removed.`,
        }),
      );
      router.replace("/workspace/cms");
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete website",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <Globe className="size-4 text-brand-600" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink">Site settings</h2>
        </div>
        <form onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <Input
            label="Domain"
            placeholder="example.com"
            error={form.formState.errors.domain?.message}
            {...form.register("domain")}
          />
          <Input
            label="Site title"
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />
          <Textarea
            label="Meta description"
            rows={3}
            hint={`${metaDescription?.length ?? 0}/160 characters`}
            error={form.formState.errors.metaDescription?.message}
            {...form.register("metaDescription")}
          />
          <div>
            <FileUpload
              label="Logo"
              hint="JPG, PNG or WebP · max 2 MB"
              accept="image/png,image/jpeg,image/webp"
              maxSize={2 * 1024 * 1024}
              onSelect={async (file) => {
                if (!file) return;
                const data = new FormData();
                data.append("file", file);
                data.append("folder", "logos");
                try {
                  const uploaded = await uploadCmsFile(data).unwrap();
                  setLogo(uploaded.url);
                  setLogoPublicId(uploaded.publicId);
                  dispatch(
                    pushToast({
                      tone: "success",
                      title: "Logo uploaded",
                      description: "Save settings to apply the new logo.",
                    }),
                  );
                } catch (error) {
                  dispatch(
                    pushToast({
                      tone: "error",
                      title: "Logo upload failed",
                      description: apiErrorMessage(error),
                    }),
                  );
                }
              }}
            />
            {logo ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-subtle/40 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logo}
                  alt={`${website.title} logo`}
                  className="size-12 rounded-lg bg-surface object-contain p-1 ring-1 ring-line"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink">Current logo</p>
                  <p className="truncate text-[11px] text-muted">{logo}</p>
                </div>
                {canManage ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setLogo(undefined);
                      setLogoPublicId(undefined);
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted">No logo uploaded yet.</p>
            )}
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              loading={saving}
              disabled={!canManage}
              icon={<Save className="size-4" aria-hidden="true" />}
            >
              Save settings
            </Button>
          </div>
        </form>
      </section>

      <div className="space-y-4">
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <div className="mb-3 flex items-center gap-2">
            <Eye className="size-4 text-muted" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Search preview</h2>
          </div>
          <div className="rounded-xl border border-line p-3">
            <p className="truncate text-xs text-muted">https://{domain || "example.com"}</p>
            <p className="mt-1 line-clamp-2 text-sm font-medium text-info-700">
              {title || "Site title"}
            </p>
            <p className="mt-1 line-clamp-3 text-xs text-muted">
              {metaDescription || "Meta description appears here."}
            </p>
          </div>
          <p className="mt-2 text-[11px] text-muted">
            Google truncates around 60 characters of title and 160 of description.
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Publishing</h2>
          <div className="mt-2 flex items-center justify-between gap-2">
            <Badge tone={status === "LIVE" ? "success" : "warning"} dot>
              {status.toLowerCase()}
            </Badge>
            <span className="text-xs text-muted">Created {formatDate(website.createdAt)}</span>
          </div>
          <Button
            variant="outline"
            className="mt-3 w-full"
            onClick={toggleStatus}
            disabled={!canManage}
            icon={<Send className="size-4" aria-hidden="true" />}
          >
            {status === "LIVE" ? "Move to draft" : "Publish website"}
          </Button>
          <p className="mt-2 text-[11px] text-muted">
            Publishing updates the public site status; deployments are managed separately.
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-ink">Contact channels</h2>
          <dl className="mt-2 space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Emails</dt>
              <dd className="text-ink">{website.emails.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Phones</dt>
              <dd className="text-ink">{website.phones.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Addresses</dt>
              <dd className="text-ink">{website.addresses.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Social links</dt>
              <dd className="text-ink">{website.socialLinks.length}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Mailboxes</dt>
              <dd className="text-ink">{website.mailboxes.length}</dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] text-muted">
            Manage these from the Contacts and Mailboxes tabs. Only{" "}
            {currentUser.label.toLowerCase()} permissions apply.
          </p>
        </section>

        <section className="rounded-xl border border-danger-200 bg-surface p-5 shadow-card">
          <h2 className="text-sm font-semibold text-danger-700">Danger zone</h2>
          <p className="mt-1 text-xs text-muted">
            Deleting a website permanently removes its products, categories, blogs, pages, contacts,
            mailboxes and inbound emails. To take a site offline temporarily, move it to draft
            instead.
          </p>
          <Button
            variant="danger"
            className="mt-3 w-full"
            disabled={!canManage}
            onClick={() => setDeleteOpen(true)}
            icon={<Trash2 className="size-4" aria-hidden="true" />}
          >
            Delete website
          </Button>
        </section>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={removeWebsite}
        loading={deleting}
        title={`Delete ${website.domain}?`}
        description="This permanently removes the website and all of its content. This action cannot be undone."
        confirmLabel="Delete website"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
