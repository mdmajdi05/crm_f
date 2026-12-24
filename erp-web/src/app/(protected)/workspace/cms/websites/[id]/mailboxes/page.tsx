"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Inbox, Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { type MailboxValues, mailboxSchema } from "@/features/cms/schemas";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useGetEmailsQuery,
  useGetMailboxesQuery,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Mailbox } from "@/types/api";

export default function WebsiteMailboxesPage() {
  const { id } = useParams<{ id: string }>();
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: mailboxes = [], isLoading, isError } = useGetMailboxesQuery(id);
  const { data: inbound = [] } = useGetEmailsQuery({ websiteId: id });
  const [createResource] = useCreateCmsResourceMutation();
  const [deleteResource] = useDeleteCmsResourceMutation();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Mailbox | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const form = useForm<MailboxValues>({
    resolver: zodResolver(mailboxSchema),
    defaultValues: { address: "", type: "SALES" },
  });

  if (!can(currentUser.me, "cms.mailboxes")) {
    return (
      <AccessDenied
        title="Mailboxes need an explicit grant"
        description="Only a CMS admin (or super-admin) can connect receiving addresses to CRM. Ask a super-admin to grant cms.mailboxes."
      />
    );
  }

  const salesCount = mailboxes.filter((mailbox) => mailbox.type === "SALES").length;
  const purchaseCount = mailboxes.filter((mailbox) => mailbox.type === "PURCHASE").length;

  function openCreate() {
    form.reset({ address: "", type: "SALES" });
    setOpen(true);
  }

  async function save(values: MailboxValues) {
    setSaving(true);
    try {
      await createResource({
        websiteId: id,
        resource: "mailboxes",
        data: { address: values.address, department: values.type },
      }).unwrap();
      setOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Mailbox connected",
          description: `${values.address} now routes to the ${values.type.toLowerCase()} inbox.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not connect mailbox",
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
      await deleteResource({ websiteId: id, resource: "mailboxes", id: target.id }).unwrap();
      setDeleteOpen(false);
      dispatch(
        pushToast({
          tone: "info",
          title: "Mailbox disconnected",
          description: "New mail to that address will no longer reach the CRM.",
        }),
      );
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not disconnect mailbox",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Connected mailboxes"
          value={mailboxes.length}
          hint="Receiving inbound mail"
          icon={Inbox}
          tone="brand"
        />
        <StatCard
          label="Sales routing"
          value={salesCount}
          hint="Land in sales queues"
          icon={ArrowRight}
          tone="info"
        />
        <StatCard
          label="Purchase routing"
          value={purchaseCount}
          hint="Land in purchase queues"
          icon={ArrowRight}
          tone="warning"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <ShieldCheck className="size-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-semibold text-ink">Inbound routing</p>
            <p className="text-xs text-muted">
              New CRM email records can be associated with these routing addresses. {inbound.length}{" "}
              matching emails are in the inbox.
            </p>
          </div>
        </div>
        <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
          Connect mailbox
        </Button>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load mailbox settings.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading mailboxes…</p> : null}
      {!isLoading && mailboxes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-surface/60 p-10 text-center">
          <Inbox className="mx-auto size-6 text-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">No mailboxes connected</p>
          <p className="mt-1 text-xs text-muted">
            Connect an address before the CRM can receive enquiries for this website.
          </p>
          <Button className="mt-3" variant="outline" onClick={openCreate}>
            Connect mailbox
          </Button>
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {mailboxes.map((mailbox) => (
            <li
              key={mailbox.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-4 shadow-card"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{mailbox.address}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Badge tone={mailbox.type === "SALES" ? "brand" : "info"} dot>
                    {mailbox.type.toLowerCase()}
                  </Badge>
                  <span className="text-[11px] text-muted">CRM routing configured</span>
                </div>
                <p className="mt-2 text-xs text-muted">
                  Routes to the {mailbox.type.toLowerCase()} team queue. CRM admins can reassign
                  individual emails later.
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Disconnect ${mailbox.address}`}
                className="text-danger-700 hover:bg-danger-50"
                onClick={() => {
                  setTarget(mailbox);
                  setDeleteOpen(true);
                }}
                icon={<Trash2 className="size-4" aria-hidden="true" />}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}

      <p className="flex items-center gap-1.5 px-1 text-xs text-muted">
        <Lock className="size-3.5" aria-hidden="true" />
        Mailbox changes require the cms.mailboxes permission. HRMS and CRM admins cannot see this
        screen.
      </p>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Connect mailbox"
        description="Mail sent to this address will be classified and routed to a CRM department."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="mailbox-form" loading={saving}>
              Connect
            </Button>
          </>
        }
      >
        <form id="mailbox-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <Input
            label="Receiving address"
            type="email"
            placeholder="sales@example.com"
            error={form.formState.errors.address?.message}
            {...form.register("address")}
          />
          <Select
            label="Department"
            options={[
              { value: "SALES", label: "Sales" },
              { value: "PURCHASE", label: "Purchase" },
            ]}
            error={form.formState.errors.type?.message}
            {...form.register("type")}
          />
          <div className="rounded-xl border border-line bg-subtle/60 p-3 text-xs text-muted">
            This stores routing settings for CRM email records. It does not configure an external
            mail server.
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
        title={`Disconnect ${target?.address ?? "mailbox"}?`}
        description="New mail stops flowing into the CRM. Existing emails stay in the inbox."
        confirmLabel="Disconnect mailbox"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
