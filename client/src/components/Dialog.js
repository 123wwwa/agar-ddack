import { useEffect, useRef } from "react";
import Icon from "@/components/Icon";

/** A window above the page. Only rendered while it is open. */
export default function Dialog({ title, onClose, children }) {
    const dialog = useRef(null);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    return (
        <dialog
            ref={dialog}
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
            onClick={(event) => event.target === dialog.current && onClose()}
            className="max-h-[90vh] w-[min(94vw,32rem)] rounded-2xl p-0 font-sans text-gray-800 backdrop:bg-black/50"
        >
            <div className="flex max-h-[90vh] flex-col">
                <header className="flex items-center justify-between border-b px-5 py-3">
                    <h2 className="text-lg font-bold">{title}</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="닫기"
                        className="px-2 text-xl text-gray-400"
                    >
                        <Icon name="xmark" />
                    </button>
                </header>
                <div className="overflow-y-auto p-5">{children}</div>
            </div>
        </dialog>
    );
}
