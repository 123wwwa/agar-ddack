import Page from "@/components/Page";
import ScoreTable from "@/components/ScoreTable";
import { getScoreboard } from "@/lib/api";
import { useRequest } from "@/lib/useRequest";

export default function ScoreboardPage() {
    const scoreboard = useRequest("all", getScoreboard);
    return (
        <Page title="역대 랭킹">
            <div className="overflow-x-auto rounded-2xl bg-white p-4 shadow">
                <ScoreTable request={scoreboard} isDetailed />
            </div>
        </Page>
    );
}
