// Supabase Edge Function: invite-user
// Admin-only. Invites a new teammate by email via Supabase Auth (sends an
// invite email with a sign-in link) and optionally sets their role once the
// handle_new_user trigger has created their profile row.
//
// POST body: { email: string, fullName?: string, role?: 'admin' | 'manager' }
// Returns: { success: true, userId: string }

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function corsResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function errorResponse(message: string, status = 400): Response {
  return corsResponse({ error: message }, status);
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return errorResponse("Server configuration error", 500);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // ---------------------------------------------------------------------
  // Verify the caller is signed in and is an admin. Supabase already
  // verifies the JWT signature before invoking this function; here we
  // resolve *who* it belongs to and check their role in `profiles`.
  // ---------------------------------------------------------------------
  const authHeader = req.headers.get("Authorization") ?? "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "");
  if (!jwt) {
    return errorResponse("Missing Authorization header", 401);
  }

  const { data: callerData, error: callerError } = await admin.auth.getUser(
    jwt,
  );
  if (callerError || !callerData?.user) {
    return errorResponse("Unauthorized", 401);
  }

  const { data: callerProfile, error: callerProfileError } = await admin
    .from("profiles")
    .select("role")
    .eq("id", callerData.user.id)
    .maybeSingle();

  if (callerProfileError || callerProfile?.role !== "admin") {
    return errorResponse(
      "Forbidden: only admins can invite teammates",
      403,
    );
  }

  // ---------------------------------------------------------------------
  // Parse and validate body
  // ---------------------------------------------------------------------
  let email: string;
  let fullName: string | undefined;
  let role: string | undefined;

  try {
    const body = await req.json();
    email = typeof body.email === "string" ? body.email.trim() : "";
    fullName = typeof body.fullName === "string" ? body.fullName.trim() : undefined;
    role = typeof body.role === "string" ? body.role : undefined;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return errorResponse("A valid email is required");
    }
    if (role && role !== "admin" && role !== "manager") {
      return errorResponse("role must be 'admin' or 'manager'");
    }
  } catch {
    return errorResponse("Invalid JSON body");
  }

  // ---------------------------------------------------------------------
  // Invite the user (creates the auth user + sends an invite email).
  // handle_new_user() creates their `profiles` row as 'manager'.
  // ---------------------------------------------------------------------
  const { data: inviteData, error: inviteError } = await admin.auth.admin
    .inviteUserByEmail(email, {
      data: fullName ? { full_name: fullName } : undefined,
    });

  if (inviteError || !inviteData?.user) {
    return errorResponse(
      inviteError?.message ?? "Failed to invite user",
      inviteError?.status && inviteError.status >= 400 && inviteError.status < 500
        ? inviteError.status
        : 500,
    );
  }

  const newUserId = inviteData.user.id;

  // If an admin role was requested, promote past the trigger's default.
  if (role === "admin") {
    const { error: roleError } = await admin
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", newUserId);
    if (roleError) {
      return errorResponse(
        `User invited but failed to set role: ${roleError.message}`,
        500,
      );
    }
  }

  return corsResponse({ success: true, userId: newUserId });
});
