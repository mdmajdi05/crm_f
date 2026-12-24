"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Globe,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  RotateCcw,
  Send,
  ShieldX,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AssignEmailModal, type AssignTarget } from "@/features/crm/assign-email-modal";
import { type AddLeadValues, addLeadSchema } from "@/features/crm/schemas";
import { canViewEmail, LEAD_STATUSES, looksLikeEmail } from "@/lib/crm";
import { formatBytes, formatDateTime, relativeTime, titleCase } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  api,
  useBulkAssignEmailsMutation,
  useBulkLabelEmailsMutation,
  useCreateEmailReplyMutation,
  useCreateManualLeadMutation,
  useGetEmailQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
  useGetWebsitesQuery,
  useUpdateEmailMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { EmailLabel, LeadStatus } from "@/types/api";

const labelTone = {
  VALID: "success",
  SPAM: "danger",
  UNREVIEWED: "neutral",
} as const;

export function EmailDetailView({ id }: { id: string }) {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: record, isLoading, isError } = useGetEmailQuery(id);
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });
  const { data: teams = [] } = useGetTeamsQuery();
  const { data: websites = [] } = useGetWebsitesQuery();
  const [bulkAssignEmails] = useBulkAssignEmailsMutation();
  const [bulkLabelEmails] = useBulkLabelEmailsMutation();
  const [createEmailReply] = useCreateEmailReplyMutation();
  const [createManualLead] = useCreateManualLeadMutation();
  const [updateEmail] = useUpdateEmailMutation();
  const [checking, setChecking] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [addLeadOpen, setAddLeadOpen] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const me = currentUser.me;
  const canCaptureLead = can(me, "crm.emails.assign");
  const canReply = can(me, "crm.emails.view");

  const leadForm = useForm<AddLeadValues>({
    resolver: zodResolver(addLeadSchema),
    defaultValues: {
      contactName: "",
      company: "",
      email: "",
      phone: "",
      websiteId: record?.websiteId ?? "",
      department: record?.department ?? "SALES",
      notes: "",
    },
  });

  if (isLoading) {
    return <p className="py-12 text-center text-sm text-muted">Loading email…</p>;
  }

  if (isError || !record) {
    return (
      <EmptyState
        icon={Mail}
        title={isError ? "Could not load email" : "Email not found"}
        description={
          isError
            ? "Check your CRM access or connection and try again."
            : "It may have been deleted, or the link is out of date."
        }
        action={
          <Link href="/workspace/crm/emails">
            <Button variant="outline">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to inbox
            </Button>
          </Link>
        }
      />
    );
  }

  if (!canViewEmail(me, record)) {
    return (
      <AccessDenied
        title="You cannot open this email"
        description="Members only see emails assigned to them. Ask your team leader to reassign it."
      />
    );
  }

  const assignee = users.find((user) => user.id === record.assigneeId);
  const teamName = (teamId?: string) =>
    teams.find((team) => team.id === teamId)?.name ?? "Unassigned";
  const website = websites.find((item) => item.id === record.websiteId);
  const frameDoc = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" /><style>body{margin:0;padding:18px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#10244a}table{border-color:#dbe5f3}th,td{padding:6px 8px}</style></head><body>${record.bodyHtml}</body></html>`;

  async function setLabel(label: EmailLabel) {
    try {
      await bulkLabelEmails({ ids: [id], label }).unwrap();
      dispatch(
        pushToast({
          tone: label === "SPAM" ? "info" : "success",
          title: label === "UNREVIEWED" ? "Label reset" : `Marked ${label.toLowerCase()}`,
          description: record?.subject,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update email label",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function setLeadStatus(leadStatus: LeadStatus) {
    try {
      await updateEmail({ id, leadStatus }).unwrap();
      dispatch(
        pushToast({ tone: "success", title: `Lead status set to ${leadStatus.toLowerCase()}` }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update lead status",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function assign(target: AssignTarget) {
    setAssigning(true);
    try {
      await bulkAssignEmails({
        ids: [id],
        teamId: target.teamId,
        assigneeId: target.assigneeId,
      }).unwrap();
      setAssignOpen(false);
      dispatch(pushToast({ tone: "success", title: `Assigned to ${target.label}` }));
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not assign email",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setAssigning(false);
    }
  }

  async function sendReply() {
    if (!reply.trim()) return;
    if (!looksLikeEmail(record?.fromEmail ?? "")) {
      dispatch(
        pushToast({
          tone: "error",
          title: "No email address",
          description: "This lead has no email address on file. Call the phone number instead.",
        }),
      );
      return;
    }
    setChecking(true);
    try {
      await createEmailReply({ id, body: reply.trim() }).unwrap();
      setReply("");
      dispatch(
        pushToast({
          tone: "success",
          title: "Reply sent",
          description: "Your reply was emailed to the sender.",
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not send reply",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setChecking(false);
    }
  }

  async function downloadAttachment(attachmentId: string, name: string) {
    setDownloadingId(attachmentId);
    try {
      const result = await dispatch(
        api.endpoints.getEmailAttachmentUrl.initiate({ emailId: id, attachmentId }),
      ).unwrap();
      window.open(result.url, "_blank", "noopener,noreferrer");
      dispatch(
        pushToast({
          tone: "success",
          title: "Download link opened",
          description: `${name} · expires in ${Math.round(result.expiresInSeconds / 60)} min`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not download attachment",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDownloadingId(null);
    }
  }

  async function saveLead(values: AddLeadValues) {
    setSavingLead(true);
    try {
      await createManualLead({
        websiteId: values.websiteId,
        contactName: values.contactName,
        company: values.company,
        email: values.email || undefined,
        phone: values.phone || undefined,
        department: values.department,
        notes: values.notes,
      }).unwrap();
      setAddLeadOpen(false);
      leadForm.reset();
      dispatch(
        pushToast({
          tone: "success",
          title: "Lead captured",
          description: `${values.contactName} · ${values.company}`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not capture lead",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSavingLead(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/workspace/crm/emails">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Inbox
          </Button>
        </Link>
        <ChevronRight className="size-3.5 text-muted" aria-hidden="true" />
        <span className="truncate text-xs text-muted">{record.subject}</span>
      </div>

      <section className="rounded-xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={labelTone[record.label]} dot>
                {titleCase(record.label)}
              </Badge>
              <Badge tone={record.category === "LEAD" ? "brand" : "info"}>
                {titleCase(record.category)}
              </Badge>
              <Badge tone="neutral">{titleCase(record.department)}</Badge>
              <Badge tone="neutral">{record.websiteDomain}</Badge>
            </div>
            <h1 className="mt-3 text-balance font-display text-2xl leading-tight text-ink sm:text-3xl">
              {record.subject}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              From <span className="font-medium text-ink">{record.fromName}</span> &lt;
              {record.fromEmail}&gt; · {formatDateTime(record.receivedAt)} ·{" "}
              {relativeTime(record.receivedAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can(me, "crm.emails.label") ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLabel("VALID")}
                  icon={<CheckCircle2 className="size-4" aria-hidden="true" />}
                >
                  Valid
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLabel("SPAM")}
                  icon={<ShieldX className="size-4" aria-hidden="true" />}
                >
                  Spam
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setLabel("UNREVIEWED")}
                  icon={<RotateCcw className="size-4" aria-hidden="true" />}
                >
                  Reset
                </Button>
              </>
            ) : null}
            {can(me, "crm.emails.assign") ? (
              <Button
                size="sm"
                onClick={() => setAssignOpen(true)}
                icon={<UserPlus className="size-4" aria-hidden="true" />}
              >
                Assign
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="flex items-center gap-2 text-xs text-muted">
                <Mail className="size-4" aria-hidden="true" />
                Message
              </div>
              <span className="text-[11px] text-muted">Remote images blocked</span>
            </div>
            <iframe
              title={`Email content: ${record.subject}`}
              sandbox=""
              srcDoc={frameDoc}
              className="email-frame"
            />
          </section>

          {record.attachments.length > 0 ? (
            <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
                <Paperclip className="size-4 text-muted" aria-hidden="true" />
                Attachments
                <Badge tone="neutral">{record.attachments.length}</Badge>
              </div>
              <ul className="divide-y divide-line">
                {record.attachments.map((attachment) => (
                  <li key={attachment.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{attachment.name}</p>
                      <p className="text-xs text-muted">
                        {attachment.mime} · {formatBytes(attachment.size)}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={downloadingId === attachment.id}
                      icon={<Download className="size-4" aria-hidden="true" />}
                      onClick={() => void downloadAttachment(attachment.id, attachment.name)}
                    >
                      Download
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
              <MessageSquare className="size-4 text-muted" aria-hidden="true" />
              Replies
              <Badge tone="neutral">{record.replies.length}</Badge>
            </div>
            {record.replies.length > 0 ? (
              <ol className="space-y-3">
                {record.replies.map((item) => (
                  <li key={item.id} className="rounded-xl border border-line bg-subtle/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium text-ink">
                        <Avatar name={item.fromName} size="xs" />
                        {item.fromName}
                      </span>
                      <span className="text-[11px] text-muted">{formatDateTime(item.sentAt)}</span>
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-muted">{item.body}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">No replies yet.</p>
            )}

            {canReply ? (
              <div className="mt-4 border-t border-line pt-4">
                {looksLikeEmail(record.fromEmail) ? (
                  <>
                    <Textarea
                      aria-label="Write a reply"
                      rows={4}
                      placeholder="Write a reply to the sender…"
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                    />
                    <div className="mt-2 flex justify-end">
                      <Button
                        size="sm"
                        onClick={sendReply}
                        disabled={!reply.trim()}
                        loading={checking}
                        icon={<Send className="size-4" aria-hidden="true" />}
                      >
                        Send reply
                      </Button>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-muted">
                    This lead has no email address on file. Call the phone number to follow up
                    instead.
                  </p>
                )}
              </div>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
            <h2 className="text-sm font-semibold text-ink">Lead</h2>
            <div className="mt-3 space-y-3">
              {record.category === "LEAD" ? (
                <Select
                  label="Lead status"
                  options={LEAD_STATUSES.map((status) => ({
                    value: status,
                    label: titleCase(status),
                  }))}
                  value={record.leadStatus ?? "NEW"}
                  onChange={(event) => setLeadStatus(event.target.value as LeadStatus)}
                />
              ) : (
                <p className="text-xs text-muted">
                  This email is classified as {titleCase(record.category).toLowerCase()}, not a
                  lead.
                </p>
              )}
              {canCaptureLead ? (
                <>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      leadForm.setValue("websiteId", record.websiteId);
                      leadForm.setValue("department", record.department);
                      setAddLeadOpen(true);
                    }}
                    icon={<Plus className="size-4" aria-hidden="true" />}
                  >
                    Add lead
                  </Button>
                  <p className="text-xs text-muted">
                    Capture a lead that arrived by phone or in person. Category and department stay
                    editable by the backend.
                  </p>
                </>
              ) : (
                <p className="text-xs text-muted">
                  Only team leaders and admins can capture manual leads.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
            <h2 className="text-sm font-semibold text-ink">Owner</h2>
            <div className="mt-3 flex items-center gap-2.5">
              <Avatar name={assignee?.name ?? "Unassigned"} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">
                  {assignee?.name ?? "Unassigned"}
                </p>
                <p className="truncate text-xs text-muted">
                  {assignee ? teamName(assignee.teamId) : "Waiting for triage"}
                </p>
              </div>
            </div>
            <div className="mt-3 space-y-2 text-xs text-muted">
              <p className="flex items-center gap-2">
                <Users className="size-3.5" aria-hidden="true" />
                Team: {teamName(record.teamId)}
              </p>
              <p className="flex items-center gap-2">
                <Clock className="size-3.5" aria-hidden="true" />
                Received {relativeTime(record.receivedAt)}
              </p>
            </div>
            {record.assignmentHistory.length > 0 ? (
              <ol className="mt-3 space-y-2 border-t border-line pt-3">
                {record.assignmentHistory.map((event) => (
                  <li key={event.id} className="flex gap-2 text-xs">
                    <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand-500" />
                    <div>
                      <p className="text-ink">
                        Assigned to <span className="font-medium">{event.toName}</span>
                      </p>
                      <p className="text-muted">
                        {event.byName} · {formatDateTime(event.at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
          </section>

          <section className="rounded-xl border border-line bg-surface p-4 shadow-card">
            <h2 className="text-sm font-semibold text-ink">Contact</h2>
            <div className="mt-3 space-y-2.5 text-sm">
              <p className="flex items-center gap-2 text-muted">
                <Building2 className="size-4 shrink-0" aria-hidden="true" />
                {record.fromName}
              </p>
              <p className="flex items-center gap-2 text-muted">
                <Mail className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{record.fromEmail}</span>
              </p>
              <p className="flex items-center gap-2 text-muted">
                <Globe className="size-4 shrink-0" aria-hidden="true" />
                {website?.title ?? record.websiteDomain}
              </p>
              <p className="flex items-center gap-2 text-muted">
                <Phone className="size-4 shrink-0" aria-hidden="true" />
                {website?.phones[0] ?? "—"}
              </p>
            </div>
            <div className="mt-3 border-t border-line pt-3 text-xs text-muted">
              <p>
                To: <span className="text-ink">{record.toEmail}</span>
              </p>
              <p className="mt-1">
                Sanitised by the backend, then rendered inside a sandboxed iframe.
              </p>
            </div>
          </section>
        </aside>
      </div>

      <AssignEmailModal
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssign={assign}
        me={me}
        count={1}
        loading={assigning}
      />

      <Modal
        open={addLeadOpen}
        onClose={() => setAddLeadOpen(false)}
        title="Add a lead"
        description="For enquiries that did not arrive by email."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setAddLeadOpen(false)} disabled={savingLead}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-lead-form"
              loading={savingLead}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Capture lead
            </Button>
          </>
        }
      >
        <form
          id="add-lead-form"
          onSubmit={leadForm.handleSubmit(saveLead)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Contact name"
              error={leadForm.formState.errors.contactName?.message}
              {...leadForm.register("contactName")}
            />
            <Input
              label="Company"
              error={leadForm.formState.errors.company?.message}
              {...leadForm.register("company")}
            />
            <Input
              label="Email"
              type="email"
              placeholder="Optional"
              error={leadForm.formState.errors.email?.message}
              {...leadForm.register("email")}
            />
            <Input
              label="Phone"
              error={leadForm.formState.errors.phone?.message}
              {...leadForm.register("phone")}
            />
            <Select
              label="Website"
              options={websites.map((item) => ({ value: item.id, label: item.domain }))}
              error={leadForm.formState.errors.websiteId?.message}
              {...leadForm.register("websiteId")}
            />
            <Select
              label="Department"
              options={[
                { value: "SALES", label: "Sales" },
                { value: "PURCHASE", label: "Purchase" },
              ]}
              error={leadForm.formState.errors.department?.message}
              {...leadForm.register("department")}
            />
          </div>
          <Textarea
            label="Notes"
            rows={3}
            placeholder="What did they ask for? Quantity, part numbers, deadline…"
            error={leadForm.formState.errors.notes?.message}
            {...leadForm.register("notes")}
          />
        </form>
      </Modal>
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
