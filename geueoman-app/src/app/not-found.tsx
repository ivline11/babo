import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-8 text-center">
      <div>
        <p className="text-5xl">🧭</p>
        <h1 className="mt-3 text-xl font-extrabold">길을 잃었어요</h1>
        <p className="mt-1 text-sm text-muted-foreground">링크가 바뀌었거나 사라졌어요.</p>
        <Link href="/" className="mt-6 inline-block rounded-2xl bg-primary px-6 py-3.5 font-bold text-primary-foreground">
          장소 추천받기
        </Link>
      </div>
    </div>
  );
}
