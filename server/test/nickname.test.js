"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { displayName, skinOf, withSkin } = require("@agarddack/shared");

test("nicknames can contain a skin", () => {
    assert.equal(displayName("이름[abc]"), "이름");
    assert.equal(skinOf("이름[abc]"), "abc");
    assert.equal(skinOf("이름[user_1/abc]"), "user_1/abc");
    assert.equal(withSkin("이름[old]", "new"), "이름[new]");
    assert.equal(withSkin("이름[old]", ""), "이름");
});

test("a skin cannot be used to load something else", () => {
    for (const tag of ["../../x", "a/b/c", "https://evil.example/x", "toolong", "", "a b"]) {
        assert.equal(skinOf(`이름[${tag}]`), "", tag);
    }
});
