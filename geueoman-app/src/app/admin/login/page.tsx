import type { Metadata } from "next";

export const metadata: Metadata = { title: "관리자", robots: { index: false, follow: false } };

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto max-w-sm space-y-4 p-6">
      <h1 className="text-xl font-extrabold">관리자</h1>
      <form method="post" action="/api/admin/login" className="space-y-3">
        <input name="secret" type="password" autoComplete="current-password" placeholder="ADMIN_SECRET" className="h-12 w-full rounded-xl border border-border bg-card px-4" />
        <button type="submit" className="h-12 w-full rounded-xl bg-foreground font-bold text-background">
          들어가기
        </button>
      </form>
      {sp.e === "1" && <p className="text-sm text-destructive">비밀번호가 달라요</p>}
      {sp.e === "2" && <p className="text-sm text-destructive">너무 많이 틀렸어요. 15분 뒤에 다시 해 주세요</p>}
    </main>
  );
}
