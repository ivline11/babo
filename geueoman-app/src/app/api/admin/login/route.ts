import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminToken, checkSecret } from "@/lib/adminAuth";

/** Form POST from /admin/login: sets the HttpOnly admin cookie, never echoes the secret. */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const input = String(form?.get("secret") ?? "");
  const url = new URL(req.url);
  if (!checkSecret(input)) return NextResponse.redirect(new URL("/admin/login?e=1", url), 303);
  const res = NextResponse.redirect(new URL("/admin", url), 303);
  res.cookies.set(ADMIN_COOKIE, adminToken()!, { httpOnly: true, secure: url.protocol === "https:", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
