import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import { unblockPlayer, usePreferences } from "@/lib/preferences";

export default function BlockListDialog({ onClose }) {
    const { blockedPlayers } = usePreferences();
    return (
        <Dialog title="채팅 차단 목록" onClose={onClose}>
            {blockedPlayers.length === 0 && <p>차단한 사람이 없습니다.</p>}
            <ul className="divide-y">
                {blockedPlayers.map(({ publicId, name }) => (
                    <li key={publicId} className="flex items-center justify-between py-2">
                        <span>
                            {name || "이름 없음"} <small className="text-gray-400">#{publicId}</small>
                        </span>
                        <button type="button" onClick={() => unblockPlayer(publicId)} aria-label="차단 해제">
                            <Icon name="trash" />
                        </button>
                    </li>
                ))}
            </ul>
        </Dialog>
    );
}
