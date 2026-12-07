import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "https://thomasblessings20-beep.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin"
};
const allowedEmail = "reeceaondowase@gmail.com";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const send = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" }
    });
  if (req.method !== "POST") return send({ error: "Method not allowed." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization.startsWith("Bearer ")) return send({ error: "Please sign in first." }, 401);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { autoRefreshToken: false, persistSession: false }
    });
    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return send({ error: "Your sign-in session is invalid. Please sign in again." }, 401);

    if ((user.email || "").trim().toLowerCase() !== allowedEmail) {
      return send({ error: "This first Super Admin registration is reserved for the authorised email address." }, 403);
    }
    if (!user.email_confirmed_at) {
      return send({ error: "Please confirm your email address using the link sent to your inbox, then sign in again." }, 403);
    }

    const admin = createClient(url, service, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: existing, error: existingError } = await admin
      .from("platform_developers")
      .select("user_id,email,is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing?.is_active) return send({ success: true, already_registered: true, role: "super_admin" });

    const { count, error: countError } = await admin
      .from("platform_developers")
      .select("user_id", { count: "exact", head: true })
      .eq("is_active", true);
    if (countError) throw countError;
    if ((count || 0) > 0) {
      return send({ error: "The first Super Admin account has already been claimed. Contact the existing platform administrator." }, 409);
    }

    const { error: insertError } = await admin
      .from("platform_developers")
      .insert({ user_id: user.id, email: allowedEmail, is_active: true });
    if (insertError) {
      if (insertError.code === "23505") {
        const { data: winner } = await admin.from("platform_developers").select("user_id").eq("user_id", user.id).maybeSingle();
        if (winner) return send({ success: true, already_registered: true, role: "super_admin" });
        return send({ error: "The Super Admin setup has already been claimed." }, 409);
      }
      throw insertError;
    }
    return send({ success: true, role: "super_admin", message: "Your EduSphere Super Admin account is now active." });
  } catch (error) {
    return send({ error: error instanceof Error ? error.message : "Unexpected setup error." }, 400);
  }
});