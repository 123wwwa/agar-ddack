import Dialog from "@/components/Dialog";
import { formatKey } from "@/lib/format";
import { updateShortcut, usePreferences } from "@/lib/preferences";

const COMMANDS = [
    ["split", "분열 (관전 중: 다음 플레이어)"],
    ["split4", "4분열"],
    ["split8", "8분열"],
    ["split16", "16분열"],
    ["feed", "먹이 (단발)"],
    ["autofeed", "먹이 (연사)"],
    ["freeze", "정지"],
    ["spectate", "관전 시점 전환"],
];

/** These keys have a fixed meaning in the game or in the browser. */
const RESERVED = ["Escape", "Enter", "Tab"];

export default function ShortcutsDialog({ onClose }) {
    const { shortcuts } = usePreferences();

    const handleKeyDown = (event, name) => {
        if (RESERVED.includes(event.code) || !event.code) return;
        event.preventDefault();
        updateShortcut(name, event.code);
    };

    return (
        <Dialog title="단축키" onClose={onClose}>
            <p className="mb-3 text-sm text-gray-500">버튼을 누른 다음 사용할 키를 누르세요.</p>
            <ul className="divide-y">
                {COMMANDS.map(([name, label]) => (
                    <li key={name} className="flex items-center justify-between py-2">
                        {label}
                        <button
                            type="button"
                            onKeyDown={(event) => handleKeyDown(event, name)}
                            className="min-w-24 rounded-lg border border-gray-300 bg-gray-100 px-3 py-1.5 text-sm font-semibold focus:bg-gray-300 focus:outline-none focus:ring-4 focus:ring-gray-200"
                        >
                            {formatKey(shortcuts[name])}
                        </button>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-sm text-gray-500">
                Ctrl + 마우스 드래그: 핑 · Enter: 채팅 · Esc: 메뉴 · 마우스 휠: 확대/축소
            </p>
        </Dialog>
    );
}
