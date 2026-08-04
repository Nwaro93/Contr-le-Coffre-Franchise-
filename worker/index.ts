import type { AuditPayload, AuditRecord, UserRecord, UserSession } from "../src/types";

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

function forbidden(message = "Action reservee aux administrateurs") {
  return json({ error: message }, { status: 403 });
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
    if (
      typeof decoded.email !== "string" ||
      (decoded.role !== "admin" && decoded.role !== "user")
    ) {
      return null;
    }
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

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function userFromRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    role: row.role === "admin" ? "admin" : "user",
    active: Number(row.active) === 1,
    createdAt: String(row.created_at),
    createdBy: String(row.created_by),
    source: "d1",
  };
}

function secretAdminRecord(env: Env): UserRecord | null {
  if (!env.ADMIN_EMAIL) return null;
  return {
    id: "secret-admin",
    email: normalizeEmail(env.ADMIN_EMAIL),
    role: "admin",
    active: true,
    createdAt: "configuration",
    createdBy: "Cloudflare Secret",
    source: "secret",
  };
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
  const email = normalizeEmail(body?.email ?? "");
  const password = body?.password ?? "";

  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD_HASH || !env.SESSION_SECRET) {
    return json({ error: "Secrets admin manquants" }, { status: 500 });
  }

  const passwordHash = await sha256Hex(password);
  const secretEmailOk = timingSafeEqual(email, normalizeEmail(env.ADMIN_EMAIL));
  const secretPasswordOk = timingSafeEqual(passwordHash, env.ADMIN_PASSWORD_HASH);

  if (secretEmailOk && secretPasswordOk) {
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

  try {
    const user = await env.DB.prepare(
      "SELECT * FROM users WHERE email = ? AND active = 1 LIMIT 1",
    )
      .bind(email)
      .first<Record<string, unknown>>();

    if (user && timingSafeEqual(passwordHash, String(user.password_hash))) {
      const session: UserSession = {
        email: String(user.email),
        role: user.role === "admin" ? "admin" : "user",
      };
      return json(
        { session },
        {
          headers: {
            "Set-Cookie": await createSessionCookie(env, session),
          },
        },
      );
    }
  } catch (error) {
    if (!(error instanceof Error) || !error.message.includes("no such table")) {
      throw error;
    }
  }

  return unauthorized("Email ou mot de passe incorrect");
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
  const session = await readSession(request, env);
  if (!session) return unauthorized();

  if (request.method === "GET" && pathname === "/api/audits") {
    if (session.role !== "admin") return forbidden();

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
    if (session.role !== "admin") return forbidden();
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

async function handleUsers(request: Request, env: Env, pathname: string) {
  const session = await readSession(request, env);
  if (!session) return unauthorized();
  if (session.role !== "admin") return forbidden();

  if (request.method === "GET" && pathname === "/api/users") {
    try {
      const result = await env.DB.prepare(
        "SELECT id, email, role, active, created_at, created_by FROM users ORDER BY created_at DESC",
      ).all<Record<string, unknown>>();
      const users = (result.results ?? []).map(userFromRow);
      const secretAdmin = secretAdminRecord(env);
      return json({ users: secretAdmin ? [secretAdmin, ...users] : users });
    } catch (error) {
      if (error instanceof Error && error.message.includes("no such table")) {
        const secretAdmin = secretAdminRecord(env);
        return json({ users: secretAdmin ? [secretAdmin] : [] });
      }
      throw error;
    }
  }

  if (request.method === "POST" && pathname === "/api/users") {
    const body = (await request.json().catch(() => null)) as
      | { email?: string; password?: string; role?: string }
      | null;
    const email = normalizeEmail(body?.email ?? "");
    const password = body?.password ?? "";
    const role = body?.role === "admin" ? "admin" : "user";

    if (!email.includes("@")) {
      return json({ error: "Email utilisateur invalide" }, { status: 400 });
    }

    if (password.length < 8) {
      return json({ error: "Le mot de passe doit contenir au moins 8 caracteres" }, { status: 400 });
    }

    if (email === normalizeEmail(env.ADMIN_EMAIL)) {
      return json({ error: "Cet email est deja utilise par l'admin principal" }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const passwordHash = await sha256Hex(password);

    try {
      await env.DB.prepare(
        `INSERT INTO users (id, email, password_hash, role, active, created_by)
         VALUES (?, ?, ?, ?, 1, ?)`,
      )
        .bind(id, email, passwordHash, role, session.email)
        .run();
    } catch (error) {
      if (error instanceof Error && error.message.includes("UNIQUE")) {
        return json({ error: "Un utilisateur existe deja avec cet email" }, { status: 409 });
      }
      if (error instanceof Error && error.message.includes("no such table")) {
        return json({ error: "Base D1 non initialisee: appliquez les migrations." }, { status: 503 });
      }
      throw error;
    }

    return json(
      {
        user: {
          id,
          email,
          role,
          active: true,
          createdAt: new Date().toISOString(),
          createdBy: session.email,
          source: "d1",
        },
      },
      { status: 201 },
    );
  }

  const updateMatch = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (request.method === "PATCH" && updateMatch) {
    const id = updateMatch[1];
    if (id === "secret-admin") {
      return json({ error: "L'admin principal se gere via les secrets Cloudflare" }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as
      | { active?: boolean; password?: string }
      | null;
    const updates: string[] = [];
    const values: Array<string | number> = [];

    if (typeof body?.active === "boolean") {
      updates.push("active = ?");
      values.push(body.active ? 1 : 0);
    }

    if (typeof body?.password === "string") {
      if (body.password.length < 8) {
        return json({ error: "Le mot de passe doit contenir au moins 8 caracteres" }, { status: 400 });
      }

      updates.push("password_hash = ?");
      values.push(await sha256Hex(body.password));
    }

    if (updates.length === 0) {
      return json({ error: "Aucune modification utilisateur fournie" }, { status: 400 });
    }

    await env.DB.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`)
      .bind(...values, id)
      .run();

    const updated = await env.DB.prepare(
      "SELECT id, email, role, active, created_at, created_by FROM users WHERE id = ? LIMIT 1",
    )
      .bind(id)
      .first<Record<string, unknown>>();

    if (!updated) {
      return json({ error: "Utilisateur introuvable" }, { status: 404 });
    }

    return json({ user: userFromRow(updated) });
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

      if (url.pathname.startsWith("/api/users")) {
        return handleUsers(request, env, url.pathname);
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
