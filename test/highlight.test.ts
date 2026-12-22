import { expect, it } from "vitest";

import { highlight } from "../lib/highlight.ts";

it("marks phrases and merges overlaps", () => {
  expect(highlight("has a nut allergy here", ["nut allergy", "allergy"])).toEqual([
    { text: "has a ", marked: false },
    { text: "nut allergy", marked: true },
    { text: " here", marked: false },
  ]);
});

it("handles no text and phrases that aren't there", () => {
  expect(highlight("", ["x"])).toEqual([]);
  expect(highlight("fine", ["x", ""])).toEqual([{ text: "fine", marked: false }]);
});
