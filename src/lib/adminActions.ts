
"use server";

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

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

// --------------------------------------------------
// ADMIN AUTHORIZATION
// --------------------------------------------------

async function verifyAdminAccess() {
  const cookieStore = await cookies();

  const supabaseServer = createServerClient(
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
            // Cookie updates may not be available in this context.
          }
        },
      },
    }
  );

  const {
    data: { user },
    error: authError,
  } = await supabaseServer.auth.getUser();

  if (authError || !user) {
    throw new Error("Unauthorized: Please sign in.");
  }

  const { data: adminUser, error } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error || !adminUser || adminUser.role !== "admin") {
    throw new Error("Forbidden: Admin access required.");
  }

  return user;
}

// --------------------------------------------------
// FRONTEND CARDS
// --------------------------------------------------

export async function getFrontendCards() {
  const { data, error } = await supabaseAdmin
    .from("frontend_cards")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data;
}

export async function upsertFrontendCard(
  cardData: Record<string, unknown> & { id?: string }
) {
  const cleanData = { ...cardData };

  if (!cleanData.id) delete cleanData.id;

  const { data, error } = await supabaseAdmin
    .from("frontend_cards")
    .upsert(cleanData)
    .select();

  if (error) throw error;
  return data[0];
}

export async function deleteFrontendCard(id: string) {
  const { error } = await supabaseAdmin
    .from("frontend_cards")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

// --------------------------------------------------
// USERS
// --------------------------------------------------

export async function getAllUsers() {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function getPendingRequests() {
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("status", "pending");

  if (error) throw error;
  return data;
}

// CREATE USER (MANUAL)

export async function createAdminUser(
  userData: Record<string, unknown> & {
    email: string;
    password?: string;
    discipleship_group_id?: string | null;
  }
) {
  const { data: authUser, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email: userData.email,
      password: userData.password || "TempPassword123!",
      email_confirm: true,
    });

  if (authError) throw authError;

  const { password: _password, ...cleanUserData } = userData;

  const { data, error } = await supabaseAdmin
    .from("users")
    .insert([
      {
        id: authUser.user.id,
        ...cleanUserData,
        discipleship_group_id:
          userData.discipleship_group_id || null,
        status: "active",
        role: "user",
      },
    ])
    .select();

  if (error) throw error;

  return data[0];
}

// UPDATE USER

export async function updateUser(
  id: string,
  userData: Record<string, unknown> & {
    discipleship_group_id?: string | null;
  }
) {
  const updateData = { ...userData };

  if ("discipleship_group_id" in userData) {
    updateData.discipleship_group_id =
      userData.discipleship_group_id ?? null;
  }

  const { data, error } = await supabaseAdmin
    .from("users")
    .update(updateData)
    .eq("id", id)
    .select();

  if (error) throw error;

  return data[0];
}

// DELETE USER

export async function deleteUser(id: string) {
  const { error } = await supabaseAdmin
    .from("users")
    .delete()
    .eq("id", id);

  if (error) throw error;

  return { success: true };
}

export async function getSubAdmins() {
  const { data, error } = await supabaseAdmin
    .from("users")
    .select("*")
    .or("role.eq.sub-admin, assigned_service.neq.{}");

  if (error) throw error;
  return data;
}

// PROMOTE TO SUB-ADMIN

export async function promoteToSubAdmin(
  userId: string,
  serviceTypes: string[]
) {
  try {
    const uniqueRoles = [...new Set(serviceTypes)];

    const hasManagerRole = uniqueRoles.some(
      (s) => s !== "Church Leaders"
    );

    const updateData: {
      assigned_service: string[];
      role: string;
    } = {
      assigned_service: uniqueRoles,
      role: hasManagerRole ? "sub-admin" : "user",
    };

    const { data, error } = await supabaseAdmin
      .from("users")
      .update(updateData)
      .eq("id", userId)
      .select();

    if (error) throw error;

    return { success: true, data: data[0] };
  } catch (err: unknown) {
    console.error("Promotion Action Failed:", err);
    throw err;
  }
}

// --------------------------------------------------
// INVENTORY ACTIONS
// --------------------------------------------------

export async function getInventory() {
  const { data, error } = await supabaseAdmin
    .from("inventory")
    .select("*")
    .order("category", { ascending: true });

  if (error) throw error;
  return data;
}

export async function upsertInventoryItem(
  itemData: Record<string, unknown> & { id?: string }
) {
  const cleanData = { ...itemData };

  if (!cleanData.id) delete cleanData.id;

  const { data, error } = await supabaseAdmin
    .from("inventory")
    .upsert(cleanData)
    .select();

  if (error) throw error;
  return data[0];
}

export async function deleteInventoryItem(id: string) {
  const { error } = await supabaseAdmin
    .from("inventory")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

export async function demoteToUser(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("users")
    .update({
      role: "user",
      assigned_service: [],
    })
    .eq("id", userId)
    .select();

  if (error) throw error;
  return data[0];
}

// --------------------------------------------------
// SERVICE SUMMARY ACTIONS
// --------------------------------------------------

export async function getLatestSummary() {
  try {
    const { data, error } = await supabaseAdmin
      .from("service_summaries")
      .select("*")
      .order("service_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error("Summary fetch error:", error);
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

export async function updateServiceSummary(
  summaryData: Record<string, unknown> & { id?: string }
) {
  const cleanData = { ...summaryData };

  if (!cleanData.id) {
    delete cleanData.id;
  }

  const { data, error } = await supabaseAdmin
    .from("service_summaries")
    .upsert(cleanData)
    .select();

  if (error) {
    console.error("Database Error:", error.message);
    throw error;
  }

  return data[0];
}

export async function deleteServiceSummary(id: string) {
  const { error } = await supabaseAdmin
    .from("service_summaries")
    .delete()
    .eq("id", id);

  if (error) throw error;

  return { success: true };
}

// --------------------------------------------------
// GUEST HOUSE RESERVATIONS
// --------------------------------------------------

export async function getReservations() {
  const { data, error } = await supabaseAdmin
    .from("guest_house_reservations")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data;
}

export async function updateReservationStatus(
  id: string,
  status: "approved" | "rejected"
) {
  const { data, error } = await supabaseAdmin
    .from("guest_house_reservations")
    .update({ status })
    .eq("id", id)
    .select();

  if (error) throw error;
  return data[0];
}

export async function deleteReservation(id: string) {
  const { error } = await supabaseAdmin
    .from("guest_house_reservations")
    .delete()
    .eq("id", id);

  if (error) throw error;
}

// --------------------------------------------------
// SIGNUP REQUESTS
// --------------------------------------------------

export async function updateRequestStatus(
  id: string,
  newStatus: "approved" | "rejected"
) {
  const { data: request, error: fetchError } = await supabaseAdmin
    .from("profiles")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchError || !request) {
    throw new Error("Request not found");
  }

  if (newStatus === "rejected") {
    await supabaseAdmin
      .from("profiles")
      .delete()
      .eq("id", id);

    await supabaseAdmin.auth.admin.deleteUser(id);

    return { success: true };
  }

  const { data: existingUser } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("email", request.email)
    .maybeSingle();

  if (existingUser) {
    await supabaseAdmin
      .from("profiles")
      .delete()
      .eq("id", id);

    return {
      success: true,
      message: "User already existed in database.",
    };
  }

  const { error: insertError } = await supabaseAdmin
    .from("users")
    .insert([
      {
        id: request.id,
        full_name: request.full_name,
        username: request.username,
        email: request.email,
        phone: request.phone,
        city: request.city,
        subcity: request.subcity,
        woreda: request.woreda,
        gender: request.gender,
        age: request.age,
        marital_status: request.marital_status,
        previous_church: request.previous_church,
        baptism_date: request.baptism_date,
        baptism_place: request.baptism_place,
        discipleship_group_id:
          request.discipleship_group_id || null,
        status: "active",
        role: "user",
      },
    ]);

  if (insertError) {
    console.error("Insert Error:", insertError);
    throw new Error("Failed to move user to permanent table");
  }

  const { error: deleteError } = await supabaseAdmin
    .from("profiles")
    .delete()
    .eq("id", id);

  if (deleteError) throw deleteError;

  return { success: true };
}

// --------------------------------------------------
// LEADER IMAGE UPLOADS
// --------------------------------------------------

export async function uploadLeaderImage(
  file: File,
  fileName: string
) {
  try {
    const { error } = await supabaseAdmin.storage
      .from("leader-images")
      .upload(fileName, file, {
        cacheControl: "3600",
        upsert: true,
      });

    if (error) {
      console.error("Upload error details:", error);
      throw error;
    }

    const {
      data: { publicUrl },
    } = supabaseAdmin.storage
      .from("leader-images")
      .getPublicUrl(fileName);

    return publicUrl;
  } catch (error) {
    console.error("Upload failed:", error);
    throw error;
  }
}

export async function deleteLeaderImage(imageUrl: string) {
  if (!imageUrl) return;

  const fileName = imageUrl.split("/").pop();

  if (!fileName) return;

  const { error } = await supabaseAdmin.storage
    .from("leader-images")
    .remove([fileName]);

  if (error) {
    console.error("Error deleting image:", error);
  }
}

// --------------------------------------------------
// LEADER FRONTEND CARDS
// --------------------------------------------------

export async function getLeaderFrontendCards() {
  try {
    const { data, error } = await supabaseAdmin
      .from("leader_cards")
      .select("*")
      .order("order", { ascending: true });

    if (error) throw error;

    return data;
  } catch (error) {
    console.error("Error fetching leaders:", error);
    throw error;
  }
}

export async function upsertLeaderFrontendCard(
  cardData: Record<string, unknown> & { id?: string }
) {
  try {
    const cleanData = { ...cardData };

    if (!cleanData.id) delete cleanData.id;

    const { data, error } = await supabaseAdmin
      .from("leader_cards")
      .upsert(cleanData)
      .select();

    if (error) throw error;

    return data[0];
  } catch (error) {
    console.error("Error upserting leader:", error);
    throw error;
  }
}

export async function deleteLeaderFrontendCard(id: string) {
  try {
    const { error } = await supabaseAdmin
      .from("leader_cards")
      .delete()
      .eq("id", id);

    if (error) throw error;

    return { success: true };
  } catch (error) {
    console.error("Error deleting leader:", error);
    throw error;
  }
}

// --------------------------------------------------
// NEWS IMAGE UPLOADS
// --------------------------------------------------

export async function uploadNewsImage(
  file: File,
  fileName: string,
  userId: string
) {
  try {
    const { data: user, error: userError } = await supabaseAdmin
      .from("users")
      .select("assigned_service")
      .eq("id", userId)
      .single();

    if (userError || !user) {
      throw new Error("User not found");
    }

    if (!user.assigned_service?.includes("Frontend Manager")) {
      throw new Error(
        "You do not have permission to upload news images."
      );
    }

    const { error } = await supabaseAdmin.storage
      .from("frontend-assets")
      .upload(`news-assets/${fileName}`, file, {
        cacheControl: "3600",
        upsert: true,
      });

    if (error) throw error;

    const {
      data: { publicUrl },
    } = supabaseAdmin.storage
      .from("frontend-assets")
      .getPublicUrl(`news-assets/${fileName}`);

    return publicUrl;
  } catch (error) {
    console.error("Upload failed:", error);
    throw error;
  }
}

// --------------------------------------------------
// DISCIPLESHIP GROUPS
// --------------------------------------------------

export async function getDiscipleshipGroups() {
  await verifyAdminAccess();

  const { data, error } = await supabaseAdmin
    .from("discipleship_groups")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    console.error("Error fetching discipleship groups:", error);
    throw error;
  }

  return data ?? [];
}

export async function upsertDiscipleshipGroup(group: {
  id?: string;
  name: string;
  description?: string;
}) {
  await verifyAdminAccess();

  const groupData = {
    name: group.name.trim(),
    description: group.description?.trim() || "",
  };

  if (!groupData.name) {
    throw new Error("Group name is required.");
  }

  if (group.id) {
    const { data, error } = await supabaseAdmin
      .from("discipleship_groups")
      .update(groupData)
      .eq("id", group.id)
      .select()
      .single();

    if (error) {
      console.error("Discipleship group update error:", error);
      throw new Error(error.message);
    }

    return data;
  }

  const { data, error } = await supabaseAdmin
    .from("discipleship_groups")
    .insert([groupData])
    .select()
    .single();

  if (error) {
    console.error("Discipleship group creation error:", error);
    throw new Error(error.message);
  }

  return data;
}

export async function deleteDiscipleshipGroup(id: string) {
  await verifyAdminAccess();

  const { error } = await supabaseAdmin
    .from("discipleship_groups")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("Discipleship group deletion error:", error);
    throw new Error(error.message);
  }

  return { success: true };
}

export async function assignUserToDiscipleshipGroup(
  userId: string,
  groupId: string
) {
  await verifyAdminAccess();

  const { error } = await supabaseAdmin
    .from("users")
    .update({ discipleship_group_id: groupId })
    .eq("id", userId);

  if (error) {
    console.error("Group assignment error:", error);
    throw new Error(error.message);
  }

  return { success: true };
}

export async function removeUserFromDiscipleshipGroup(
  userId: string
) {
  await verifyAdminAccess();

  const { error } = await supabaseAdmin
    .from("users")
    .update({ discipleship_group_id: null })
    .eq("id", userId);

  if (error) {
    console.error("Group removal error:", error);
    throw new Error(error.message);
  }

  return { success: true };
}


// --------------------------------------------------
// GENERAL ASSEMBLY
// --------------------------------------------------

export async function getGeneralAssemblyMembers() {
  await verifyAdminAccess();

  const { data: entries, error: entriesError } = await supabaseAdmin
    .from("general_assembly")
    .select("id, user_id, created_at")
    .order("created_at", { ascending: false });

  if (entriesError) {
    console.error("General Assembly fetch error:", entriesError);
    throw new Error(entriesError.message);
  }

  if (!entries || entries.length === 0) {
    return [];
  }

  const userIds = entries.map((entry) => entry.user_id);

  const { data: users, error: usersError } = await supabaseAdmin
    .from("users")
    .select("id, full_name, username, email, phone, role")
    .in("id", userIds);

  if (usersError) {
    console.error("General Assembly users fetch error:", usersError);
    throw new Error(usersError.message);
  }

  const usersById = new Map(
    (users || []).map((user) => [user.id, user])
  );

  return entries
    .map((entry) => ({
      ...entry,
      user: usersById.get(entry.user_id) || null,
    }))
    .filter((entry) => entry.user !== null);
}

export async function getAvailableGeneralAssemblyUsers() {
  await verifyAdminAccess();

  const { data: existingEntries, error: entriesError } =
    await supabaseAdmin
      .from("general_assembly")
      .select("user_id");

  if (entriesError) {
    console.error("General Assembly lookup error:", entriesError);
    throw new Error(entriesError.message);
  }

  const existingUserIds = new Set(
    (existingEntries || []).map((entry) => entry.user_id)
  );

  const { data: users, error: usersError } = await supabaseAdmin
    .from("users")
    .select("id, full_name, username, email, phone, role")
    .neq("role", "admin")
    .order("full_name", { ascending: true });

  if (usersError) {
    console.error("Available users fetch error:", usersError);
    throw new Error(usersError.message);
  }

  return (users || []).filter(
    (user) => !existingUserIds.has(user.id)
  );
}

export async function addGeneralAssemblyMember(userId: string) {
  await verifyAdminAccess();

  if (!userId || typeof userId !== "string") {
    throw new Error("A valid member must be selected.");
  }

  // Confirm that the selected account exists and is not an admin.
  const { data: user, error: userError } = await supabaseAdmin
    .from("users")
    .select("id, role")
    .eq("id", userId)
    .single();

  if (userError || !user) {
    throw new Error("The selected user could not be found.");
  }

  if (user.role === "admin") {
    throw new Error("An administrator cannot be added as a member.");
  }

  const { data, error } = await supabaseAdmin
    .from("general_assembly")
    .insert({ user_id: userId })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("This member is already in the General Assembly.");
    }

    console.error("General Assembly add error:", error);
    throw new Error(error.message);
  }

  return data;
}

