"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Download,
  Globe,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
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
import { productSchema } from "@/features/cms/schemas";
import { formatCurrency, formatDate, slugify } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateGlobalProductMutation,
  useDeleteGlobalProductMutation,
  useGetAllCategoriesQuery,
  useGetAllProductsQuery,
  useGetBrandsQuery,
  useGetWebsitesQuery,
  useUpdateGlobalProductMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Product } from "@/types/api";

const PAGE_SIZE = 8;

const standaloneProductSchema = productSchema.extend({
  websiteId: z.string().min(1, "Choose a website"),
});

type StandaloneProductValues = z.infer<typeof standaloneProductSchema>;

export default function AllProductsPage() {
  const dispatch = useAppDispatch();
  const currentUser = useCurrentUser();
  const [websiteFilter, setWebsiteFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const { data: websites = [] } = useGetWebsitesQuery();
  const { data: allBrands = [] } = useGetBrandsQuery();
  const { data: allCategories = [] } = useGetAllCategoriesQuery(undefined);
  const {
    data: products = [],
    isLoading,
    isError,
  } = useGetAllProductsQuery({
    websiteId: websiteFilter || undefined,
    categoryId: categoryFilter || undefined,
    brandId: brandFilter || undefined,
  });

  const [createProduct] = useCreateGlobalProductMutation();
  const [updateProduct] = useUpdateGlobalProductMutation();
  const [deleteProduct] = useDeleteGlobalProductMutation();
  const [uploadFile] = useUploadCmsFileMutation();

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Product | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [imagePublicId, setImagePublicId] = useState("");
  const [datasheetPublicId, setDatasheetPublicId] = useState("");

  const canManage = can(currentUser.me, "cms.manage");

  const form = useForm<StandaloneProductValues>({
    resolver: zodResolver(standaloneProductSchema),
    defaultValues: {
      websiteId: websites[0]?.id ?? "",
      partNumber: "",
      nsn: "",
      name: "",
      slug: "",
      description: "",
      brandId: "",
      categoryId: "",
      price: 0,
      stock: 0,
      features: "",
      imageUrl: "",
      datasheetUrl: "",
    },
  });

  const formWebsiteId = form.watch("websiteId");
  const formCategories = allCategories.filter((category) => category.websiteId === formWebsiteId);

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

  const filterCategories = websiteFilter
    ? allCategories.filter((category) => category.websiteId === websiteFilter)
    : allCategories;

  const filtered = products.filter((product) => {
    if (categoryFilter && product.categoryId !== categoryFilter) return false;
    if (brandFilter && product.brandId !== brandFilter) return false;
    const query = search.trim().toLowerCase();
    if (
      query &&
      !`${product.name} ${product.partNumber} ${product.nsn}`.toLowerCase().includes(query)
    ) {
      return false;
    }
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const stockValue = filtered.reduce((sum, product) => sum + product.price * product.stock, 0);

  function openCreate() {
    const firstWebsiteId = websiteFilter || websites[0]?.id || "";
    const firstCategory = allCategories.find((category) => category.websiteId === firstWebsiteId);
    form.reset({
      websiteId: firstWebsiteId,
      partNumber: "",
      nsn: "",
      name: "",
      slug: "",
      description: "",
      brandId: allBrands[0]?.id ?? "",
      categoryId: firstCategory?.id ?? "",
      price: 0,
      stock: 0,
      features: "",
      imageUrl: "",
      datasheetUrl: "",
    });
    setImagePublicId("");
    setDatasheetPublicId("");
    setEditing(null);
    setOpen(true);
  }

  function openEdit(product: Product) {
    form.reset({
      websiteId: product.websiteId,
      partNumber: product.partNumber,
      nsn: product.nsn,
      name: product.name,
      slug: product.slug,
      description: product.description,
      brandId: product.brandId,
      categoryId: product.categoryId,
      price: product.price,
      stock: product.stock,
      features: product.features.join("\n"),
      imageUrl: product.imageUrl ?? "",
      datasheetUrl: product.datasheetUrl ?? "",
    });
    setImagePublicId(product.imagePublicId ?? "");
    setDatasheetPublicId(product.datasheetPublicId ?? "");
    setEditing(product);
    setOpen(true);
  }

  async function save(values: StandaloneProductValues) {
    setSaving(true);
    try {
      const features = (values.features ?? "")
        .split(/[\n,]/)
        .map((feature) => feature.trim())
        .filter(Boolean);
      const data = {
        partNumber: values.partNumber,
        nsn: values.nsn || null,
        displayTitle: values.name,
        slug: values.slug,
        description: values.description,
        brandId: values.brandId || null,
        categoryId: values.categoryId || null,
        unitPrice: values.price,
        quantityAvailable: values.stock,
        tags: features,
        imageUrl: values.imageUrl || null,
        imagePublicId: imagePublicId || null,
        datasheetUrl: values.datasheetUrl || null,
        datasheetPublicId: datasheetPublicId || null,
      };
      if (editing) {
        const moved =
          values.websiteId && values.websiteId !== editing.websiteId ? values.websiteId : undefined;
        await updateProduct({
          id: editing.id,
          websiteId: moved,
          data: moved ? { ...data, websiteId: moved } : data,
        }).unwrap();
      } else {
        await createProduct({ websiteId: values.websiteId, data }).unwrap();
      }
      setOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Product updated" : "Product created",
          description: values.name,
        }),
      );
      setEditing(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save product",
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
      await deleteProduct(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Product deleted",
          description: `${target.name} was removed from ${websiteName(target.websiteId)}.`,
        }),
      );
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete product",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Product>[] = [
    {
      key: "product",
      header: "Product",
      cell: (product) => (
        <div>
          <p className="text-sm font-medium text-ink">{product.name}</p>
          <p className="text-xs text-muted">
            {product.partNumber}
            {product.nsn ? ` · NSN ${product.nsn}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "website",
      header: "Website",
      cell: (product) => (
        <span className="inline-flex items-center gap-1 text-xs text-muted">
          <Globe className="size-3.5" aria-hidden="true" />
          {websiteName(product.websiteId)}
        </span>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (product) => (
        <Badge tone="neutral">
          {product.categoryName ||
            allCategories.find((category) => category.id === product.categoryId)?.name ||
            "Uncategorised"}
        </Badge>
      ),
    },
    {
      key: "price",
      header: "Price",
      cell: (product) => (
        <span className="whitespace-nowrap text-sm text-ink">{formatCurrency(product.price)}</span>
      ),
    },
    {
      key: "stock",
      header: "Stock",
      cell: (product) => (
        <span
          className={
            product.stock < 20 ? "text-xs font-medium text-danger-700" : "text-xs text-muted"
          }
        >
          {product.stock} units
        </span>
      ),
    },
    {
      key: "created",
      header: "Added",
      cell: (product) => (
        <span className="whitespace-nowrap text-xs text-muted">
          {formatDate(product.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      cell: (product) => (
        <Dropdown
          ariaLabel={`Actions for ${product.name}`}
          align="right"
          buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          label={<MoreHorizontal className="size-4" aria-hidden="true" />}
        >
          {() => (
            <>
              <DropdownItem onClick={() => openEdit(product)} disabled={!canManage}>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
                Edit product
              </DropdownItem>
              <DropdownItem
                onClick={() => {
                  if (product.datasheetUrl) {
                    window.open(product.datasheetUrl, "_blank", "noopener,noreferrer");
                  } else {
                    dispatch(
                      pushToast({
                        tone: "info",
                        title: "No datasheet uploaded",
                        description: `Upload a datasheet PDF when editing ${product.name}.`,
                      }),
                    );
                  }
                }}
              >
                <Download className="size-4 text-muted" aria-hidden="true" />
                Download datasheet
              </DropdownItem>
              <DropdownItem
                danger
                disabled={!canManage}
                onClick={() => {
                  setTarget(product);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete product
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
        title="Products"
        description="Every product across all websites. Add, edit, move, or remove catalogue items without opening a specific website."
        eyebrow="CMS · Catalogue"
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            <Button
              onClick={openCreate}
              disabled={!canManage}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Add product
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Products"
          value={filtered.length}
          hint={`${products.length} loaded`}
          icon={Building2}
          tone="brand"
        />
        <StatCard
          label="Low stock"
          value={filtered.filter((product) => product.stock < 20).length}
          hint="Under 20 units"
          icon={Building2}
          tone="warning"
        />
        <StatCard
          label="Stock value"
          value={formatCurrency(stockValue)}
          hint="Price × stock"
          icon={Building2}
          tone="success"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card lg:flex-row lg:items-center">
        <div className="flex-1">
          <Input
            aria-label="Search products"
            placeholder="Search name, part number or NSN"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="lg:w-48">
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
              setCategoryFilter("");
              setPage(1);
            }}
          />
        </div>
        <div className="lg:w-48">
          <Select
            aria-label="Filter by category"
            placeholder="All categories"
            options={filterCategories.map((category) => ({
              value: category.id,
              label: category.name,
            }))}
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="lg:w-44">
          <Select
            aria-label="Filter by brand"
            placeholder="All brands"
            options={allBrands.map((brand) => ({ value: brand.id, label: brand.name }))}
            value={brandFilter}
            onChange={(event) => {
              setBrandFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load products.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading products…</p> : null}
      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(product) => product.id}
        caption="Products across all websites"
        emptyTitle="No products match"
        emptyDescription="Clear the filters or add a product to a website."
        emptyIcon={Building2}
        emptyAction={
          <Button variant="outline" onClick={openCreate} disabled={!canManage}>
            Add product
          </Button>
        }
        footer={
          <Pagination
            page={safePage}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            label="products"
          />
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit product" : "Add product"}
        description="Choose the website this product belongs to. Products can move between websites."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="global-product-form"
              loading={saving}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {editing ? "Save product" : "Create product"}
            </Button>
          </>
        }
      >
        <form
          id="global-product-form"
          onSubmit={form.handleSubmit(save)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Website"
              options={websites.map((website) => ({
                value: website.id,
                label: `${website.title} (${website.domain})`,
              }))}
              error={form.formState.errors.websiteId?.message}
              {...form.register("websiteId")}
              onChange={(event) => {
                const value = event.target.value;
                form.setValue("websiteId", value, { shouldValidate: true });
                const nextCategories = allCategories.filter(
                  (category) => category.websiteId === value,
                );
                const currentCategory = form.getValues("categoryId");
                if (!nextCategories.some((category) => category.id === currentCategory)) {
                  form.setValue("categoryId", nextCategories[0]?.id ?? "");
                }
              }}
            />
            <Input
              label="Slug"
              error={form.formState.errors.slug?.message}
              rightSlot={
                <button
                  type="button"
                  className="rounded bg-subtle px-1.5 py-1 text-[10px] font-medium text-muted hover:text-ink"
                  onClick={() =>
                    form.setValue("slug", slugify(form.getValues("partNumber")), {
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
              label="Part number"
              error={form.formState.errors.partNumber?.message}
              {...form.register("partNumber")}
            />
            <Input
              label="NSN"
              placeholder="Optional"
              error={form.formState.errors.nsn?.message}
              {...form.register("nsn")}
            />
            <Input
              label="Name"
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Price (USD)"
                type="number"
                step="0.01"
                min="0"
                error={form.formState.errors.price?.message}
                {...form.register("price", { valueAsNumber: true })}
              />
              <Input
                label="Stock"
                type="number"
                step="1"
                min="0"
                error={form.formState.errors.stock?.message}
                {...form.register("stock", { valueAsNumber: true })}
              />
            </div>
          </div>
          <Textarea
            label="Description"
            rows={3}
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Category (optional)"
              placeholder="Uncategorised"
              options={formCategories.map((category) => ({
                value: category.id,
                label: category.name,
              }))}
              error={form.formState.errors.categoryId?.message}
              {...form.register("categoryId")}
            />
            <Select
              label="Brand (optional)"
              placeholder="No brand"
              options={allBrands.map((brand) => ({ value: brand.id, label: brand.name }))}
              error={form.formState.errors.brandId?.message}
              {...form.register("brandId")}
            />
          </div>
          <Textarea
            label="Features"
            rows={3}
            hint="One feature per line, or separate with commas."
            {...form.register("features")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <FileUpload
              label="Product image"
              hint="JPG, PNG or WebP · max 2 MB"
              accept="image/png,image/jpeg,image/webp"
              maxSize={2 * 1024 * 1024}
              onSelect={async (file) => {
                if (!file) return;
                const data = new FormData();
                data.append("file", file);
                data.append("folder", "products");
                try {
                  const uploaded = await uploadFile(data).unwrap();
                  form.setValue("imageUrl", uploaded.url);
                  setImagePublicId(uploaded.publicId);
                  dispatch(pushToast({ tone: "success", title: "Product image uploaded" }));
                } catch (error) {
                  dispatch(
                    pushToast({
                      tone: "error",
                      title: "Product image upload failed",
                      description: apiErrorMessage(error),
                    }),
                  );
                }
              }}
            />
            <FileUpload
              label="Datasheet PDF"
              hint="PDF · max 10 MB"
              accept="application/pdf"
              maxSize={10 * 1024 * 1024}
              onSelect={async (file) => {
                if (!file) return;
                const data = new FormData();
                data.append("file", file);
                data.append("folder", "datasheets");
                try {
                  const uploaded = await uploadFile(data).unwrap();
                  form.setValue("datasheetUrl", uploaded.url);
                  setDatasheetPublicId(uploaded.publicId);
                  dispatch(pushToast({ tone: "success", title: "Datasheet uploaded" }));
                } catch (error) {
                  dispatch(
                    pushToast({
                      tone: "error",
                      title: "Datasheet upload failed",
                      description: apiErrorMessage(error),
                    }),
                  );
                }
              }}
            />
          </div>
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
        title={`Delete ${target?.name ?? "product"}?`}
        description="The product is removed from its website catalogue. This cannot be undone."
        confirmLabel="Delete product"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
