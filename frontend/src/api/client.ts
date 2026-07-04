import { storage } from "@/src/utils/storage";

const BASE = `${process.env.EXPO_PUBLIC_BACKEND_URL}/api`;
export const TOKEN_KEY = "nomads_token";

type Options = {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
  auth?: boolean;
};

export async function apiFetch<T = any>(path: string, options: Options = {}): Promise<T> {
  const { method = "GET", body, headers = {}, auth = true } = options;
  const finalHeaders: Record<string, string> = { ...headers };

  if (body !== undefined) finalHeaders["Content-Type"] = "application/json";

  if (auth) {
    const token = await storage.secureGet<string>(TOKEN_KEY, "");
    if (token) finalHeaders["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const err: any = new Error(data?.detail || "Request failed");
    err.status = res.status;
    throw err;
  }
  return data as T;
}
