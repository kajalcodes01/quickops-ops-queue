import { describe, expect, it } from "vitest";
import { createRequestSchema } from "@/lib/validation";

describe("createRequestSchema", () => {
  it("accepts a valid request payload", () => {
    const result = createRequestSchema.safeParse({
      title: "Fix latency spike",
      priority: 1,
      skill: "api",
      effortPoints: 3,
    });
    expect(result.success).toBe(true);
  });

  it("rejects titles shorter than 3 characters or longer than 120 characters", () => {
    expect(
      createRequestSchema.safeParse({
        title: "Hi",
        priority: 1,
        skill: "api",
        effortPoints: 2,
      }).success
    ).toBe(false);

    expect(
      createRequestSchema.safeParse({
        title: "a".repeat(121),
        priority: 1,
        skill: "api",
        effortPoints: 2,
      }).success
    ).toBe(false);
  });

  it("rejects invalid priority, skill, and effortPoints", () => {
    expect(
      createRequestSchema.safeParse({
        title: "Valid title",
        priority: 4,
        skill: "api",
        effortPoints: 2,
      }).success
    ).toBe(false);

    expect(
      createRequestSchema.safeParse({
        title: "Valid title",
        priority: 2,
        skill: "devops",
        effortPoints: 2,
      }).success
    ).toBe(false);

    expect(
      createRequestSchema.safeParse({
        title: "Valid title",
        priority: 2,
        skill: "ui",
        effortPoints: 6,
      }).success
    ).toBe(false);
  });
});
