import { Suspense } from "react";
import { Card } from "@/components/ui";
import { getCurrentMember } from "@/lib/auth";

export default function HomePage() {
  return (
    <Suspense fallback={<Card className="h-40 animate-pulse">{null}</Card>}>
      <Welcome />
    </Suspense>
  );
}

const STATUS_LABEL = { active: "Active", paused: "Paused", left: "Left" } as const;

async function Welcome() {
  const me = await getCurrentMember();
  const firstName = me.full_name.split(" ")[0] || me.email;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Hi {firstName}</h1>
      <Card>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-slate-500">Role</dt>
            <dd className="font-medium capitalize">{me.role}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd className="font-medium">{STATUS_LABEL[me.status]}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Member since</dt>
            <dd className="font-medium">{formatDate(me.joined_on)}</dd>
          </div>
        </dl>
      </Card>
      <Card className="border-dashed bg-slate-50 text-sm text-slate-600">
        Your target, payments and the group&apos;s progress will show here once contributions are set up.
      </Card>
    </div>
  );
}

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
