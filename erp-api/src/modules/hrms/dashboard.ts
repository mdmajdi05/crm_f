import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { actorEmployee, requireHrms, visibleEmployeeIds } from "./policy";

export async function hrDashboard(actor: SessionUser) {
  requireHrms(actor);
  const scope = await visibleEmployeeIds(actor);
  const emptyScope = scope !== "ALL" && scope.length === 0;
  const employeeWhere: Prisma.HrEmployeeWhereInput = {
    deletedAt: null,
    ...(scope === "ALL" ? {} : { id: { in: scope } }),
  };

  const today = new Date();
  const dayStart = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const dayEnd = new Date(dayStart.getTime() + 86_400_000);

  if (emptyScope) {
    return {
      headcount: 0,
      activeCount: 0,
      onProbationCount: 0,
      exitedCount: 0,
      departmentCount: 0,
      pendingLeaveCount: 0,
      pendingRegularizationCount: 0,
      submittedTimesheetsCount: 0,
      todayPresent: 0,
      todayOnLeave: 0,
      upcomingHolidays: [],
      probationEndingSoon: [],
      recentHires: [],
      statusBreakdown: [],
      departmentBreakdown: [],
      myEmployeeId: null,
    };
  }

  const [
    statusGroups,
    departmentCount,
    pendingLeaveCount,
    pendingRegularizationCount,
    submittedTimesheetsCount,
    todayAttendance,
    holidays,
    probationDue,
    recentHires,
    departmentGroups,
    self,
  ] = await Promise.all([
    prisma.hrEmployee.groupBy({ by: ["status"], where: employeeWhere, _count: { _all: true } }),
    prisma.hrDepartment.count({ where: { isActive: true } }),
    prisma.hrLeaveRequest.count({
      where: { employee: employeeWhere, status: "PENDING" },
    }),
    prisma.hrRegularizationRequest.count({
      where: { employee: employeeWhere, status: "PENDING" },
    }),
    prisma.hrTimesheet.count({
      where: { employee: employeeWhere, status: "SUBMITTED" },
    }),
    prisma.hrAttendance.groupBy({
      by: ["status"],
      where: { date: { gte: dayStart, lt: dayEnd }, employee: employeeWhere },
      _count: { _all: true },
    }),
    prisma.hrHoliday.findMany({
      where: { date: { gte: dayStart } },
      orderBy: { date: "asc" },
      take: 5,
    }),
    prisma.hrEmployee.findMany({
      where: {
        ...employeeWhere,
        status: "PROBATION",
        probationEndDate: {
          gte: dayStart,
          lte: new Date(dayStart.getTime() + 30 * 86_400_000),
        },
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        probationEndDate: true,
      },
      orderBy: { probationEndDate: "asc" },
      take: 5,
    }),
    prisma.hrEmployee.findMany({
      where: employeeWhere,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        employeeCode: true,
        joinDate: true,
        status: true,
        designation: { select: { title: true } },
      },
      orderBy: { joinDate: "desc" },
      take: 5,
    }),
    prisma.hrEmployee.groupBy({
      by: ["departmentId"],
      where: employeeWhere,
      _count: { _all: true },
    }),
    actorEmployee(actor),
  ]);

  const departments = await prisma.hrDepartment.findMany({
    where: {
      id: {
        in: departmentGroups.map((g) => g.departmentId).filter((id): id is string => Boolean(id)),
      },
    },
    select: { id: true, name: true },
  });
  const departmentNames = new Map(departments.map((d) => [d.id, d.name]));

  const countFor = (status: string) =>
    statusGroups.find((group) => group.status === status)?._count._all ?? 0;
  const attendanceCount = (status: string) =>
    todayAttendance.find((group) => group.status === status)?._count._all ?? 0;

  const activeCount = countFor("ACTIVE") + countFor("CONFIRMED") + countFor("PROBATION");

  return {
    headcount: statusGroups.reduce((sum, group) => sum + group._count._all, 0),
    activeCount,
    onProbationCount: countFor("PROBATION"),
    exitedCount: countFor("EXITED"),
    departmentCount,
    pendingLeaveCount,
    pendingRegularizationCount,
    submittedTimesheetsCount,
    todayPresent:
      attendanceCount("PRESENT") +
      attendanceCount("LATE") +
      attendanceCount("HALF_DAY") +
      attendanceCount("REMOTE"),
    todayOnLeave: attendanceCount("ON_LEAVE"),
    upcomingHolidays: holidays.map((holiday) => ({
      id: holiday.id,
      name: holiday.name,
      date: holiday.date,
      location: holiday.location,
    })),
    probationEndingSoon: probationDue,
    recentHires,
    statusBreakdown: statusGroups.map((group) => ({
      status: group.status,
      count: group._count._all,
    })),
    departmentBreakdown: departmentGroups.map((group) => ({
      departmentId: group.departmentId,
      departmentName: group.departmentId
        ? (departmentNames.get(group.departmentId) ?? "Unknown")
        : "Unassigned",
      count: group._count._all,
    })),
    myEmployeeId: self?.id ?? null,
  };
}
