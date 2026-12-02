import assert from "node:assert/strict";
import test from "node:test";
import { escapeLike } from "./like.ts";

test("escapeLike makes wildcards literal", () => {
  assert.equal(escapeLike("ICSE"), "ICSE");
  assert.equal(escapeLike("AI_%"), "AI\\_\\%");
  assert.equal(escapeLike("a\\b"), "a\\\\b");
});
