import type { BaseQueryFn } from "@reduxjs/toolkit/query";
import axios, { type AxiosError, type AxiosRequestConfig } from "axios";
import type { ApiError } from "@/types/api";

const http = axios.create({
  baseURL: "/api/v1",
  withCredentials: true,
  xsrfCookieName: "csrf_token",
  xsrfHeaderName: "X-CSRF-Token",
});

let refreshing: Promise<unknown> | null = null;

type Args = Pick<AxiosRequestConfig, "url" | "method" | "data" | "params">;

export const axiosBaseQuery: BaseQueryFn<Args, unknown, ApiError> = async (args) => {
  try {
    const res = await http(args);
    return { data: res.data.data, meta: res.data.meta };
  } catch (e) {
    let err = e as AxiosError<{ error: ApiError }>;
    if (err.response?.status === 401 && !args.url?.startsWith("/auth/")) {
      try {
        // One shared refresh, even when many requests fail together.
        refreshing ??= http.post("/auth/refresh").finally(() => {
          refreshing = null;
        });
        await refreshing;
        const retry = await http(args);
        return { data: retry.data.data, meta: retry.data.meta };
      } catch (retryError) {
        err = retryError as AxiosError<{ error: ApiError }>;
        if (err.response?.status === 401) {
          try {
            sessionStorage.setItem(
              "erp.flash",
              "Your session ended. Sign in again to continue where you left off.",
            );
          } catch {
            // Ignore storage restrictions; redirect still works.
          }
          window.location.assign("/login");
        }
      }
    }
    return {
      error: {
        status: err.response?.status,
        code: err.response?.data?.error?.code ?? "NETWORK_ERROR",
        message: err.response?.data?.error?.message ?? "Request failed",
        details: err.response?.data?.error?.details,
      },
    };
  }
};
