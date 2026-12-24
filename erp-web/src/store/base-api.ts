import { createApi } from "@reduxjs/toolkit/query/react";
import { axiosBaseQuery } from "./axios-base-query";

/**
 * Shared RTK Query API client. Every endpoint is declared in `store/api.ts`
 * and talks to the live NegBuy ERP API through the Next.js rewrite.
 */
export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: axiosBaseQuery,
  tagTypes: [
    "Me",
    "Session",
    "User",
    "Team",
    "Email",
    "Task",
    "Template",
    "Dashboard",
    "Website",
    "Product",
    "Category",
    "Brand",
    "Blog",
    "Content",
    "Hrms",
  ],
  endpoints: () => ({}),
});
