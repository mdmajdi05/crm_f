"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Building2, Globe, Inbox, Layers, Plus, Tags, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { type WebsiteSettingsValues, websiteSettingsSchema } from "@/features/cms/schemas";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateWebsiteMutation,
  useDeleteWebsiteMutation,
  useGetCmsSummaryQuery,
  useGetWebsitesQuery,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Website } from "@/types/api";

export default function CmsHomePage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: websites = [], isLoading, isError } = useGetWebsitesQuery();
  const { data: summary } = useGetCmsSummaryQuery();
  const [createWebsite] = useCreateWebsiteMutation();
  const [deleteWebsite] = useDeleteWebsiteMutation();
  const [uploadCmsFile] = useUploadCmsFileMutation();

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [logoUrl, setLogoUrl] = useState("");
  const [logoPublicId, setLogoPublicId] = useState("");
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [target, setTarget] = useState<Website | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = can(currentUser.me, "cms.manage");
  const form = useForm<WebsiteSettingsValues>({
    resolver: zodResolver(websiteSettingsSchema),
    defaultValues: { domain: "", title: "", metaDescription: "" },
  });

  if (!can(currentUser.me, "cms.access")) {
    return (
      <AccessDenied
        title="CMS is not available"
        description="CMS screens need a CMS admin grant or super-admin access."
      />
    );
  }

  function openCreate() {
    form.reset({ domain: "", title: "", metaDescription: "" });
    setLogoUrl("");
    setLogoPublicId("");
    setIsActive(true);
    setCreateOpen(true);
  }

  async function create(values: WebsiteSettingsValues) {
    setSaving(true);
    try {
      await createWebsite({
        ...values,
        logoUrl: logoUrl || undefined,
        logoPublicId: logoPublicId || undefined,
        isActive,
      }).unwrap();
      setCreateOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Website created",
          description: `${values.domain} is now available in the CMS.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not create website",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeWebsite() {
    if (!target) return;
    setDeleting(true);
    try {
      await deleteWebsite(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Website deleted",
          description: `${target.domain} and its content were removed.`,
        }),
      );
      setTarget(null);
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

  const live = summary?.live ?? 0;
  const published = summary?.published ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Websites"
        description="Create websites, open one to manage its catalogue and content, or manage all products and categories across sites."
        eyebrow="CMS"
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            <Link href="/workspace/cms/products">
              <Button variant="outline" icon={<Building2 className="size-4" aria-hidden="true" />}>
                All products
              </Button>
            </Link>
            <Link href="/workspace/cms/categories">
              <Button variant="outline" icon={<Layers className="size-4" aria-hidden="true" />}>
                All categories
              </Button>
            </Link>
            <Button
              onClick={openCreate}
              disabled={!canManage}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add website
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Websites"
          value={summary?.websites ?? websites.length}
          hint={`${live} live`}
          icon={Globe}
          tone="brand"
        />
        <StatCard
          label="Products"
          value={summary?.products ?? 0}
          hint="Across all sites"
          icon={Building2}
          tone="info"
        />
        <StatCard
          label="Blog posts"
          value={summary?.blogs ?? 0}
          hint={`${published} published`}
          icon={BookOpen}
          tone="success"
        />
        <StatCard
          label="Mailboxes"
          value={
            summary?.mailboxes ?? websites.reduce((sum, site) => sum + site.mailboxes.length, 0)
          }
          hint="Receiving addresses"
          icon={Inbox}
          tone="warning"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {websites.map((website) => {
          const products = website.productCount ?? 0;
          const blogs = website.blogCount ?? 0;
          return (
            <div
              key={website.id}
              className="group flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card transition-colors duration-200 hover:border-brand-200"
            >
              <Link href={`/workspace/cms/websites/${website.id}/settings`} className="flex-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="flex size-11 items-center justify-center overflow-hidden rounded-xl border border-[var(--ds-accent-border)] bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                    {website.logoUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={website.logoUrl}
                        alt={`${website.title} logo`}
                        className="size-11 bg-surface object-contain p-1"
                      />
                    ) : (
                      <Globe className="size-5" aria-hidden="true" />
                    )}
                  </span>
                  <Badge tone={website.status === "LIVE" ? "success" : "warning"} dot>
                    {website.status.toLowerCase()}
                  </Badge>
                </div>
                <h2 className="mt-4 font-display text-2xl leading-tight text-ink group-hover:text-[var(--ds-accent)]">
                  {website.title}
                </h2>
                <p className="mt-0.5 text-sm font-medium text-[var(--ds-accent)]">
                  {website.domain}
                </p>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted">
                  {website.metaDescription}
                </p>
                <dl className="mt-4 grid grid-cols-4 gap-2 border-t border-line pt-3 text-xs">
                  <div>
                    <dt className="text-muted">Products</dt>
                    <dd className="font-semibold text-ink">{products}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Categories</dt>
                    <dd className="font-semibold text-ink">{website.categoryCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Blogs</dt>
                    <dd className="font-semibold text-ink">{blogs}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Mailboxes</dt>
                    <dd className="font-semibold text-ink">{website.mailboxes.length}</dd>
                  </div>
                </dl>
              </Link>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                <Link
                  href={`/workspace/cms/websites/${website.id}/settings`}
                  className="text-xs font-semibold text-[var(--ds-accent)] hover:underline"
                >
                  Open website
                </Link>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!canManage}
                  className="text-danger-700 hover:bg-danger-50"
                  onClick={() => {
                    setTarget(website);
                    setDeleteOpen(true);
                  }}
                  icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                >
                  Delete
                </Button>
              </div>
            </div>
          );
        })}
        {isLoading ? (
          <p className="col-span-full py-10 text-center text-sm text-muted">Loading websites…</p>
        ) : null}
        {isError ? (
          <p role="alert" className="col-span-full py-10 text-center text-sm text-danger-700">
            Could not load websites from the API.
          </p>
        ) : null}
        {!isLoading && !isError && websites.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-line-strong bg-surface/60 p-10 text-center">
            <p className="text-sm text-muted">No websites in the database yet.</p>
            <Button
              className="mt-3"
              onClick={openCreate}
              disabled={!canManage}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add your first website
            </Button>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-dashed border-line bg-surface/60 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-subtle text-muted">
            <Layers className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">Brands are shared across websites</p>
            <p className="text-xs text-muted">
              A brand can appear on several sites and map to categories in each one.
            </p>
          </div>
        </div>
        <Link href="/workspace/cms/brands">
          <Button variant="outline" size="sm" icon={<Tags className="size-4" aria-hidden="true" />}>
            Manage brands
          </Button>
        </Link>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add website"
        description="Create a new website. You can add products, categories, blogs and pages after it is created."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-website-form"
              loading={saving}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Create website
            </Button>
          </>
        }
      >
        <form
          id="create-website-form"
          onSubmit={form.handleSubmit(create)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Domain"
              placeholder="example.com"
              error={form.formState.errors.domain?.message}
              {...form.register("domain")}
            />
            <Input
              label="Site title"
              placeholder="My Store"
              error={form.formState.errors.title?.message}
              {...form.register("title")}
            />
          </div>
          <Textarea
            label="Meta description"
            rows={3}
            hint={`${(form.watch("metaDescription") ?? "").length}/160 characters`}
            error={form.formState.errors.metaDescription?.message}
            {...form.register("metaDescription")}
          />
          <div>
            <FileUpload
              label="Logo (optional)"
              hint="JPG, PNG or WebP · max 2 MB"
              accept="image/png,image/jpeg,image/webp"
              maxSize={2 * 1024 * 1024}
              onSelect={async (file) => {
                if (!file) return;
                setUploadingLogo(true);
                const data = new FormData();
                data.append("file", file);
                data.append("folder", "logos");
                try {
                  const uploaded = await uploadCmsFile(data).unwrap();
                  setLogoUrl(uploaded.url);
                  setLogoPublicId(uploaded.publicId);
                  dispatch(pushToast({ tone: "success", title: "Logo uploaded" }));
                } catch (error) {
                  dispatch(
                    pushToast({
                      tone: "error",
                      title: "Logo upload failed",
                      description: apiErrorMessage(error),
                    }),
                  );
                } finally {
                  setUploadingLogo(false);
                }
              }}
            />
            {uploadingLogo ? <p className="mt-2 text-xs text-muted">Uploading logo…</p> : null}
            {logoUrl ? (
              <div className="mt-3 flex items-center gap-3 rounded-xl border border-line bg-subtle/40 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={logoUrl}
                  alt="Logo preview"
                  className="size-12 rounded-lg bg-surface object-contain p-1 ring-1 ring-line"
                />
                <p className="min-w-0 flex-1 truncate text-[11px] text-muted">{logoUrl}</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setLogoUrl("");
                    setLogoPublicId("");
                  }}
                >
                  Remove
                </Button>
              </div>
            ) : null}
          </div>
          <Select
            label="Initial status"
            options={[
              { value: "LIVE", label: "Live (published)" },
              { value: "DRAFT", label: "Draft (hidden)" },
            ]}
            value={isActive ? "LIVE" : "DRAFT"}
            onChange={(event) => setIsActive(event.target.value === "LIVE")}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setTarget(null);
        }}
        onConfirm={removeWebsite}
        loading={deleting}
        title={`Delete ${target?.domain ?? "website"}?`}
        description="This permanently removes the website and all of its products, categories, blogs, pages, contacts, mailboxes and inbound emails. This action cannot be undone."
        confirmLabel="Delete website"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
