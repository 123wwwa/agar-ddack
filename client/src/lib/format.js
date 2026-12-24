const pad = (number) => String(number).padStart(2, "0");

/** 3723000 -> "01:02:03" */
export function formatDuration(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(pad).join(":");
}

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });

export const formatDate = (date) => dateFormat.format(new Date(date));
export const formatTime = (date) => timeFormat.format(new Date(date));

/** "KeyQ" -> "Q" */
export const formatKey = (code) => code.replace(/^(Key|Digit)/, "").replace(/([a-z])([A-Z0-9])/g, "$1 $2");

const GAME_MODES = {
    0: "개인전",
    1: "팀전",
    2: "실험",
    10: "토너먼트",
    11: "헝거게임",
    12: "좀비",
    13: "팀 좀비",
    20: "레인보우",
    21: "디버그",
};

export const formatGameMode = (id) => GAME_MODES[id] || `모드 ${id}`;
