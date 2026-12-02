import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type MemberRole = "admin" | "member";
export type MemberStatus = "active" | "paused" | "left";

export type Member = {
  id: string;
  full_name: string;
  email: string;
  role: MemberRole;
  status: MemberStatus;
  status_effective_on: string;
  joined_on: string;
  left_on: string | null;
};

export const MEMBER_COLUMNS =
  "id, full_name, email, role, status, status_effective_on, joined_on, left_on";

/**
 * The signed-in member, or a redirect to /login. Deduplicated per request.
 * Every page and server action that needs a user goes through here.
 */
export const getCurrentMember = cache(async (): Promise<Member> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: member } = await supabase
    .from("members")
    .select(MEMBER_COLUMNS)
    .eq("id", userId)
    .single<Member>();

  if (!member) redirect("/login");
  return member;
});

export async function requireAdmin(): Promise<Member> {
  const member = await getCurrentMember();
  if (member.role !== "admin") redirect("/");
  return member;
}
