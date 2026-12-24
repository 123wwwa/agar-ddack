import { TEAM_COLORS, displayName } from "@agarddack/shared";

// Parts of the image that stay in place while the camera moves. They are drawn on their own
// canvas and only when they change.

const LEADERBOARD_WIDTH = 300;
const LEADERBOARD_ROW = 24;
const RANK_COLORS = [
    "#8ac018",
    "#84ba2a",
    "#7eb43d",
    "#78ad4f",
    "#72a762",
    "#6ca174",
    "#679b87",
    "#619499",
    "#5b8eab",
    "#5588be",
    "#4f81d0",
    "#497be3",
    "#4375f5",
];

const MINIMAP_SECTORS = 6;

function createLayer(width, height, scale) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext("2d");
    context.scale(scale, scale);
    return { canvas, context };
}

/**
 * @param leaderboard  { players }, { lines } or { shares }, like in the packets of the server
 * @param isOwnNode    tells if the player controls the node with this id
 * @param scale        pixels per unit; the leaderboard is 300 units wide
 */
export function drawLeaderboard(leaderboard, { isOwnNode, showNames, scale, fontFamily }) {
    const { players, lines, shares } = leaderboard;
    const rows = (players || lines || []).length;
    const height = shares ? 240 : 60 + LEADERBOARD_ROW * rows;
    const { canvas, context } = createLayer(LEADERBOARD_WIDTH, height, scale);

    context.globalAlpha = 0.81;
    context.fillStyle = "rgb(22, 32, 56)";
    context.beginPath();
    context.roundRect(0, 0, LEADERBOARD_WIDTH, height, 18);
    context.fill();

    context.textAlign = "center";
    context.shadowColor = "black";
    context.shadowOffsetX = context.shadowOffsetY = context.shadowBlur = 2;
    context.font = `bold 28px ${fontFamily}`;
    context.fillStyle = "#EF7845";
    context.fillText("Leaderboard", LEADERBOARD_WIDTH / 2, 40);
    context.font = `20px ${fontFamily}`;

    if (shares) drawTeams(context, shares);

    lines?.forEach((line, i) => {
        context.fillStyle = "#FFFFFF";
        context.fillText(line, LEADERBOARD_WIDTH / 2, 70 + LEADERBOARD_ROW * i, LEADERBOARD_WIDTH - 20);
    });

    players?.forEach(({ nodeId, level, name }, i) => {
        const y = 70 + LEADERBOARD_ROW * i;
        const label = showNames ? displayName(name) : "이름 없음";
        context.fillStyle = isOwnNode(nodeId) ? "#FFAAAA" : RANK_COLORS[i % RANK_COLORS.length];
        context.fillText(`${i + 1}. ${label}`, LEADERBOARD_WIDTH / 2 + 15, y, LEADERBOARD_WIDTH - 110);
        context.fillStyle = "#FF4D4D";
        context.fillText(level, 40, y);
    });
    return canvas;
}

function drawTeams(context, shares) {
    let angle = 0;
    shares.forEach((share, i) => {
        const end = angle + share * 2 * Math.PI;
        const { r, g, b } = TEAM_COLORS[i % TEAM_COLORS.length];
        context.fillStyle = `rgb(${r}, ${g}, ${b})`;
        context.beginPath();
        context.moveTo(LEADERBOARD_WIDTH / 2, 140);
        context.arc(LEADERBOARD_WIDTH / 2, 140, 80, angle, end);
        context.fill();
        angle = end;
    });
}

/** The sectors of the minimap, which players use to tell each other where they are. */
export function drawMinimap({ size, scale, isDark, fontFamily }) {
    const { canvas, context } = createLayer(size, size, scale);
    const sector = size / MINIMAP_SECTORS;
    context.globalAlpha = 0.4;
    context.strokeStyle = context.fillStyle = isDark ? "#FFFFFF" : "#000000";
    context.lineWidth = 2;
    context.font = `${sector * 0.6}px ${fontFamily}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let column = 0; column < MINIMAP_SECTORS; column++) {
        for (let row = 0; row < MINIMAP_SECTORS; row++) {
            context.strokeRect(sector * column, sector * row, sector, sector);
            context.fillText(`${row + 1}${column + 1}`, sector * (column + 0.5), sector * (row + 0.5));
        }
    }
    return canvas;
}
