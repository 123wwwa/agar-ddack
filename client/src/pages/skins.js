import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Page from "@/components/Page";
import SkinGrid from "@/components/SkinGrid";
import { getToken, signIn, useAccount } from "@/lib/account";
import { uploadSkin } from "@/lib/api";
import { HAS_ACCOUNTS } from "@/lib/config";
import { createSkinFile } from "@/lib/image";

function UploadForm({ isPublic, onUpload }) {
    const [name, setName] = useState("");
    const [skin, setSkin] = useState(null); // { file, url }
    const [message, setMessage] = useState("");
    const [isBusy, setIsBusy] = useState(false);

    // The browser keeps the preview until it is told that nobody needs it anymore
    useEffect(() => () => skin && URL.revokeObjectURL(skin.url), [skin]);

    const handleFile = async (event) => {
        const [file] = event.target.files;
        if (!file) return;
        setMessage("");
        try {
            const converted = await createSkinFile(file);
            setSkin({ file: converted, url: URL.createObjectURL(converted) });
        } catch (error) {
            setSkin(null);
            setMessage(error.name === "InvalidStateError" ? "이미지 파일이 아닙니다." : error.message);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        setIsBusy(true);
        try {
            await uploadSkin({ name, isPublic, file: skin.file }, await getToken());
            setMessage(isPublic ? "관리자가 승인하면 모두가 사용할 수 있습니다." : "업로드했습니다!");
            setName("");
            onUpload();
        } catch (error) {
            setMessage(`업로드하지 못했습니다: ${error.message}`);
        } finally {
            setIsBusy(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="flex flex-col items-start gap-4">
            <input type="file" accept="image/*" required onChange={handleFile} aria-label="이미지" />
            {skin && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={skin.url} alt="미리보기" className="h-40 w-40 rounded-full shadow" />
            )}
            <input
                className="text-field"
                placeholder="이름 (영문, 숫자 5자 이하)"
                aria-label="스킨 이름"
                required
                pattern="[A-Za-z0-9]{1,5}"
                maxLength={5}
                value={name}
                onChange={(event) => setName(event.target.value)}
            />
            <button type="submit" disabled={!skin || isBusy} className="button button-primary">
                업로드
            </button>
            {message && <p role="status">{message}</p>}
        </form>
    );
}

export default function SkinsPage() {
    const isPublic = useRouter().query.public === "true";
    const { user, isLoading } = useAccount();
    const [uploads, setUploads] = useState(0);

    return (
        <Page title={isPublic ? "공용 스킨 업로드" : "내 스킨 업로드"}>
            <div className="flex flex-col gap-6 rounded-2xl bg-white p-6 shadow">
                <p>
                    {isPublic
                        ? "모두가 사용할 수 있는 스킨입니다. 관리자가 승인한 다음에 목록에 나타납니다."
                        : "나만 고를 수 있는 스킨입니다. 게임 메뉴의 커스텀 스킨에서 선택하세요."}{" "}
                    직접 만들었거나 사용 허락을 받은 이미지만 올려주세요.
                </p>
                {user && <UploadForm isPublic={isPublic} onUpload={() => setUploads(uploads + 1)} />}
                {!HAS_ACCOUNTS && <p>이 서버에서는 로그인을 사용할 수 없어 스킨을 올릴 수 없습니다.</p>}
                {HAS_ACCOUNTS && !user && !isLoading && (
                    <button type="button" onClick={signIn} className="button button-secondary self-start">
                        구글 계정으로 로그인
                    </button>
                )}
                {(isPublic || user) && <SkinGrid key={uploads} uid={isPublic ? "" : user.uid} />}
            </div>
        </Page>
    );
}
