/** A progress bar with a label. */
export default function LevelBar({ percent, children }) {
    return (
        <div className="relative h-7 w-full overflow-hidden rounded-full bg-gray-500">
            <div className="h-full bg-blue-600 transition-[width]" style={{ width: `${percent}%` }} />
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white">
                {children}
            </span>
        </div>
    );
}
