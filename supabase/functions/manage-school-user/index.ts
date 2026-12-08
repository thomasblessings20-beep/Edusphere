import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const send = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return send({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return send({ error: "Sign in is required." }, 401);
    const callerClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: authError } = await callerClient.auth.getUser();
    if (authError || !caller) return send({ error: "Your session is invalid. Please sign in again." }, 401);
    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const body = await req.json();
    const { school_id, email, full_name, phone, role, class_id, admission_number } = body;
    if (!school_id || !email || !full_name || !role) return send({ error: "School, full name, email and role are required." }, 400);
    if (!["student", "teacher", "class_teacher", "form_master"].includes(role)) return send({ error: "Choose a permitted school role." }, 400);
    const { data: membership } = await admin.from("school_memberships").select("role").eq("school_id", school_id).eq("user_id", caller.id).maybeSingle();
    if (!membership || !["school_owner", "school_admin"].includes(membership.role)) return send({ error: "Only a school owner or administrator can create school accounts." }, 403);
    if (role === "student" && (!class_id || !admission_number)) return send({ error: "Students must have a class and admission number." }, 400);
    if (class_id) {
      const { data: klass } = await admin.from("classes").select("id").eq("id", class_id).eq("school_id", school_id).maybeSingle();
      if (!klass) return send({ error: "The selected class does not belong to this school." }, 400);
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(normalizedEmail, {
      redirectTo: "https://thomasblessings20-beep.github.io/Edusphere/?invite=1",
      data: { full_name: String(full_name).trim(), school_id, invited_role: role }
    });
    if (inviteError || !invited.user) return send({ error: inviteError?.message || "Could not send the account invitation." }, 400);
    const newUser = invited.user;
    const { error: profileError } = await admin.from("profiles").upsert({
      id: newUser.id, full_name: String(full_name).trim(), phone: phone ? String(phone).trim() : null
    });
    if (profileError) return send({ error: "Account invited, but profile setup needs attention: " + profileError.message }, 500);
    const { error: memberError } = await admin.from("school_memberships").upsert({
      school_id, user_id: newUser.id, role
    }, { onConflict: "school_id,user_id" });
    if (memberError) return send({ error: "Account invited, but school role setup failed: " + memberError.message }, 500);
    if (role === "student") {
      const { error: studentError } = await admin.from("student_records").insert({
        school_id, user_id: newUser.id, class_id, admission_number: String(admission_number).trim()
      }, { onConflict: "school_id,admission_number" });
      if (studentError) return send({ error: "Account invited, but student record setup failed: " + studentError.message }, 500);
    }
    return send({ success: true, email: normalizedEmail, role, message: "Invitation sent. The user must accept the email invitation and set a password before signing in." });
  } catch (error) {
    return send({ error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});