import { describe, expect, it } from "vitest";
import { propertyPatch } from "@/app/api/properties/schema";
import { httpUrl } from "@/lib/validators";

describe("httpUrl", () => {
  it("reports an empty or malformed address as a validation error instead of throwing", () => {
    for (const bad of ["", " ", "abc", "http://", "javascript:alert(1)", "ftp://x.example/a"]) expect(httpUrl.safeParse(bad).success).toBe(false);
  });
  it("accepts web addresses", () => {
    for (const good of ["https://example.com/logo.png", "http://localhost:3000/x"]) expect(httpUrl.safeParse(good).success).toBe(true);
  });
});

describe("saving a property with its optional links left blank", () => {
  it("is accepted, and a bad link is still refused", () => {
    const links = propertyPatch;
    expect(links.safeParse({ brochureUrl: "", tourUrl: "" }).success).toBe(true);
    expect(links.safeParse({ brochureUrl: "not a link", tourUrl: "" }).success).toBe(false);
  });
});
