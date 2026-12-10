import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui";
import { MEMBER_COLUMNS, requireAdmin, type Member } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InviteForm } from "./invite-form";
import { MemberEditor } from "./member-editor";

export const metadata: Metadata = { title: "Members" };

export default function MembersPage() {
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">Members</h1>
      <Suspense fallback={<Card className="h-64 animate-pulse">{null}</Card>}>
        <MembersAdmin />
      </Suspense>
    </div>
  );
}

async function MembersAdmin() {
  const me = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("members")
    .select(MEMBER_COLUMNS)
    .order("status")
    .order("full_name");

  if (error) {
    return <Card className="text-sm text-red-700">Couldn&apos;t load members: {error.message}</Card>;
  }
  const members = (data ?? []) as Member[];
  const counts = {
    active: members.filter((m) => m.status === "active").length,
    paused: members.filter((m) => m.status === "paused").length,
    left: members.filter((m) => m.status === "left").length,
  };

  return (
    <>
      <Card>
        <h2 className="text-base font-semibold">Invite a member</h2>
        <p className="mt-1 text-sm text-slate-600">
          They get an email with a link to choose a password.
        </p>
        <div className="mt-4">
          <InviteForm />
        </div>
      </Card>

      <section className="space-y-3">
        <p className="text-sm text-slate-600">
          {counts.active} active · {counts.paused} paused · {counts.left} left
        </p>
        {members.map((m) => (
          <MemberEditor key={m.id} member={m} isSelf={m.id === me.id} />
        ))}
      </section>
    </>
  );
}
