import { useEffect, useRef, useState } from "react";
import { displayName, findBannedWord } from "@agarddack/shared";
import Icon from "@/components/Icon";
import LevelBadge from "@/components/LevelBadge";
import { sendReport } from "@/lib/api";
import { blockPlayer, updatePreferences, usePreferences } from "@/lib/preferences";

const MAX_LENGTH = 40;

function MessageMenu({ message, position, onDirectMessage, onReport, onClose }) {
    const menu = useRef(null);

    useEffect(() => {
        const handlePointerDown = (event) => {
            if (!menu.current.contains(event.target)) onClose();
        };
        window.addEventListener("pointerdown", handlePointerDown);
        return () => window.removeEventListener("pointerdown", handlePointerDown);
    }, [onClose]);

    const items = [
        ["ban", "차단", () => blockPlayer({ publicId: message.publicId, name: displayName(message.name) })],
        ["message", "귓속말", () => onDirectMessage(message)],
        ["flag", "채팅 신고", () => onReport(message)],
    ];
    if (message.uid) {
        const url = `/profile?uid=${encodeURIComponent(message.uid)}`;
        items.unshift(["user", "프로필", () => window.open(url, "_blank", "noopener")]);
    }

    return (
        <ul
            ref={menu}
            style={{ left: position.x, bottom: window.innerHeight - position.y }}
            className="fixed z-30 overflow-hidden rounded-lg bg-white text-gray-800 shadow-lg"
        >
            {items.map(([icon, label, action]) => (
                <li key={label}>
                    <button
                        type="button"
                        onClick={() => {
                            action();
                            onClose();
                        }}
                        className="flex w-full items-center gap-3 px-4 py-2 hover:bg-gray-100"
                    >
                        <Icon name={icon} /> {label}
                    </button>
                </li>
            ))}
        </ul>
    );
}

function Toggle({ label, isOn, onChange }) {
    return (
        <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={isOn} onChange={(event) => onChange(event.target.checked)} />
            {label}
        </label>
    );
}

/** @param inputRef lets the game move the focus into the text field */
export default function Chat({ messages, ownId, inputRef, onSend }) {
    const { blockedPlayers, hideChat, hidePings } = usePreferences();
    const [text, setText] = useState("");
    const [recipient, setRecipient] = useState(null);
    const [menu, setMenu] = useState(null); // { message, position }
    const [notice, setNotice] = useState("");
    const board = useRef(null);
    const blockedIds = new Set(blockedPlayers.map((player) => player.publicId));
    const visible = hideChat ? [] : messages.filter((message) => !blockedIds.has(message.publicId));

    useEffect(() => {
        board.current.scrollTop = board.current.scrollHeight;
    }, [messages]);

    useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(""), 3000);
        return () => clearTimeout(timer);
    }, [notice]);

    const handleSubmit = (event) => {
        event.preventDefault();
        inputRef.current.blur();
        const message = text.trim();
        if (!message) return;
        if (findBannedWord(message)) return setNotice("금지어가 포함되어 있습니다.");
        onSend(message, recipient?.publicId ?? null);
        setText("");
    };

    const handleReport = ({ publicId, name, message }) => {
        sendReport({ publicId, name: displayName(name), message }).then(
            () => setNotice("신고가 접수되었습니다."),
            () => setNotice("신고를 보내지 못했습니다.")
        );
    };

    const openMenu = (event, message) => {
        if (message.publicId === ownId) return;
        event.currentTarget.blur(); // The keyboard belongs to the game
        const { left, top } = event.currentTarget.getBoundingClientRect();
        setMenu({ message, position: { x: left, y: top } });
    };

    return (
        <section className="fixed bottom-3 left-3 z-10 w-[min(24rem,60vw)] select-none font-sans text-white">
            <ul ref={board} className="max-h-[28vh] overflow-y-auto [scrollbar-width:none]">
                {visible.map((message) => (
                    <li key={message.key} className="break-words leading-6">
                        <button
                            type="button"
                            onClick={(event) => openMenu(event, message)}
                            className="mr-1.5 inline-flex max-w-full items-center gap-1.5 align-top font-bold"
                            style={{ color: message.color }}
                        >
                            <LevelBadge level={message.accountLevel} />
                            <span className="truncate">{displayName(message.name) || "관전자"}</span>
                        </button>
                        <span className={message.isDirect ? "text-red-500" : "text-gray-400"}>
                            {message.message}
                        </span>
                    </li>
                ))}
            </ul>
            {notice && (
                <p role="status" className="text-yellow-400">
                    {notice}
                </p>
            )}
            {recipient && (
                <p className="flex items-center gap-2" style={{ color: recipient.color }}>
                    <Icon name="share" /> {displayName(recipient.name) || "관전자"}
                    <button type="button" onClick={() => setRecipient(null)} aria-label="귓속말 취소">
                        <Icon name="xmark" />
                    </button>
                </p>
            )}
            <form onSubmit={handleSubmit} className="mt-1 flex">
                <input
                    ref={inputRef}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => event.key === "Escape" && event.currentTarget.blur()}
                    maxLength={MAX_LENGTH}
                    placeholder="채팅을 입력하세요 (Enter)"
                    aria-label="채팅"
                    className="w-full rounded-l-lg bg-white/20 px-3 py-1.5 placeholder-gray-400 focus:bg-white/30 focus:outline-none"
                />
                <button
                    type="submit"
                    aria-label="보내기"
                    className="rounded-r-lg bg-white/20 px-3 text-blue-400"
                >
                    <Icon name="paper-plane" />
                </button>
            </form>
            <div className="mt-1 flex gap-4 text-sm text-gray-400">
                <Toggle
                    label="전체 차단"
                    isOn={hideChat}
                    onChange={(isOn) => updatePreferences({ hideChat: isOn })}
                />
                <Toggle
                    label="핑 차단"
                    isOn={hidePings}
                    onChange={(isOn) => updatePreferences({ hidePings: isOn })}
                />
            </div>
            {menu && (
                <MessageMenu
                    {...menu}
                    onDirectMessage={(message) => {
                        setRecipient(message);
                        inputRef.current.focus();
                    }}
                    onReport={handleReport}
                    onClose={() => setMenu(null)}
                />
            )}
        </section>
    );
}
