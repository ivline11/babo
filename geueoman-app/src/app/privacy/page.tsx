import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata: Metadata = { title: "개인정보 안내" };

// Plain-language notice (draft). The formal privacy policy and 위치정보법 review are tracked in checklist §14.
export default function Privacy() {
  return (
    <div className="min-h-dvh px-5 pb-16">
      <header className="-mx-3 flex items-center gap-2 py-3">
        <Link href="/" aria-label="홈" className="grid size-10 place-items-center rounded-full active:bg-muted">
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="text-lg font-bold">개인정보 안내</h1>
      </header>
      <div className="space-y-6 text-[14px] leading-relaxed">
        <Section title="회원가입 없이 써요">
          이름, 전화번호, 이메일을 받지 않아요. 기기마다 무작위 번호를 하나 만들어 이 기기 안에만 저장하고, 사용 통계를 셀 때만 써요.
        </Section>
        <Section title="현재 위치">
          📍 버튼을 누를 때만 위치를 한 번 받아 가장 가까운 지하철역을 찾고 바로 버려요. 좌표는 저장하지도, 기록하지도 않아요. 위치 권한을 주지 않아도 역 이름을 직접 넣으면 똑같이 쓸 수 있어요.
        </Section>
        <Section title="공유하면 저장되는 것">
          공유 링크를 만들면 입력한 출발역 이름, 고른 장소, 코스 장소 이름과 링크가 저장돼요. 링크는 무작위 주소라 링크를 받은 사람만 볼 수 있어요.
        </Section>
        <Section title="만남 지도">
          공유된 결과를 출발역의 구·시 단위로만 모아서 보여줘요. 같은 동네에서 같은 장소로 3번 이상 모인 경우만 공개하고, 개인을 알아볼 수 있는 정보는 넣지 않아요.
        </Section>
        <Section title="방문 기록">
          서비스 개선과 수업 과제 분석을 위해 방문할 때 무작위 기기 번호, 접속 IP 주소 앞부분(뒤 두 자리는 가림), 들어온 경로(어느 사이트·홍보 링크에서 왔는지), 기기 종류(모바일·PC), 방문 시각과 누른 버튼을 기록해요. 이 기록은 비공개 구글 스프레드시트에 저장되어 운영자와 수업 담당자만 볼 수 있고, 이름·연락처·위치 좌표는 들어가지 않아요. IP 주소는 ipify(api.ipify.org)로 확인해요.
        </Section>
        <Section title="함께 쓰는 서비스">
          장소 정보는 카카오, 실시간 혼잡도는 서울시 실시간 도시데이터, 대중교통 경로는 ODsay에서 받아와요. 데이터는 Supabase와 구글 스프레드시트, 서비스는 Vercel에서 운영해요.
        </Section>
        <p className="text-xs text-muted-foreground">이 안내는 초안이에요. 정식 개인정보 처리방침은 출시 전에 공개할 예정이에요.</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">{title}</h2>
      <p className="text-foreground/80">{children}</p>
    </section>
  );
}
