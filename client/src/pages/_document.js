import { Head, Html, Main, NextScript } from "next/document";

export default function Document() {
    return (
        <Html lang="ko">
            <Head>
                <link rel="icon" href="/img/icon.png" />
                <meta name="description" content="세포를 키워 살아남는 온라인 멀티플레이 게임, 아가딱" />
            </Head>
            <body>
                <Main />
                <NextScript />
            </body>
        </Html>
    );
}
