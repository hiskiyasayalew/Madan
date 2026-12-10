
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import {
  getTelegramAdminClient,
  hashTelegramToken,
} from "@/lib/telegram";

export const runtime = "nodejs";

type TelegramUpdate = {
  message?: {
    text?: string;
    from?: {
      id: number;
      is_bot?: boolean;
      username?: string;
    };
    chat?: {
      id: number;
      type: string;
    };
  };
};

function validWebhookSecret(received: string | null) {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;

  if (!expected || !received) return false;

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}

async function replyToTelegram(chatId: number, text: string) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    throw new Error("Telegram bot token is not configured.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
      cache: "no-store",
    }
  );

  if (!response.ok) {
    throw new Error("Telegram could not send the confirmation message.");
  }
}

export async function POST(request: NextRequest) {
  if (!validWebhookSecret(
    request.headers.get("x-telegram-bot-api-secret-token")
  )) {
    return NextResponse.json(
      { success: false, error: "Invalid webhook secret." },
      { status: 401 }
    );
  }

  try {
    const update = (await request.json()) as TelegramUpdate;
    const message = update.message;

    // We only link private conversations, never groups or channels.
    if (
      !message?.text ||
      !message.from ||
      !message.chat ||
      message.chat.type !== "private" ||
      message.from.is_bot
    ) {
      return NextResponse.json({ success: true });
    }

    const match = message.text.match(
      /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{43})$/
    );

    if (!match) {
      return NextResponse.json({ success: true });
    }

    const token = match[1];
    const tokenHash = hashTelegramToken(token);
    const supabase = getTelegramAdminClient();

    // Atomically consume an unused, unexpired token.
    // A token can only be successfully consumed once.
    const { data: linkToken, error: tokenError } = await supabase
      .from("telegram_link_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token_hash", tokenHash)
      .is("used_at", null)
      .gt("expires_at", new Date().toISOString())
      .select("user_id")
      .maybeSingle();

    if (tokenError) {
      console.error("Telegram token validation failed:", tokenError);
      return NextResponse.json(
        { success: false },
        { status: 500 }
      );
    }

    if (!linkToken) {
      await replyToTelegram(
        message.chat.id,
        "This connection link is invalid or has expired. Please generate a new Telegram connection link from your church website."
      );

      return NextResponse.json({ success: true });
    }

    const { error: connectionError } = await supabase
      .from("telegram_connections")
      .upsert(
        {
          user_id: linkToken.user_id,
          telegram_chat_id: String(message.chat.id),
          telegram_user_id: String(message.from.id),
          telegram_username: message.from.username ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );

    if (connectionError) {
      console.error("Telegram account connection failed:", connectionError);

      await replyToTelegram(
        message.chat.id,
        "We couldn't complete your account connection. Please contact the church administrator."
      );

      return NextResponse.json(
        { success: false },
        { status: 500 }
      );
    }

    await replyToTelegram(
      message.chat.id,
      "Your Telegram account has been successfully connected to your church account. You can now receive official church notifications here. Welcome!"
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Telegram webhook error:", error);

    return NextResponse.json(
      { success: false, error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
