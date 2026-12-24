"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Layers, MoreHorizontal, Pencil, Plus, Search, Tags, Trash2 } from "lucide-react";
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
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { type CategoryValues, categorySchema } from "@/features/cms/schemas";
import { slugify } from "@/lib/format";
import {
  useCreateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useGetCategoriesQuery,
  useUpdateCmsResourceMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Category } from "@/types/api";

export default function WebsiteCategoriesPage() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { data: categories = [], isLoading, isError } = useGetCategoriesQuery(id);
  const [createResource] = useCreateCmsResourceMutation();
  const [updateResource] = useUpdateCmsResourceMutation();
  const [deleteResource] = useDeleteCmsResourceMutation();
  const [uploadFile] = useUploadCmsFileMutation();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Category | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [image, setImage] = useState<string | undefined>();
  const [imagePublicId, setImagePublicId] = useState<string | undefined>();

  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: "",
      slug: "",
      group: "",
      description: "",
      partCount: 0,
      icon: "tag",
      features: "",
      imageUrl: "",
    },
  });

  const filtered = categories.filter((category) => {
    const query = search.trim().toLowerCase();
    return (
      !query || `${category.name} ${category.group} ${category.slug}`.toLowerCase().includes(query)
    );
  });
  const groups = new Set(categories.map((category) => category.group));

  function openCreate() {
    form.reset({
      name: "",
      slug: "",
      group: "",
      description: "",
      partCount: 0,
      icon: "tag",
      features: "",
      imageUrl: "",
    });
    setImage(undefined);
    setImagePublicId(undefined);
    setEditing(null);
    setOpen(true);
  }

  function openEdit(category: Category) {
    form.reset({
      name: category.name,
      slug: category.slug,
      group: category.group,
      description: category.description,
      partCount: category.partCount,
      icon: category.icon,
      features: category.features.join("\n"),
      imageUrl: category.imageUrl ?? "",
    });
    setImage(category.imageUrl);
    setImagePublicId(category.imagePublicId);
    setEditing(category);
    setOpen(true);
  }

  async function save(values: CategoryValues) {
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
        image: image ?? null,
        imageUrl: image ?? null,
        imagePublicId: imagePublicId ?? null,
      };
      if (editing) {
        await updateResource({
          websiteId: id,
          resource: "categories",
          id: editing.id,
          data,
        }).unwrap();
      } else {
        await createResource({ websiteId: id, resource: "categories", data }).unwrap();
      }
      setOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Category updated" : "Category created",
          description: values.name,
        }),
      );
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
      await deleteResource({ websiteId: id, resource: "categories", id: target.id }).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Category deleted" }));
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
            <p className="line-clamp-1 text-xs text-muted">
              {category.description || category.slug}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "slug",
      header: "Slug",
      cell: (category) => <code className="text-xs text-muted">/{category.slug}</code>,
    },
    {
      key: "group",
      header: "Group",
      cell: (category) => <Badge tone="neutral">{category.group}</Badge>,
    },
    {
      key: "parts",
      header: "Parts",
      cell: (category) => <span className="text-sm text-ink">{category.partCount}</span>,
    },
    {
      key: "features",
      header: "Features",
      cell: (category) => (
        <div className="flex flex-wrap gap-1">
          {category.features.map((feature) => (
            <span key={feature} className="rounded bg-subtle px-1.5 py-0.5 text-[10px] text-muted">
              {feature}
            </span>
          ))}
        </div>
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
              <DropdownItem onClick={() => openEdit(category)}>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
                Edit category
              </DropdownItem>
              <DropdownItem
                danger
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
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Categories"
          value={categories.length}
          hint="On this website"
          icon={Tags}
          tone="brand"
        />
        <StatCard
          label="Groups"
          value={groups.size}
          hint="Used for navigation"
          icon={Layers}
          tone="info"
        />
        <StatCard
          label="Catalogue parts"
          value={categories.reduce((sum, category) => sum + category.partCount, 0)}
          hint="Sum of category counts"
          icon={Tags}
          tone="success"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row">
        <div className="flex-1">
          <Input
            aria-label="Search categories"
            placeholder="Search categories"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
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
        rows={filtered}
        getRowId={(category) => category.id}
        caption="Categories for this website"
        emptyTitle="No categories yet"
        emptyDescription="Create categories so products can be grouped."
        emptyIcon={Tags}
        emptyAction={
          <Button variant="outline" onClick={openCreate}>
            Add category
          </Button>
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit category" : "Add category"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" loading={saving}>
              {editing ? "Save category" : "Create category"}
            </Button>
          </>
        }
      >
        <form
          id="category-form"
          onSubmit={form.handleSubmit(save)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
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
                    form.setValue("slug", slugify(form.getValues("name")), { shouldValidate: true })
                  }
                >
                  Auto
                </button>
              }
              {...form.register("slug")}
            />
            <Input
              label="Group"
              placeholder="Hydraulics"
              error={form.formState.errors.group?.message}
              {...form.register("group")}
            />
            <Input
              label="Icon"
              placeholder="circle-dot"
              error={form.formState.errors.icon?.message}
              {...form.register("icon")}
            />
            <Input
              label="Part count"
              type="number"
              min="0"
              error={form.formState.errors.partCount?.message}
              {...form.register("partCount", { valueAsNumber: true })}
            />
            <Textarea
              label="Features"
              rows={2}
              hint="One per line or comma separated."
              {...form.register("features")}
            />
          </div>
          <Textarea
            label="Description"
            rows={3}
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
          <FileUpload
            label="Category image"
            hint="JPG, PNG or WebP · max 2 MB"
            accept="image/png,image/jpeg,image/webp"
            maxSize={2 * 1024 * 1024}
            value={image}
            onSelect={async (file) => {
              if (!file) return;
              const data = new FormData();
              data.append("file", file);
              data.append("folder", "categories");
              try {
                const uploaded = await uploadFile(data).unwrap();
                setImage(uploaded.url);
                setImagePublicId(uploaded.publicId);
                dispatch(pushToast({ tone: "success", title: "Category image uploaded" }));
              } catch (error) {
                dispatch(
                  pushToast({
                    tone: "error",
                    title: "Image upload failed",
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
        title={`Delete ${target?.name ?? "category"}?`}
        description="Categories that still contain products cannot be deleted. Move or delete those products first."
        confirmLabel="Delete category"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
