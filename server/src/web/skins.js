"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const multer = require("multer");

const EXTENSION = ".webp";
const MAX_FILE_SIZE = 512 * 1024;
const MAX_PERSONAL_SKINS = 30;

/** Skins are part of the nickname, so their names have to be short. */
const NAME_PATTERN = /^[A-Za-z0-9]{1,5}$/;

/** Firebase uids. Anything else could leave the directory for skins. */
const UID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

const isWebp = (buffer) =>
    buffer.length > 16 &&
    buffer.toString("latin1", 0, 4) === "RIFF" &&
    buffer.toString("latin1", 8, 12) === "WEBP";

async function listSkins(directory) {
    try {
        const files = await fs.readdir(directory);
        return files
            .filter((file) => file.endsWith(EXTENSION))
            .map((file) => file.slice(0, -EXTENSION.length))
            .filter((name) => NAME_PATTERN.test(name))
            .sort();
    } catch (error) {
        if (error.code === "ENOENT") return [];
        throw error;
    }
}

/**
 * Skins for everybody are in `skinsDir`, those of an account in `skinsDir/<uid>`. New skins for
 * everybody go to `pendingSkinsDir` until an admin moves them.
 */
function createSkinStore({ skinsDir, pendingSkinsDir }) {
    // The file stays in memory until it has been checked
    const upload = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: MAX_FILE_SIZE, files: 1, fields: 5, fieldSize: 100 },
    }).single("file");

    const readForm = (request, response) =>
        new Promise((resolve, reject) => {
            upload(request, response, (error) => {
                if (error) reject(error instanceof multer.MulterError ? badRequest(error.message) : error);
                else resolve();
            });
        });

    return {
        /** Names of the skins for everybody, or of those that belong to an account. */
        async list(uid) {
            if (uid === undefined) return listSkins(skinsDir);
            return UID_PATTERN.test(uid) ? listSkins(path.join(skinsDir, uid)) : [];
        },

        /** Stores the skin of a multipart request with the fields `file`, `name` and `isPublic`. */
        async receive(request, response, uid) {
            if (!UID_PATTERN.test(uid)) throw badRequest("This account cannot upload skins");
            await readForm(request, response);
            const { name, isPublic: publicField } = request.body || {};
            const isPublic = publicField === "true";

            if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
                throw badRequest("The name has to consist of 1 to 5 letters or digits");
            }
            if (!request.file || !isWebp(request.file.buffer))
                throw badRequest("The file is not a WebP image");

            const directory = isPublic ? pendingSkinsDir : path.join(skinsDir, uid);
            if (!isPublic) {
                const existing = await listSkins(directory);
                if (!existing.includes(name) && existing.length >= MAX_PERSONAL_SKINS) {
                    throw badRequest(`An account can have at most ${MAX_PERSONAL_SKINS} skins`);
                }
            }
            await fs.mkdir(directory, { recursive: true });
            // Pending skins of different people can have the same name
            const file = isPublic ? `${name}-${uid}${EXTENSION}` : `${name}${EXTENSION}`;
            await fs.writeFile(path.join(directory, file), request.file.buffer);
            return { name, isPublic };
        },
    };
}

module.exports = { createSkinStore };
