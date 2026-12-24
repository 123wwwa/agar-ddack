import Page from "@/components/Page";
import { formatKey } from "@/lib/format";
import { usePreferences } from "@/lib/preferences";

export default function GuidePage() {
    const { shortcuts } = usePreferences();
    const controls = [
        ["마우스 이동", "세포가 마우스를 따라 움직입니다"],
        [formatKey(shortcuts.split), "분열합니다. 질량이 절반인 세포 두 개가 됩니다"],
        [
            [shortcuts.split4, shortcuts.split8, shortcuts.split16].map(formatKey).join(" / "),
            "한 번에 4 / 8 / 16개로 분열합니다",
        ],
        [`${formatKey(shortcuts.feed)} / ${formatKey(shortcuts.autofeed)}`, "먹이를 한 번 / 계속 뱉습니다"],
        [formatKey(shortcuts.freeze), "제자리에 멈춥니다. 다시 누르면 풀립니다"],
        [formatKey(shortcuts.spectate), "관전 중에 자유 시점과 플레이어 시점을 전환합니다"],
        ["마우스 휠", "화면을 확대하거나 축소합니다"],
        ["Ctrl + 드래그", "그 위치에 핑을 찍습니다. 드래그한 방향에 따라 종류가 달라집니다"],
        ["Enter", "채팅을 입력합니다. 이름을 누르면 귓속말, 차단, 신고를 할 수 있습니다"],
        ["Esc", "메뉴를 엽니다"],
    ];
    const rules = [
        "작은 세포와 먹이를 먹고 성장하세요. 나보다 큰 세포에게 먹히면 끝납니다.",
        "바이러스보다 큰 세포가 바이러스를 먹으면 여러 조각으로 터집니다.",
        "분열한 세포는 시간이 지나면 다시 합칠 수 있습니다.",
        "로그인하면 경험치가 쌓여 계정 레벨이 오르고, 설정과 차단 목록이 저장됩니다.",
    ];

    return (
        <Page title="게임 방법">
            <section className="rounded-2xl bg-white p-6 shadow">
                <h2 className="mb-3 text-lg font-bold">규칙</h2>
                <ul className="list-disc space-y-1 pl-5">
                    {rules.map((rule) => (
                        <li key={rule}>{rule}</li>
                    ))}
                </ul>
            </section>
            <section className="mt-6 rounded-2xl bg-white p-6 shadow">
                <h2 className="mb-3 text-lg font-bold">조작법</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                    {controls.map(([key, description]) => (
                        <div key={key} className="contents">
                            <dt className="font-bold">{key}</dt>
                            <dd>{description}</dd>
                        </div>
                    ))}
                </dl>
            </section>
        </Page>
    );
}
