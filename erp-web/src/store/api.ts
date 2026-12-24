import {
  toBlog,
  toBrand,
  toCategory,
  toContact,
  toEmail,
  toMailbox,
  toMe,
  toPage,
  toProduct,
  toTask,
  toTeam,
  toTemplate,
  toUser,
  toWebsite,
} from "@/lib/api-serializers";
import type {
  Address,
  Blog,
  Brand,
  Category,
  Contact,
  CrmDashboardResponse,
  Email,
  EmailsPage,
  Mailbox,
  Me,
  PageSeo,
  Product,
  SessionInfo,
  SocialLink,
  Task,
  Team,
  Template,
  User,
  Website,
} from "@/types/api";
import type {
  HrAttendance,
  HrAttendanceSource,
  HrAttendanceStatus,
  HrChecklistItem,
  HrContract,
  HrDashboard,
  HrDepartment,
  HrDesignation,
  HrDocumentCategory,
  HrDocumentStatus,
  HrEmployee,
  HrEmployeeDetail,
  HrEmployeeDocument,
  HrEmployeeStatus,
  HrEmploymentType,
  HrExportFormat,
  HrExportTemplate,
  HrHoliday,
  HrLeaveBalance,
  HrLeaveRequest,
  HrLeaveRequestStatus,
  HrLeaveType,
  HrPayrollExport,
  HrRegularization,
  HrRegularizationStatus,
  HrReportSummary,
  HrRosterEntry,
  HrShift,
  HrTimesheet,
  HrTimesheetEntryInput,
  HrTimesheetStatus,
} from "@/types/hrms";
import { baseApi } from "./base-api";

interface ApiUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  avatarUrl?: string | null;
  isSuperAdmin: boolean;
  isDeveloper: boolean;
  memberships: Array<{ module: "HRMS" | "CMS" | "CRM"; role: "ADMIN" | "TEAM_LEADER" | "MEMBER" }>;
  teamId?: string | null;
}

