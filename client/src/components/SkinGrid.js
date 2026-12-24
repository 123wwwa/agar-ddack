import { useState } from "react";
import { getSkins } from "@/lib/api";
import { SKIN_URL } from "@/lib/config";
import { useRequest } from "@/lib/useRequest";

/**
 * Skins to choose from: those of an account, or those for everybody.
 * `onSelect` gets the name that has to be part of the nickname.
 */
export default function SkinGrid({ uid = "", onSelect }) {
    const [search, setSearch] = useState("");
    const { data: skins, error } = useRequest(uid || "everybody", () => getSkins(uid));

    if (error) return <p>스킨을 불러오지 못했습니다.</p>;
    if (!skins) return <p>불러오는 중...</p>;
    if (skins.length === 0) return <p>아직 스킨이 없습니다.</p>;

    const matches = skins.filter((name) => name.toLowerCase().includes(search.trim().toLowerCase()));
    return (
        <>
            <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="스킨 검색"
                className="text-field mb-4 w-full"
            />
            <ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">
                {matches.map((name) => {
                    const skin = uid ? `${uid}/${name}` : name;
                    return (
                        <li key={name}>
                            <button
                                type="button"
                                onClick={() => onSelect?.(skin)}
                                className="w-full text-center"
                            >
                                {/* The skins come from the API server and are small already */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={`${SKIN_URL}/${skin}.webp`}
                                    alt=""
                                    loading="lazy"
                                    className="aspect-square w-full rounded-full object-cover shadow transition hover:shadow-lg hover:brightness-90"
                                />
                                {name}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
