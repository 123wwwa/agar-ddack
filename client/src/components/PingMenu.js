const RADIUS = 75;

/** In reading order, so that the direction of the mouse selects the ping (see game/Input.js). */
const PINGS = [
    ["missing", "missing.png", "적 사라짐"],
    ["danger", "warn.png", "위험"],
    ["help", "help.png", "지원 요청"],
    ["assemble", "assemble.png", "가는 중"],
];

/** Shows in which direction the mouse has to be moved for which ping. */
export default function PingMenu({ x, y }) {
    return (
        <div
            style={{ left: x - RADIUS, top: y - RADIUS, width: RADIUS * 2, height: RADIUS * 2 }}
            className="pointer-events-none fixed z-10 grid animate-appear grid-cols-2 gap-1 overflow-hidden rounded-full"
        >
            {PINGS.map(([id, file, label]) => (
                <div key={id} className="flex items-center justify-center bg-white/60">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/img/${file}`} alt={label} className="h-8 w-8 object-contain" />
                </div>
            ))}
        </div>
    );
}
