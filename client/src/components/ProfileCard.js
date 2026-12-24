import Icon from "@/components/Icon";
import LevelBar from "@/components/LevelBar";
import { accountProgress } from "@agarddack/shared";
import { getProfile } from "@/lib/account";
import { getAccount } from "@/lib/api";
import { useRequest } from "@/lib/useRequest";

/** The account of the user, next to the menu. */
export default function ProfileCard({ user, onOpenSkins }) {
    const { data: account } = useRequest(user.uid, getAccount);
    const { data: profile } = useRequest(user.uid, getProfile);
    const { level, percent } = accountProgress(account?.totalExp);

    return (
        <section className="flex w-56 flex-col items-center gap-3 rounded-2xl bg-white p-4">
            {user.photo && (
                // The photo comes from Google in the right size
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={user.photo}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-24 w-24 rounded-full"
                />
            )}
            <LevelBar percent={percent}>{level} 레벨</LevelBar>
            <strong>{profile?.name || "이름 없음"}</strong>
            <a
                href={`/profile?uid=${user.uid}`}
                target="_blank"
                rel="noreferrer"
                className="button button-primary"
            >
                <Icon name="user" /> 내 프로필
            </a>
            <button type="button" onClick={onOpenSkins} className="button button-secondary">
                <Icon name="image" /> 커스텀 스킨
            </button>
        </section>
    );
}
