import { describe, expect, it } from "vitest";
import { systemPrompt } from "../src/doctors";

describe("Dr. Ananya prompt", () => {
  it("states that she cannot read faces or emotions and that no image is sent", () => {
    const p = systemPrompt("dr_ananya");
    expect(p).toMatch(/cannot see the patient's face/);
    expect(p).toMatch(/no image is sent to you/);
    expect(p).not.toMatch(/text-based/);
  });
});