export async function removeGeneralAssemblyMember(userId: string) {
  await verifyAdminAccess();

  if (!userId || typeof userId !== "string") {
    throw new Error("A valid member must be selected.");
  }

  const { error } = await supabaseAdmin
    .from("general_assembly")
    .delete()
    .eq("user_id", userId);

  if (error) {
    console.error("General Assembly removal error:", error);
    throw new Error(error.message);
  }

  return { success: true };
}



// --------------------------------------------------
// AGELGAYOCH
// --------------------------------------------------

export async function getAgelgayochMembers() {
  await verifyAdminAccess();

  const { data: entries, error: entriesError } = await supabaseAdmin
    .from("agelgayoch")
    .select("id, user_id, membership_source, created_at")
    .order("created_at", { ascending: false });

  if (entriesError) {
    console.error("Agelgayoch fetch error:", entriesError);
    throw new Error(entriesError.message);
  }

  if (!entries || entries.length === 0) return [];

  const userIds = entries.map((entry) => entry.user_id);

  const { data: users, error: usersError } = await supabaseAdmin
    .from("users")
    .select("id, full_name, username, email, phone, role, assigned_service")
    .in("id", userIds);

  if (usersError) {
    console.error("Agelgayoch users fetch error:", usersError);
    throw new Error(usersError.message);
  }

  const usersById = new Map(
    (users || []).map((user) => [user.id, user])
  );

  return entries
    .map((entry) => ({
      ...entry,
      user: usersById.get(entry.user_id) || null,
    }))
    .filter((entry) => entry.user !== null);
}


