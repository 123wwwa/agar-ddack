"use strict";

/** Writes little-endian binary packets into a buffer of a size that is known in advance. */
class PacketWriter {
    constructor(size) {
        this.buffer = Buffer.allocUnsafe(size);
        this.offset = 0;
    }

    uint8(value) {
        this.offset = this.buffer.writeUInt8(value & 0xff, this.offset);
        return this;
    }

    uint16(value) {
        this.offset = this.buffer.writeUInt16LE(value & 0xffff, this.offset);
        return this;
    }

    /** Values outside of the int16 range are clamped. */
    int16(value) {
        const clamped = Math.max(-32768, Math.min(32767, Math.round(value)));
        this.offset = this.buffer.writeInt16LE(clamped, this.offset);
        return this;
    }

    int32(value) {
        this.offset = this.buffer.writeInt32LE(value | 0, this.offset);
        return this;
    }

    uint32(value) {
        this.offset = this.buffer.writeUInt32LE(value >>> 0, this.offset);
        return this;
    }

    float32(value) {
        this.offset = this.buffer.writeFloatLE(value, this.offset);
        return this;
    }

    float64(value) {
        this.offset = this.buffer.writeDoubleLE(value, this.offset);
        return this;
    }

    color({ r, g, b }) {
        return this.uint8(r).uint8(g).uint8(b);
    }

    /** UTF-16 string with a terminating zero. */
    string(value) {
        this.offset += this.buffer.write(value, this.offset, "utf16le");
        return this.uint16(0);
    }

    finish() {
        return this.offset === this.buffer.length ? this.buffer : this.buffer.subarray(0, this.offset);
    }
}

/** Number of bytes that `PacketWriter.string` needs. */
const stringSize = (value) => value.length * 2 + 2;

module.exports = { PacketWriter, stringSize };
