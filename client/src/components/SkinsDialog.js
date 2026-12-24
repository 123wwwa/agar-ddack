import Dialog from "@/components/Dialog";
import Icon from "@/components/Icon";
import SkinGrid from "@/components/SkinGrid";

/** With a uid, the dialog shows the skins of this account instead of those for everybody. */
export default function SkinsDialog({ uid, onSelect, onClose }) {
    return (
        <Dialog title={uid ? "내 스킨" : "스킨 목록"} onClose={onClose}>
            <a
                href={uid ? "/skins" : "/skins?public=true"}
                target="_blank"
                rel="noreferrer"
                className="button button-secondary mb-4"
            >
                <Icon name="upload" /> 스킨 업로드
            </a>
            <SkinGrid
                uid={uid}
                onSelect={(skin) => {
                    onSelect(skin);
                    onClose();
                }}
            />
        </Dialog>
    );
}
