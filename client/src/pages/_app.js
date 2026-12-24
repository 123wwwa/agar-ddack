import { useEffect } from "react";
import Head from "next/head";
import { watchAccount } from "@/lib/account";
import { loadPreferences } from "@/lib/preferences";
import "@fortawesome/fontawesome-free/css/fontawesome.min.css";
import "@fortawesome/fontawesome-free/css/brands.min.css";
import "@fortawesome/fontawesome-free/css/solid.min.css";
import "@/styles/globals.css";

let isStarted = false;

export default function App({ Component, pageProps }) {
    useEffect(() => {
        if (isStarted) return;
        isStarted = true;
        loadPreferences();
        watchAccount();
    }, []);

    return (
        <>
            <Head>
                <title>아가딱</title>
                <meta name="viewport" content="width=device-width, initial-scale=1" />
            </Head>
            <Component {...pageProps} />
        </>
    );
}
