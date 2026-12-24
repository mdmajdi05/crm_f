"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Globe, Layers, MoreHorizontal, Pencil, Plus, Search, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { FileUpload } from "@/components/ui/file-upload";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { categorySchema } from "@/features/cms/schemas";
import { slugify } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateGlobalCategoryMutation,
  useDeleteGlobalCategoryMutation,
  useGetAllCategoriesQuery,
  useGetWebsitesQuery,
  useUpdateGlobalCategoryMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Category } from "@/types/api";

const PAGE_SIZE = 8;

const standaloneCategorySchema = categorySchema.extend({
  websiteId: z.string().min(1, "Choose a website"),
});

type StandaloneCategoryValues = z.infer<typeof standaloneCategorySchema>;

export default function AllCategoriesPage() {
  const dispatch = useAppDispatch();
  const currentUser = useCurrentUser();
  const [websiteFilter, setWebsiteFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data: websites = [] } = useGetWebsitesQuery();
  const {
    data: categories = [],
    isLoading,
    isError,
  } = useGetAllCategoriesQuery({
    websiteId: websiteFilter || undefined,
  });

  const [createCategory] = useCreateGlobalCategoryMutation();
  const [updateCategory] = useUpdateGlobalCategoryMutation();
  const [deleteCategory] = useDeleteGlobalCategoryMutation();
  const [uploadFile] = useUploadCmsFileMutation();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Category | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imagePublicId, setImagePublicId] = useState("");

  const canManage = can(currentUser.me, "cms.manage");

  const form = useForm<StandaloneCategoryValues>({
    resolver: zodResolver(standaloneCategorySchema),
    defaultValues: {
      websiteId: websites[0]?.id ?? "",
      name: "",
      slug: "",
      group: "",
      description: "",
      partCount: 0,
      icon: "",
      features: "",
      imageUrl: "",
    },
  });

  if (!can(currentUser.me, "cms.access")) {
    return (
      <AccessDenied
        title="CMS is not available"
        description="CMS screens need a CMS admin grant or super-admin access."
      />
    );
  }

  const websiteName = (id: string) => {
    const site = websites.find((item) => item.id === id);
    return site ? site.domain : "Unknown website";
  };

  const filtered = categories.filter((category) => {
    const query = search.trim().toLowerCase();
    if (
      query &&
      !`${category.name} ${category.slug} ${category.group}`.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreate() {
    form.reset({
      websiteId: websiteFilter || websites[0]?.id || "",
      name: "",
      slug: "",
      group: "",
      description: "",
      partCount: 0,
      icon: "",
      features: "",
      imageUrl: "",
    });
    setImagePublicId("");
    setEditing(null);
    setOpen(true);
  }

  function openEdit(category: Category) {
    form.reset({
      websiteId: category.websiteId,
      name: category.name,
      slug: category.slug,
      group: category.group,
      description: category.description,
      partCount: category.partCount,
      icon: category.icon,
      features: category.features.join("\n"),
      imageUrl: category.imageUrl ?? "",
    });
    setImagePublicId(category.imagePublicId ?? "");
    setEditing(category);
    setOpen(true);
  }

  async function save(values: StandaloneCategoryValues) {
    setSaving(true);
    try {
      const features = (values.features ?? "")
        .split(/[\n,]/)
        .map((feature) => feature.trim())
        .filter(Boolean);
      const data = {
        name: values.name,
        slug: values.slug,
        group: values.group || null,
        description: values.description || null,
        partCount: values.partCount,
        icon: values.icon || null,
        features,
        imageUrl: values.imageUrl || null,
        image: values.imageUrl || null,
        imagePublicId: imagePublicId || null,
      };
      if (editing) {
        await updateCategory({ id: editing.id, data }).unwrap();
      } else {
        await createCategory({ websiteId: values.websiteId, data }).unwrap();
      }
      setOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Category updated" : "Category created",
          description: values.name,
        }),
      );
      setEditing(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save category",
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
      await deleteCategory(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Category deleted",
          description: `${target.name} was removed from ${websiteName(target.websiteId)}.`,
        }),
      );
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete category",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Category>[] = [
    {
      key: "category",
      header: "Category",
      cell: (category) => (
        <div className="flex items-center gap-2">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-50 text-brand-600">
            {category.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={category.imageUrl} alt="" className="size-8 object-cover" />
            ) : (
              <Tags className="size-4" aria-hidden="true" />
            )}
          </span>
          <div>
            <p className="text-sm font-medium text-ink">{category.name}</p>
            <p className="text-xs text-muted">{category.slug}</p>
          </div>
        </div>
      ),
    },
    {
      key: "website",
      header: "Website",
      cell: (category) => (
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <Globe className="size-3.5" aria-hidden="true" />
          {websiteName(category.websiteId)}
        </span>
      ),
    },
    {
      key: "group",
      header: "Group",
      cell: (category) => <span className="text-xs text-muted">{category.group || "—"}</span>,
    },
    {
      key: "products",
      header: "Products",
      cell: (category) => <Badge tone="neutral">{category.partCount}</Badge>,
    },
    {
      key: "description",
      header: "Description",
      cell: (category) => (
        <span className="line-clamp-2 max-w-xs text-xs text-muted">
          {category.description || "—"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      cell: (category) => (
        <Dropdown
          ariaLabel={`Actions for ${category.name}`}
          align="right"
          buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          label={<MoreHorizontal className="size-4" aria-hidden="true" />}
        >
          {() => (
            <>
              <DropdownItem onClick={() => openEdit(category)} disabled={!canManage}>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
                Edit category
              </DropdownItem>
              <DropdownItem
                danger
                disabled={!canManage}
                onClick={() => {
                  setTarget(category);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete category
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
        title="Categories"
        description="Every category across all websites. Categories group products within a website."
        eyebrow="CMS · Catalogue"
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            <Button
              onClick={openCreate}
              disabled={!canManage}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add category
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Categories"
          value={filtered.length}
          hint={`${categories.length} loaded`}
          icon={Layers}
          tone="brand"
        />
        <StatCard
          label="Groups"
          value={new Set(filtered.map((category) => category.group).filter(Boolean)).size}
          hint="Distinct groups"
          icon={Tags}
          tone="info"
        />
        <StatCard
          label="Websites covered"
          value={new Set(filtered.map((category) => category.websiteId)).size}
          hint="With matching categories"
          icon={Globe}
          tone="success"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card lg:flex-row lg:items-center">
        <div className="flex-1">
          <Input
            aria-label="Search categories"
            placeholder="Search category name, slug or group"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="lg:w-56">
          <Select
            aria-label="Filter by website"
            placeholder="All websites"
            options={websites.map((website) => ({
              value: website.id,
              label: website.domain,
            }))}
            value={websiteFilter}
            onChange={(event) => {
              setWebsiteFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <Button
          onClick={openCreate}
          disabled={!canManage}
          icon={<Plus className="size-4" aria-hidden="true" />}
        >
          Add category
        </Button>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load categories.
        </p>
      ) : null}
      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted">Loading categories…</p>
      ) : null}
      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(category) => category.id}
        caption="Categories across all websites"
        emptyTitle="No categories match"
        emptyDescription="Clear the filters or add a category to a website."
        emptyIcon={Layers}
        emptyAction={
          <Button variant="outline" onClick={openCreate} disabled={!canManage}>
            Add category
          </Button>
        }
        footer={
          <Pagination
            page={safePage}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            label="categories"
          />
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit category" : "Add category"}
        description="Categories belong to one website and can hold products from any brand."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="global-category-form"
              loading={saving}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {editing ? "Save category" : "Create category"}
            </Button>
          </>
        }
      >
        <form
          id="global-category-form"
          onSubmit={form.handleSubmit(save)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Website"
              disabled={Boolean(editing)}
              options={websites.map((website) => ({
                value: website.id,
                label: `${website.title} (${website.domain})`,
              }))}
              error={form.formState.errors.websiteId?.message}
              {...form.register("websiteId")}
            />
            <Input
              label="Group"
              placeholder="Optional, for example Electrical"
              error={form.formState.errors.group?.message}
              {...form.register("group")}
            />
            <Input
              label="Name"
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <Input
              label="Slug"
              error={form.formState.errors.slug?.message}
              rightSlot={
                <button
                  type="button"
                  className="rounded bg-subtle px-1.5 py-1 text-[10px] font-medium text-muted hover:text-ink"
                  onClick={() =>
                    form.setValue("slug", slugify(form.getValues("name")), {
                      shouldValidate: true,
                    })
                  }
                >
                  Auto
                </button>
              }
              {...form.register("slug")}
            />
            <Input
              label="Icon"
              placeholder="Optional, for example bolt"
              error={form.formState.errors.icon?.message}
              {...form.register("icon")}
            />
            <Input
              label="Product count"
              type="number"
              step="1"
              min="0"
              error={form.formState.errors.partCount?.message}
              {...form.register("partCount", { valueAsNumber: true })}
            />
          </div>
          <Textarea
            label="Description"
            rows={3}
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
          <Textarea
            label="Features"
            rows={3}
            hint="One feature per line, or separate with commas."
            {...form.register("features")}
          />
          <FileUpload
            label="Category image"
            hint="JPG, PNG or WebP · max 2 MB"
            accept="image/png,image/jpeg,image/webp"
            maxSize={2 * 1024 * 1024}
            onSelect={async (file) => {
              if (!file) return;
              const data = new FormData();
              data.append("file", file);
              data.append("folder", "categories");
              try {
                const uploaded = await uploadFile(data).unwrap();
                form.setValue("imageUrl", uploaded.url);
                setImagePublicId(uploaded.publicId);
                dispatch(pushToast({ tone: "success", title: "Category image uploaded" }));
              } catch (error) {
                dispatch(
                  pushToast({
                    tone: "error",
                    title: "Category image upload failed",
                    description: apiErrorMessage(error),
                  }),
                );
              }
            }}
          />
          {form.watch("imageUrl") ? (
            <div className="flex items-center gap-3 rounded-xl border border-line bg-subtle/40 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={form.watch("imageUrl")}
                alt="Category preview"
                className="size-12 rounded-lg bg-surface object-contain p-1 ring-1 ring-line"
              />
              <p className="min-w-0 flex-1 truncate text-[11px] text-muted">
                {form.watch("imageUrl")}
              </p>
            </div>
          ) : null}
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
        title={`Delete ${target?.name ?? "category"}?`}
        description="Categories that still contain products cannot be deleted. Move or remove those products first."
        confirmLabel="Delete category"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
