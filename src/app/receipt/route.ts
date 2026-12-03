import { type NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Opens a private receipt / proof file. The signed URL is created as the
 * signed-in user, so storage row-level security decides who may see it:
 * admins see everything, members see expense receipts and their own proof.
 */
export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path") ?? "";
  if (!/^(expenses|contributions\/[0-9a-f-]{36})\/[0-9a-f-]{36}\.[a-z0-9]{1,5}$/.test(path)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, 60);
  if (error || !data?.signedUrl) {
    return new NextResponse("Not found", { status: 404 });
  }
  const res = NextResponse.redirect(data.signedUrl);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
