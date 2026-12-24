import { useState } from "react";
import Page from "@/components/Page";
import { getToken } from "@/lib/account";
import { sendSuggestion } from "@/lib/api";
import { usePreferences } from "@/lib/preferences";
import { getVisitorId } from "@/lib/visitorId";

const MAX_LENGTH = 300;

export default function SuggestionPage() {
    const { nickname } = usePreferences();
    const [content, setContent] = useState("");
    const [state, setState] = useState("editing"); // editing, sending, sent, tooMany or failed

    const handleSubmit = async (event) => {
        event.preventDefault();
        setState("sending");
        try {
            const [token, visitorId] = await Promise.all([getToken(), getVisitorId()]);
            await sendSuggestion({ content, name: nickname, visitorId }, token);
            setContent("");
            setState("sent");
        } catch (error) {
            setState(error.status === 429 ? "tooMany" : "failed");
        }
    };

    const messages = {
        sent: "소중한 의견 감사합니다!",
        tooMany: "건의를 너무 많이 보냈습니다. 나중에 다시 시도해주세요.",
        failed: "건의를 보내지 못했습니다. 나중에 다시 시도해주세요.",
    };

    return (
        <Page title="건의함">
            <form onSubmit={handleSubmit} className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow">
                <label className="flex flex-col gap-2">
                    게임에 바라는 점이나 버그를 알려주세요.
                    <textarea
                        required
                        rows={6}
                        maxLength={MAX_LENGTH}
                        value={content}
                        onChange={(event) => setContent(event.target.value)}
                        className="text-field"
                    />
                </label>
                <button
                    type="submit"
                    disabled={state === "sending"}
                    className="button button-primary self-end"
                >
                    보내기
                </button>
                {messages[state] && <p role="status">{messages[state]}</p>}
            </form>
        </Page>
    );
}
