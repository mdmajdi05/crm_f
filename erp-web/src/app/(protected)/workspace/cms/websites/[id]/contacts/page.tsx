"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AtSign,
  Building2,
  Link2,
  Mail,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  Plus,
  Trash2,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { StatCard } from "@/components/ui/stat-card";
import { type ContactValues, contactSchema } from "@/features/cms/schemas";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useGetAddressesQuery,
  useGetContactsQuery,
  useGetSocialsQuery,
  useUpdateCmsResourceMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Contact, ContactKind } from "@/types/api";

const KIND_TONE: Record<ContactKind, BadgeTone> = {
  EMAIL: "brand",
  PHONE: "info",
  ADDRESS: "neutral",
  SOCIAL: "success",
};

const KIND_ICON = {
  EMAIL: AtSign,
  PHONE: Phone,
  ADDRESS: MapPin,
  SOCIAL: Link2,
} as const;

const RESOURCE_FOR_KIND: Record<ContactKind, string> = {
  EMAIL: "contacts",
  PHONE: "contacts",
  ADDRESS: "addresses",
  SOCIAL: "socials",
};

const EMPTY_FORM: ContactValues = {
  kind: "EMAIL",
  label: "",
  value: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
};

export default function WebsiteContactsPage() {
  const { id } = useParams<{ id: string }>();
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const { data: contactPoints = [], isLoading: contactsLoading, isError } = useGetContactsQuery(id);
  const { data: socials = [], isLoading: socialsLoading } = useGetSocialsQuery(id);
  const { data: addresses = [], isLoading: addressesLoading } = useGetAddressesQuery(id);
  const [createResource] = useCreateCmsResourceMutation();
  const [updateResource] = useUpdateCmsResourceMutation();
  const [deleteResource] = useDeleteCmsResourceMutation();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [saving, setSaving] = useState(false);
  const [target, setTarget] = useState<Contact | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = can(currentUser.me, "cms.manage");
  const isLoading = contactsLoading || socialsLoading || addressesLoading;

  const contacts: Contact[] = [
    ...contactPoints,
    ...socials.map((social) => ({
      id: social.id,
      websiteId: id,
      label: social.platform,
      kind: "SOCIAL" as const,
      value: social.url,
    })),
    ...addresses.map((address) => ({
      id: address.id,
      websiteId: id,
      label: address.label || "Address",
      kind: "ADDRESS" as const,
      value: address.formatted,
    })),
  ];

  const form = useForm<ContactValues>({
    resolver: zodResolver(contactSchema),
    defaultValues: EMPTY_FORM,
  });

  const kind = form.watch("kind");

  const counts = {
    EMAIL: contacts.filter((contact) => contact.kind === "EMAIL").length,
    PHONE: contacts.filter((contact) => contact.kind === "PHONE").length,
    ADDRESS: contacts.filter((contact) => contact.kind === "ADDRESS").length,
    SOCIAL: contacts.filter((contact) => contact.kind === "SOCIAL").length,
  };

  function openCreate() {
    form.reset(EMPTY_FORM);
    setEditing(null);
    setOpen(true);
  }

  function openEdit(contact: Contact) {
    if (contact.kind === "ADDRESS") {
      const address = addresses.find((item) => item.id === contact.id);
      form.reset({
        ...EMPTY_FORM,
        kind: "ADDRESS",
        label: address?.label ?? "",
        line1: address?.line1 ?? "",
        line2: address?.line2 ?? "",
        city: address?.city ?? "",
        state: address?.state ?? "",
        postalCode: address?.postalCode ?? "",
        country: address?.country ?? "",
      });
    } else if (contact.kind === "SOCIAL") {
      const social = socials.find((item) => item.id === contact.id);
      form.reset({
        ...EMPTY_FORM,
        kind: "SOCIAL",
        label: social?.platform ?? contact.label,
        value: social?.url ?? contact.value,
      });
    } else {
      form.reset({
        ...EMPTY_FORM,
        kind: contact.kind,
        label: contact.label,
        value: contact.value,
      });
    }
    setEditing(contact);
    setOpen(true);
  }

  async function save(values: ContactValues) {
    setSaving(true);
    try {
      const resource = RESOURCE_FOR_KIND[values.kind];
      let data: Record<string, unknown>;
      if (values.kind === "ADDRESS") {
        data = {
          label: values.label,
          line1: values.line1,
          line2: values.line2 || null,
          city: values.city,
          state: values.state || null,
          postalCode: values.postalCode || null,
          country: values.country,
        };
      } else if (values.kind === "SOCIAL") {
        data = { platform: values.label, url: values.value };
      } else {
        data = { type: values.kind, label: values.label, value: values.value };
      }

      if (editing) {
        // Type/platform cannot be changed across resources; the resource is fixed by the record.
        const editResource = RESOURCE_FOR_KIND[editing.kind];
        await updateResource({
          websiteId: id,
          resource: editResource,
          id: editing.id,
          data,
        }).unwrap();
      } else {
        await createResource({ websiteId: id, resource, data }).unwrap();
      }
      setOpen(false);
      setEditing(null);
      dispatch(
        pushToast({
          tone: "success",
          title: editing ? "Contact updated" : "Contact added",
          description: values.kind === "ADDRESS" ? values.label : values.value,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not save contact",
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
      await deleteResource({
        websiteId: id,
        resource: RESOURCE_FOR_KIND[target.kind],
        id: target.id,
      }).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Contact removed" }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not remove contact",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Contact>[] = [
    {
      key: "kind",
      header: "Type",
      cell: (contact) => {
        const Icon = KIND_ICON[contact.kind];
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted">
            <Icon className="size-3.5" aria-hidden="true" />
            {contact.kind.toLowerCase()}
          </span>
        );
      },
    },
    {
      key: "label",
      header: "Label",
      cell: (contact) => (
        <div>
          <p className="text-sm font-medium text-ink">{contact.label}</p>
          <Badge tone={KIND_TONE[contact.kind]}>{contact.kind}</Badge>
        </div>
      ),
    },
    {
      key: "value",
      header: "Value",
      cell: (contact) => (
        <span className="block max-w-md break-words text-sm text-muted">{contact.value}</span>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            headerClassName: "text-right",
            className: "text-right",
            cell: (contact: Contact) => (
              <Dropdown
                ariaLabel={`Actions for ${contact.label}`}
                align="right"
                buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                label={<MoreHorizontal className="size-4" aria-hidden="true" />}
              >
                {() => (
                  <>
                    <DropdownItem onClick={() => openEdit(contact)}>
                      <Pencil className="size-4 text-muted" aria-hidden="true" />
                      Edit contact
                    </DropdownItem>
                    <DropdownItem
                      danger
                      onClick={() => {
                        setTarget(contact);
                        setDeleteOpen(true);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Remove contact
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
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Email addresses"
          value={counts.EMAIL}
          hint="Published on the site"
          icon={Mail}
          tone="brand"
        />
        <StatCard
          label="Phone numbers"
          value={counts.PHONE}
          hint="Reachable in office hours"
          icon={Phone}
          tone="info"
        />
        <StatCard
          label="Addresses"
          value={counts.ADDRESS}
          hint="Visiting and shipping"
          icon={Building2}
          tone="neutral"
        />
        <StatCard
          label="Social links"
          value={counts.SOCIAL}
          hint="Verified profiles"
          icon={Link2}
          tone="success"
        />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center sm:justify-between">
        <p className="px-1 text-xs text-muted">
          Contacts appear in the public site footer and contact page. Emails here are display
          addresses; receiving mailboxes are managed separately.
        </p>
        {canManage ? (
          <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
            Add contact
          </Button>
        ) : (
          <Badge tone="neutral">Read-only for your role</Badge>
        )}
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load contacts.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading contacts…</p> : null}
      <DataTable
        columns={columns}
        rows={contacts}
        getRowId={(contact) => contact.id}
        caption="Contact channels for this website"
        emptyTitle="No contact channels yet"
        emptyDescription="Add an email address, phone number, office address or social profile."
        emptyIcon={Mail}
        emptyAction={
          canManage ? (
            <Button variant="outline" onClick={openCreate}>
              Add contact
            </Button>
          ) : undefined
        }
      />

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit contact" : "Add contact"}
        description="Use a label the public can understand, for example “Sales – EMEA”."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="contact-form" loading={saving}>
              {editing ? "Save contact" : "Add contact"}
            </Button>
          </>
        }
      >
        <form id="contact-form" onSubmit={form.handleSubmit(save)} className="space-y-4" noValidate>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Type</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(KIND_TONE) as ContactKind[]).map((item) => (
                <label
                  key={item}
                  className="flex cursor-pointer items-center justify-center rounded-xl border border-line px-3 py-2 text-xs font-medium text-muted has-checked:border-brand-500 has-checked:bg-brand-50 has-checked:text-brand-700"
                >
                  <input
                    type="radio"
                    value={item}
                    disabled={Boolean(editing)}
                    className="sr-only"
                    {...form.register("kind")}
                  />
                  {item.toLowerCase()}
                </label>
              ))}
            </div>
            {form.formState.errors.kind?.message ? (
              <p role="alert" className="mt-1 text-xs text-danger-700">
                {form.formState.errors.kind.message}
              </p>
            ) : null}
          </div>
          <Input
            label={kind === "SOCIAL" ? "Platform" : "Label"}
            placeholder={
              kind === "SOCIAL" ? "LinkedIn" : kind === "ADDRESS" ? "Head office" : "Sales – EMEA"
            }
            error={form.formState.errors.label?.message}
            {...form.register("label")}
          />
          {kind === "ADDRESS" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Address line 1"
                  placeholder="Unit 14, Business Park"
                  error={form.formState.errors.line1?.message}
                  {...form.register("line1")}
                />
              </div>
              <Input
                label="Address line 2"
                placeholder="Optional"
                error={form.formState.errors.line2?.message}
                {...form.register("line2")}
              />
              <Input
                label="City"
                placeholder="Manchester"
                error={form.formState.errors.city?.message}
                {...form.register("city")}
              />
              <Input
                label="State / region"
                placeholder="Optional"
                error={form.formState.errors.state?.message}
                {...form.register("state")}
              />
              <Input
                label="Postal code"
                placeholder="Optional"
                error={form.formState.errors.postalCode?.message}
                {...form.register("postalCode")}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Country"
                  placeholder="United Kingdom"
                  error={form.formState.errors.country?.message}
                  {...form.register("country")}
                />
              </div>
            </div>
          ) : (
            <Input
              label={kind === "SOCIAL" ? "Profile URL" : "Value"}
              placeholder={
                kind === "PHONE"
                  ? "+44 20 7946 0200"
                  : kind === "SOCIAL"
                    ? "https://linkedin.com/company/example"
                    : "sales@example.com"
              }
              error={form.formState.errors.value?.message}
              {...form.register("value")}
            />
          )}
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
        title={`Remove ${target?.label ?? "contact"}?`}
        description="The channel disappears from the public contact page after the next build."
        confirmLabel="Remove contact"
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
