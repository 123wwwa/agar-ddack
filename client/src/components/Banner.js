import Image from "next/image";
import { useState } from "react";
import Icon from "@/components/Icon";
import logo from "../../public/img/logo.png";
import { YOUTUBE_ID } from "@/lib/config";

/** The logo, and a video if there is one. */
export default function Banner() {
    const [showsVideo, setShowsVideo] = useState(false);
    return (
        <div className="relative h-[28vh] w-full overflow-hidden rounded-xl">
            {showsVideo ? (
                <iframe
                    className="h-full w-full"
                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(YOUTUBE_ID)}`}
                    title="아가딱 하이라이트"
                    allow="fullscreen; picture-in-picture"
                    allowFullScreen
                />
            ) : (
                <Image src={logo} alt="Agar DDack" priority className="h-full w-full object-contain" />
            )}
            {YOUTUBE_ID && (
                <button
                    type="button"
                    onClick={() => setShowsVideo(!showsVideo)}
                    aria-label={showsVideo ? "로고 보기" : "영상 보기"}
                    className="button button-secondary absolute right-2 top-2"
                >
                    <Icon name={showsVideo ? "xmark" : "film"} />
                </button>
            )}
        </div>
    );
}
