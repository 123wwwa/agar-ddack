import Link from "next/link";
import { useRouter } from "next/router";
import { accountProgress, displayName, levelFromExp } from "@agarddack/shared";
import LevelBar from "@/components/LevelBar";
import Page from "@/components/Page";
import { getProfile, useAccount } from "@/lib/account";
import { getAccount, getGames } from "@/lib/api";
import { formatDuration, formatTime } from "@/lib/format";
import { useRequest } from "@/lib/useRequest";

const loadAll = async (uid) => {
    const [account, games, profile] = await Promise.all([getAccount(uid), getGames(uid), getProfile(uid)]);
    return { account, games, profile };
};

const average = (games, key) => games.reduce((sum, game) => sum + game[key], 0) / Math.max(1, games.length);

function Game({ game }) {
    const color = `#${game.color.toString(16).padStart(6, "0")}`;
    return (
        <li className="flex flex-wrap items-center gap-4 py-3">
            <span
                className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full text-center text-sm font-bold text-white"
                style={{ backgroundColor: color }}
            >
                {displayName(game.name)}
            </span>
            <span className="w-24">레벨 {levelFromExp(game.exp)}</span>
            <span className="w-32">{game.exp.toLocaleString()} exp</span>
            <span className="w-16">{game.kills}킬</span>
            <span>
                {formatDuration(game.playedtime)}
                <br />
                <small className="text-gray-500">{formatTime(game.endTime)}</small>
            </span>
        </li>
    );
}

export default function ProfilePage() {
    const { uid } = useRouter().query;
    const { user } = useAccount();
    const { data, error } = useRequest(typeof uid === "string" ? uid : null, loadAll);

    if (error) return <Page title="프로필">프로필을 불러오지 못했습니다.</Page>;
    if (!data) return <Page title="프로필">불러오는 중...</Page>;

    const { account, games, profile } = data;
    const { level, percent } = accountProgress(account.totalExp);
    const facts = [
        ["최고 경험치", account.bestExp.toLocaleString()],
        ["플레이", `${account.gameplays.toLocaleString()}판`],
        ["최근 평균 경험치", Math.floor(average(games, "exp")).toLocaleString()],
        ["최근 평균 킬", average(games, "kills").toFixed(1)],
    ];

    return (
        <Page title="프로필">
            <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow">
                <div className="flex items-center justify-between">
                    <h2 className="text-2xl font-bold">{profile.name || "이름 없음"}</h2>
                    {user?.uid === uid && (
                        <Link href="/editprofile" className="button button-secondary">
                            프로필 수정
                        </Link>
                    )}
                </div>
                <p className="text-gray-500">{profile.introduction}</p>
                <LevelBar percent={percent}>{level} 레벨</LevelBar>
                <dl className="grid grid-cols-2 gap-4 text-center sm:grid-cols-4">
                    {facts.map(([label, value]) => (
                        <div key={label} className="rounded-xl bg-slate-100 p-3">
                            <dt className="text-sm text-gray-500">{label}</dt>
                            <dd className="font-bold">{value}</dd>
                        </div>
                    ))}
                </dl>
            </section>
            <section className="mt-6 rounded-2xl bg-white p-6 shadow">
                <h2 className="font-bold">최근 게임</h2>
                {games.length === 0 && <p>아직 기록이 없습니다.</p>}
                <ul className="divide-y">
                    {games.map((game) => (
                        <Game key={game.id} game={game} />
                    ))}
                </ul>
            </section>
        </Page>
    );
}
