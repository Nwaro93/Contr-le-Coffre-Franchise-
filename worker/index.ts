import type { AuditPayload, AuditRecord, UserSession } from "../src/types";

type Env = {
  ASSETS: Fetcher;
  DB: D1Database;
  ADMIN_EMAIL: string;
  ADMIN_PASSWORD_HASH: string;
  SESSION_SECRET: string;
};

const SESSION_COOKIE = "controle_coffre_session";

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
}

function unauthorized(message = "Authentification requise") {
  return json({ error: message }, { status: 401 });
}

async function sha256Hex(value: string) {
  const bytes = new TextEncoder().encode(value);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { hash: "SHA-256", name: "HMAC" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

function getCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;

  return (
    cookieHeader
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${name}=`))
      ?.slice(name.length + 1) ?? null
  );
}

function encodeSessionPayload(session: UserSession) {
  return btoa(JSON.stringify(session));
}

function decodeSessionPayload(payload: string): UserSession | null {
  try {
    const decoded = JSON.parse(atob(payload));
    if (typeof decoded.email !== "string" || decoded.role !== "admin") return null;
    return decoded;
  } catch {
    return null;
  }
}

async function createSessionCookie(env: Env, session: UserSession) {
  const payload = encodeSessionPayload(session);
  const signature = await hmacHex(env.SESSION_SECRET, payload);
  return `${SESSION_COOKIE}=${payload}.${signature}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=28800`;
}

async function readSession(request: Request, env: Env): Promise<UserSession | null> {
  const value = getCookie(request, SESSION_COOKIE);
  if (!value) return null;

  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;

  const expected = await hmacHex(env.SESSION_SECRET, payload);
  if (!timingSafeEqual(signature, expected)) return null;

  return decodeSessionPayload(payload);
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
}

async function requireSession(request: Request, env: Env) {
  const session = await readSession(request, env);
  if (!session) throw new Response(JSON.stringify({ error: "Authentification requise" }), { status: 401 });
  return session;
}

async function handleSession(request: Request, env: Env) {
  if (request.method === "GET") {
    return json({ session: await readSession(request, env) });
  }

  if (request.method === "DELETE") {
    return json(
      { ok: true },
      {
        headers: {
          "Set-Cookie": clearSessionCookie(),
        },
      },
    );
  }

  if (request.method !== "POST") {
    return json({ error: "Methode non autorisee" }, { status: 405 });
  }

  const body = (await request.json().catch(() => null)) as
    | { email?: string; password?: string }
    | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";

  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH || !env.SESSION_SECRET) {
    return json({ error: "Secrets admin manquants" }, { status: 500 });
  }

  const emailOk = timingSafeEqual(email, env.ADMIN_EMAIL.trim().toLowerCase());
  const passwordHash = await sha256Hex(password);
  const passwordOk = timingSafeEqual(passwordHash, env.ADMIN_PASSWORD_HASH);

  if (!emailOk || !passwordOk) {
    return unauthorized("Email ou mot de passe incorrect");
  }

  const session: UserSession = { email, role: "admin" };
  return json(
    { session },
    {
      headers: {
        "Set-Cookie": await createSessionCookie(env, session),
      },
    },
  );
}

function recordFromRow(row: Record<string, unknown>): AuditRecord {
  const payload = JSON.parse(String(row.payload_json)) as AuditPayload;
  return {
    ...payload,
    id: String(row.id),
    createdAt: String(row.created_at),
    createdBy: String(row.created_by),
  };
}

async function handleAudits(request: Request, env: Env, pathname: string) {
  const session = await requireSession(request, env);

  if (request.method === "GET" && pathname === "/api/audits") {
    try {
      const result = await env.DB.prepare(
        "SELECT * FROM audits ORDER BY created_at DESC LIMIT 100",
      ).all<Record<string, unknown>>();
      return json({ audits: (result.results ?? []).map(recordFromRow) });
    } catch (error) {
      if (error instanceof Error && error.message.includes("no such table")) {
        return json({ audits: [] });
      }
      throw error;
    }
  }

  if (request.method === "POST" && pathname === "/api/audits") {
    const payload = (await request.json()) as AuditPayload;
    const id = crypto.randomUUID();
    const payloadJson = JSON.stringify(payload);

    try {
      await env.DB.prepare(
        `INSERT INTO audits (
          id, restaurant, audit_date, controleur, statut, temoin, cible,
          total_fond, total_petite_caisse, total_caissons, total_constate,
          ecart, commentaire, payload_json, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          id,
          payload.restaurant,
          payload.auditDate,
          payload.controleur,
          payload.statut,
          payload.temoin,
          payload.cible,
          payload.totals.fond,
          payload.totals.petiteCaisse,
          payload.totals.caissons,
          payload.totals.constate,
          payload.totals.ecart,
          payload.commentaire,
          payloadJson,
          session.email,
        )
        .run();
    } catch (error) {
      if (error instanceof Error && error.message.includes("no such table")) {
        return json({ error: "Base D1 non initialisee: appliquez les migrations." }, { status: 503 });
      }
      throw error;
    }

    const audit: AuditRecord = {
      ...payload,
      id,
      createdAt: new Date().toISOString(),
      createdBy: session.email,
    };

    return json({ audit }, { status: 201 });
  }

  const deleteMatch = pathname.match(/^\/api\/audits\/([^/]+)$/);
  if (request.method === "DELETE" && deleteMatch) {
    if (session.role !== "admin") return unauthorized("Action reservee aux administrateurs");
    try {
      await env.DB.prepare("DELETE FROM audits WHERE id = ?").bind(deleteMatch[1]).run();
    } catch (error) {
      if (error instanceof Error && error.message.includes("no such table")) {
        return json({ ok: true });
      }
      throw error;
    }
    return json({ ok: true });
  }

  return json({ error: "Route API inconnue" }, { status: 404 });
}

export default {
  async fetch(request: Request, env: Env) {
    const url = new URL(request.url);

    try {
      if (url.pathname === "/api/session") {
        return handleSession(request, env);
      }

      if (url.pathname.startsWith("/api/audits")) {
        return handleAudits(request, env, url.pathname);
      }

      return env.ASSETS.fetch(request);
    } catch (error) {
      if (error instanceof Response) {
        return error;
      }

      return json({ error: "Erreur serveur" }, { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
