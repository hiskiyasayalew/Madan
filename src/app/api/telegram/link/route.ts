
import { NextResponse } from "next/server";
import {
  createTelegramLink,
  getAuthenticatedUser,
} from "@/lib/telegram";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getAuthenticatedUser();
    const link = await createTelegramLink(user.id);

    return NextResponse.json({
      success: true,
      ...link,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to create Telegram link.";

    const status = message.startsWith("Unauthorized") ? 401 : 500;

    return NextResponse.json(
      { success: false, error: message },
      { status }
    );
  }
}
