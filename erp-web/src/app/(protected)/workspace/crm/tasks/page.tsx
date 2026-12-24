"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { AccessDenied } from "@/components/ui/access-denied";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { type Column, DataTable } from "@/components/ui/data-table";
import { Dropdown, DropdownItem } from "@/components/ui/dropdown";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { type TaskValues, taskSchema } from "@/features/crm/schemas";
import { cn } from "@/lib/cn";
import { scopeEmails, scopeTasks } from "@/lib/crm";
import { formatDate, titleCase, truncate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useCurrentUser } from "@/lib/use-current-user";
import {
  useCreateTaskMutation,
  useDeleteTaskMutation,
  useGetEmailsQuery,
  useGetTasksQuery,
  useGetTeamsQuery,
  useGetUsersQuery,
  useUpdateTaskMutation,
} from "@/store/api";
import { useAppDispatch } from "@/store/hooks";
import { pushToast } from "@/store/ui-slice";
import type { Task, TaskPriority, TaskStatus } from "@/types/api";

const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  DONE: "Done",
};

const STATUS_TONE: Record<TaskStatus, BadgeTone> = {
  TODO: "neutral",
  IN_PROGRESS: "info",
  DONE: "success",
};

const PRIORITY_TONE: Record<TaskPriority, BadgeTone> = {
  LOW: "neutral",
  MEDIUM: "warning",
  HIGH: "danger",
};

function defaultDueDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 3);
  return date.toISOString().slice(0, 10);
}

