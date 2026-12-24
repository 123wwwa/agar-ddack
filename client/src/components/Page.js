import Head from "next/head";
import Link from "next/link";
import Icon from "@/components/Icon";

/** Layout of all pages except for the game. */
export default function Page({ title, children }) {
    return (
        <div className="min-h-screen bg-slate-100 font-sans text-gray-800">
            <Head>
                <title>{`${title} - 아가딱`}</title>
            </Head>
            <header className="flex items-center justify-between gap-4 bg-white px-6 py-3 shadow">
                <h1 className="text-xl font-bold">{title}</h1>
                <Link href="/game" className="button button-primary">
                    <Icon name="play" /> 게임하러 가기
                </Link>
            </header>
            <main className="mx-auto max-w-4xl p-6">{children}</main>
        </div>
    );
}
