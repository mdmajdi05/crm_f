"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Ban,
  CheckCircle2,
  Copy,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem, DropdownSeparator } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { type CreateUserValues, createUserSchema } from "@/features/admin/schema";
import { can, isSuperAdmin } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateUserMutation,
  useGetTeamsQuery,
  useGetUsersQuery,
  useResendUserInviteMutation,
  useUpdateUserMembershipsMutation,
  useUpdateUserMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { ModuleKey, Role, User } from "@/types/api";

const PAGE_SIZE = 8;
const MODULES: ModuleKey[] = ["HRMS", "CMS", "CRM"];

const roleTone: Record<Role, "brand" | "success" | "info" | "warning" | "neutral"> = {
  SUPER_ADMIN: "brand",
  ADMIN: "info",
  DEVELOPER: "success",
  TEAM_LEADER: "warning",
  MEMBER: "neutral",
};

function roleLabel(role: Role): string {
  return role.replace("_", " ").toLowerCase();
}

const statusTone = {
  ACTIVE: "success",
  INVITED: "warning",
  SUSPENDED: "danger",
} as const;

type Membership = { module: ModuleKey; role: "ADMIN" | "TEAM_LEADER" | "MEMBER" };
type MembershipDraft = Record<ModuleKey, { enabled: boolean; role: Membership["role"] }>;

const MODULE_ROLES: Membership["role"][] = ["ADMIN", "TEAM_LEADER", "MEMBER"];

function draftFromMemberships(memberships: Membership[] | undefined): MembershipDraft {
  const draft: MembershipDraft = {
    HRMS: { enabled: false, role: "MEMBER" },
    CMS: { enabled: false, role: "ADMIN" },
    CRM: { enabled: false, role: "MEMBER" },
  };
  for (const membership of memberships ?? []) {
    draft[membership.module] = { enabled: true, role: membership.role };
  }
  return draft;
}

