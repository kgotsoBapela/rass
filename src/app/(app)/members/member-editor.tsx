"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Card, FormMessage, Input, Label, Select } from "@/components/ui";
import type { Member } from "@/lib/auth";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { setMemberPassword, updateMember } from "./actions";

const STATUS_STYLE = {
  active: "bg-peloton-50 text-peloton-800",
  paused: "bg-amber-50 text-amber-800",
  left: "bg-slate-100 text-slate-600",
} as const;

export function MemberEditor({ member, isSelf }: { member: Member; isSelf: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateMember, null);
  const prefix = `m_${member.id}`;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">
            <Link href={`/members/${member.id}`} className="hover:text-peloton-800 hover:underline">
              {member.full_name || "(no name yet)"}
            </Link>
            {isSelf && <span className="ml-2 text-xs font-normal text-slate-500">you</span>}
          </p>
          <p className="truncate text-sm text-slate-500">{member.email}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {member.role === "admin" && (
            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-800">
              Admin
            </span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[member.status]}`}>
            {member.status}
          </span>
          <Button variant="secondary" className="px-3 py-1.5" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Close" : "Edit"}
          </Button>
        </div>
      </div>

      {open && (
        <form action={action} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <input type="hidden" name="id" value={member.id} />
          <div>
            <Label htmlFor={`${prefix}_name`}>Full name</Label>
            <Input id={`${prefix}_name`} name="full_name" defaultValue={member.full_name} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <Label htmlFor={`${prefix}_role`}>Role</Label>
              <Select id={`${prefix}_role`} name="role" defaultValue={member.role} disabled={isSelf}>
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </Select>
              {isSelf && <input type="hidden" name="role" value={member.role} />}
            </div>
            <div>
              <Label htmlFor={`${prefix}_status`}>Status</Label>
              <Select id={`${prefix}_status`} name="status" defaultValue={member.status} disabled={isSelf}>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="left">Left</option>
              </Select>
              {isSelf && <input type="hidden" name="status" value={member.status} />}
            </div>
            <div>
              <Label htmlFor={`${prefix}_date`}>Status from</Label>
              <Input
                id={`${prefix}_date`}
                name="status_effective_on"
                type="date"
                defaultValue={member.status_effective_on}
                required
              />
            </div>
          </div>
          {isSelf && (
            <p className="text-xs text-slate-500">Another admin must change your own role or status.</p>
          )}
          <FormMessage state={state} />
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      )}

      {open && !isSelf && <SetPassword member={member} />}
    </Card>
  );
}

function SetPassword({ member }: { member: Member }) {
  const [state, action, pending] = useActionState(setMemberPassword, null);
  const [show, setShow] = useState(false);
  const prefix = `pw_${member.id}`;

  return (
    <form action={action} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      <input type="hidden" name="id" value={member.id} />
      <div>
        <h3 className="text-sm font-semibold">Set a new password</h3>
        <p className="text-xs text-slate-500">
          For when the reset email doesn&apos;t arrive. Give the password to {member.full_name || "them"} privately.
          The app doesn&apos;t keep it; the audit log only records that you changed it.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${prefix}_new`}>New password</Label>
          <Input
            id={`${prefix}_new`}
            name="password"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        </div>
        <div>
          <Label htmlFor={`${prefix}_confirm`}>Type it again</Label>
          <Input
            id={`${prefix}_confirm`}
            name="confirm"
            type={show ? "text" : "password"}
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
        Show password
      </label>
      <p className="text-xs text-slate-500">At least {MIN_PASSWORD_LENGTH} characters.</p>
      <FormMessage state={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? "Setting…" : "Set password"}
      </Button>
    </form>
  );
}
