import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const U = Deno.env.get("SUPABASE_URL")!;
const S = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const A = Deno.env.get("SUPABASE_ANON_KEY")!;
const B = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const C = Deno.env.get("TELEGRAM_ADMIN_CHAT_ID") || "120075041";
const E = `telegram-admin@${new URL(U).hostname}`;
const TTL = 300000;
const MAX = 5;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type",
    "Access-Control-Allow-Methods": "POST,OPTIONS",
  },
});

const db = () => createClient(U, S, { auth: { autoRefreshToken: false, persistSession: false } });
const anon = () => createClient(U, A, { auth: { autoRefreshToken: false, persistSession: false } });

function makeCode() {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

async function hash(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes)).map(x => x.toString(16).padStart(2, "0")).join("");
}

function makePassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes).map(x => x.toString(16).padStart(2, "0")).join("") + "Aa1!";
}

async function sendTelegram(text: string) {
  const response = await fetch(`https://api.telegram.org/bot${B}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: C, text }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new Error("telegram_send_failed");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return json({ ok: true });
  if (req.method !== "POST") return json({ ok: false, error: "POST_REQUIRED" }, 405);

  let claimedOtpId: number | null = null;
  let claimedAt: string | null = null;
  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const client = db();

    if (action === "request") {
      const since = new Date(Date.now() - 45000).toISOString();
      const recent = await client.from("telegram_otp")
        .select("id")
        .eq("chat_id", Number(C))
        .gte("created_at", since)
        .limit(1);
      if (recent.error) throw new Error("otp_rate_check_failed");
      if (recent.data?.length) {
        return json({ ok: false, message: "لطفاً ۴۵ ثانیه صبر کنید و دوباره درخواست کنید." }, 429);
      }

      const otp = makeCode();
      const challengeId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + TTL).toISOString();
      const otpHash = await hash(`${challengeId}:${otp}`);

      const inserted = await client.from("telegram_otp").insert({
        chat_id: Number(C),
        challenge_id: challengeId,
        otp_hash: otpHash,
        expires_at: expiresAt,
        attempts: 0,
      }).select("id").single();
      if (inserted.error) throw new Error("otp_database_error");

      await sendTelegram(
        `🔐 ورود مدیریت کافه سرکتاب میعاد\n\nکد ورود: ${otp}\n\nاعتبار: ۵ دقیقه\nاین کد را در اختیار شخص دیگری قرار ندهید.`
      );
      return json({ ok: true, challengeId, expiresIn: 300 });
    }

    if (action === "verify") {
      const challengeId = String(body?.challengeId || "").trim();
      const otp = String(body?.code || "").replace(/\D/g, "");
      if (!challengeId || !/^[0-9]{6}$/.test(otp)) {
        return json({ ok: false, message: "کد ورود نامعتبر است." }, 400);
      }

      const found = await client.from("telegram_otp")
        .select("id,challenge_id,otp_hash,attempts,expires_at,used_at")
        .eq("chat_id", Number(C))
        .eq("challenge_id", challengeId)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();
      if (found.error) throw new Error("otp_lookup_error");
      const record = found.data;
      if (!record) return json({ ok: false, message: "کد صحیح نیست یا منقضی شده است." }, 401);
      const attempts = Number(record.attempts || 0);
      if (attempts >= MAX) {
        return json({ ok: false, message: "تعداد تلاش‌های مجاز تمام شده است." }, 429);
      }

      const expectedHash = await hash(`${challengeId}:${otp}`);
      if (record.otp_hash !== expectedHash) {
        const bumped = await client.from("telegram_otp")
          .update({ attempts: attempts + 1 })
          .eq("id", record.id)
          .eq("attempts", attempts)
          .is("used_at", null)
          .select("id")
          .maybeSingle();
        if (bumped.error) throw new Error("otp_attempt_update_failed");
        if (attempts + 1 >= MAX) {
          return json({ ok: false, message: "تعداد تلاش‌های مجاز تمام شده است." }, 429);
        }
        return json({ ok: false, message: "کد صحیح نیست یا منقضی شده است." }, 401);
      }

      // Claim the challenge atomically while the server creates the Auth session.
      // If any server-side step fails, the outer catch releases this claim so the
      // same still-valid OTP can be retried instead of being burned prematurely.
      const claimAt = new Date().toISOString();
      const consumed = await client.from("telegram_otp")
        .update({ used_at: claimAt })
        .eq("id", record.id)
        .eq("attempts", attempts)
        .is("used_at", null)
        .select("id")
        .maybeSingle();
      if (consumed.error) throw new Error("otp_claim_error");
      if (!consumed.data) {
        return json({ ok: false, message: "درخواست تأیید دیگری در حال انجام است؛ چند لحظه بعد دوباره تلاش کنید." }, 409);
      }
      claimedOtpId = Number(record.id);
      claimedAt = claimAt;

      const users = await client.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (users.error) throw new Error("admin_user_lookup_error");
      let user = users.data.users.find(x => x.email === E);
      const password = makePassword();

      if (!user) {
        const created = await client.auth.admin.createUser({
          email: E,
          password,
          email_confirm: true,
          user_metadata: { auth_method: "telegram_otp" },
        });
        if (created.error || !created.data.user) throw new Error("admin_user_create_error");
        user = created.data.user;
      } else {
        const updated = await client.auth.admin.updateUserById(user.id, {
          password,
          email_confirm: true,
          user_metadata: { ...(user.user_metadata || {}), auth_method: "telegram_otp" },
        });
        if (updated.error) throw new Error("admin_user_update_error");
      }

      const now = new Date().toISOString();
      const profile = await client.from("profiles").upsert({
        id: user.id,
        name: "مدیر کافه سرکتاب میعاد",
        phone: "telegram-admin",
        role: "admin",
        registered_at: now,
        updated_at: now,
      }, { onConflict: "id" });
      if (profile.error) throw new Error("admin_profile_error");

      const signed = await anon().auth.signInWithPassword({ email: E, password });
      if (signed.error || !signed.data.session) throw new Error("session_creation_error");

      return json({
        ok: true,
        access_token: signed.data.session.access_token,
        refresh_token: signed.data.session.refresh_token,
        expires_at: signed.data.session.expires_at,
      });
    }

    return json({ ok: false, message: "عملیات ناشناخته است." }, 400);
  } catch (error) {
    // Roll back only this request's claim. If the database is temporarily
    // unavailable, the challenge remains protected rather than being reused.
    if (claimedOtpId !== null && claimedAt) {
      try {
        await db().from("telegram_otp")
          .update({ used_at: null })
          .eq("id", claimedOtpId)
          .eq("used_at", claimedAt);
      } catch (releaseError) {
        console.error("otp_claim_release_failed", releaseError);
      }
    }
    console.error(error);
    return json({ ok: false, message: "ورود مدیریت کامل نشد؛ کد هنوز در صورت اعتبار قابل تلاش مجدد است." }, 500);
  }
});