export async function getAvailableAgelgayochUsers() {
  await verifyAdminAccess();

  const { data: existingEntries, error: entriesError } =
    await supabaseAdmin
      .from("agelgayoch")
      .select("user_id");

  if (entriesError) {
    throw new Error(entriesError.message);
  }

  const existingUserIds = new Set(
    (existingEntries || []).map((entry) => entry.user_id)
  );

  const { data: users, error: usersError } = await supabaseAdmin
    .from("users")
    .select("id, full_name, username, email, phone, role, assigned_service")
    .neq("role", "admin")
    .order("full_name", { ascending: true });

  if (usersError) {
    throw new Error(usersError.message);
  }

  return (users || []).filter(
    (user) => !existingUserIds.has(user.id)
  );
}


export async function addAgelgayochMember(userId: string) {
  await verifyAdminAccess();

  if (!userId || typeof userId !== "string") {
    throw new Error("A valid member must be selected.");
  }

  const { data: user, error: userError } = await supabaseAdmin
    .from("users")
    .select("id, role")
    .eq("id", userId)
    .single();

  if (userError || !user) {
    throw new Error("The selected user could not be found.");
  }

  if (user.role === "admin") {
    throw new Error("An administrator cannot be added as a member.");
  }

  const { data, error } = await supabaseAdmin
    .from("agelgayoch")
    .insert({
      user_id: userId,
      membership_source: "manual",
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("This member is already in Agelgayoch.");
    }

    console.error("Agelgayoch add error:", error);
    throw new Error(error.message);
  }

  return data;
}


