"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Globe, Layers, MoreHorizontal, Pencil, Plus, Search, Tags, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { type BrandValues, brandSchema } from "@/features/cms/schemas";
import { slugify } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateBrandMutation,
  useDeleteBrandMutation,
  useGetAllCategoriesQuery,
  useGetBrandsQuery,
  useGetWebsitesQuery,
  useUpdateBrandMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Brand } from "@/types/api";

export default function BrandsPage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: brands = [], isLoading, isError } = useGetBrandsQuery();
  const { data: websites = [] } = useGetWebsitesQuery();
  const { data: categories = [] } = useGetAllCategoriesQuery(undefined);
  const [createBrand] = useCreateBrandMutation();
  const [updateBrand] = useUpdateBrandMutation();
  const [deleteBrand] = useDeleteBrandMutation();
  const [search, setSearch] = useState("");
  const [websiteFilter, setWebsiteFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Brand | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Brand | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = can(currentUser.me, "cms.manage");
  const groups = [...new Set(brands.map((brand) => brand.group).filter(Boolean))].sort();

  const form = useForm<BrandValues>({
    resolver: zodResolver(brandSchema),
    defaultValues: {
      name: "",
      slug: "",
      group: "",
      description: "",
      aliases: "",
      websiteIds: [],
      categoryIds: [],
    },
  });

  if (!can(currentUser.me, "cms.access")) {
    return (
      <AccessDenied
        title="Brands are not available"
        description="Brand management needs CMS access."
      />
    );
  }

  const filtered = brands.filter((brand) => {
    const query = search.trim().toLowerCase();
    if (
      query &&
      !`${brand.name} ${brand.aliases.join(" ")} ${brand.slug}`.toLowerCase().includes(query)
    ) {
      return false;
    }
    if (websiteFilter && !brand.websiteIds.includes(websiteFilter)) return false;
    if (groupFilter && brand.group !== groupFilter) return false;
    return true;
  });

  const sharedBrands = brands.filter((brand) => brand.websiteIds.length > 1).length;

  function openCreate() {
    form.reset({
      name: "",
      slug: "",
      group: "",
      description: "",
      aliases: "",
      websiteIds: [],
      categoryIds: [],
    });
    setEditing(null);
    setOpen(true);
  }

  function openEdit(brand: Brand) {
    form.reset({
      name: brand.name,
      slug: brand.slug,
      group: brand.group,
      description: brand.description,
      aliases: brand.aliases.join(", "),
      websiteIds: brand.websiteIds,
      categoryIds: brand.categoryIds,
    });
    setEditing(brand);
    setOpen(true);
  }

  async function save(values: BrandValues) {
    setSaving(true);
    const data = {
      name: values.name,
      slug: values.slug,
      group: values.group,
      description: values.description,
      aliases: (values.aliases ?? "")
        .split(",")
        .map((alias) => alias.trim())
        .filter(Boolean),
      websiteIds: values.websiteIds ?? [],
      categories: values.categoryIds ?? [],
    };
    try {
      if (editing) {
        await updateBrand({ id: editing.id, data }).unwrap();
      } else {
        await createBrand(data).unwrap();
      }
      setOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Brand updated" : "Brand created",
          description: `${values.name} is shared with ${(values.websiteIds ?? []).length} website${(values.websiteIds ?? []).length === 1 ? "" : "s"}.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save brand",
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
      await deleteBrand(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Brand deleted" }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete brand",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Brand>[] = [
    {
      key: "brand",
      header: "Brand",
      cell: (brand) => (
        <div className="max-w-sm">
          <p className="text-sm font-medium text-ink">{brand.name}</p>
          <p className="text-xs text-muted">{brand.description}</p>
          {brand.aliases.length > 0 ? (
            <p className="mt-1 text-[11px] text-muted">Also: {brand.aliases.join(", ")}</p>
          ) : null}
        </div>
      ),
    },
    { key: "group", header: "Group", cell: (brand) => <Badge tone="neutral">{brand.group}</Badge> },
    {
      key: "websites",
      header: "Websites",
      cell: (brand) => (
        <div className="flex flex-wrap gap-1">
          {brand.websiteIds.map((websiteId) => {
            const website = websites.find((item) => item.id === websiteId);
            return (
              <span
                key={websiteId}
                className="rounded-md bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-muted"
              >
                {website?.domain ?? websiteId}
              </span>
            );
          })}
        </div>
      ),
    },
    {
      key: "categories",
      header: "Categories",
      cell: (brand) => (
        <span className="text-xs text-muted">
          {brand.categoryIds
            .map((categoryId) => categories.find((category) => category.id === categoryId)?.name)
            .filter(Boolean)
            .join(", ") || "—"}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            headerClassName: "text-right",
            className: "text-right",
            cell: (brand: Brand) => (
              <Dropdown
                ariaLabel={`Actions for ${brand.name}`}
                align="right"
                buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                label={<MoreHorizontal className="size-4" aria-hidden="true" />}
              >
                {() => (
                  <>
                    <DropdownItem onClick={() => openEdit(brand)}>
                      <Pencil className="size-4 text-muted" aria-hidden="true" />
                      Edit brand
                    </DropdownItem>
                    <DropdownItem
                      danger
                      onClick={() => {
                        setTarget(brand);
                        setDeleteOpen(true);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Delete brand
                    </DropdownItem>
                  </>
                )}
              </Dropdown>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Shared brands"
        description="One brand record can appear on several websites and map to categories in each. Products reference the shared record."
        eyebrow="CMS"
        actions={
          <>
            <Link href="/workspace/cms">
              <Button variant="outline" icon={<Globe className="size-4" aria-hidden="true" />}>
                Websites
              </Button>
            </Link>
            {canManage ? (
              <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
                Add brand
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Brands"
          value={brands.length}
          hint="Across all websites"
          icon={Tags}
          tone="brand"
        />
        <StatCard
          label="Shared brands"
          value={sharedBrands}
          hint="On two or more sites"
          icon={Layers}
          tone="info"
        />
        <StatCard
          label="Groups"
          value={new Set(brands.map((brand) => brand.group)).size}
          hint="Used for filtering"
          icon={Tags}
          tone="success"
        />
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load brands.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading brands…</p> : null}
      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card lg:flex-row">
        <div className="flex-1">
          <Input
            aria-label="Search brands"
            placeholder="Search name, alias or slug"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="lg:w-52">
          <Select
            aria-label="Filter by website"
            placeholder="All websites"
            options={websites.map((website) => ({ value: website.id, label: website.domain }))}
            value={websiteFilter}
            onChange={(event) => setWebsiteFilter(event.target.value)}
          />
        </div>
        <div className="lg:w-44">
          <Select
            aria-label="Filter by group"
            placeholder="All groups"
            options={groups.map((group) => ({ value: group, label: group }))}
            value={groupFilter}
            onChange={(event) => setGroupFilter(event.target.value)}
          />
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={filtered}
        getRowId={(brand) => brand.id}
        caption="Shared brands"
        emptyTitle="No brands match"
        emptyDescription="Clear the filters or add a brand."
        emptyIcon={Tags}
        emptyAction={
          canManage ? (
            <Button variant="outline" onClick={openCreate}>
              Add brand
            </Button>
          ) : undefined
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit brand" : "Add brand"}
        description="Brands are global. Tick each website where the brand may appear."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="brand-form" loading={saving}>
              {editing ? "Save brand" : "Create brand"}
            </Button>
          </>
        }
      >
        <form id="brand-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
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
              label="Aliases"
              placeholder="Comma separated, for search"
              error={form.formState.errors.aliases?.message}
              {...form.register("aliases")}
            />
          </div>
          <Textarea
            label="Description"
            rows={3}
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />

          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-medium text-ink">Websites</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {websites.map((website) => (
                <Checkbox
                  key={website.id}
                  id={`brand-website-${website.id}`}
                  value={website.id}
                  label={website.domain}
                  {...form.register("websiteIds")}
                />
              ))}
            </div>
            {form.formState.errors.websiteIds?.message ? (
              <p role="alert" className="mt-2 text-xs text-danger-700">
                {form.formState.errors.websiteIds.message}
              </p>
            ) : null}
          </fieldset>

          <fieldset className="rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-medium text-ink">Categories</legend>
            <p className="mb-2 text-xs text-muted">Select applicable catalogue categories.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <Checkbox
                  key={category.id}
                  id={`brand-category-${category.id}`}
                  value={category.id}
                  label={`${category.name} · ${websites.find((website) => website.id === category.websiteId)?.domain ?? ""}`}
                  {...form.register("categoryIds")}
                />
              ))}
            </div>
          </fieldset>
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
        title={`Delete ${target?.name ?? "brand"}?`}
        description="Brands linked to products cannot be deleted. Reassign or remove those products first."
        confirmLabel="Delete brand"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
