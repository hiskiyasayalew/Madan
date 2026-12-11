
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const runtime = "nodejs";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  }
);

type Audience =
  | "self"
  | "all"
  | "general-assembly"
  | "agelgayoch"
  | "discipleship"
  | "individual";

async function verifyAdmin() {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
            // Cookie updates may not be available here.
          }
        },
      },
    }
  );

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("Unauthorized.");
  }

  const { data: profile, error: profileError } =
    await supabaseAdmin
      .from("users")
      .select("id, role")
      .eq("id", user.id)
      .single();

  if (profileError || profile?.role !== "admin") {
    throw new Error("Admin access required.");
  }

  return user;
}

async function getRecipients(
  audience: Audience,
  adminId: string,
  targetId?: string
): Promise<string[]> {
  if (audience === "self") {
    return [adminId];
  }

  if (audience === "individual") {
    if (!targetId) {
      throw new Error("Select a member.");
    }

    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("id", targetId)
      .neq("role", "admin")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error("Member not found.");

    return [data.id];
  }

  if (audience === "all") {
    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("status", "active")
      .neq("role", "admin");

    if (error) throw error;

    return (data || []).map((u) => u.id);
  }

  if (audience === "general-assembly") {
    const { data, error } = await supabaseAdmin
      .from("general_assembly")
      .select("user_id");

    if (error) throw error;

    return [...new Set((data || []).map((u) => u.user_id))];
  }

  if (audience === "agelgayoch") {
    const { data, error } = await supabaseAdmin
      .from("agelgayoch")
      .select("user_id");

    if (error) throw error;

    return [...new Set((data || []).map((u) => u.user_id))];
  }

  if (audience === "discipleship") {
    if (!targetId) {
      throw new Error("Select a discipleship group.");
    }

    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("discipleship_group_id", targetId)
      .eq("status", "active");

    if (error) throw error;

    return (data || []).map((u) => u.id);
  }

  throw new Error("Invalid notification audience.");
}

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdmin();

    const body = await request.json();

    const title =
      typeof body.title === "string" ? body.title.trim() : "";

    const message =
      typeof body.message === "string"
        ? body.message.trim()
        : "";

    const audience = body.audience as Audience;
    const targetId =
      typeof body.targetId === "string"
        ? body.targetId
        : undefined;

    if (!title || !message) {
      return NextResponse.json(
        { success: false, error: "Title and message are required." },
        { status: 400 }
      );
    }

    if (title.length > 150 || message.length > 3500) {
      return NextResponse.json(
        { success: false, error: "Message is too long." },
        { status: 400 }
      );
    }

    const allowedAudiences: Audience[] = [
      "self",
      "all",
      "general-assembly",
      "agelgayoch",
      "discipleship",
      "individual",
    ];

    if (!allowedAudiences.includes(audience)) {
      return NextResponse.json(
        { success: false, error: "Invalid audience." },
        { status: 400 }
      );
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!botToken) {
      throw new Error("Telegram bot is not configured.");
    }

    const recipientIds = await getRecipients(
      audience,
      admin.id,
      targetId
    );

    if (recipientIds.length === 0) {
      return NextResponse.json(
        { success: false, error: "No recipients found." },
        { status: 404 }
      );
    }

    const { data: connections, error: connectionError } =
      await supabaseAdmin
        .from("telegram_connections")
        .select("user_id, telegram_chat_id")
        .in("user_id", recipientIds);

    if (connectionError) throw connectionError;

    const connected = connections || [];
    const results: Array<{
      user_id: string;
      status: "sent" | "failed" | "skipped";
      error?: string;
    }> = [];

    const connectedIds = new Set(
      connected.map((c) => c.user_id)
    );

    for (const userId of recipientIds) {
      if (!connectedIds.has(userId)) {
        results.push({
          user_id: userId,
          status: "skipped",
        });
      }
    }

    // Send sequentially to reduce Telegram rate-limit issues.
    for (const connection of connected) {
      try {
        const response = await fetch(
          `https://api.telegram.org/bot${botToken}/sendMessage`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              chat_id: connection.telegram_chat_id,
              text: `📢 ${title}\n\n${message}`,
              disable_web_page_preview: true,
            }),
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok || !result.ok) {
          results.push({
            user_id: connection.user_id,
            status: "failed",
            error: result.description || "Telegram delivery failed.",
          });
        } else {
          results.push({
            user_id: connection.user_id,
            status: "sent",
          });
        }
      } catch (error) {
        results.push({
          user_id: connection.user_id,
          status: "failed",
          error:
            error instanceof Error
              ? error.message
              : "Unknown delivery error.",
        });
      }
    }

    const sentCount = results.filter(
      (r) => r.status === "sent"
    ).length;

    const failedCount = results.filter(
      (r) => r.status === "failed"
    ).length;

    const skippedCount = results.filter(
      (r) => r.status === "skipped"
    ).length;

    const { error: logError } = await supabaseAdmin
      .from("telegram_notification_logs")
      .insert({
        title,
        message,
        target_type: audience,
        target_id: targetId || null,
        sent_by: admin.id,
        total_recipients: recipientIds.length,
        sent_count: sentCount,
        failed_count: failedCount,
        skipped_count: skippedCount,
        delivery_results: results,
      });

    if (logError) {
      console.error(
        "[Telegram] Notification history save failed:",
        logError
      );
    }

    return NextResponse.json({
      success: true,
      total: recipientIds.length,
      sent: sentCount,
      failed: failedCount,
      skipped: skippedCount,
      historySaved: !logError,
    });
  } catch (error) {
    console.error("[Telegram Admin Notification]", error);

    const message =
      error instanceof Error ? error.message : "Internal error.";

    const status =
      message === "Unauthorized." ? 401 :
      message === "Admin access required." ? 403 : 500;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
