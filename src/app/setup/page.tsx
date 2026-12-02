import type { Metadata } from "next";
import { AuthShell } from "@/components/ui";
import { missingEnvVars } from "@/lib/env";

export const metadata: Metadata = { title: "Setup needed" };

export default function SetupPage() {
  const missing = missingEnvVars();
  return (
    <AuthShell
      title={missing.length ? "Setup needed" : "Setup complete"}
      subtitle={
        missing.length
          ? "RASS-DC isn't connected to its database yet. Add these to .env.local and restart the app:"
          : "All settings are present. Go to the sign-in page."
      }
    >
      {missing.length > 0 && (
        <ul className="space-y-1 font-mono text-sm text-slate-800">
          {missing.map((name) => (
            <li key={name} className="rounded bg-slate-100 px-2 py-1">
              {name}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm text-slate-600">See README.md, “Set up Supabase”.</p>
    </AuthShell>
  );
}