export async function removeAgelgayochMember(userId: string) {
  await verifyAdminAccess();

  if (!userId || typeof userId !== "string") {
    throw new Error("A valid member must be selected.");
  }

  const { error } = await supabaseAdmin
    .from("agelgayoch")
    .delete()
    .eq("user_id", userId);

  if (error) {
    console.error("Agelgayoch removal error:", error);
    throw new Error(error.message);
  }

  return { success: true };
}


// --------------------------------------------------
// TELEGRAM NOTIFICATIONS
// --------------------------------------------------

type TelegramNotificationAudience =
  | "self"
  | "all"
  | "general-assembly"
  | "agelgayoch"
  | "discipleship"
  | "individual";

interface TelegramNotificationInput {
  title: string;
  message: string;
  audience: TelegramNotificationAudience;
  targetId?: string;
}

export async function sendTelegramNotification(
  input: TelegramNotificationInput
) {
  // Always verify admin access on the server.
  const admin = await verifyAdminAccess();

  const title = input.title?.trim();
  const message = input.message?.trim();
  const audience = input.audience;

  if (!title || !message) {
    throw new Error("Notification title and message are required.");
  }

  if (title.length > 200) {
    throw new Error("The notification title is too long.");
  }

  if (message.length > 3500) {
    throw new Error("The notification message is too long.");
  }

  const validAudiences: TelegramNotificationAudience[] = [
    "self",
    "all",
    "general-assembly",
    "agelgayoch",
    "discipleship",
    "individual",
  ];

  if (!validAudiences.includes(audience)) {
    throw new Error("Invalid notification audience.");
  }

  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured on the server.");
  }

  let recipientIds: string[] = [];

  // TEST: Send only to the currently signed-in administrator.
  if (audience === "self") {
    recipientIds = [admin.id];
  }

  // INDIVIDUAL MEMBER
  else if (audience === "individual") {
    if (!input.targetId) {
      throw new Error("Please select a member.");
    }

    const { data: selectedUser, error } = await supabaseAdmin
      .from("users")
      .select("id, role, status")
      .eq("id", input.targetId)
      .single();

    if (error || !selectedUser) {
      throw new Error("The selected member could not be found.");
    }

    if (selectedUser.role === "admin" || selectedUser.status !== "active") {
      throw new Error("The selected account is not an active member.");
    }

    recipientIds = [selectedUser.id];
  }

  // ALL ACTIVE MEMBERS
  else if (audience === "all") {
    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("status", "active")
      .neq("role", "admin");

    if (error) throw new Error(error.message);

    recipientIds = (data || []).map((user) => user.id);
  }

  // DISCIPLESHIP GROUP
  else if (audience === "discipleship") {
    if (!input.targetId) {
      throw new Error("Please select a discipleship group.");
    }

    const { data: group, error: groupError } = await supabaseAdmin
      .from("discipleship_groups")
      .select("id")
      .eq("id", input.targetId)
      .maybeSingle();

    if (groupError || !group) {
      throw new Error("The selected discipleship group was not found.");
    }

    const { data, error } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("discipleship_group_id", input.targetId)
      .eq("status", "active")
      .neq("role", "admin");

    if (error) throw new Error(error.message);

    recipientIds = (data || []).map((user) => user.id);
  }

  // GENERAL ASSEMBLY
  else if (audience === "general-assembly") {
    const { data: entries, error } = await supabaseAdmin
      .from("general_assembly")
      .select("user_id");

    if (error) throw new Error(error.message);

    recipientIds = (entries || []).map((entry) => entry.user_id);
  }

  // AGELGAYOCH
  else if (audience === "agelgayoch") {
    const { data: entries, error } = await supabaseAdmin
      .from("agelgayoch")
      .select("user_id");

    if (error) throw new Error(error.message);

    recipientIds = (entries || []).map((entry) => entry.user_id);
  }

  // Remove duplicates and ensure all broadcast recipients are active,
  // non-admin accounts.
  recipientIds = [...new Set(recipientIds)];

  if (audience !== "self" && audience !== "individual") {
    if (recipientIds.length > 0) {
      const { data: activeUsers, error } = await supabaseAdmin
        .from("users")
        .select("id")
        .in("id", recipientIds)
        .eq("status", "active")
        .neq("role", "admin");

      if (error) throw new Error(error.message);

      recipientIds = (activeUsers || []).map((user) => user.id);
    }
  }

  if (recipientIds.length === 0) {
    return {
      success: true,
      total: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      historySaved: false,
      details: [],
      message: "There are no eligible recipients in this audience.",
    };
  }

  // Find connected Telegram accounts.
  const { data: connections, error: connectionError } =
    await supabaseAdmin
      .from("telegram_connections")
      .select("user_id, telegram_chat_id")
      .in("user_id", recipientIds);

  if (connectionError) {
    throw new Error(
      `Could not retrieve Telegram connections: ${connectionError.message}`
    );
  }

  const connectionMap = new Map(
    (connections || []).map((connection) => [
      connection.user_id,
      connection.telegram_chat_id,
    ])
  );

  const text = `${title}\n\n${message}`;

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  const details: {
    userId: string;
    status: "sent" | "failed" | "skipped";
    error?: string;
  }[] = [];

  // Send sequentially to avoid overwhelming the Telegram Bot API.
  for (const userId of recipientIds) {
    const chatId = connectionMap.get(userId);

    if (!chatId) {
      skipped++;
      details.push({
        userId,
        status: "skipped",
      });
      continue;
    }

    try {
      const response = await fetch(
        `https://api.telegram.org/bot${botToken}/sendMessage`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            disable_web_page_preview: true,
          }),
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.ok) {
        throw new Error(
          result.description || "Telegram delivery failed."
        );
      }

      sent++;

      details.push({
        userId,
        status: "sent",
      });
    } catch (error) {
      failed++;

      details.push({
        userId,
        status: "failed",
        error:
          error instanceof Error
            ? error.message
            : "Unknown Telegram delivery error.",
      });
    }
  }

  return {
    success: true,
    total: recipientIds.length,
    sent,
    failed,
    skipped,
    details,

    // Notification history is not persisted by this action yet.
    historySaved: false,
  };
}
