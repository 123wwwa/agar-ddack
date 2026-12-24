import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import { updateSetting, usePreferences } from "@/lib/preferences";

const SWITCHES = [
    ["showSkin", "스킨"],
    ["showName", "이름"],
    ["showColor", "색상"],
    ["showMass", "질량"],
    ["showDarkTheme", "다크모드"],
    ["showLeaderBoard", "리더보드"],
    ["showChat", "채팅"],
    ["showExpbar", "경험치 바"],
    ["smooth", "부드러운 렌더링"],
    ["cellTrans", "세포 투명도"],
    ["ignoreSmall", "퍼포먼스 (저해상도, 큰 세포일 때 먹이 숨김)"],
    ["mouseLine", "마우스 라인"],
    ["mouseFeed", "마우스 피드 (좌클릭 분열, 우클릭 먹이)"],
    ["showBackground", "크리스마스 모드"],
];

function Switch({ label, isOn, onChange }) {
    return (
        <label className="flex cursor-pointer items-center gap-3 py-1">
            <input
                type="checkbox"
                className="peer sr-only"
                checked={isOn}
                onChange={(event) => onChange(event.target.checked)}
            />
            <span className="relative h-6 w-11 shrink-0 rounded-full bg-gray-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-blue-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-4 peer-focus-visible:ring-blue-300" />
            {label}
        </label>
    );
}

function Slider({ label, icons, ...input }) {
    return (
        <label className="mt-4 block">
            {label}
            <span className="flex items-center gap-3">
                {icons && <Icon name={icons[0]} />}
                <input type="range" className="w-full" {...input} />
                {icons && <Icon name={icons[1]} />}
            </span>
        </label>
    );
}

export default function SettingsDialog({ onClose }) {
    const { settings } = usePreferences();
    return (
        <Dialog title="설정" onClose={onClose}>
            {SWITCHES.map(([name, label]) => (
                <Switch
                    key={name}
                    label={label}
                    isOn={settings[name]}
                    onChange={(isOn) => updateSetting(name, isOn)}
                />
            ))}
            <Slider
                label="핑 사운드"
                icons={["volume-low", "volume-high"]}
                min={0}
                max={1}
                step={0.1}
                value={settings.volume}
                onChange={(event) => updateSetting("volume", event.target.valueAsNumber)}
            />
            <Slider
                label={`애니메이션 시간 (${settings.animationDuration}ms, 짧을수록 반응이 빠릅니다)`}
                min={30}
                max={210}
                step={30}
                value={settings.animationDuration}
                onChange={(event) => updateSetting("animationDuration", event.target.valueAsNumber)}
            />
        </Dialog>
    );
}
