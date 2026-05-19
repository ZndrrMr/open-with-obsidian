import { pathHash } from "../src/pathHash";

describe("pathHash", () => {
  it("returns 12-hex-char SHA-256 prefix", () => {
    const h = pathHash("/Users/example/notes.md");
    expect(h).toMatch(/^[0-9a-f]{12}$/);
  });

  it("is stable for the same input", () => {
    expect(pathHash("/a/b/c")).toEqual(pathHash("/a/b/c"));
  });

  it("differs for different inputs", () => {
    expect(pathHash("/a/b/c")).not.toEqual(pathHash("/a/b/d"));
  });

  it("matches a known SHA-256 prefix", () => {
    expect(pathHash("/x")).toEqual("b3d1db318671");
  });
});
