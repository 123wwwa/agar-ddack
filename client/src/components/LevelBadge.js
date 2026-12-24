const RAINBOW =
    "linear-gradient(90deg, #ff0000, #ff9a00, #d0de21, #4fdc4a, #3fdad8, #2fc9e2, #1c7fee, #5f15f2, #ba0cf8, #fb07d9, #ff0000)";

/** Look of the account levels below `until`. */
const STYLES = [
    { until: 50, background: "#666666" },
    { until: 100, background: "green" },
    { until: 200, background: "blue" },
    { until: 300, background: "orange" },
    { until: 400, background: "red" },
    { until: 500, background: "purple" },
    { until: 600, background: "black" },
    { until: 700, background: "white", color: "black" },
    { until: 800, background: "gold", color: "black" },
    { until: 900, background: "url(/img/silver.png) center / cover", color: "black" },
    { until: 1000, background: "url(/img/gold.jpg) center / cover", color: "black" },
    { until: 1500, background: RAINBOW },
    {
        until: Infinity,
        background: "url(/img/diamond.png) center / cover",
        color: "black",
        clipPath: "polygon(15% 5%, 85% 5%, 100% 50%, 85% 95%, 15% 95%, 0% 50%)",
    },
];

export default function LevelBadge({ level }) {
    const { until: _until, ...style } = STYLES.find(({ until }) => level < until);
    return (
        <span
            className="inline-block w-12 shrink-0 rounded-lg text-center text-sm font-bold leading-5 text-white"
            style={style}
        >
            {level}
        </span>
    );
}
