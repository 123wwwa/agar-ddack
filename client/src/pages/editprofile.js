import { useState } from "react";
import { useRouter } from "next/router";
import { findBannedWord } from "@agarddack/shared";
import Page from "@/components/Page";
import { MAX_NAME_CHANGES, getProfile, saveProfile, useAccount } from "@/lib/account";
import { useRequest } from "@/lib/useRequest";

function ProfileForm({ uid, profile }) {
    const router = useRouter();
    const [name, setName] = useState(profile.name);
    const [introduction, setIntroduction] = useState(profile.introduction);
    const [message, setMessage] = useState("");
    const canRename = profile.nameChanges < MAX_NAME_CHANGES;

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (findBannedWord(name) || findBannedWord(introduction)) {
            return setMessage("금지어가 포함되어 있습니다.");
        }
        try {
            await saveProfile(uid, { name: name.trim(), introduction: introduction.trim() });
            router.push(`/profile?uid=${encodeURIComponent(uid)}`);
        } catch (error) {
            console.error(error);
            setMessage("저장하지 못했습니다.");
        }
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow">
            <label className="flex flex-col gap-2">
                이름 {canRename ? "(처음 정한 뒤 1회 변경 가능)" : "(더 이상 변경할 수 없습니다)"}
                <input
                    className="text-field"
                    required
                    maxLength={15}
                    disabled={!canRename}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
            </label>
            <label className="flex flex-col gap-2">
                프로필 메시지
                <textarea
                    className="text-field"
                    rows={4}
                    maxLength={100}
                    value={introduction}
                    onChange={(event) => setIntroduction(event.target.value)}
                />
            </label>
            <p className="text-sm text-gray-500">이름과 프로필 메시지는 모두에게 공개됩니다.</p>
            <button type="submit" className="button button-primary self-end">
                저장하기
            </button>
            {message && <p role="status">{message}</p>}
        </form>
    );
}

export default function EditProfilePage() {
    const { user, isLoading } = useAccount();
    const { data: profile, error } = useRequest(user?.uid, getProfile);

    let content = "불러오는 중...";
    if (!isLoading && !user) content = "먼저 게임 메뉴에서 로그인해주세요.";
    else if (error) content = "프로필을 불러오지 못했습니다.";
    else if (profile) content = <ProfileForm uid={user.uid} profile={profile} />;
    return <Page title="프로필 수정">{content}</Page>;
}
