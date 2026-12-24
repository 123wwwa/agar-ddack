const JOYSTICK_SPEED = 3;

/** The four parts of the ping menu, as indexes of PING_TYPES. */
const pingTypeAt = (dx, dy) => {
    if (dy >= 0) return dx >= 0 ? 0 : 1; // assemble, help
    return dx >= 0 ? 3 : 2; // danger, missing
};

const isTextField = (element) =>
    element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement;

/**
 * Keyboard, mouse and touch.
 *
 * @param getShortcuts returns { split: "Space", ... } with the values of `KeyboardEvent.code`
 * @param getSettings  returns the current settings of the user
 * @param actions      functions: split(times), feed(), setAutofeed(isOn), freeze(), spectate(),
 *                     openMenu(), openChat(), openPing(point), ping(type), zoom(factor)
 */
export class Input {
    constructor({ canvas, getShortcuts, getSettings, actions }) {
        this.canvas = canvas;
        this.getShortcuts = getShortcuts;
        this.getSettings = getSettings;
        this.actions = actions;
        /** Where the player moves to, in pixels of the screen. */
        this.pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        this.joystick = null;
        this.pingStart = null;

        this.commands = {
            split: () => actions.split(1),
            split4: () => actions.split(2),
            split8: () => actions.split(3),
            split16: () => actions.split(4),
            feed: () => actions.feed(),
            autofeed: () => actions.setAutofeed(true),
            freeze: () => actions.freeze(),
            spectate: () => actions.spectate(),
        };

        this.listeners = new AbortController();
        const listen = (target, type, handler, options) =>
            target.addEventListener(type, handler.bind(this), { signal: this.listeners.signal, ...options });
        listen(window, "keydown", this.onKeyDown);
        listen(window, "keyup", this.onKeyUp);
        listen(window, "blur", this.release);
        listen(window, "mousemove", this.onMouseMove);
        listen(window, "mouseup", this.onMouseUp);
        listen(canvas, "mousedown", this.onMouseDown);
        listen(canvas, "wheel", this.onWheel, { passive: true });
        listen(canvas, "contextmenu", (event) => event.preventDefault());
        listen(canvas, "touchstart", this.onTouchStart, { passive: false });
        listen(canvas, "touchmove", this.onTouchMove, { passive: false });
        listen(canvas, "touchend", this.onTouchEnd);
        listen(canvas, "touchcancel", this.onTouchEnd);
    }

    destroy() {
        this.release();
        this.listeners.abort();
    }

    /** Ends everything that lasts for as long as a key or a button is pressed. */
    release() {
        this.actions.setAutofeed(false);
        this.joystick = null;
        if (this.pingStart) this.actions.openPing(null);
        this.pingStart = null;
    }

    /* ---------- Keyboard ---------- */

    findCommand(code) {
        const shortcuts = this.getShortcuts();
        return Object.keys(this.commands).find((name) => shortcuts[name] === code);
    }

    /** Dialogs and text fields need the keyboard for themselves. */
    isCaptured(event) {
        return (
            event.isComposing || isTextField(event.target) || document.querySelector("dialog[open]") !== null
        );
    }

    onKeyDown(event) {
        if (this.isCaptured(event)) return;
        if (event.code === "Escape") return this.actions.openMenu();
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const command = this.findCommand(event.code);
        const isChat = event.code === "Enter" && !(event.target instanceof HTMLButtonElement);
        if (!command && !isChat && event.code !== "Tab") return;
        // Buttons must not react to the space bar, and Tab must not leave the game
        event.preventDefault();
        if (event.repeat) return;
        if (isChat) this.actions.openChat();
        else if (command) this.commands[command]();
    }

    onKeyUp(event) {
        const command = this.findCommand(event.code);
        if (command === "autofeed") this.actions.setAutofeed(false);
        if (command && !this.isCaptured(event)) event.preventDefault();
    }

    /* ---------- Mouse ---------- */

    onMouseMove(event) {
        this.pointer = { x: event.clientX, y: event.clientY };
    }

    onMouseDown(event) {
        // The canvas cannot get the focus, so a text field would keep it
        document.activeElement?.blur();

        // On a Mac, Ctrl + click with the left button is a right click
        if (event.ctrlKey && (event.button === 2 || event.button === 0)) {
            this.pingStart = { x: event.clientX, y: event.clientY };
            this.actions.openPing(this.pingStart);
        } else if (this.getSettings().mouseFeed) {
            if (event.button === 0) this.actions.split(1);
            if (event.button === 2) this.actions.setAutofeed(true);
        }
    }

    onMouseUp(event) {
        if (this.pingStart) {
            const { x, y } = this.pingStart;
            this.pingStart = null;
            this.actions.openPing(null);
            this.actions.ping(pingTypeAt(event.clientX - x, event.clientY - y));
        } else if (event.button === 2) {
            this.actions.setAutofeed(false);
        }
    }

    onWheel(event) {
        if (event.deltaY !== 0) this.actions.zoom(event.deltaY > 0 ? 0.9 : 1 / 0.9);
    }

    /* ---------- Touch: a joystick appears where the finger touches the screen ---------- */

    findTouch(event) {
        return [...event.changedTouches].find((touch) => touch.identifier === this.joystick?.id);
    }

    onTouchStart(event) {
        event.preventDefault(); // Otherwise, the browser sends mouse events as well
        document.activeElement?.blur();
        if (this.joystick) return;
        const touch = event.changedTouches[0];
        const point = { x: touch.clientX, y: touch.clientY };
        this.joystick = { id: touch.identifier, start: point, current: point };
    }

    onTouchMove(event) {
        event.preventDefault();
        const touch = this.findTouch(event);
        if (!touch) return;
        const { start } = this.joystick;
        this.joystick.current = { x: touch.clientX, y: touch.clientY };
        this.pointer = {
            x: window.innerWidth / 2 + (touch.clientX - start.x) * JOYSTICK_SPEED,
            y: window.innerHeight / 2 + (touch.clientY - start.y) * JOYSTICK_SPEED,
        };
    }

    onTouchEnd(event) {
        if (this.findTouch(event)) this.joystick = null;
    }
}
