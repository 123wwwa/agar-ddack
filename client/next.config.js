const isProduction = process.env.NODE_ENV === "production";

const headers = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "SAMEORIGIN" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

/** @type {import("next").NextConfig} */
export default {
    reactStrictMode: true,
    poweredByHeader: false,
    transpilePackages: ["@agarddack/shared"],
    // Otherwise, `next dev` adds an AGENTS.md
    agentRules: false,
    experimental: { agentUpgrade: false },
    // `next dev` serves one of its scripts with a type that "nosniff" blocks
    headers: async () => (isProduction ? [{ source: "/:path*", headers }] : []),
    redirects: async () => [{ source: "/", destination: "/game", permanent: false }],
};
