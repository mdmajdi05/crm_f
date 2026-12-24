"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Download,
  FileJson,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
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
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { type ProductValues, productImportListSchema, productSchema } from "@/features/cms/schemas";
import { formatCurrency, formatDate, slugify } from "@/lib/format";
import {
  useCreateProductMutation,
  useDeleteProductMutation,
  useGetBrandsQuery,
  useGetCategoriesQuery,
  useGetProductsQuery,
  useImportProductsMutation,
  useUpdateProductMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Product } from "@/types/api";

const PAGE_SIZE = 8;

export default function WebsiteProductsPage() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { data: products = [], isLoading, isError } = useGetProductsQuery(id);
  const { data: allCategories = [] } = useGetCategoriesQuery(id);
  const { data: allBrands = [] } = useGetBrandsQuery();
  const categories = allCategories;
  const linkedBrands = allBrands.filter((brand) => brand.websiteIds.includes(id));
  const brands = linkedBrands.length > 0 ? linkedBrands : allBrands;
  const [createProduct] = useCreateProductMutation();
  const [updateProduct] = useUpdateProductMutation();
  const [deleteProduct] = useDeleteProductMutation();
  const [importProducts] = useImportProductsMutation();
  const [uploadFile] = useUploadCmsFileMutation();
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Product | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState<string | undefined>();
  const [importing, setImporting] = useState(false);
  const [imagePublicId, setImagePublicId] = useState("");
  const [datasheetPublicId, setDatasheetPublicId] = useState("");

  const form = useForm<ProductValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      partNumber: "",
      nsn: "",
      name: "",
      slug: "",
      description: "",
      brandId: brands[0]?.id ?? "",
      categoryId: categories[0]?.id ?? "",
      price: 0,
      stock: 0,
      features: "",
      imageUrl: "",
      datasheetUrl: "",
    },
  });

  const filtered = products.filter((product) => {
    if (categoryFilter && product.categoryId !== categoryFilter) return false;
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
  const stockValue = products.reduce((sum, product) => sum + product.price * product.stock, 0);

  function openCreate() {
    form.reset({
      partNumber: "",
      nsn: "",
      name: "",
      slug: "",
      description: "",
      brandId: brands[0]?.id ?? "",
      categoryId: categories[0]?.id ?? "",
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

  async function save(values: ProductValues) {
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
        await updateProduct({ websiteId: id, id: editing.id, data }).unwrap();
      } else {
        await createProduct({ websiteId: id, data }).unwrap();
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

  async function runImport() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(importText);
    } catch {
      setImportError("That is not valid JSON.");
      return;
    }
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" && parsed !== null && "products" in parsed
        ? (parsed as { products: unknown }).products
        : null;
    const result = productImportListSchema.safeParse(list);
    if (!result.success) {
      setImportError(result.error.issues[0]?.message ?? "Check the product array.");
      return;
    }
    setImportError(undefined);
    setImporting(true);
    try {
      await importProducts({
        websiteId: id,
        products: result.data.map((item) => ({
          partNumber: item.partNumber,
          nsn: item.nsn,
          displayTitle: item.name,
          slug: slugify(item.partNumber),
          description: item.description ?? "",
          brandId: brands[0]?.id,
          categoryId: categories[0]?.id,
          unitPrice: item.price,
          quantityAvailable: item.stock,
        })),
      }).unwrap();
      setImportOpen(false);
      setImportText("");
      dispatch(
        pushToast({
          tone: "success",
          title: `${result.data.length} products imported`,
          description: "Products are now saved to the database.",
        }),
      );
    } catch (error) {
      setImportError(apiErrorMessage(error));
    } finally {
      setImporting(false);
    }
  }

  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      await deleteProduct({ websiteId: id, id: target.id }).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Product deleted" }));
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
      key: "brand",
      header: "Brand",
      cell: (product) => (
        <span className="text-xs text-muted">
          {brands.find((brand) => brand.id === product.brandId)?.name ?? "—"}
        </span>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (product) => (
        <Badge tone="neutral">
          {categories.find((category) => category.id === product.categoryId)?.name ??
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
              <DropdownItem onClick={() => openEdit(product)}>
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
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Products"
          value={products.length}
          hint="On this website"
          icon={Building2}
          tone="brand"
        />
        <StatCard
          label="Low stock"
          value={products.filter((product) => product.stock < 20).length}
          hint="Under 20 units"
          icon={Upload}
          tone="warning"
        />
        <StatCard
          label="Stock value"
          value={formatCurrency(stockValue)}
          hint="Price × stock"
          icon={Download}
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
        <div className="lg:w-52">
          <Select
            aria-label="Filter by category"
            placeholder="All categories"
            options={categories.map((category) => ({ value: category.id, label: category.name }))}
            value={categoryFilter}
            onChange={(event) => {
              setCategoryFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setImportText("");
              setImportError(undefined);
              setImportOpen(true);
            }}
            icon={<FileJson className="size-4" aria-hidden="true" />}
          >
            Import JSON
          </Button>
          <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
            Add product
          </Button>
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
        caption="Products for this website"
        emptyTitle="No products match"
        emptyDescription="Clear the filters or import a JSON array."
        emptyIcon={Building2}
        emptyAction={
          <Button variant="outline" onClick={openCreate}>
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
        description="Product information is saved to the catalogue database."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="product-form"
              loading={saving}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {editing ? "Save product" : "Create product"}
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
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
          </div>
          <Textarea
            label="Description"
            rows={3}
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Brand"
              options={brands.map((brand) => ({ value: brand.id, label: brand.name }))}
              error={form.formState.errors.brandId?.message}
              {...form.register("brandId")}
            />
            <Select
              label="Category"
              options={categories.map((category) => ({ value: category.id, label: category.name }))}
              error={form.formState.errors.categoryId?.message}
              {...form.register("categoryId")}
            />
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

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import products from JSON"
        description="Paste an array of products, or an object with a products array."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportOpen(false)} disabled={importing}>
              Cancel
            </Button>
            <Button
              onClick={runImport}
              loading={importing}
              icon={<Upload className="size-4" aria-hidden="true" />}
            >
              Import
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Textarea
            aria-label="Product JSON"
            rows={14}
            className="font-mono text-xs"
            placeholder='[{"partNumber":"...","name":"...","price":0,"stock":0}]'
            value={importText}
            onChange={(event) => {
              setImportText(event.target.value);
              setImportError(undefined);
            }}
          />
          {importError ? (
            <p role="alert" className="text-xs text-danger-700">
              {importError}
            </p>
          ) : null}
          <p className="text-xs text-muted">
            Imported products get the first brand and category, then can be edited individually.
          </p>
        </div>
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
        description="The product is removed from this website. Public pages would be revalidated."
        confirmLabel="Delete product"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
