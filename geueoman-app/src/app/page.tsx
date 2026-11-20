import { Suspense } from "react";
import { MainForm } from "@/components/MainForm";

export default function Home() {
  return (
    <Suspense>
      <MainForm />
    </Suspense>
  );
}
