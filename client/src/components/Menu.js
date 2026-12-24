import { useState } from "react";
import Image from "next/image";
import Snowfall from "react-snowfall";
import { findBannedWord } from "@agarddack/shared";
import Banner from "@/components/Banner";
import BlockListDialog from "@/components/BlockListDialog";
import Icon from "@/components/Icon";
import ProfileCard from "@/components/ProfileCard";
import ScoreTable from "@/components/ScoreTable";
import SettingsDialog from "@/components/SettingsDialog";
import ShortcutsDialog from "@/components/ShortcutsDialog";
import SkinsDialog from "@/components/SkinsDialog";
import { signIn, signOut, useAccount } from "@/lib/account";
import { getDailyScoreboard } from "@/lib/api";
import { DISCORD_URL, HAS_ACCOUNTS } from "@/lib/config";
import { updatePreferences, usePreferences } from "@/lib/preferences";
import { useRequest } from "@/lib/useRequest";

const MAX_NAME_LENGTH = 10;

function RoundButton({ label, icon, color, onClick }) {
    return (
        <button
            type="button"
            onClick={onClick}
            title={label}
            aria-label={label}
            className={`button text-white ${color}`}
        >
            <Icon name={icon} />
        </button>
    );
}

/** What the player sees before the game and after death. */
export default function Menu({ isAlive, isConnected, hasDied, onPlay, onSpectate, onClose }) {
    const { nickname, skin } = usePreferences();
    const { user, isLoading } = useAccount();
    const [dialog, setDialog] = useState(null);
    const [error, setError] = useState("");
    const scoreboard = useRequest(isConnected ? "today" : null, getDailyScoreboard);

    const closeDialog = () => setDialog(null);
    const selectSkin = (name) => updatePreferences({ skin: name });

    const handlePlay = (event) => {
        event.preventDefault();
        if (isAlive) return onClose();
        const word = findBannedWord(nickname) || findBannedWord(skin);
        setError(word ? `금지어가 포함되어 있습니다: ${word}` : "");
        if (!word) onPlay();
    };

    const handleSignIn = () => {
        signIn().catch((signInError) => {
            console.error(signInError);
            setError("로그인하지 못했습니다.");
        });
    };

    return (
        <div
            className={`fixed inset-0 z-20 flex items-center justify-center gap-4 overflow-y-auto p-4 font-sans ${
                hasDied ? "animate-appear-slowly" : "animate-appear"
            }`}
        >
            <Snowfall snowflakeCount={60} style={{ position: "fixed" }} />
            <form
                onSubmit={handlePlay}
                className="relative my-auto flex w-[min(100%,30rem)] flex-col gap-3 rounded-2xl bg-white p-4 text-gray-800"
            >
                <Banner />
                <div className="flex gap-2">
                    <input
                        className="text-field w-2/3"
                        placeholder="닉네임"
                        aria-label="닉네임"
                        maxLength={MAX_NAME_LENGTH}
                        value={nickname}
                        onChange={(event) => updatePreferences({ nickname: event.target.value })}
                    />
                    <input
                        className="text-field w-1/3"
                        placeholder="스킨"
                        aria-label="스킨"
                        value={skin}
                        onChange={(event) => selectSkin(event.target.value.trim())}
                    />
                </div>
                {error && <p className="text-center font-bold text-red-600">{error}</p>}
                <button type="submit" disabled={!isConnected} className="button button-primary">
                    <Icon name="play" /> {isAlive ? "계속하기" : "플레이"}
                </button>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {HAS_ACCOUNTS && (
                        <button
                            type="button"
                            onClick={user ? signOut : handleSignIn}
                            disabled={isLoading}
                            className="button button-secondary"
                        >
                            {!user && <Icon name="google" isBrand />} {user ? "로그아웃" : "로그인"}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onSpectate}
                        disabled={isAlive || !isConnected}
                        className="button bg-yellow-400 text-white hover:bg-orange-400"
                    >
                        <Icon name="video" /> 관전
                    </button>
                    <button
                        type="button"
                        onClick={() => setDialog("skins")}
                        className="button button-secondary"
                    >
                        <Icon name="image" /> 스킨
                    </button>
                    <RoundButton
                        label="채팅 차단 목록"
                        icon="ban"
                        color="bg-red-600 hover:bg-red-400"
                        onClick={() => setDialog("blockList")}
                    />
                    <RoundButton
                        label="단축키"
                        icon="keyboard"
                        color="bg-green-600 hover:bg-green-400"
                        onClick={() => setDialog("shortcuts")}
                    />
                    <RoundButton
                        label="설정"
                        icon="gear"
                        color="bg-blue-600 hover:bg-blue-400"
                        onClick={() => setDialog("settings")}
                    />
                </div>

                <section className="h-[22vh] min-h-32 overflow-y-auto rounded-xl border border-gray-300 p-2 text-center text-sm">
                    <h2 className="font-bold">오늘의 랭킹</h2>
                    <ScoreTable request={scoreboard} />
                </section>

                <nav className="flex items-center gap-2 text-sm">
                    {DISCORD_URL && (
                        <a href={DISCORD_URL} target="_blank" rel="noreferrer">
                            <Image
                                src="/img/discord.png"
                                alt="Discord"
                                width={36}
                                height={36}
                                className="rounded-xl"
                            />
                        </a>
                    )}
                    <a href="/guide" target="_blank" className="button button-secondary">
                        <Icon name="book-open" /> 게임 방법
                    </a>
                    <a href="/suggestion" target="_blank" className="button button-secondary">
                        <Icon name="envelope" /> 건의함
                    </a>
                    <a href="/scoreboard" target="_blank" className="button button-secondary">
                        <Icon name="ranking-star" /> 랭킹
                    </a>
                </nav>
            </form>
            {user && (
                <div className="relative hidden lg:block">
                    <ProfileCard user={user} onOpenSkins={() => setDialog("ownSkins")} />
                </div>
            )}

            {dialog === "skins" && <SkinsDialog onSelect={selectSkin} onClose={closeDialog} />}
            {dialog === "ownSkins" && (
                <SkinsDialog uid={user?.uid} onSelect={selectSkin} onClose={closeDialog} />
            )}
            {dialog === "blockList" && <BlockListDialog onClose={closeDialog} />}
            {dialog === "shortcuts" && <ShortcutsDialog onClose={closeDialog} />}
            {dialog === "settings" && <SettingsDialog onClose={closeDialog} />}
        </div>
    );
}