export const api = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getCurrentUser: build.query<Me, void>({
      query: () => ({ url: "/auth/me", method: "GET" }),
      transformResponse: (response: ApiUser) => toMe(response),
      providesTags: ["Me"],
    }),
    login: build.mutation<void, { email: string; password: string }>({
      query: (data) => ({ url: "/auth/login", method: "POST", data }),
      invalidatesTags: ["Me", "Session"],
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      invalidatesTags: ["Me", "Session"],
    }),
    logoutAll: build.mutation<void, void>({
      query: () => ({ url: "/auth/logout-all", method: "POST" }),
      invalidatesTags: ["Me", "Session"],
    }),
    getSessions: build.query<SessionInfo[], void>({
      query: () => ({ url: "/auth/sessions", method: "GET" }),
      providesTags: ["Session"],
    }),
    revokeSession: build.mutation<{ ok: boolean; current: boolean }, string>({
      query: (sessionId) => ({ url: `/auth/sessions/${sessionId}`, method: "DELETE" }),
      invalidatesTags: ["Session", "Me"],
    }),
    sendOtp: build.mutation<void, { email: string; purpose: "VERIFY_EMAIL" | "RESET_PASSWORD" }>({
      query: (data) => ({ url: "/auth/otp/send", method: "POST", data }),
    }),
    verifyOtp: build.mutation<
      { setupToken: string },
      {
        email: string;
        purpose: "VERIFY_EMAIL" | "RESET_PASSWORD";
        code: string;
      }
    >({
      query: (data) => ({ url: "/auth/otp/verify", method: "POST", data }),
    }),
    setPassword: build.mutation<void, { setupToken: string; password: string }>({
      query: (data) => ({ url: "/auth/set-password", method: "POST", data }),
    }),
    updateProfile: build.mutation<unknown, { name: string; phone?: string }>({
      query: (data) => ({ url: "/me", method: "PATCH", data }),
      invalidatesTags: ["Me"],
    }),
    changePassword: build.mutation<void, { currentPassword: string; newPassword: string }>({
      query: (data) => ({ url: "/me/password", method: "PATCH", data }),
    }),
    uploadAvatar: build.mutation<{ avatarUrl: string }, FormData>({
      query: (data) => ({ url: "/me/avatar", method: "PUT", data }),
      invalidatesTags: ["Me"],
    }),
    updateWebsite: build.mutation<
      unknown,
      {
        id: string;
        domain?: string;
        title?: string;
        metaDescription?: string;
        logoUrl?: string;
        logoPublicId?: string;
        isActive?: boolean;
      }
    >({
      query: ({ id, ...data }) => ({ url: `/cms/websites/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Website", "Product", "Category", "Content"],
    }),
    uploadCmsFile: build.mutation<{ url: string; publicId: string }, FormData>({
      query: (data) => ({ url: "/uploads", method: "POST", data }),
    }),
    // biome-ignore lint/suspicious/noConfusingVoidType: RTK Query uses void for zero-argument queries
    getTeams: build.query<Team[], { department?: Team["type"] } | void>({
      query: (params) => ({ url: "/crm/teams", method: "GET", params: { limit: 100, ...params } }),
      transformResponse: (response: Array<Parameters<typeof toTeam>[0]>) => response.map(toTeam),
      providesTags: ["Team"],
    }),
    createTeam: build.mutation<Team, { name: string; department: Team["type"]; leaderId: string }>({
      query: (data) => ({ url: "/crm/teams", method: "POST", data }),
      transformResponse: (response: Parameters<typeof toTeam>[0]) => toTeam(response),
      invalidatesTags: ["Team"],
    }),
    updateTeam: build.mutation<
      unknown,
      { id: string; name?: string; leaderId?: string; isActive?: boolean }
    >({
      query: ({ id, ...data }) => ({ url: `/crm/teams/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Team"],
    }),
    addTeamMembers: build.mutation<unknown, { id: string; userIds: string[] }>({
      query: ({ id, userIds }) => ({
        url: `/crm/teams/${id}/members`,
        method: "POST",
        data: { userIds },
      }),
      invalidatesTags: ["Team", "User"],
    }),
    removeTeamMember: build.mutation<unknown, { id: string; userId: string }>({
      query: ({ id, userId }) => ({ url: `/crm/teams/${id}/members/${userId}`, method: "DELETE" }),
      invalidatesTags: ["Team", "User"],
    }),
    // biome-ignore lint/suspicious/noConfusingVoidType: RTK Query uses void for zero-argument queries
    getUsers: build.query<User[], { q?: string; module?: "HRMS" | "CMS" | "CRM" } | void>({
      query: (params) => ({ url: "/users", method: "GET", params: { limit: 100, ...params } }),
      transformResponse: (response: Array<Parameters<typeof toUser>[0]>) => response.map(toUser),
      providesTags: ["User"],
    }),
    createUser: build.mutation<
      unknown,
      {
        name: string;
        email: string;
        memberships: Array<{
          module: "HRMS" | "CMS" | "CRM";
          role: "ADMIN" | "TEAM_LEADER" | "MEMBER";
        }>;
        isDeveloper?: boolean;
        teamId?: string;
      }
    >({
      query: (data) => ({ url: "/users", method: "POST", data }),
      invalidatesTags: ["User"],
    }),
    updateUser: build.mutation<
      unknown,
      { id: string; name?: string; status?: "PENDING" | "ACTIVE" | "DISABLED" }
    >({
      query: ({ id, ...data }) => ({ url: `/users/${id}`, method: "PATCH", data }),
      invalidatesTags: ["User", "Team"],
    }),
    updateUserMemberships: build.mutation<
      unknown,
      {
        id: string;
        memberships: Array<{
          module: "HRMS" | "CMS" | "CRM";
          role: "ADMIN" | "TEAM_LEADER" | "MEMBER";
        }>;
      }
    >({
      query: ({ id, memberships }) => ({
        url: `/users/${id}/memberships`,
        method: "PUT",
        data: { memberships },
      }),
      invalidatesTags: ["User", "Team", "Me"],
    }),
    resendUserInvite: build.mutation<unknown, string>({
      query: (id) => ({ url: `/users/${id}/resend-invite`, method: "POST" }),
    }),
    // biome-ignore lint/suspicious/noConfusingVoidType: RTK Query uses void for zero-argument queries
    getEmails: build.query<Email[], Record<string, string | number | undefined> | void>({
      query: (params) => ({ url: "/crm/emails", method: "GET", params: { limit: 100, ...params } }),
      transformResponse: (response: Array<Parameters<typeof toEmail>[0]>) => response.map(toEmail),
      providesTags: ["Email"],
    }),
    /** Server-filtered, server-paginated inbox used by the Emails screen. */
    getEmailsPaged: build.query<EmailsPage, Record<string, string | number | undefined>>({
      query: (params) => ({ url: "/crm/emails", method: "GET", params }),
      transformResponse: (
        response: Array<Parameters<typeof toEmail>[0]>,
        meta: { page?: number; limit?: number; total?: number; totalPages?: number } | undefined,
        arg: Record<string, string | number | undefined>,
      ) => {
        const limit = meta?.limit ?? (Number(arg.limit) || 20);
        const page = meta?.page ?? (Number(arg.page) || 1);
        const total = meta?.total ?? response.length;
        return {
          items: response.map(toEmail),
          meta: {
            page,
            limit,
            total,
            totalPages: meta?.totalPages ?? Math.max(1, Math.ceil(total / limit)),
          },
        };
      },
      providesTags: ["Email"],
    }),
    /** Aggregated CRM dashboard; filters are applied on the server across all pages. */
    getDashboard: build.query<
      CrmDashboardResponse,
      { websiteId?: string; department?: "SALES" | "PURCHASE"; from?: string; to?: string } | void
    >({
      query: (params) => ({ url: "/crm/dashboard", method: "GET", params }),
      providesTags: ["Dashboard", "Email", "Task", "Team"],
    }),
    getEmail: build.query<Email, string>({
      query: (id) => ({ url: `/crm/emails/${id}`, method: "GET" }),
      transformResponse: (response: Parameters<typeof toEmail>[0]) => toEmail(response),
      providesTags: (_result, _error, id) => [{ type: "Email", id }],
    }),
    createEmailReply: build.mutation<unknown, { id: string; body: string }>({
      query: ({ id, body }) => ({
        url: `/crm/emails/${id}/replies`,
        method: "POST",
        data: { body },
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Email", id }],
    }),
    createManualLead: build.mutation<
      unknown,
      {
        websiteId: string;
        contactName: string;
        company: string;
        email?: string;
        phone?: string;
        department: "SALES" | "PURCHASE";
        notes?: string;
      }
    >({
      query: (data) => ({ url: "/crm/leads", method: "POST", data }),
      invalidatesTags: ["Email", "Dashboard"],
    }),
    updateEmail: build.mutation<
      unknown,
      {
        id: string;
        category?: Email["category"];
        department?: Email["department"];
        leadStatus?: Email["leadStatus"];
      }
    >({
      query: ({ id, ...data }) => ({ url: `/crm/emails/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Email", "Dashboard"],
    }),
    getEmailAttachmentUrl: build.query<
      { url: string; fileName: string; mimeType: string; size: number; expiresInSeconds: number },
      { emailId: string; attachmentId: string }
    >({
      query: ({ emailId, attachmentId }) => ({
        url: `/crm/emails/${emailId}/attachments/${attachmentId}`,
        method: "GET",
      }),
    }),
    bulkLabelEmails: build.mutation<unknown, { ids: string[]; label: Email["label"] }>({
      query: (data) => ({ url: "/crm/emails/bulk-label", method: "PATCH", data }),
      invalidatesTags: ["Email", "Dashboard"],
    }),
    bulkAssignEmails: build.mutation<
      unknown,
      { ids: string[]; teamId?: string; assigneeId?: string }
    >({
      query: (data) => ({ url: "/crm/emails/bulk-assign", method: "PATCH", data }),
      invalidatesTags: ["Email", "Dashboard"],
    }),
    getTasks: build.query<Task[], void>({
      query: () => ({ url: "/crm/tasks", method: "GET" }),
      transformResponse: (response: Array<Parameters<typeof toTask>[0]>) => response.map(toTask),
      providesTags: ["Task"],
    }),
    createTask: build.mutation<
      unknown,
      {
        title: string;
        description?: string;
        assigneeId: string;
        dueAt?: string;
        priority?: Task["priority"];
        emailId?: string;
        teamId?: string;
      }
    >({
      query: (data) => ({ url: "/crm/tasks", method: "POST", data }),
      invalidatesTags: ["Task", "Dashboard"],
    }),
    updateTask: build.mutation<
      unknown,
      {
        id: string;
        status?: Task["status"];
        title?: string;
        description?: string;
        priority?: Task["priority"];
        dueAt?: string;
        assigneeId?: string;
      }
    >({
      query: ({ id, ...data }) => ({ url: `/crm/tasks/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Task"],
    }),
    deleteTask: build.mutation<unknown, string>({
      query: (id) => ({ url: `/crm/tasks/${id}`, method: "DELETE" }),
      invalidatesTags: ["Task"],
    }),
    getTemplates: build.query<Template[], void>({
      query: () => ({ url: "/crm/templates", method: "GET" }),
      transformResponse: (response: Array<Parameters<typeof toTemplate>[0]>) =>
        response.map(toTemplate),
      providesTags: ["Template"],
    }),
    createTemplate: build.mutation<
      unknown,
      { name: string; subject: string; body: string; department?: "SALES" | "PURCHASE" | null }
    >({
      query: (data) => ({ url: "/crm/templates", method: "POST", data }),
      invalidatesTags: ["Template"],
    }),
    updateTemplate: build.mutation<
      unknown,
      {
        id: string;
        name?: string;
        subject?: string;
        body?: string;
        department?: "SALES" | "PURCHASE" | null;
      }
    >({
      query: ({ id, ...data }) => ({ url: `/crm/templates/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Template"],
    }),
    deleteTemplate: build.mutation<unknown, string>({
      query: (id) => ({ url: `/crm/templates/${id}`, method: "DELETE" }),
      invalidatesTags: ["Template"],
    }),
    sendEmail: build.mutation<
      unknown,
      {
        websiteId?: string;
        to: string;
        subject: string;
        body: string;
        templateId?: string;
        parentEmailId?: string;
      }
    >({
      query: (data) => ({ url: "/crm/emails/send", method: "POST", data }),
    }),
    getWebsites: build.query<Website[], void>({
      query: () => ({ url: "/cms/websites", method: "GET", params: { limit: 100 } }),
      transformResponse: (response: Array<Parameters<typeof toWebsite>[0]>) =>
        response.map(toWebsite),
      providesTags: ["Website"],
    }),
    getCmsSummary: build.query<
      {
        websites: number;
        live: number;
        products: number;
        blogs: number;
        published: number;
        mailboxes: number;
      },
      void
    >({
      query: () => ({ url: "/cms/summary", method: "GET" }),
      providesTags: ["Website", "Product", "Blog", "Content"],
    }),
    getWebsite: build.query<Website, string>({
      query: (id) => ({ url: `/cms/websites/${id}`, method: "GET" }),
      transformResponse: (response: Parameters<typeof toWebsite>[0]) => toWebsite(response),
      providesTags: (_result, _error, id) => [{ type: "Website", id }],
    }),
    createWebsite: build.mutation<
      unknown,
      {
        domain: string;
        title: string;
        metaDescription?: string;
        logoUrl?: string;
        logoPublicId?: string;
        isActive?: boolean;
      }
    >({
      query: (data) => ({ url: "/cms/websites", method: "POST", data }),
      invalidatesTags: ["Website", "Content"],
    }),
    deleteWebsite: build.mutation<unknown, string>({
      query: (id) => ({ url: `/cms/websites/${id}`, method: "DELETE" }),
      invalidatesTags: ["Website", "Product", "Category", "Blog", "Content"],
    }),
    getProducts: build.query<Product[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/products`,
        method: "GET",
        params: { limit: 100 },
      }),
      transformResponse: (response: Array<Parameters<typeof toProduct>[0]>) =>
        response.map(toProduct),
      providesTags: ["Product"],
    }),
    getCategories: build.query<Category[], string>({
      query: (websiteId) => ({ url: `/cms/websites/${websiteId}/categories`, method: "GET" }),
      transformResponse: (response: Array<Parameters<typeof toCategory>[0]>) =>
        response.map(toCategory),
      providesTags: ["Category"],
    }),
    getAllCategories: build.query<
      Category[],
      { websiteId?: string; q?: string; limit?: number } | undefined
    >({
      query: (params) => ({
        url: "/cms/categories",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      transformResponse: (response: Array<Parameters<typeof toCategory>[0]>) =>
        response.map(toCategory),
      providesTags: ["Category"],
    }),
    getAllProducts: build.query<
      Product[],
      { websiteId?: string; categoryId?: string; brandId?: string; q?: string } | undefined
    >({
      query: (params) => ({
        url: "/cms/products",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      transformResponse: (response: Array<Parameters<typeof toProduct>[0]>) =>
        response.map(toProduct),
      providesTags: ["Product"],
    }),
    getBrands: build.query<Brand[], void>({
      query: () => ({ url: "/cms/brands", method: "GET", params: { limit: 100 } }),
      transformResponse: (response: Array<Parameters<typeof toBrand>[0]>) => response.map(toBrand),
      providesTags: ["Brand"],
    }),
    getBlogs: build.query<Blog[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/blogs`,
        method: "GET",
        params: { limit: 100 },
      }),
      transformResponse: (response: Array<Parameters<typeof toBlog>[0]>) => response.map(toBlog),
      providesTags: ["Blog"],
    }),
    getPages: build.query<PageSeo[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/pages`,
        method: "GET",
        params: { limit: 100 },
      }),
      transformResponse: (response: Array<Parameters<typeof toPage>[0]>) => response.map(toPage),
      providesTags: ["Content"],
    }),
    getContacts: build.query<Contact[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/contacts`,
        method: "GET",
        params: { limit: 100 },
      }),
      transformResponse: (response: Array<Parameters<typeof toContact>[0]>) =>
        response.map(toContact),
      providesTags: ["Content"],
    }),
    getMailboxes: build.query<Mailbox[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/mailboxes`,
        method: "GET",
        params: { limit: 100 },
      }),
      transformResponse: (response: Array<Parameters<typeof toMailbox>[0]>) =>
        response.map(toMailbox),
      providesTags: ["Content"],
    }),
    getSocials: build.query<SocialLink[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/socials`,
        method: "GET",
        params: { limit: 100 },
      }),
      providesTags: ["Content"],
    }),
    getAddresses: build.query<Address[], string>({
      query: (websiteId) => ({
        url: `/cms/websites/${websiteId}/addresses`,
        method: "GET",
        params: { limit: 100 },
      }),
      providesTags: ["Content"],
    }),
    createCmsResource: build.mutation<
      unknown,
      { websiteId: string; resource: string; data: Record<string, unknown> }
    >({
      query: ({ websiteId, resource, data }) => ({
        url: `/cms/websites/${websiteId}/${resource}`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Content", "Website", "Product", "Category", "Blog"],
    }),
    updateCmsResource: build.mutation<
      unknown,
      { websiteId: string; resource: string; id: string; data: Record<string, unknown> }
    >({
      query: ({ websiteId, resource, id, data }) => ({
        url: `/cms/websites/${websiteId}/${resource}/${id}`,
        method: "PATCH",
        data,
      }),
      invalidatesTags: ["Content", "Website", "Product", "Category", "Blog"],
    }),
    deleteCmsResource: build.mutation<unknown, { websiteId: string; resource: string; id: string }>(
      {
        query: ({ websiteId, resource, id }) => ({
          url: `/cms/websites/${websiteId}/${resource}/${id}`,
          method: "DELETE",
        }),
        invalidatesTags: ["Content", "Website", "Product", "Category", "Blog"],
      },
    ),
    createProduct: build.mutation<unknown, { websiteId: string; data: Record<string, unknown> }>({
      query: ({ websiteId, data }) => ({
        url: `/cms/websites/${websiteId}/products`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    importProducts: build.mutation<
      { saved: number; failed: Array<{ index: number; message: string }> },
      {
        websiteId: string;
        products: Array<{
          slug: string;
          partNumber: string;
          description: string;
          nsn?: string;
          categoryId?: string;
          brandId?: string;
          unitPrice: number;
          displayTitle?: string;
          quantityAvailable: number;
        }>;
      }
    >({
      query: ({ websiteId, products }) => ({
        url: `/cms/websites/${websiteId}/products/import`,
        method: "POST",
        data: products,
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    updateProduct: build.mutation<
      unknown,
      { websiteId: string; id: string; data: Record<string, unknown> }
    >({
      query: ({ websiteId, id, data }) => ({
        url: `/cms/websites/${websiteId}/products/${id}`,
        method: "PATCH",
        data,
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    deleteProduct: build.mutation<unknown, { websiteId: string; id: string }>({
      query: ({ websiteId, id }) => ({
        url: `/cms/websites/${websiteId}/products/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    createGlobalProduct: build.mutation<
      unknown,
      { websiteId: string; data: Record<string, unknown> }
    >({
      query: ({ websiteId, data }) => ({
        url: "/cms/products",
        method: "POST",
        data: { ...data, websiteId },
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    updateGlobalProduct: build.mutation<
      unknown,
      { id: string; websiteId?: string; data: Record<string, unknown> }
    >({
      query: ({ id, websiteId, data }) => ({
        url: `/cms/products/${id}`,
        method: "PATCH",
        data: websiteId ? { ...data, websiteId } : data,
      }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    deleteGlobalProduct: build.mutation<unknown, string>({
      query: (id) => ({ url: `/cms/products/${id}`, method: "DELETE" }),
      invalidatesTags: ["Product", "Website", "Category", "Content"],
    }),
    createGlobalCategory: build.mutation<
      unknown,
      { websiteId: string; data: Record<string, unknown> }
    >({
      query: ({ websiteId, data }) => ({
        url: "/cms/categories",
        method: "POST",
        data: { ...data, websiteId },
      }),
      invalidatesTags: ["Category", "Product", "Website", "Content"],
    }),
    updateGlobalCategory: build.mutation<unknown, { id: string; data: Record<string, unknown> }>({
      query: ({ id, data }) => ({ url: `/cms/categories/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Category", "Product", "Website", "Content"],
    }),
    deleteGlobalCategory: build.mutation<unknown, string>({
      query: (id) => ({ url: `/cms/categories/${id}`, method: "DELETE" }),
      invalidatesTags: ["Category", "Product", "Website", "Content"],
    }),
    createBrand: build.mutation<unknown, Record<string, unknown>>({
      query: (data) => ({ url: "/cms/brands", method: "POST", data }),
      invalidatesTags: ["Brand"],
    }),
    updateBrand: build.mutation<unknown, { id: string; data: Record<string, unknown> }>({
      query: ({ id, data }) => ({ url: `/cms/brands/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Brand"],
    }),
    deleteBrand: build.mutation<unknown, string>({
      query: (id) => ({ url: `/cms/brands/${id}`, method: "DELETE" }),
      invalidatesTags: ["Brand"],
    }),

    /* ---------------------------------- HRMS ---------------------------------- */
    getHrDashboard: build.query<HrDashboard, void>({
      query: () => ({ url: "/hrms/dashboard", method: "GET" }),
      providesTags: ["Hrms"],
    }),
    getHrEmployees: build.query<
      HrEmployee[],
      {
        q?: string;
        status?: HrEmployeeStatus;
        departmentId?: string;
        designationId?: string;
        employmentType?: HrEmploymentType;
        sort?: string;
        order?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/hrms/employees",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    getHrEmployee: build.query<HrEmployeeDetail, string>({
      query: (id) => ({ url: `/hrms/employees/${id}`, method: "GET" }),
      providesTags: ["Hrms"],
    }),
    createHrEmployee: build.mutation<HrEmployee, Record<string, unknown>>({
      query: (data) => ({ url: "/hrms/employees", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrEmployee: build.mutation<unknown, { id: string; data: Record<string, unknown> }>({
      query: ({ id, data }) => ({ url: `/hrms/employees/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrEmployeeStatus: build.mutation<
      unknown,
      { id: string; status: HrEmployeeStatus; exitDate?: string; exitReason?: string }
    >({
      query: ({ id, ...data }) => ({ url: `/hrms/employees/${id}/status`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrEmployee: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/employees/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    createHrDocument: build.mutation<
      HrEmployeeDocument,
      {
        employeeId: string;
        data: {
          name: string;
          category: HrDocumentCategory;
          fileName: string;
          fileUrl: string;
          expiresAt?: string | null;
          note?: string | null;
        };
      }
    >({
      query: ({ employeeId, data }) => ({
        url: `/hrms/employees/${employeeId}/documents`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrDocument: build.mutation<
      HrEmployeeDocument,
      {
        employeeId: string;
        docId: string;
        data: { status?: HrDocumentStatus; note?: string | null; expiresAt?: string | null };
      }
    >({
      query: ({ employeeId, docId, data }) => ({
        url: `/hrms/employees/${employeeId}/documents/${docId}`,
        method: "PATCH",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrDocument: build.mutation<unknown, { employeeId: string; docId: string }>({
      query: ({ employeeId, docId }) => ({
        url: `/hrms/employees/${employeeId}/documents/${docId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Hrms"],
    }),
    createHrContract: build.mutation<
      HrContract,
      {
        employeeId: string;
        data: {
          title: string;
          type: string;
          startDate: string;
          endDate?: string | null;
          salary: number;
          currency?: string;
          probationEndDate?: string | null;
          attachmentUrl?: string | null;
          notes?: string | null;
        };
      }
    >({
      query: ({ employeeId, data }) => ({
        url: `/hrms/employees/${employeeId}/contracts`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrContract: build.mutation<
      HrContract,
      { employeeId: string; contractId: string; data: Record<string, unknown> }
    >({
      query: ({ employeeId, contractId, data }) => ({
        url: `/hrms/employees/${employeeId}/contracts/${contractId}`,
        method: "PATCH",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    createHrChecklistItem: build.mutation<
      HrChecklistItem,
      {
        employeeId: string;
        data: { kind: "ONBOARDING" | "OFFBOARDING"; title: string; dueDate?: string | null };
      }
    >({
      query: ({ employeeId, data }) => ({
        url: `/hrms/employees/${employeeId}/checklist`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrChecklistItem: build.mutation<
      HrChecklistItem,
      {
        employeeId: string;
        itemId: string;
        data: { done?: boolean; title?: string; dueDate?: string | null };
      }
    >({
      query: ({ employeeId, itemId, data }) => ({
        url: `/hrms/employees/${employeeId}/checklist/${itemId}`,
        method: "PATCH",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrChecklistItem: build.mutation<unknown, { employeeId: string; itemId: string }>({
      query: ({ employeeId, itemId }) => ({
        url: `/hrms/employees/${employeeId}/checklist/${itemId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Hrms"],
    }),
    getHrDepartments: build.query<HrDepartment[], { includeInactive?: boolean } | undefined>({
      query: (params) => ({ url: "/hrms/org/departments", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrDepartment: build.mutation<
      HrDepartment,
      { name: string; code: string; description?: string | null; headEmployeeId?: string | null }
    >({
      query: (data) => ({ url: "/hrms/org/departments", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrDepartment: build.mutation<HrDepartment, { id: string; data: Record<string, unknown> }>(
      {
        query: ({ id, data }) => ({ url: `/hrms/org/departments/${id}`, method: "PATCH", data }),
        invalidatesTags: ["Hrms"],
      },
    ),
    deleteHrDepartment: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/org/departments/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrDesignations: build.query<HrDesignation[], { includeInactive?: boolean } | undefined>({
      query: (params) => ({ url: "/hrms/org/designations", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrDesignation: build.mutation<
      HrDesignation,
      { title: string; level?: string | null; departmentId?: string | null }
    >({
      query: (data) => ({ url: "/hrms/org/designations", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrDesignation: build.mutation<
      HrDesignation,
      { id: string; data: Record<string, unknown> }
    >({
      query: ({ id, data }) => ({ url: `/hrms/org/designations/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrDesignation: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/org/designations/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrLeaveTypes: build.query<HrLeaveType[], { includeInactive?: boolean } | undefined>({
      query: (params) => ({ url: "/hrms/leave/types", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrLeaveType: build.mutation<
      HrLeaveType,
      {
        code: string;
        name: string;
        annualQuota: number;
        carryForwardMax?: number;
        maxConsecutiveDays?: number | null;
        requiresDocument?: boolean;
        isPaid?: boolean;
      }
    >({
      query: (data) => ({ url: "/hrms/leave/types", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrLeaveType: build.mutation<HrLeaveType, { id: string; data: Record<string, unknown> }>({
      query: ({ id, data }) => ({ url: `/hrms/leave/types/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    getHrHolidays: build.query<HrHoliday[], { year?: number; location?: string } | undefined>({
      query: (params) => ({ url: "/hrms/holidays", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrHoliday: build.mutation<HrHoliday, { name: string; date: string; location?: string }>({
      query: (data) => ({ url: "/hrms/holidays", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrHoliday: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/holidays/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrLeaveBalances: build.query<
      HrLeaveBalance[],
      { employeeId?: string; leaveTypeId?: string; year?: number } | undefined
    >({
      query: (params) => ({
        url: "/hrms/leave/balances",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    adjustHrBalance: build.mutation<
      HrLeaveBalance,
      {
        employeeId: string;
        leaveTypeId: string;
        year: number;
        entitled?: number;
        carriedForward?: number;
        adjusted?: number;
        used?: number;
      }
    >({
      query: (data) => ({ url: "/hrms/leave/balances/adjust", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    getHrLeaveRequests: build.query<
      HrLeaveRequest[],
      | {
          status?: HrLeaveRequestStatus;
          employeeId?: string;
          leaveTypeId?: string;
          from?: string;
          to?: string;
        }
      | undefined
    >({
      query: (params) => ({
        url: "/hrms/leave/requests",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrLeaveRequest: build.mutation<
      HrLeaveRequest,
      {
        employeeId?: string;
        leaveTypeId: string;
        startDate: string;
        endDate: string;
        days?: number;
        reason?: string;
      }
    >({
      query: (data) => ({ url: "/hrms/leave/requests", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    decideHrLeaveRequest: build.mutation<
      HrLeaveRequest,
      { id: string; decision: "APPROVED" | "REJECTED"; comment?: string | null }
    >({
      query: ({ id, ...data }) => ({
        url: `/hrms/leave/requests/${id}/decision`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    cancelHrLeaveRequest: build.mutation<HrLeaveRequest, string>({
      query: (id) => ({ url: `/hrms/leave/requests/${id}/cancel`, method: "POST" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrShifts: build.query<HrShift[], { includeInactive?: boolean } | undefined>({
      query: (params) => ({ url: "/hrms/shifts", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrShift: build.mutation<
      HrShift,
      {
        name: string;
        startTime: string;
        endTime: string;
        graceMinutes?: number;
        weeklyOffDays?: number[];
      }
    >({
      query: (data) => ({ url: "/hrms/shifts", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrShift: build.mutation<HrShift, { id: string; data: Record<string, unknown> }>({
      query: ({ id, data }) => ({ url: `/hrms/shifts/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrShift: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/shifts/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrRosters: build.query<
      HrRosterEntry[],
      | { employeeId?: string; shiftId?: string; date?: string; from?: string; to?: string }
      | undefined
    >({
      query: (params) => ({
        url: "/hrms/rosters",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrRoster: build.mutation<
      HrRosterEntry,
      { employeeId: string; shiftId: string; date: string; note?: string | null }
    >({
      query: (data) => ({ url: "/hrms/rosters", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrRoster: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/rosters/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrAttendance: build.query<
      HrAttendance[],
      | {
          status?: HrAttendanceStatus;
          source?: HrAttendanceSource;
          employeeId?: string;
          date?: string;
          from?: string;
          to?: string;
        }
      | undefined
    >({
      query: (params) => ({
        url: "/hrms/attendance",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrAttendance: build.mutation<
      HrAttendance,
      {
        employeeId?: string;
        date: string;
        status: HrAttendanceStatus;
        checkIn?: string | null;
        checkOut?: string | null;
        lateMinutes?: number | null;
        source?: HrAttendanceSource;
        note?: string | null;
      }
    >({
      query: (data) => ({ url: "/hrms/attendance", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrAttendance: build.mutation<HrAttendance, { id: string; data: Record<string, unknown> }>(
      {
        query: ({ id, data }) => ({ url: `/hrms/attendance/${id}`, method: "PATCH", data }),
        invalidatesTags: ["Hrms"],
      },
    ),
    deleteHrAttendance: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/attendance/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrRegularizations: build.query<
      HrRegularization[],
      | {
          status?: HrRegularizationStatus;
          employeeId?: string;
          date?: string;
          from?: string;
          to?: string;
        }
      | undefined
    >({
      query: (params) => ({
        url: "/hrms/attendance/regularizations",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrRegularization: build.mutation<
      HrRegularization,
      { employeeId?: string; date: string; requestedStatus: HrAttendanceStatus; reason: string }
    >({
      query: (data) => ({ url: "/hrms/attendance/regularizations", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    decideHrRegularization: build.mutation<
      HrRegularization,
      { id: string; decision: "APPROVED" | "REJECTED"; reviewNote?: string | null }
    >({
      query: ({ id, ...data }) => ({
        url: `/hrms/attendance/regularizations/${id}/decision`,
        method: "POST",
        data,
      }),
      invalidatesTags: ["Hrms"],
    }),
    getHrTimesheets: build.query<
      HrTimesheet[],
      { status?: HrTimesheetStatus; employeeId?: string; weekStart?: string } | undefined
    >({
      query: (params) => ({
        url: "/hrms/timesheets",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrTimesheet: build.mutation<
      HrTimesheet,
      { employeeId?: string; weekStart: string; entries: HrTimesheetEntryInput[] }
    >({
      query: (data) => ({ url: "/hrms/timesheets", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrTimesheet: build.mutation<
      HrTimesheet,
      {
        id: string;
        action?: "save" | "submit" | "approve" | "reject";
        entries?: HrTimesheetEntryInput[];
        reviewNote?: string | null;
      }
    >({
      query: ({ id, ...data }) => ({ url: `/hrms/timesheets/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    getHrExportTemplates: build.query<
      HrExportTemplate[],
      { includeInactive?: boolean } | undefined
    >({
      query: (params) => ({ url: "/hrms/payroll/templates", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
    createHrExportTemplate: build.mutation<
      HrExportTemplate,
      { name: string; format?: HrExportFormat; columns: string[] }
    >({
      query: (data) => ({ url: "/hrms/payroll/templates", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    updateHrExportTemplate: build.mutation<
      HrExportTemplate,
      { id: string; data: Record<string, unknown> }
    >({
      query: ({ id, data }) => ({ url: `/hrms/payroll/templates/${id}`, method: "PATCH", data }),
      invalidatesTags: ["Hrms"],
    }),
    deleteHrExportTemplate: build.mutation<unknown, string>({
      query: (id) => ({ url: `/hrms/payroll/templates/${id}`, method: "DELETE" }),
      invalidatesTags: ["Hrms"],
    }),
    getHrPayrollExports: build.query<
      HrPayrollExport[],
      { format?: HrExportFormat; q?: string } | undefined
    >({
      query: (params) => ({
        url: "/hrms/payroll/exports",
        method: "GET",
        params: { limit: 100, ...params },
      }),
      providesTags: ["Hrms"],
    }),
    createHrPayrollExport: build.mutation<
      HrPayrollExport,
      {
        format?: HrExportFormat;
        templateId?: string | null;
        periodStart: string;
        periodEnd: string;
        columns?: string[];
        departmentId?: string | null;
        status?: "ACTIVE" | "PROBATION" | "CONFIRMED" | "ON_LEAVE" | null;
      }
    >({
      query: (data) => ({ url: "/hrms/payroll/exports", method: "POST", data }),
      invalidatesTags: ["Hrms"],
    }),
    getHrReportSummary: build.query<HrReportSummary, { from?: string; to?: string } | undefined>({
      query: (params) => ({ url: "/hrms/reports/summary", method: "GET", params }),
      providesTags: ["Hrms"],
    }),
  }),
});

export const {
  useGetCurrentUserQuery,
  useLoginMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useGetSessionsQuery,
  useRevokeSessionMutation,
  useSendOtpMutation,
  useVerifyOtpMutation,
  useSetPasswordMutation,
  useUpdateProfileMutation,
  useChangePasswordMutation,
  useUploadAvatarMutation,
  useUpdateWebsiteMutation,
  useUploadCmsFileMutation,
  useGetTeamsQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useAddTeamMembersMutation,
  useRemoveTeamMemberMutation,
  useGetUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useUpdateUserMembershipsMutation,
  useResendUserInviteMutation,
  useGetEmailsQuery,
  useGetEmailsPagedQuery,
  useGetDashboardQuery,
  useGetEmailQuery,
  useCreateEmailReplyMutation,
  useCreateManualLeadMutation,
  useUpdateEmailMutation,
  useGetEmailAttachmentUrlQuery,
  useBulkLabelEmailsMutation,
  useBulkAssignEmailsMutation,
  useGetTasksQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useDeleteTaskMutation,
  useGetTemplatesQuery,
  useCreateTemplateMutation,
  useUpdateTemplateMutation,
  useDeleteTemplateMutation,
  useSendEmailMutation,
  useGetWebsitesQuery,
  useGetCmsSummaryQuery,
  useGetWebsiteQuery,
  useCreateWebsiteMutation,
  useDeleteWebsiteMutation,
  useGetProductsQuery,
  useGetCategoriesQuery,
  useGetAllCategoriesQuery,
  useGetAllProductsQuery,
  useGetBrandsQuery,
  useGetBlogsQuery,
  useGetPagesQuery,
  useGetContactsQuery,
  useGetMailboxesQuery,
  useGetSocialsQuery,
  useGetAddressesQuery,
  useCreateCmsResourceMutation,
  useUpdateCmsResourceMutation,
  useDeleteCmsResourceMutation,
  useCreateProductMutation,
  useImportProductsMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useCreateGlobalProductMutation,
  useUpdateGlobalProductMutation,
  useDeleteGlobalProductMutation,
  useCreateGlobalCategoryMutation,
  useUpdateGlobalCategoryMutation,
  useDeleteGlobalCategoryMutation,
  useCreateBrandMutation,
  useUpdateBrandMutation,
  useDeleteBrandMutation,
  useGetHrDashboardQuery,
  useGetHrEmployeesQuery,
  useGetHrEmployeeQuery,
  useCreateHrEmployeeMutation,
  useUpdateHrEmployeeMutation,
  useUpdateHrEmployeeStatusMutation,
  useDeleteHrEmployeeMutation,
  useCreateHrDocumentMutation,
  useUpdateHrDocumentMutation,
  useDeleteHrDocumentMutation,
  useCreateHrContractMutation,
  useUpdateHrContractMutation,
  useCreateHrChecklistItemMutation,
  useUpdateHrChecklistItemMutation,
  useDeleteHrChecklistItemMutation,
  useGetHrDepartmentsQuery,
  useCreateHrDepartmentMutation,
  useUpdateHrDepartmentMutation,
  useDeleteHrDepartmentMutation,
  useGetHrDesignationsQuery,
  useCreateHrDesignationMutation,
  useUpdateHrDesignationMutation,
  useDeleteHrDesignationMutation,
  useGetHrLeaveTypesQuery,
  useCreateHrLeaveTypeMutation,
  useUpdateHrLeaveTypeMutation,
  useGetHrHolidaysQuery,
  useCreateHrHolidayMutation,
  useDeleteHrHolidayMutation,
  useGetHrLeaveBalancesQuery,
  useAdjustHrBalanceMutation,
  useGetHrLeaveRequestsQuery,
  useCreateHrLeaveRequestMutation,
  useDecideHrLeaveRequestMutation,
  useCancelHrLeaveRequestMutation,
  useGetHrShiftsQuery,
  useCreateHrShiftMutation,
  useUpdateHrShiftMutation,
  useDeleteHrShiftMutation,
  useGetHrRostersQuery,
  useCreateHrRosterMutation,
  useDeleteHrRosterMutation,
  useGetHrAttendanceQuery,
  useCreateHrAttendanceMutation,
  useUpdateHrAttendanceMutation,
  useDeleteHrAttendanceMutation,
  useGetHrRegularizationsQuery,
  useCreateHrRegularizationMutation,
  useDecideHrRegularizationMutation,
  useGetHrTimesheetsQuery,
  useCreateHrTimesheetMutation,
  useUpdateHrTimesheetMutation,
  useGetHrExportTemplatesQuery,
  useCreateHrExportTemplateMutation,
  useUpdateHrExportTemplateMutation,
  useDeleteHrExportTemplateMutation,
  useGetHrPayrollExportsQuery,
  useCreateHrPayrollExportMutation,
  useGetHrReportSummaryQuery,
} = api;
