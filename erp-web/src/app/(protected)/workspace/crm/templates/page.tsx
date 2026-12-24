"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Check,
  Copy,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { type TemplateValues, templateSchema } from "@/features/crm/schemas";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateTemplateMutation,
  useDeleteTemplateMutation,
  useGetTemplatesQuery,
  useGetWebsitesQuery,
  useSendEmailMutation,
  useUpdateTemplateMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Template } from "@/types/api";

function variablesIn(template: Template): string[] {
  const matches = `${template.subject} ${template.body}`.match(/\{\{\w+\}\}/g) ?? [];
  return [...new Set(matches)];
}

function departmentLabel(template: Template): string {
  if (template.isDefault) return "Default";
  if (template.department === "SALES") return "Sales";
  if (template.department === "PURCHASE") return "Purchase";
  return "All departments";
}

function Composer({ template, onClose }: { template: Template | null; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const { data: websites = [] } = useGetWebsitesQuery();
  const liveWebsites = websites.filter((website) => website.status === "LIVE");
  const [selectedWebsiteId, setSelectedWebsiteId] = useState("");
  const websiteId = liveWebsites.some((website) => website.id === selectedWebsiteId)
    ? selectedWebsiteId
    : (liveWebsites[0]?.id ?? "");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [sendEmail] = useSendEmailMutation();

  useEffect(() => {
    setRecipient("");
    setSubject(template?.subject ?? "");
    setBody(template?.body ?? "");
    setConfirmed(false);
    setError(undefined);
  }, [template]);

  async function send() {
    if (!websiteId) {
      setError("Choose the website to send from.");
      return;
    }
    if (!recipient.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
      setError("Enter a valid recipient email.");
      return;
    }
    if (!confirmed) {
      setError("Confirm you have reviewed the recipient and content.");
      return;
    }
    setError(undefined);
    setSending(true);
    try {
      await sendEmail({
        websiteId,
        to: recipient,
        subject,
        body,
        templateId: template?.id,
      }).unwrap();
      setSending(false);
      onClose();
      dispatch(pushToast({ tone: "success", title: "Email sent", description: `To ${recipient}` }));
    } catch (sendError) {
      setError(apiErrorMessage(sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      open={Boolean(template)}
      onClose={onClose}
      title="Send from template"
      description={template ? template.name : undefined}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button
            onClick={send}
            loading={sending}
            disabled={!confirmed}
            icon={<Send className="size-4" aria-hidden="true" />}
          >
            Send email
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Select
          label="Send from website"
          options={liveWebsites.map((website) => ({
            value: website.id,
            label: `${website.domain} · ${website.mailboxes.length} mailbox${website.mailboxes.length === 1 ? "" : "es"}`,
          }))}
          value={websiteId}
          onChange={(event) => setSelectedWebsiteId(event.target.value)}
          error={
            liveWebsites.length === 0 ? "No live website is available to send from." : undefined
          }
        />
        <Input
          label="Recipient"
          type="email"
          value={recipient}
          onChange={(event) => setRecipient(event.target.value)}
        />
        <Input
          label="Subject"
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
        />
        <Textarea
          label="Body"
          rows={12}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Checkbox
          id="confirm-send"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          label="I reviewed the recipient and content"
          description="Sending is disabled until this is checked. The button also locks while the request runs."
        />
        {error ? (
          <p role="alert" className="text-xs text-danger-700">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export default function TemplatesPage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: templates = [], isLoading, isError } = useGetTemplatesQuery();
  const [createTemplate, { isLoading: creating }] = useCreateTemplateMutation();
  const [updateTemplate, { isLoading: updating }] = useUpdateTemplateMutation();
  const [deleteTemplate, { isLoading: deleting }] = useDeleteTemplateMutation();
  const [composer, setComposer] = useState<Template | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [target, setTarget] = useState<Template | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [departmentFilter, setDepartmentFilter] = useState("");

  const canManage = can(currentUser.me, "crm.templates.manage");
  const form = useForm<TemplateValues>({
    resolver: zodResolver(templateSchema),
    defaultValues: { name: "", subject: "", body: "", department: "" },
  });

  if (!can(currentUser.me, "crm.templates.view")) {
    return (
      <AccessDenied
        title="Templates are not available"
        description="Your role does not include CRM templates."
      />
    );
  }

  const visible = templates.filter((template) => {
    if (!departmentFilter) return true;
    return template.department === departmentFilter || template.department === null;
  });

  function openCreate() {
    setEditing(null);
    form.reset({ name: "", subject: "", body: "", department: "" });
    setEditorOpen(true);
  }

  function openEdit(template: Template) {
    setEditing(template);
    form.reset({
      name: template.name,
      subject: template.subject,
      body: template.body,
      department: template.department ?? "",
    });
    setEditorOpen(true);
  }

  async function save(values: TemplateValues) {
    const payload = {
      name: values.name,
      subject: values.subject,
      body: values.body,
      department: values.department || null,
    };
    try {
      if (editing) {
        await updateTemplate({ id: editing.id, ...payload }).unwrap();
      } else {
        await createTemplate(payload).unwrap();
      }
      setEditorOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Template updated" : "Template created",
          description: values.name,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: editing ? "Could not update template" : "Could not create template",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function removeTemplate() {
    if (!target) return;
    try {
      await deleteTemplate(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Template deleted", description: target.name }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete template",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function copy(template: Template) {
    const text = `${template.subject}\n\n${template.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(template.id);
      setTimeout(() => setCopied(null), 2000);
      dispatch(
        pushToast({
          tone: "success",
          title: "Copied to clipboard",
          description: "Subject and body were copied from the saved template.",
        }),
      );
    } catch {
      dispatch(
        pushToast({
          tone: "error",
          title: "Clipboard is blocked",
          description: "Open the template in the composer and copy manually.",
        }),
      );
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Email templates"
        description="Saved templates from the database. Review every variable and recipient before sending."
        eyebrow="CRM"
        actions={
          <>
            <Badge tone="brand">{templates.length} templates</Badge>
            {canManage ? (
              <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
                New template
              </Button>
            ) : null}
          </>
        }
      />

      {templates.length > 0 ? (
        <div className="flex items-center justify-end">
          <div className="w-full sm:w-52">
            <Select
              aria-label="Filter templates by department"
              placeholder="All departments"
              options={[
                { value: "SALES", label: "Sales" },
                { value: "PURCHASE", label: "Purchase" },
              ]}
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            />
          </div>
        </div>
      ) : null}

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load templates.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading templates…</p> : null}
      {!isLoading && visible.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={templates.length === 0 ? "No templates yet" : "No templates match this filter"}
          description={
            templates.length === 0
              ? canManage
                ? "Create one to reuse replies."
                : "Ask a CRM admin to add a template."
              : "Choose another department or clear the filter."
          }
          action={
            canManage && templates.length === 0 ? (
              <Button variant="outline" onClick={openCreate}>
                Create a template
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {visible.map((template) => (
            <article
              key={template.id}
              className="flex flex-col rounded-xl border border-line bg-surface p-5 shadow-card"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex size-9 items-center justify-center rounded-lg bg-[var(--ds-accent-soft)] text-[var(--ds-accent)]">
                  <FileText className="size-4" aria-hidden="true" />
                </span>
                <div className="flex items-center gap-1.5">
                  <Badge tone={template.isDefault ? "brand" : "neutral"}>
                    {departmentLabel(template)}
                  </Badge>
                  {canManage ? (
                    <Dropdown
                      ariaLabel={`Actions for ${template.name}`}
                      align="right"
                      buttonClassName="flex size-7 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                      label={<MoreHorizontal className="size-4" aria-hidden="true" />}
                    >
                      {() => (
                        <>
                          <DropdownItem onClick={() => openEdit(template)}>
                            <Pencil className="size-4 text-muted" aria-hidden="true" />
                            Edit template
                          </DropdownItem>
                          <DropdownItem
                            danger
                            onClick={() => {
                              setTarget(template);
                              setDeleteOpen(true);
                            }}
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                            Delete template
                          </DropdownItem>
                        </>
                      )}
                    </Dropdown>
                  ) : null}
                </div>
              </div>
              <h2 className="mt-3 text-sm font-semibold text-ink">{template.name}</h2>
              <p className="mt-1 text-xs text-muted">{template.description}</p>

              <div className="mt-4 rounded-xl border border-line bg-subtle/60 p-3">
                <p className="text-xs font-medium text-muted">Subject</p>
                <p className="mt-0.5 text-sm font-medium text-ink">{template.subject}</p>
                <p className="mt-3 text-xs font-medium text-muted">Body</p>
                <p className="mt-0.5 line-clamp-6 whitespace-pre-line text-xs leading-relaxed text-muted">
                  {template.body}
                </p>
              </div>

              <div className="mt-3 flex flex-wrap gap-1">
                {variablesIn(template).map((variable) => (
                  <span
                    key={variable}
                    className="rounded-md bg-brand-50 px-1.5 py-0.5 font-mono text-[10px] text-brand-700"
                  >
                    {variable}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-1 items-end gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => copy(template)}
                  icon={
                    copied === template.id ? (
                      <Check className="size-4" aria-hidden="true" />
                    ) : (
                      <Copy className="size-4" aria-hidden="true" />
                    )
                  }
                >
                  {copied === template.id ? "Copied" : "Copy"}
                </Button>
                <Button
                  className="flex-1"
                  onClick={() => setComposer(template)}
                  icon={<Send className="size-4" aria-hidden="true" />}
                >
                  Send
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-xs text-muted">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden="true" />
        Template variables such as <span className="font-mono">{"{{contactName}}"}</span> are not
        automatically substituted. Review and replace them before sending.
      </div>

      <Composer template={composer} onClose={() => setComposer(null)} />

      <Modal
        open={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditing(null);
        }}
        title={editing ? "Edit template" : "New template"}
        description="Templates are available to everyone in CRM. Only admins can change them."
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setEditorOpen(false);
                setEditing(null);
              }}
              disabled={creating || updating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="template-form"
              loading={creating || updating}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {editing ? "Save changes" : "Create template"}
            </Button>
          </>
        }
      >
        <form
          id="template-form"
          onSubmit={form.handleSubmit(save)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Template name"
              placeholder="Quote follow-up"
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <Select
              label="Department"
              placeholder="All departments"
              options={[
                { value: "SALES", label: "Sales" },
                { value: "PURCHASE", label: "Purchase" },
              ]}
              error={form.formState.errors.department?.message}
              {...form.register("department")}
            />
          </div>
          <Input
            label="Subject"
            placeholder="Your quote from NegBuy"
            error={form.formState.errors.subject?.message}
            {...form.register("subject")}
          />
          <Textarea
            label="Body"
            rows={12}
            placeholder={"Hi {{contactName}},\n\nThank you for your enquiry…"}
            error={form.formState.errors.body?.message}
            {...form.register("body")}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setTarget(null);
        }}
        onConfirm={removeTemplate}
        loading={deleting}
        title={`Delete "${target?.name ?? "template"}"?`}
        description="The template is removed for everyone in CRM. Previously sent emails are not affected."
        confirmLabel="Delete template"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Could not complete this request. Check your connection and try again.";
}
