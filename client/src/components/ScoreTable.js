import Icon from "@/components/Icon";
import { displayName, levelFromExp } from "@agarddack/shared";
import { formatDate, formatDuration, formatGameMode } from "@/lib/format";

/** The best games. With `isDetailed`, there is more information than fits into the menu. */
export default function ScoreTable({ request: { data: games, error }, isDetailed = false }) {
    if (error) return <p>랭킹을 불러오지 못했습니다.</p>;
    if (!games) return <p>불러오는 중...</p>;
    if (games.length === 0) return <p>아직 기록이 없습니다.</p>;

    const columns = ["순위", "이름", "레벨", "경험치"];
    if (isDetailed) columns.push("날짜", "플레이타임", "킬", "게임모드");
    columns.push("프로필");

    return (
        <table className="w-full text-center">
            <thead>
                <tr>
                    {columns.map((column) => (
                        <th key={column} className="table-cell-padded">
                            {column}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {games.map((game, i) => {
                    const cells = [
                        i + 1,
                        displayName(game.name),
                        levelFromExp(game.exp),
                        game.exp.toLocaleString(),
                    ];
                    if (isDetailed) {
                        const { date, playedtime, kills, gamemode } = game;
                        cells.push(
                            formatDate(date),
                            formatDuration(playedtime),
                            kills,
                            formatGameMode(gamemode)
                        );
                    }
                    return (
                        <tr key={i}>
                            {cells.map((cell, column) => (
                                <td key={column} className="table-cell-padded">
                                    {cell}
                                </td>
                            ))}
                            <td className="table-cell-padded">
                                {game.uid && (
                                    <a
                                        href={`/profile?uid=${encodeURIComponent(game.uid)}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        aria-label="프로필"
                                        className="text-blue-600 hover:text-blue-800"
                                    >
                                        <Icon name="user" />
                                    </a>
                                )}
                            </td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}