export default function TasksPage() {
  const currentUser = useCurrentUser();
  const dispatch = useAppDispatch();
  const me = currentUser.me;
  const { data: taskRecords = [], isLoading, isError } = useGetTasksQuery();
  const { data: emailRecords = [] } = useGetEmailsQuery({ limit: 100 });
  const { data: users = [] } = useGetUsersQuery({ module: "CRM" });
  const { data: teams = [] } = useGetTeamsQuery();
  const [createTaskMutation] = useCreateTaskMutation();
  const [updateTaskMutation] = useUpdateTaskMutation();
  const [deleteTaskMutation] = useDeleteTaskMutation();
  const tasks = scopeTasks(taskRecords, me);
  const [tab, setTab] = useState<"ALL" | TaskStatus>("ALL");
  const [priority, setPriority] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [target, setTarget] = useState<Task | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = can(me, "crm.tasks.manage");
  const scopedEmails = scopeEmails(emailRecords, me);

  const form = useForm<TaskValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: "",
      description: "",
      priority: "MEDIUM",
      dueDate: defaultDueDate(),
      assigneeId: me.id,
      emailId: "",
    },
  });

  if (!can(me, "crm.tasks.view")) {
    return (
      <AccessDenied
        title="Tasks are not available"
        description="Your role does not include CRM tasks."
      />
    );
  }

  function apiErrorMessage(error: unknown): string {
    if (error && typeof error === "object" && "message" in error) return String(error.message);
    return "Please check your connection and try again.";
  }

  const filtered = tasks
    .filter((task) => {
      if (tab !== "ALL" && task.status !== tab) return false;
      if (priority && task.priority !== priority) return false;
      const query = search.trim().toLowerCase();
      if (query && !`${task.title} ${task.description}`.toLowerCase().includes(query)) return false;
      return true;
    })
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

  const openCount = tasks.filter((task) => task.status !== "DONE").length;
  const overdueCount = tasks.filter(
    (task) => task.status !== "DONE" && new Date(task.dueDate).getTime() < Date.now(),
  ).length;
  const doneCount = tasks.filter((task) => task.status === "DONE").length;

  const assignableUsers = users.filter((user) => {
    if (!user.modules.includes("CRM") || user.status !== "ACTIVE") return false;
    if (can(me, "crm.teams.manage")) return true;
    return user.teamId === me.teamId;
  });

  function openCreate() {
    form.reset({
      title: "",
      description: "",
      priority: "MEDIUM",
      dueDate: defaultDueDate(),
      assigneeId: assignableUsers[0]?.id ?? me.id,
      emailId: "",
    });
    setCreateOpen(true);
  }

  async function createTask(values: TaskValues) {
    setCreating(true);
    const assignee = users.find((user) => user.id === values.assigneeId);
    const linkedEmail = values.emailId
      ? scopedEmails.find((email) => email.id === values.emailId)
      : undefined;
    try {
      await createTaskMutation({
        title: values.title,
        description: values.description?.trim() || undefined,
        priority: values.priority,
        dueAt: new Date(`${values.dueDate}T12:00:00.000Z`).toISOString(),
        assigneeId: values.assigneeId,
        // The linked email's team wins on the server; otherwise default to the
        // assignee's team so leaders create tasks in the right place.
        teamId: linkedEmail ? linkedEmail.teamId : assignee?.teamId,
        emailId: values.emailId || undefined,
      }).unwrap();
      setCreateOpen(false);
      dispatch(
        pushToast({
          tone: "success",
          title: "Task created",
          description: `Assigned to ${assignee?.name ?? "member"}.`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not create task",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setCreating(false);
    }
  }

  async function changeStatus(task: Task, status: TaskStatus) {
    if (!canManage && task.assigneeId !== me.id) return;
    try {
      await updateTaskMutation({ id: task.id, status }).unwrap();
      dispatch(
        pushToast({
          tone: status === "DONE" ? "success" : "info",
          title: `${task.title} → ${STATUS_LABEL[status]}`,
        }),
      );
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not update task",
          description: apiErrorMessage(error),
        }),
      );
    }
  }

  async function removeTask() {
    if (!target) return;
    setDeleting(true);
    try {
      await deleteTaskMutation(target.id).unwrap();
      setDeleteOpen(false);
      dispatch(pushToast({ tone: "success", title: "Task deleted" }));
      setTarget(null);
    } catch (error) {
      dispatch(
        pushToast({
          tone: "error",
          title: "Could not delete task",
          description: apiErrorMessage(error),
        }),
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns: Column<Task>[] = [
    {
      key: "task",
      header: "Task",
      cell: (task) => (
        <div className="max-w-md">
          <p className="text-sm font-medium text-ink">{task.title}</p>
          <p className="mt-0.5 line-clamp-2 text-xs text-muted">{task.description}</p>
          {task.emailId ? (
            <a
              href={`/workspace/crm/emails/${task.emailId}`}
              className="mt-1 inline-block text-[11px] font-medium text-brand-600 hover:text-brand-700"
            >
              Linked email ·{" "}
              {truncate(emailRecords.find((email) => email.id === task.emailId)?.subject ?? "", 46)}
            </a>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (task) => {
        const allowed = canManage || task.assigneeId === me.id;
        return (
          <select
            value={task.status}
            onChange={(event) => changeStatus(task, event.target.value as TaskStatus)}
            disabled={!allowed}
            aria-label={`Status for ${task.title}`}
            className={cn(
              "h-8 rounded-lg border border-line-strong bg-surface px-2 text-xs font-medium text-ink focus:border-[var(--ds-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--ds-accent-soft)] disabled:bg-subtle disabled:text-muted",
            )}
          >
            {(Object.keys(STATUS_LABEL) as TaskStatus[]).map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        );
      },
    },
    {
      key: "priority",
      header: "Priority",
      cell: (task) => <Badge tone={PRIORITY_TONE[task.priority]}>{titleCase(task.priority)}</Badge>,
    },
    {
      key: "due",
      header: "Due",
      cell: (task) => {
        const overdue = task.status !== "DONE" && new Date(task.dueDate).getTime() < Date.now();
        return (
          <div className="whitespace-nowrap">
            <p className={cn("text-xs", overdue ? "font-medium text-danger-700" : "text-ink")}>
              {formatDate(task.dueDate)}
            </p>
            {overdue ? (
              <span className="inline-flex items-center gap-1 text-[11px] text-danger-700">
                <AlertTriangle className="size-3" aria-hidden="true" />
                Overdue
              </span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "assignee",
      header: "Assignee",
      cell: (task) => {
        const assignee = users.find((user) => user.id === task.assigneeId);
        return (
          <div className="flex items-center gap-2">
            <Avatar name={assignee?.name ?? "Unassigned"} size="xs" />
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-ink">
                {assignee?.name ?? "Unassigned"}
              </p>
              <p className="truncate text-[11px] text-muted">
                {teams.find((team) => team.id === task.teamId)?.name ?? "No team"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "statusBadge",
      header: "State",
      cell: (task) => (
        <Badge tone={STATUS_TONE[task.status]} dot>
          {STATUS_LABEL[task.status]}
        </Badge>
      ),
    },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "",
            className: "text-right",
            headerClassName: "text-right",
            cell: (task: Task) => (
              <Dropdown
                ariaLabel={`Actions for ${task.title}`}
                align="right"
                buttonClassName="ml-auto flex size-8 items-center justify-center rounded-lg text-muted hover:bg-subtle hover:text-ink"
                label={<MoreHorizontal className="size-4" aria-hidden="true" />}
              >
                {() => (
                  <DropdownItem
                    danger
                    onClick={() => {
                      setTarget(task);
                      setDeleteOpen(true);
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete task
                  </DropdownItem>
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
        title="Tasks"
        description={
          canManage
            ? "Create and assign work in your team. Link a task to an email when follow-up depends on it."
            : "Tasks assigned to you. Update your own status as you work."
        }
        eyebrow="CRM"
        actions={
          <>
            <Badge tone="brand">{currentUser.label}</Badge>
            {canManage ? (
              <Button onClick={openCreate} icon={<Plus className="size-4" aria-hidden="true" />}>
                New task
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Open"
          value={openCount}
          hint="To do and in progress"
          icon={ClipboardList}
          tone="brand"
        />
        <StatCard
          label="Overdue"
          value={overdueCount}
          hint="Past the due date"
          icon={AlertTriangle}
          tone="danger"
        />
        <StatCard
          label="Completed"
          value={doneCount}
          hint="Done in your scope"
          icon={CheckCircle2}
          tone="success"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 shadow-card lg:flex-row lg:items-center">
        <Tabs
          ariaLabel="Task status"
          className="shadow-none"
          items={[
            { id: "ALL", label: "All", count: tasks.length },
            {
              id: "TODO",
              label: "To do",
              count: tasks.filter((task) => task.status === "TODO").length,
            },
            {
              id: "IN_PROGRESS",
              label: "In progress",
              count: tasks.filter((task) => task.status === "IN_PROGRESS").length,
            },
            { id: "DONE", label: "Done", count: doneCount },
          ]}
          value={tab}
          onChange={(value) => setTab(value as "ALL" | TaskStatus)}
        />
        <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:justify-end">
          <div className="sm:w-56">
            <Input
              aria-label="Search tasks"
              placeholder="Search tasks"
              leftIcon={<Search className="size-4" aria-hidden="true" />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="sm:w-40">
            <Select
              aria-label="Filter by priority"
              placeholder="All priorities"
              options={[
                { value: "LOW", label: "Low" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HIGH", label: "High" },
              ]}
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            />
          </div>
        </div>
      </div>

      {isError ? (
        <p role="alert" className="text-sm text-danger-700">
          Could not load tasks.
        </p>
      ) : null}
      {isLoading ? <p className="py-8 text-center text-sm text-muted">Loading tasks…</p> : null}
      <DataTable
        columns={columns}
        rows={filtered}
        getRowId={(task) => task.id}
        caption="Tasks in scope"
        emptyTitle="No tasks match this view"
        emptyDescription="Change the status tab, clear the search, or create a task."
        emptyIcon={ClipboardList}
        emptyAction={
          canManage ? (
            <Button variant="outline" onClick={openCreate}>
              Create a task
            </Button>
          ) : undefined
        }
      />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New task"
        description="Assign work in your team and optionally link it to an email."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-task-form"
              loading={creating}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Create task
            </Button>
          </>
        }
      >
        <form
          id="create-task-form"
          onSubmit={form.handleSubmit(createTask)}
          className="space-y-4"
          noValidate
        >
          <Input
            label="Title"
            placeholder="Follow up on the Weber Marine quote"
            error={form.formState.errors.title?.message}
            {...form.register("title")}
          />
          <Textarea
            label="Description"
            rows={3}
            placeholder="What needs to happen, and by when?"
            error={form.formState.errors.description?.message}
            {...form.register("description")}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Assignee"
              options={assignableUsers.map((user) => ({
                value: user.id,
                label: `${user.name} · ${teams.find((team) => team.id === user.teamId)?.name ?? "No team"}`,
              }))}
              error={form.formState.errors.assigneeId?.message}
              {...form.register("assigneeId")}
            />
            <Select
              label="Priority"
              options={[
                { value: "LOW", label: "Low" },
                { value: "MEDIUM", label: "Medium" },
                { value: "HIGH", label: "High" },
              ]}
              error={form.formState.errors.priority?.message}
              {...form.register("priority")}
            />
            <Input
              label="Due date"
              type="date"
              error={form.formState.errors.dueDate?.message}
              {...form.register("dueDate")}
            />
            <Select
              label="Linked email"
              placeholder="No linked email"
              options={scopedEmails
                .slice(0, 30)
                .map((email) => ({ value: email.id, label: truncate(email.subject, 52) }))}
              {...form.register("emailId")}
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
        onConfirm={removeTask}
        loading={deleting}
        title={`Delete "${target?.title ?? "task"}"?`}
        description="The task is removed from this list. Linked emails stay in the inbox."
        confirmLabel="Delete task"
      />
    </div>
  );
}
