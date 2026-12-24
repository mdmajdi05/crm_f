"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, MoreHorizontal, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Textarea } from "@/components/ui/textarea";
import { type PageValues, pageSchema } from "@/features/cms/schemas";
import {
  useCreateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useGetPagesQuery,
  useUpdateCmsResourceMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { PageSeo } from "@/types/api";

export default function WebsitePagesPage() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { data: pages = [], isLoading, isError } = useGetPagesQuery(id);
  const [createResource] = useCreateCmsResourceMutation();
  const [updateResource] = useUpdateCmsResourceMutation();
  const [deleteResource] = useDeleteCmsResourceMutation();
  const [uploadFile] = useUploadCmsFileMutation();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PageSeo | null>(null);
  const [saving, setSaving] = useState(false);
  const [ogImage, setOgImage] = useState<string | undefined>();
  const [target, setTarget] = useState<PageSeo | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const form = useForm<PageValues>({
    resolver: zodResolver(pageSchema),
    defaultValues: { path: "/", title: "", metaDescription: "" },
  });

  const filtered = pages.filter((page) => {
    const query = search.trim().toLowerCase();
    return !query || `${page.path} ${page.title}`.toLowerCase().includes(query);
  });

  function openCreate() {
    form.reset({ path: "/", title: "", metaDescription: "" });
    setOgImage(undefined);
    setEditing(null);
    setOpen(true);
  }

  function openEdit(page: PageSeo) {
    form.reset({ path: page.path, title: page.title, metaDescription: page.metaDescription });
    setOgImage(page.ogImageUrl);
    setEditing(page);
    setOpen(true);
  }

  async function save(values: PageValues) {
    setSaving(true);
    try {
      const data = {
        path: values.path,
        title: values.title,
        description: values.metaDescription ?? "",
        ogImage: ogImage ?? null,
      };
      if (editing) {
        await updateResource({ websiteId: id, resource: "pages", id: editing.id, data }).unwrap();
      } else {
        await createResource({ websiteId: id, resource: "pages", data }).unwrap();
      }
      setOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Page SEO updated" : "Page added",
          description: values.path,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save page SEO",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      await deleteResource({ websiteId: id, resource: "pages", id: target.id }).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Page entry deleted" }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete page entry",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<PageSeo>[] = [
    {
      key: "path",
      header: "Path",
      cell: (page) => <code className="text-xs font-medium text-ink">{page.path}</code>,
    },
    {
      key: "title",
      header: "Title and description",
      cell: (page) => (
        <div className="max-w-md">
          <p className="text-sm font-medium text-ink">{page.title}</p>
          <p className="line-clamp-2 text-xs text-muted">{page.metaDescription}</p>
        </div>
      ),
    },
    {
      key: "og",
      header: "OG image",
      cell: (page) =>
        page.ogImageUrl ? <Badge tone="success">set</Badge> : <Badge tone="neutral">none</Badge>,
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      cell: (page) => (
        <Dropdown
          ariaLabel={`Actions for ${page.path}`}
          align="right"
          buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          label={<MoreHorizontal className="size-4" aria-hidden="true" />}
        >
          {() => (
            <>
              <DropdownItem onClick={() => openEdit(page)}>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
                Edit SEO
              </DropdownItem>
              <DropdownItem
                danger
                onClick={() => {
                  setTarget(page);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete entry
              </DropdownItem>
            </>
          )}
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Page SEO"
        description="Path, title, meta description and Open Graph image for each public page."
        actions={
          <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
            Add page
          </Button>
        }
      />

      <div className="rounded-xl border border-line bg-surface p-3 shadow-card">
        <Input
          aria-label="Search pages"
          placeholder="Search path or title"
          leftIcon={<Search className="size-4" aria-hidden="true" />}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load page SEO entries.
        </p>
      ) : null}
      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted">Loading page SEO entries…</p>
      ) : null}
      <DataTable
        columns={columns}
        rows={filtered}
        getRowId={(page) => page.id}
        caption="Page SEO entries"
        emptyTitle="No page entries"
        emptyDescription="Add a path so its metadata can be managed."
        emptyIcon={FileText}
        emptyAction={
          <Button variant="outline" onClick={openCreate}>
            Add page
          </Button>
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit page SEO" : "Add page"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="page-form" loading={saving}>
              Save page
            </Button>
          </>
        }
      >
        <form id="page-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <Input
            label="Path"
            placeholder="/products"
            error={form.formState.errors.path?.message}
            {...form.register("path")}
          />
          <Input
            label="Title"
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />
          <Textarea
            label="Meta description"
            rows={3}
            hint={`${(form.watch("metaDescription") ?? "").length}/160 characters`}
            error={form.formState.errors.metaDescription?.message}
            {...form.register("metaDescription")}
          />
          <FileUpload
            label="Open Graph image"
            hint="1200 × 630 recommended · max 2 MB"
            accept="image/png,image/jpeg,image/webp"
            maxSize={2 * 1024 * 1024}
            value={ogImage}
            onSelect={async (file) => {
              if (!file) return;
              const data = new FormData();
              data.append("file", file);
              data.append("folder", "pages");
              try {
                const uploaded = await uploadFile(data).unwrap();
                setOgImage(uploaded.url);
              } catch (error) {
                dispatch(
                  pushToast({
                    tone: "error",
                    title: "Open Graph image upload failed",
                    description: apiErrorMessage(error),
                  }),
                );
              }
            }}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setTarget(null);
        }}
        onConfirm={remove}
        loading={deleting}
        title={`Delete ${target?.path ?? "page"}?`}
        description="The SEO entry is removed. The public route itself is not deleted."
        confirmLabel="Delete entry"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
