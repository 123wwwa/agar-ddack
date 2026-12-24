"use strict";

// A nickname can contain a skin: "name[skin]" for one that everybody can use, "name[uid/skin]" for
// one that belongs to an account.

const TAG = /\s*\[.*?\]\s*/g;
const SKIN = /\[((?:[A-Za-z0-9_-]{1,128}\/)?[A-Za-z0-9]{1,5})\]/;

/** The nickname without the skin. */
const displayName = (nickname) => nickname.replace(TAG, "");

/** The skin of a nickname, or "". */
const skinOf = (nickname) => SKIN.exec(nickname)?.[1] || "";

const withSkin = (name, skin) => (skin ? `${displayName(name)}[${skin}]` : displayName(name));

module.exports = { displayName, skinOf, withSkin };
