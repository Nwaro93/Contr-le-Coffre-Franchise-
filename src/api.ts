import type { AuditPayload, AuditRecord, CreateUserPayload, UserRecord, UserSession } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: "Erreur inconnue" }));
    throw new Error(error.error ?? "Erreur inconnue");
  }

  return response.json() as Promise<T>;
}

export function getSession() {
  return request<{ session: UserSession | null }>("/api/session");
}

export function login(email: string, password: string) {
  return request<{ session: UserSession }>("/api/session", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function logout() {
  return request<{ ok: boolean }>("/api/session", { method: "DELETE" });
}

export function listAudits() {
  return request<{ audits: AuditRecord[] }>("/api/audits");
}

export function saveAudit(audit: AuditPayload) {
  return request<{ audit: AuditRecord }>("/api/audits", {
    method: "POST",
    body: JSON.stringify(audit),
  });
}

export function deleteAudit(id: string) {
  return request<{ ok: boolean }>(`/api/audits/${id}`, { method: "DELETE" });
}

export function listUsers() {
  return request<{ users: UserRecord[] }>("/api/users");
}

export function createUser(user: CreateUserPayload) {
  return request<{ user: UserRecord }>("/api/users", {
    method: "POST",
    body: JSON.stringify(user),
  });
}

export function updateUser(id: string, updates: { active?: boolean; password?: string }) {
  return request<{ user: UserRecord }>(`/api/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}
