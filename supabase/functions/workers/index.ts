// Supabase Edge Function "workers": the few account operations that need the secret
// key, which must never reach the browser. Everything else about a worker (name, role,
// branches) goes through RLS with the admin's own session (023_workers.sql).
//
// Deploy: Supabase dashboard > Edge Functions > Deploy a new function > Via Editor,
// name it exactly "workers" and paste this file. It needs no secrets of its own:
// Supabase provides the URL and the keys.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MIN_PASSWORD_LENGTH = 8;
// GoTrue has no permanent ban, only a duration. A hundred years.
const BAN_DURATION = '876000h';

// A problem the admin can read and fix; anything else is logged and answered generically.
class RequestError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function respond(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

// New projects expose a JSON dictionary of keys; older ones, a single legacy key.
function readKey(dictionaryName: string, legacyName: string): string {
  const dictionary = Deno.env.get(dictionaryName);
  if (dictionary) {
    const keys = JSON.parse(dictionary) as Record<string, string>;
    const key = keys.default ?? Object.values(keys)[0];
    if (key) return key;
  }
  const legacy = Deno.env.get(legacyName);
  if (!legacy) throw new Error(`Missing ${dictionaryName} and ${legacyName}`);
  return legacy;
}

function readText(value: unknown, message: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new RequestError(message);
  return value.trim();
}

// Not trimmed: spaces are valid in a password.
function readPassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < MIN_PASSWORD_LENGTH) {
    throw new RequestError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
  }
  return value;
}

const CLIENT_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false } };

async function handle(request: Request): Promise<unknown> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  if (!token) throw new RequestError('Inicia sesión de nuevo.', 401);

  const url = Deno.env.get('SUPABASE_URL');
  if (!url) throw new Error('Missing SUPABASE_URL');

  // Acts as the person calling: RLS applies to everything done through it.
  const caller = createClient(url, readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), {
    ...CLIENT_OPTIONS,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: session, error: sessionError } = await caller.auth.getUser(token);
  if (sessionError || !session.user) throw new RequestError('Inicia sesión de nuevo.', 401);

  const { data: role, error: roleError } = await caller.rpc('my_role');
  if (roleError) throw roleError;
  if (role !== 'admin') throw new RequestError('Solo un administrador puede gestionar trabajadores.', 403);

  // Bypasses RLS. Below this line, every account it touches must first be found through
  // `caller`, or an admin could act on another organization's workers.
  const admin = createClient(url, readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), CLIENT_OPTIONS);

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  switch (body.action) {
    case 'list_emails': {
      const { data: profiles, error } = await caller.from('profiles').select('uuid');
      if (error) throw error;
      const visible = new Set(profiles.map((profile: { uuid: string }) => profile.uuid));
      const emails: Record<string, string> = {};
      for (let page = 1; ; page += 1) {
        const { data, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (listError) throw listError;
        for (const user of data.users) if (visible.has(user.id)) emails[user.id] = user.email ?? '';
        if (data.users.length < 1000) break;
      }
      return { emails };
    }

    case 'create': {
      const email = readText(body.email, 'El correo es obligatorio.').toLowerCase();
      const password = readPassword(body.password);
      // email_confirm: the admin vouches for the address, so the worker can sign in now.
      const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) {
        if (error.code === 'email_exists') throw new RequestError('Ya existe una cuenta con ese correo.', 409);
        if (error.code === 'validation_failed' || error.code === 'email_address_invalid') {
          throw new RequestError('El correo no es válido.');
        }
        if (error.code === 'weak_password') throw new RequestError('La contraseña es muy débil. Usa una más larga.');
        throw error;
      }
      const { error: profileError } = await caller.rpc('save_worker', {
        p_uuid: data.user.id,
        p_full_name: body.fullName,
        p_role: body.role,
        p_branches: body.branchUuids,
      });
      if (profileError) {
        // An account without a profile could sign in and see nothing. Undo it.
        const { error: undoError } = await admin.auth.admin.deleteUser(data.user.id);
        if (undoError) console.error('Could not undo the account', data.user.id, undoError);
        throw profileError;
      }
      return { uuid: data.user.id };
    }

    case 'set_active': {
      const uuid = readText(body.uuid, 'Falta el trabajador.');
      if (typeof body.active !== 'boolean') throw new RequestError('Falta el estado.');
      // The database first: it closes access even if the ban below fails. It also refuses
      // a worker of another organization, and the caller's own account.
      const { error } = await caller.rpc('set_worker_active', { p_uuid: uuid, p_active: body.active });
      if (error) throw error;
      const { error: banError } = await admin.auth.admin.updateUserById(uuid, {
        ban_duration: body.active ? 'none' : BAN_DURATION,
      });
      if (banError) throw banError;
      return { ok: true };
    }

    case 'set_password': {
      const uuid = readText(body.uuid, 'Falta el trabajador.');
      const password = readPassword(body.password);
      const { data: target, error } = await caller.from('profiles').select('uuid').eq('uuid', uuid).maybeSingle();
      if (error) throw error;
      if (!target) throw new RequestError('Ese trabajador no existe.', 404);
      const { error: passwordError } = await admin.auth.admin.updateUserById(uuid, { password });
      if (passwordError) {
        if (passwordError.code === 'weak_password') {
          throw new RequestError('La contraseña es muy débil. Usa una más larga.');
        }
        throw passwordError;
      }
      return { ok: true };
    }

    default:
      throw new RequestError('Acción desconocida.');
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return respond({ error: 'Método no permitido.' }, 405);
  try {
    return respond(await handle(request));
  } catch (error) {
    if (error instanceof RequestError) return respond({ error: error.message }, error.status);
    // P0001 is a `raise exception` of 023_workers.sql: written for the admin to read.
    const { code, message } = (error ?? {}) as { code?: string; message?: string };
    if (code === 'P0001' && message) return respond({ error: message }, 400);
    console.error(error);
    return respond({ error: 'No se pudo completar la operación. Inténtalo de nuevo.' }, 500);
  }
});
