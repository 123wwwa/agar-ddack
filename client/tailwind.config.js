import plugin from "tailwindcss/plugin.js";

/** @type {import("tailwindcss").Config} */
export default {
    content: ["./src/**/*.js"],
    plugins: [
        // `pointer-coarse:` is for devices with a touch screen instead of a mouse
        plugin(({ addVariant }) => addVariant("pointer-coarse", "@media (pointer: coarse)")),
    ],
    theme: {
        extend: {
            fontFamily: { sans: ['"Pretendard Variable"', "Pretendard", "system-ui", "sans-serif"] },
            keyframes: { appear: { from: { opacity: 0 } } },
            animation: { appear: "appear 0.2s ease-out", "appear-slowly": "appear 2s ease-in" },
        },
    },
};
