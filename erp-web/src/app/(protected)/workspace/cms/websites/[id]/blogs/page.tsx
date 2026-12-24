"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  BookOpen,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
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
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Textarea } from "@/components/ui/textarea";
import { type BlogValues, blogSchema } from "@/features/cms/schemas";
import { formatDate, slugify } from "@/lib/format";
import {
  useCreateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useGetBlogsQuery,
  useUpdateCmsResourceMutation,
  useUploadCmsFileMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Blog } from "@/types/api";

export default function WebsiteBlogsPage() {
  const { id } = useParams<{ id: string }>();
  const dispatch = useAppDispatch();
  const { data: blogs = [], isLoading, isError } = useGetBlogsQuery(id);
  const [createResource] = useCreateCmsResourceMutation();
  const [updateResource] = useUpdateCmsResourceMutation();
  const [deleteResource] = useDeleteCmsResourceMutation();
  const [uploadFile] = useUploadCmsFileMutation();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Blog | null>(null);
  const [saving, setSaving] = useState(false);
  const [cover, setCover] = useState<string | undefined>();
  const [coverPublicId, setCoverPublicId] = useState<string | undefined>();
  const [target, setTarget] = useState<Blog | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const form = useForm<BlogValues>({
    resolver: zodResolver(blogSchema),
    defaultValues: { title: "", slug: "", excerpt: "", content: "", status: "DRAFT" },
  });

  const filtered = blogs.filter((blog) => {
    const query = search.trim().toLowerCase();
    return !query || `${blog.title} ${blog.slug}`.toLowerCase().includes(query);
  });
  const published = blogs.filter((blog) => blog.status === "PUBLISHED").length;

  function openCreate() {
    form.reset({ title: "", slug: "", excerpt: "", content: "", status: "DRAFT" });
    setCover(undefined);
    setCoverPublicId(undefined);
    setEditing(null);
    setOpen(true);
  }

  function openEdit(blog: Blog) {
    form.reset({
      title: blog.title,
      slug: blog.slug,
      excerpt: blog.excerpt,
      content: blog.content,
      status: blog.status,
    });
    setCover(blog.coverUrl);
    setCoverPublicId(blog.coverPublicId);
    setEditing(blog);
    setOpen(true);
  }

  async function save(values: BlogValues) {
    setSaving(true);
    try {
      const data = {
        ...values,
        coverUrl: cover ?? null,
        coverPublicId: coverPublicId ?? null,
      };
      if (editing) {
        await updateResource({ websiteId: id, resource: "blogs", id: editing.id, data }).unwrap();
      } else {
        await createResource({ websiteId: id, resource: "blogs", data }).unwrap();
      }
      setOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Post updated" : "Post created",
          description: values.title,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save blog post",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(blog: Blog) {
    const next = blog.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    try {
      await updateResource({
        websiteId: id,
        resource: "blogs",
        id: blog.id,
        data: { status: next },
      }).unwrap();
      dispatch(
        pushToast({
          tone: "success",
          title: next === "PUBLISHED" ? "Post published" : "Post moved to draft",
          description: blog.title,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not change post status",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function remove() {
    if (!target) return;
    setDeleting(true);
    try {
      await deleteResource({ websiteId: id, resource: "blogs", id: target.id }).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Post deleted" }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete post",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Blog>[] = [
    {
      key: "title",
      header: "Post",
      cell: (blog) => (
        <div>
          <p className="text-sm font-medium text-ink">{blog.title}</p>
          <p className="line-clamp-1 text-xs text-muted">{blog.excerpt}</p>
        </div>
      ),
    },
    {
      key: "slug",
      header: "Slug",
      cell: (blog) => <code className="text-xs text-muted">/{blog.slug}</code>,
    },
    {
      key: "status",
      header: "Status",
      cell: (blog) => (
        <Badge tone={blog.status === "PUBLISHED" ? "success" : "warning"} dot>
          {blog.status.toLowerCase()}
        </Badge>
      ),
    },
    {
      key: "updated",
      header: "Updated",
      cell: (blog) => (
        <span className="whitespace-nowrap text-xs text-muted">{formatDate(blog.updatedAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      cell: (blog) => (
        <Dropdown
          ariaLabel={`Actions for ${blog.title}`}
          align="right"
          buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
          label={<MoreHorizontal className="size-4" aria-hidden="true" />}
        >
          {() => (
            <>
              <DropdownItem onClick={() => openEdit(blog)}>
                <Pencil className="size-4 text-muted" aria-hidden="true" />
                Edit post
              </DropdownItem>
              <DropdownItem onClick={() => togglePublish(blog)}>
                {blog.status === "PUBLISHED" ? (
                  <CheckCircle2 className="size-4 text-muted" aria-hidden="true" />
                ) : (
                  <Send className="size-4 text-muted" aria-hidden="true" />
                )}
                {blog.status === "PUBLISHED" ? "Move to draft" : "Publish now"}
              </DropdownItem>
              <DropdownItem
                danger
                onClick={() => {
                  setTarget(blog);
                  setDeleteOpen(true);
                }}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                Delete post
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
          label="Posts"
          value={blogs.length}
          hint="On this website"
          icon={BookOpen}
          tone="brand"
        />
        <StatCard
          label="Published"
          value={published}
          hint="Visible publicly"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Drafts"
          value={blogs.length - published}
          hint="Not public yet"
          icon={Pencil}
          tone="warning"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row">
        <div className="flex-1">
          <Input
            aria-label="Search posts"
            placeholder="Search posts"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
          New post
        </Button>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load blog posts.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading posts…</p> : null}
      <DataTable
        columns={columns}
        rows={filtered}
        getRowId={(blog) => blog.id}
        caption="Blog posts for this website"
        emptyTitle="No posts yet"
        emptyDescription="Write the first post for this site."
        emptyIcon={BookOpen}
        emptyAction={
          <Button variant="outline" onClick={openCreate}>
            New post
          </Button>
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit post" : "New post"}
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="blog-form" loading={saving}>
              {editing ? "Save post" : "Create post"}
            </Button>
          </>
        }
      >
        <form id="blog-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Title"
              error={form.formState.errors.title?.message}
              {...form.register("title")}
            />
            <Input
              label="Slug"
              error={form.formState.errors.slug?.message}
              rightSlot={
                <button
                  type="button"
                  className="rounded bg-subtle px-1.5 py-1 text-[10px] font-medium text-muted hover:text-ink"
                  onClick={() =>
                    form.setValue("slug", slugify(form.getValues("title")), {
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
            label="Excerpt"
            rows={2}
            error={form.formState.errors.excerpt?.message}
            {...form.register("excerpt")}
          />
          <Textarea
            label="Content"
            rows={8}
            error={form.formState.errors.content?.message}
            {...form.register("content")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Status"
              options={[
                { value: "DRAFT", label: "Draft" },
                { value: "PUBLISHED", label: "Published" },
              ]}
              error={form.formState.errors.status?.message}
              {...form.register("status")}
            />
            <FileUpload
              label="Cover image"
              hint="JPG, PNG or WebP · max 2 MB"
              accept="image/png,image/jpeg,image/webp"
              maxSize={2 * 1024 * 1024}
              value={cover}
              onSelect={async (file) => {
                if (!file) return;
                const data = new FormData();
                data.append("file", file);
                data.append("folder", "blogs");
                try {
                  const uploaded = await uploadFile(data).unwrap();
                  setCover(uploaded.url);
                  setCoverPublicId(uploaded.publicId);
                  dispatch(pushToast({ tone: "success", title: "Cover image uploaded" }));
                } catch (error) {
                  dispatch(
                    pushToast({
                      tone: "error",
                      title: "Cover upload failed",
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
        title={`Delete "${target?.title ?? "post"}"?`}
        description="The post is removed from the CMS and the public site."
        confirmLabel="Delete post"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
