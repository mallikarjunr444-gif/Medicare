import { describe, expect, it } from "vitest";
import { ANANYA_VISION_PROMPT, systemPrompt } from "../src/doctors";

describe("Dr. Ananya prompts", () => {
  it("states that she cannot read faces or emotions and does not infer mood", () => {
    const p = systemPrompt("dr_ananya");
    expect(p).toMatch(/cannot see the patient's face/);
    expect(p).toMatch(/does not infer mood or emotion/);
    expect(p).not.toMatch(/text-based/);
  });

  it("camera check asks only about presence and visible injury", () => {
    expect(ANANYA_VISION_PROMPT).toMatch(/visible injury/);
    expect(ANANYA_VISION_PROMPT).toMatch(/Do not describe facial expressions, mood or emotions/);
    expect(ANANYA_VISION_PROMPT).toMatch(/answer exactly NONE/);
  });
});
