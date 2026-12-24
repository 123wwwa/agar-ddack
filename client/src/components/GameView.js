import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClientPacket, PING_TYPES, levelProgress, withSkin } from "@agarddack/shared";
import Chat from "@/components/Chat";
import Icon from "@/components/Icon";
import LevelBar from "@/components/LevelBar";
import Menu from "@/components/Menu";
import PingMenu from "@/components/PingMenu";
import { GameClient } from "@/game/GameClient";
import { getToken, useAccount } from "@/lib/account";
import { findGameServer } from "@/lib/api";
import { SKIN_URL } from "@/lib/config";
import { formatKey } from "@/lib/format";
import { getPreferences, isBlocked, usePreferences } from "@/lib/preferences";
import { getVisitorId } from "@/lib/visitorId";

const MAX_MESSAGES = 30;

const STATUS_MESSAGES = {
    connecting: "서버에 접속하고 있습니다...",
    full: "서버에 자리가 없습니다. 자리가 날 때까지 다시 시도합니다.",
    banned: "이 서버에서 차단되었습니다.",
};

const getAuth = async () => {
    const [token, visitorId] = await Promise.all([getToken(), getVisitorId()]);
    return { token, visitorId };
};

/** Runs a GameClient and shows its state. */
export default function GameView() {
    const canvas = useRef(null);
    const chatInput = useRef(null);
    const client = useRef(null);
    const { settings, shortcuts } = usePreferences();
    const { user } = useAccount();
    const uid = user?.uid;

    const [status, setStatus] = useState("connecting");
    const [isAlive, setIsAlive] = useState(false);
    const [isMenuOpen, setIsMenuOpen] = useState(true);
    const [hasDied, setHasDied] = useState(false); // since the menu has been opened
    const [isSpectating, setIsSpectating] = useState(false);
    const [exp, setExp] = useState(0);
    const [ownId, setOwnId] = useState(null);
    const [messages, setMessages] = useState([]);
    const [pingMenu, setPingMenu] = useState(null);

    const addMessage = useCallback((message) => {
        setMessages((current) => [...current, { ...message, key: crypto.randomUUID() }].slice(-MAX_MESSAGES));
    }, []);

    useEffect(() => {
        const game = new GameClient({
            canvas: canvas.current,
            skinUrl: SKIN_URL,
            findServer: findGameServer,
            getPreferences,
            getAuth,
            events: {
                onStatus: (next) => {
                    setStatus(next);
                    if (next !== "open") {
                        setIsSpectating(false);
                        setIsMenuOpen(true);
                    }
                },
                onSpawn: () => {
                    setIsAlive(true);
                    setHasDied(false);
                    setIsSpectating(false);
                    setIsMenuOpen(false);
                    setExp(0);
                },
                onDeath: () => {
                    setIsAlive(false);
                    setHasDied(true);
                    setIsMenuOpen(true);
                },
                onStats: (stats) => setExp(stats.exp),
                onOwnId: setOwnId,
                onChat: addMessage,
                onPing: (ping) => {
                    if (getPreferences().hidePings || isBlocked(ping.publicId)) return false;
                    addMessage({ ...ping, message: PING_TYPES[ping.pingType]?.message ?? "" });
                    return true;
                },
                onPingMenu: setPingMenu,
                onMenu: () => setIsMenuOpen((isOpen) => !isOpen),
                onChatOpen: () => chatInput.current?.focus(),
            },
        });
        client.current = game;
        game.start();
        return () => game.destroy();
    }, [addMessage]);

    // Tells the server when the user signs in or out
    useEffect(() => {
        client.current.authenticate();
    }, [uid]);

    // The resolution depends on this setting
    useEffect(() => {
        client.current.resize();
    }, [settings.ignoreSmall]);

    // The leaderboard shows no names without this setting
    useEffect(() => {
        client.current.renderer.clearTexts();
    }, [settings.showName]);

    const handlePlay = () => {
        const { nickname, skin } = getPreferences();
        client.current.play(withSkin(nickname.trim(), skin));
    };

    const handleSpectate = () => {
        client.current.spectate();
        setHasDied(false);
        setIsSpectating(true);
        setIsMenuOpen(false);
    };

    const { level, percent } = levelProgress(exp);
    const isPlaying = isAlive && !isMenuOpen;

    return (
        <div className="fixed inset-0 overflow-hidden bg-black">
            <canvas ref={canvas} className="block h-full w-full touch-none" />

            {isAlive && settings.showExpbar && (
                <div className="pointer-events-none fixed left-24 top-14 z-10 w-[25vw] font-sans lg:left-1/2 lg:top-3 lg:w-80 lg:-translate-x-1/2">
                    <LevelBar percent={percent}>{level} level</LevelBar>
                </div>
            )}

            {settings.showChat && (
                <Chat
                    messages={messages}
                    ownId={ownId}
                    inputRef={chatInput}
                    onSend={(text, recipientId) => client.current.chat(text, recipientId)}
                />
            )}

            {!isMenuOpen && (
                <button
                    type="button"
                    onClick={() => setIsMenuOpen(true)}
                    aria-label="메뉴"
                    className="button fixed left-3 top-14 z-10 bg-yellow-400 text-white hover:bg-orange-400"
                >
                    <Icon name="house" />
                </button>
            )}

            {isPlaying && (
                <div className="fixed bottom-[calc(30vmin+1.5rem)] right-3 z-10 hidden flex-col gap-3 pointer-coarse:flex">
                    <TouchButton
                        image="/img/feed.png"
                        label="먹이"
                        onPress={() => client.current.signal(ClientPacket.EJECT)}
                    />
                    <TouchButton
                        image="/img/split.png"
                        label="분열"
                        onPress={() => client.current.split(1)}
                    />
                </div>
            )}

            {isSpectating && !isMenuOpen && (
                <p className="pointer-events-none fixed left-1/2 top-3 z-10 -translate-x-1/2 rounded-lg bg-white/80 px-4 py-2 font-sans">
                    <kbd className="font-bold">{formatKey(shortcuts.spectate)}</kbd> 자유 시점 / 플레이어 관전
                    {" · "}
                    <kbd className="font-bold">{formatKey(shortcuts.split)}</kbd> 다음 플레이어{" · "}
                    <kbd className="font-bold">{formatKey(shortcuts.freeze)}</kbd> 시점 고정
                </p>
            )}

            {pingMenu && <PingMenu {...pingMenu} />}

            {isMenuOpen && (
                <Menu
                    isAlive={isAlive}
                    hasDied={hasDied}
                    isConnected={status === "open"}
                    onPlay={handlePlay}
                    onSpectate={handleSpectate}
                    onClose={() => setIsMenuOpen(false)}
                />
            )}

            {STATUS_MESSAGES[status] && (
                <p
                    role="status"
                    className="fixed left-1/2 top-4 z-30 -translate-x-1/2 rounded-xl bg-yellow-300 px-6 py-3 font-sans font-bold shadow-lg"
                >
                    {STATUS_MESSAGES[status]}
                </p>
            )}
        </div>
    );
}

function TouchButton({ image, label, onPress }) {
    return (
        <button type="button" onPointerDown={onPress} aria-label={label} className="touch-none">
            <Image src={image} alt="" width={72} height={72} draggable={false} />
        </button>
    );
}
