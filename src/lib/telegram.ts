
import "server-only";

import { createHash, randomBytes } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Supabase server environment variables are missing.");
  }

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function getAuthenticatedUser() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("Supabase authentication environment variables are missing.");
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Cookie updates may not be available in every context.
        }
      },
    },
  });

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Unauthorized. Please sign in.");
  }

  return user;
}

export function getTelegramAdminClient() {
  return getSupabaseAdmin();
}

export function hashTelegramToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createTelegramLink(userId: string) {
  const botUsername = process.env.TELEGRAM_BOT_USERNAME;

  if (!botUsername) {
    throw new Error("TELEGRAM_BOT_USERNAME is not configured.");
  }

  // A 256-bit, URL-safe, one-time token.
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashTelegramToken(token);

  const supabase = getSupabaseAdmin();

  // Invalidate any previous unused linking tokens for this user.
  const { error: invalidateError } = await supabase
    .from("telegram_link_tokens")
    .update({ used_at: new Date().toISOString() })
    .eq("user_id", userId)
    .is("used_at", null);

  if (invalidateError) {
    console.error("[Telegram] Failed to invalidate previous tokens:", {
      message: invalidateError.message,
      code: invalidateError.code,
      details: invalidateError.details,
      hint: invalidateError.hint,
    });

    throw new Error("Could not refresh the Telegram linking token.");
  }

  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  const { error } = await supabase
    .from("telegram_link_tokens")
    .insert({
      user_id: userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
    });

  if (error) {
    console.error("[Telegram] Failed to insert new token:", {
      message: error.message,
      code: error.code,
      details: error.details,
      hint: error.hint,
    });

    throw new Error("Could not create the Telegram linking token.");
  }

  return {
    url: `https://t.me/${botUsername.replace(/^@/, "")}?start=${token}`,
    expiresAt,
  };
}