export function UsersView() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const isSuper = isSuperAdmin(currentUser.me);
  const canCrm = can(currentUser.me, "crm.users.manage");
  // Only a super-admin can list every module; CRM admins are scoped to CRM staff by the API.
  const canAll = isSuper;
  const {
    data: users = [],
    isLoading,
    isError,
  } = useGetUsersQuery(canAll ? undefined : { module: "CRM" });
  const { data: teams = [] } = useGetTeamsQuery();
  const [createUser] = useCreateUserMutation();
  const [updateUser] = useUpdateUserMutation();
  const [updateMemberships, { isLoading: savingAccess }] = useUpdateUserMembershipsMutation();
  const [resendInvite] = useResendUserInviteMutation();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<User | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [accessTarget, setAccessTarget] = useState<User | null>(null);
  const [accessDraft, setAccessDraft] = useState<MembershipDraft>(() => draftFromMemberships([]));

  const form = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      name: "",
      email: "",
      role: canAll ? "ADMIN" : "TEAM_LEADER",
      modules: [],
      teamId: "",
    },
  });
  const role = form.watch("role");
  const selectedModules = form.watch("modules") ?? [];
  const isModuleRole = role === "ADMIN" || role === "DEVELOPER";

  if (!canAll && !canCrm) {
    return (
      <AccessDenied
        title="User management is restricted"
        description="Only a super-admin or a CRM admin can invite and manage users."
      />
    );
  }

  const scopedUsers = canAll
    ? users
    : users.filter((user) =>
        user.memberships && user.memberships.length > 0
          ? user.memberships.some(
              (membership) =>
                membership.module === "CRM" &&
                (membership.role === "TEAM_LEADER" || membership.role === "MEMBER"),
            )
          : (user.role === "TEAM_LEADER" || user.role === "MEMBER") && user.modules.includes("CRM"),
      );

  const filtered = (() => {
    const query = search.trim().toLowerCase();
    return scopedUsers.filter((user) => {
      if (query && !`${user.name} ${user.email}`.toLowerCase().includes(query)) return false;
      if (roleFilter && user.role !== roleFilter) return false;
      if (statusFilter && user.status !== statusFilter) return false;
      return true;
    });
  })();

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function openCreate() {
    form.reset({
      name: "",
      email: "",
      role: canAll ? "ADMIN" : "TEAM_LEADER",
      modules: [],
      teamId: "",
    });
    setCreateOpen(true);
  }

  async function onCreate(values: CreateUserValues) {
    setCreating(true);
    const memberships =
      values.role === "TEAM_LEADER"
        ? [{ module: "CRM" as const, role: "TEAM_LEADER" as const }]
        : values.role === "MEMBER"
          ? [{ module: "CRM" as const, role: "MEMBER" as const }]
          : (values.modules ?? []).map((module) => ({ module, role: "ADMIN" as const }));
    try {
      await createUser({
        name: values.name,
        email: values.email,
        memberships,
        isDeveloper: values.role === "DEVELOPER",
        teamId: values.teamId || undefined,
      }).unwrap();
      setCreateOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Invite sent",
          description: `${values.name} will set their password from the OTP email.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not invite user",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setCreating(false);
    }
  }

  async function resend(user: User) {
    try {
      await resendInvite(user.id).unwrap();
      dispatch(pushToast({ tone: "success", title: `Invite re-sent to ${user.email}` }));
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not resend invite",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function toggleSuspend() {
    if (!target) return;
    setSuspending(true);
    try {
      const status = target.status === "SUSPENDED" ? "ACTIVE" : "DISABLED";
      await updateUser({ id: target.id, status }).unwrap();
      setSuspendOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title:
            target.status === "SUSPENDED"
              ? `${target.name} reactivated`
              : `${target.name} suspended`,
        }),
      );
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update user status",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setSuspending(false);
    }
  }

  async function saveAccess() {
    if (!accessTarget) return;
    const allowedModules: ModuleKey[] = isSuper ? MODULES : ["CRM"];
    const memberships = allowedModules
      .filter((module) => accessDraft[module].enabled)
      .map((module) => ({ module, role: accessDraft[module].role }));
    if (memberships.length === 0) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Choose at least one module",
          description: "A user needs at least one module grant.",
        }),
      );
      return;
    }
    if (!isSuper && memberships.some((membership) => membership.role === "ADMIN")) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Only a super-admin can grant admin",
          description: "Choose team leader or member for CRM staff.",
        }),
      );
      return;
    }
    try {
      await updateMemberships({ id: accessTarget.id, memberships }).unwrap();
      dispatch(
        pushToast({
          tone: "success",
          title: `${accessTarget.name}'s access updated`,
          description: memberships
            .map((membership) => `${membership.module} · ${membership.role.toLowerCase()}`)
            .join(", "),
        }),
      );
      setAccessTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update access",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      dispatch(pushToast({ tone: "success", title: "Email copied", description: email }));
    } catch {
      dispatch(
        pushToast({
          tone: "error",
          title: "Clipboard is blocked",
          description: "Copy the address manually.",
        }),
      );
    }
  }

  const columns: Column<User>[] = [
    {
      key: "user",
      header: "User",
      cell: (user) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={user.name} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      cell: (user) => <Badge tone={roleTone[user.role]}>{roleLabel(user.role)}</Badge>,
    },
    {
      key: "modules",
      header: "Modules",
      cell: (user) => (
        <div className="flex flex-wrap gap-1">
          {user.modules.length > 0 ? (
            user.modules.map((module) => (
              <Badge key={module} tone={module === "CRM" ? "brand" : "neutral"}>
                {module}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-muted">—</span>
          )}
        </div>
      ),
    },
    {
      key: "team",
      header: "Team",
      cell: (user) => (
        <span className="text-xs text-muted">
          {user.teamId ? (teams.find((team) => team.id === user.teamId)?.name ?? "—") : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (user) => (
        <Badge tone={statusTone[user.status]} dot>
          {user.status.toLowerCase()}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      cell: (user) => {
        const isSelf = user.id === currentUser.me.id;
        const canEditAccess =
          isSuper ||
          (canCrm &&
            !(user.memberships ?? []).some((membership) => membership.role === "ADMIN") &&
            !["SUPER_ADMIN", "DEVELOPER"].includes(user.role));
        return (
          <Dropdown
            ariaLabel={`Actions for ${user.name}`}
            align="right"
            buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
            label={<MoreHorizontal className="size-4" aria-hidden="true" />}
          >
            {() => (
              <>
                <DropdownItem onClick={() => void copyEmail(user.email)}>
                  <Copy className="size-4 text-muted" aria-hidden="true" />
                  Copy email
                </DropdownItem>
                {user.status === "INVITED" ? (
                  <DropdownItem onClick={() => resend(user)}>
                    <RotateCcw className="size-4 text-muted" aria-hidden="true" />
                    Resend invite
                  </DropdownItem>
                ) : null}
                {canEditAccess ? (
                  <DropdownItem
                    onClick={() => {
                      setAccessTarget(user);
                      setAccessDraft(draftFromMemberships(user.memberships));
                    }}
                  >
                    <ShieldCheck className="size-4 text-muted" aria-hidden="true" />
                    Edit access
                  </DropdownItem>
                ) : null}
                {user.status !== "INVITED" && !isSelf ? (
                  <>
                    <DropdownSeparator />
                    <DropdownItem
                      danger={user.status !== "SUSPENDED"}
                      onClick={() => {
                        setTarget(user);
                        setSuspendOpen(true);
                      }}
                    >
                      {user.status === "SUSPENDED" ? (
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                      ) : (
                        <Ban className="size-4" aria-hidden="true" />
                      )}
                      {user.status === "SUSPENDED" ? "Reactivate user" : "Suspend user"}
                    </DropdownItem>
                  </>
                ) : null}
              </>
            )}
          </Dropdown>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users"
        description={
          canAll
            ? "Create admins, developers, team leaders and members. Invites are OTP-based; creators never type a password."
            : "Create and manage CRM team leaders and members. Admins are created by a super-admin."
        }
        eyebrow="Administration"
        actions={
          <>
            <Badge tone="brand">
              <ShieldCheck className="size-3" aria-hidden="true" />
              {canAll ? "Super-admin scope" : "CRM scope"}
            </Badge>
            <Button onClick={openCreate} icon={<UserPlus className="size-4" aria-hidden="true" />}>
              Create user
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Users in scope"
          value={scopedUsers.length}
          hint={canAll ? "All modules" : "CRM leaders and members"}
          icon={Users}
          tone="brand"
        />
        <StatCard
          label="Active"
          value={scopedUsers.filter((user) => user.status === "ACTIVE").length}
          hint="Can sign in today"
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="Invites pending"
          value={scopedUsers.filter((user) => user.status === "INVITED").length}
          hint="Waiting for OTP and password"
          icon={UserPlus}
          tone="warning"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card sm:flex-row sm:items-center">
        <div className="flex-1">
          <Input
            placeholder="Search name or email"
            aria-label="Search users"
            leftIcon={<Search className="size-4" aria-hidden="true" />}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="sm:w-44">
          <Select
            aria-label="Filter by role"
            placeholder="All roles"
            options={[
              { value: "ADMIN", label: "Admin" },
              { value: "DEVELOPER", label: "Developer" },
              { value: "TEAM_LEADER", label: "Team leader" },
              { value: "MEMBER", label: "Member" },
            ]}
            value={roleFilter}
            onChange={(event) => {
              setRoleFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="sm:w-40">
          <Select
            aria-label="Filter by status"
            placeholder="All statuses"
            options={[
              { value: "ACTIVE", label: "Active" },
              { value: "INVITED", label: "Invited" },
              { value: "SUSPENDED", label: "Suspended" },
            ]}
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load users.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading users…</p> : null}
      <DataTable
        columns={columns}
        rows={pageRows}
        getRowId={(user) => user.id}
        caption="Users in scope"
        emptyTitle="No users match those filters"
        emptyDescription="Adjust the search or create a new user."
        emptyAction={
          <Button variant="outline" onClick={openCreate}>
            Create user
          </Button>
        }
        footer={
          <Pagination
            page={safePage}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            label="users"
          />
        }
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create user"
        description="An invite OTP is sent. The user sets their own password."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-user-form"
              loading={creating}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Send invite
            </Button>
          </>
        }
      >
        <form
          id="create-user-form"
          onSubmit={form.handleSubmit(onCreate)}
          className="space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Full name"
              placeholder="Jordan Lee"
              error={form.formState.errors.name?.message}
              {...form.register("name")}
            />
            <Input
              label="Work email"
              type="email"
              placeholder="jordan.lee@company.example"
              error={form.formState.errors.email?.message}
              {...form.register("email")}
            />
          </div>

          <Select
            label="Role"
            options={
              canAll
                ? [
                    { value: "ADMIN", label: "Admin (module access)" },
                    { value: "DEVELOPER", label: "Developer (multiple modules)" },
                    { value: "TEAM_LEADER", label: "Team leader (CRM)" },
                    { value: "MEMBER", label: "Member (CRM)" },
                  ]
                : [
                    { value: "TEAM_LEADER", label: "Team leader (CRM)" },
                    { value: "MEMBER", label: "Member (CRM)" },
                  ]
            }
            error={form.formState.errors.role?.message}
            {...form.register("role")}
          />

          {isModuleRole ? (
            <fieldset className="rounded-xl border border-line p-3">
              <legend className="px-1 text-sm font-medium text-ink">Module grants</legend>
              <p className="mb-3 text-xs text-muted">
                Admins only see the modules selected here. CMS screens need a CMS grant.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {MODULES.map((module) => (
                  <Checkbox
                    key={module}
                    id={`module-${module}`}
                    label={module}
                    value={module}
                    defaultChecked={selectedModules.includes(module)}
                    {...form.register("modules")}
                  />
                ))}
              </div>
              {form.formState.errors.modules?.message ? (
                <p role="alert" className="mt-2 text-xs text-danger-700">
                  {form.formState.errors.modules.message}
                </p>
              ) : null}
            </fieldset>
          ) : (
            <Select
              label="Team"
              placeholder="Choose a team"
              options={teams.map((team) => ({
                value: team.id,
                label: `${team.name} (${team.type.toLowerCase()})`,
              }))}
              error={form.formState.errors.teamId?.message}
              {...form.register("teamId")}
            />
          )}

          <div className="rounded-xl border border-line bg-subtle/60 p-3 text-xs text-muted">
            <p className="font-medium text-ink">What happens next</p>
            <ol className="mt-1.5 list-decimal space-y-0.5 pl-4">
              <li>An invite OTP is emailed, valid for 10 minutes.</li>
              <li>The user verifies the code and sets a password.</li>
              <li>They land on the catalog with only their granted modules.</li>
            </ol>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(accessTarget)}
        onClose={() => setAccessTarget(null)}
        title={`Edit access${accessTarget ? ` · ${accessTarget.name}` : ""}`}
        description={
          isSuper
            ? "Choose the modules this user can open and their role in each. Changes apply on their next request."
            : "Choose the CRM role for this team leader or member. Only a super-admin can grant admin or other modules."
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setAccessTarget(null)} disabled={savingAccess}>
              Cancel
            </Button>
            <Button onClick={saveAccess} loading={savingAccess}>
              Save access
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {(isSuper ? MODULES : (["CRM"] as ModuleKey[])).map((module) => {
            const draft = accessDraft[module];
            const roleOptions = isSuper
              ? MODULE_ROLES
              : (["TEAM_LEADER", "MEMBER"] as Membership["role"][]);
            return (
              <div
                key={module}
                className="flex flex-col gap-3 rounded-xl border border-line p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <Checkbox
                  id={`access-${module}`}
                  label={module}
                  checked={draft.enabled}
                  onChange={(event) =>
                    setAccessDraft((current) => ({
                      ...current,
                      [module]: { ...current[module], enabled: event.target.checked },
                    }))
                  }
                />
                <div className="sm:w-44">
                  <Select
                    aria-label={`${module} role`}
                    options={roleOptions.map((role) => ({
                      value: role,
                      label: role
                        .toLowerCase()
                        .replace("_", " ")
                        .replace(/^\w/, (letter) => letter.toUpperCase()),
                    }))}
                    value={draft.role}
                    disabled={!draft.enabled}
                    onChange={(event) =>
                      setAccessDraft((current) => ({
                        ...current,
                        [module]: {
                          ...current[module],
                          role: event.target.value as Membership["role"],
                        },
                      }))
                    }
                  />
                </div>
              </div>
            );
          })}
          <p className="text-xs text-muted">
            Removing a team leader role is blocked while they still lead an active team.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={suspendOpen}
        onClose={() => {
          setSuspendOpen(false);
          setTarget(null);
        }}
        onConfirm={toggleSuspend}
        loading={suspending}
        title={
          target?.status === "SUSPENDED"
            ? `Reactivate ${target?.name}?`
            : `Suspend ${target?.name}?`
        }
        description={
          target?.status === "SUSPENDED"
            ? "The user can sign in again and keeps their module grants."
            : "The user is signed out of every device and cannot sign in until reactivated."
        }
        confirmLabel={target?.status === "SUSPENDED" ? "Reactivate" : "Suspend"}
        tone={target?.status === "SUSPENDED" ? "primary" : "danger"}
      />
    </div>
  );
}

function apiErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) return String(error.message);
  return "Please check your connection and try again.";
}
