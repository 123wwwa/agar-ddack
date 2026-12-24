import { ClientPacket } from "@agarddack/shared";
import { decodePacket, encodeSignal } from "./protocol.js";

const FIRST_RETRY_DELAY = 1000;
const MAX_RETRY_DELAY = 15000;

/** The server uses these codes when it does not want the client to come back. */
const CLOSE_CODE_BANNED = 1008;
const CLOSE_CODE_FULL = 1013;

/**
 * The WebSocket to a game server. Reconnects on its own until `close` is called.
 *
 * @param findServer async function that returns the URL of the server
 * @param onStatus   gets "connecting", "open", "full" or "banned"
 * @param onPacket   gets every decoded packet
 */
export class Connection {
    constructor({ findServer, onStatus, onPacket }) {
        this.findServer = findServer;
        this.onStatus = onStatus;
        this.onPacket = onPacket;
        this.socket = null;
        this.retryTimer = null;
        this.retryDelay = FIRST_RETRY_DELAY;
        this.isClosed = false;
    }

    async connect() {
        this.onStatus("connecting");
        let url;
        try {
            url = await this.findServer();
        } catch (error) {
            console.warn("Could not get the list of servers:", error.message);
            this.retry();
            return;
        }
        if (this.isClosed) return;

        const socket = new WebSocket(url);
        socket.binaryType = "arraybuffer";
        socket.onopen = () => {
            this.retryDelay = FIRST_RETRY_DELAY;
            this.send(encodeSignal(ClientPacket.CONNECT));
            this.onStatus("open");
        };
        socket.onmessage = ({ data }) => {
            const packet = decodePacket(data);
            if (packet) this.onPacket(packet);
        };
        socket.onclose = ({ code }) => {
            this.socket = null;
            if (this.isClosed) return;
            if (code === CLOSE_CODE_BANNED) this.onStatus("banned");
            else this.retry(code === CLOSE_CODE_FULL ? "full" : "connecting");
        };
        this.socket = socket;
    }

    retry(status = "connecting") {
        if (this.isClosed) return;
        this.onStatus(status);
        this.retryTimer = setTimeout(() => this.connect(), this.retryDelay);
        this.retryDelay = Math.min(this.retryDelay * 2, MAX_RETRY_DELAY);
    }

    get isOpen() {
        return this.socket?.readyState === WebSocket.OPEN;
    }

    send(message) {
        if (this.isOpen) this.socket.send(message);
    }

    close() {
        this.isClosed = true;
        clearTimeout(this.retryTimer);
        this.socket?.close();
    }
}
