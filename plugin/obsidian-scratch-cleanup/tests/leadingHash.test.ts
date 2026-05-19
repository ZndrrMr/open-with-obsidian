import { leadingHash } from "../src/main";

describe("leadingHash", () => {
  it("extracts the hash prefix", () => {
    expect(leadingHash("a1b2c3d4e5f6/notes.md")).toEqual("a1b2c3d4e5f6");
  });
  it("returns null when prefix isn't 12 hex chars", () => {
    expect(leadingHash("not-a-hash/notes.md")).toBeNull();
    expect(leadingHash("abcdef/notes.md")).toBeNull();
    expect(leadingHash("abcdef012345notes.md")).toBeNull();
  });
  it("returns null for top-level files", () => {
    expect(leadingHash("notes.md")).toBeNull();
  });
});
