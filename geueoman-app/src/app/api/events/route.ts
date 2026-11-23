import { NextResponse } from "next/server";
import { z } from "zod";
import { eventsNear } from "@/engine";
import { kstClock } from "@/lib/data";
import { bad } from "@/lib/http";
import { listEvents } from "@/services/events";

const Q = z.object({
  lat: z.coerce.number().min(33).max(39),
  lng: z.coerce.number().min(124).max(132),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET(req: Request) {
  const p = Q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!p.success) return bad("입력한 내용을 다시 확인해 주세요");
  const date = p.data.date ?? kstClock().date;
  return NextResponse.json(eventsNear(await listEvents(date), p.data.lat, p.data.lng, date).slice(0, 20));
}
