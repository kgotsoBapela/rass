"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, type MemberRole, type MemberStatus } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "@/lib/password";
import type { FormState } from "@/components/ui";

const ROLES: MemberRole[] = ["admin", "member"];
const STATUSES: MemberStatus[] = ["active", "paused", "left"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(formData: FormData, name: string) {
  const v = formData.get(name);
  return typeof v === "string" ? v.trim() : "";
}

export async function inviteMember(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();

  const fullName = text(formData, "full_name");
  const email = text(formData, "email").toLowerCase();
  if (!fullName) return { error: "Enter the member's full name." };
  if (!EMAIL_RE.test(email)) return { error: "Enter a valid email address." };

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
    redirectTo: `${SITE_URL}/set-password`,
  });
  if (error) {
    if (/already/i.test(error.message)) return { error: "Someone with that email is already a member." };
    return { error: `Invite failed: ${error.message}` };
  }

  revalidatePath("/members");
  return { ok: `Invite sent to ${email}.` };
}

export async function updateMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();

  const id = text(formData, "id");
  const fullName = text(formData, "full_name");
  const role = text(formData, "role") as MemberRole;
  const status = text(formData, "status") as MemberStatus;
  const effectiveOn = text(formData, "status_effective_on");

  if (!id) return { error: "Missing member." };
  if (!fullName) return { error: "Name can't be empty." };
  if (!ROLES.includes(role)) return { error: "Pick a valid role." };
  if (!STATUSES.includes(status)) return { error: "Pick a valid status." };
  if (!DATE_RE.test(effectiveOn)) return { error: "Pick the date the status takes effect." };

  if (id === me.id && (role !== me.role || status !== me.status)) {
    return { error: "You can't change your own role or status. Ask another admin." };
  }

  // Runs as the signed-in admin, so row-level security and the
  // "always one active admin" rule in the database still apply.
  const supabase = await createClient();
  const { error } = await supabase
    .from("members")
    .update({ full_name: fullName, role, status, status_effective_on: effectiveOn })
    .eq("id", id);

  if (error) {
    if (/active admin/i.test(error.message)) return { error: "RASS-DC must keep at least one active admin." };
    return { error: `Couldn't save: ${error.message}` };
  }

  revalidatePath("/members");
  return { ok: "Saved." };
}

/**
 * An admin sets another member's password directly (e.g. when email isn't
 * getting through). Uses the secret key, only after the caller is checked as
 * an admin. The password is never logged or stored by the app; the audit log
 * records only who set whose password, and when.
 */
export async function setMemberPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await requireAdmin();

  const id = text(formData, "id");
  const password = formData.get("password");
  const confirm = formData.get("confirm");

  if (!id) return { error: "Missing member." };
  if (id === me.id) return { error: "Change your own password from “Forgot password” on the sign-in page." };
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return { error: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH) {
    return { error: `Use at most ${MAX_PASSWORD_LENGTH} characters.` };
  }
  if (password !== confirm) return { error: "The two passwords don't match." };

  const supabase = await createClient();
  const { data: member } = await supabase.from("members").select("id, email").eq("id", id).maybeSingle();
  if (!member) return { error: "Member not found." };

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(id, { password });
  if (error) return { error: `Couldn't set the password: ${error.message}` };

  // Runs as the signed-in admin so the audit entry names them.
  const { error: logError } = await supabase.rpc("log_password_set", { p_member_id: id });
  if (logError) {
    return { ok: `Password set for ${member.email}, but the audit entry failed: ${logError.message}` };
  }
  return { ok: `New password set for ${member.email}. Share it with them privately.` };
}
