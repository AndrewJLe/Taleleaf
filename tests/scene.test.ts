import { expect, it } from "vitest";
import { MODES } from "@/lib/settings";
import { COLOURS, PALETTES } from "@/scene/colours";
import { blend } from "@/scene/maths";

it("mixes two colours", () => {
  expect(blend("#000000", "#ff8000", 0)).toBe("#000000");
  expect(blend("#000000", "#ff8000", 1)).toBe("#ff8000");
  expect(blend("#000000", "#ff8000", 0.5)).toBe("rgba(127.5,64.0,0.0,1.000)");
  // A see-through white barely lightens a solid black.
  expect(blend("rgba(255, 255, 255, 0)", "#000000", 0.5)).toBe("rgba(0.0,0.0,0.0,0.500)");
});

it("can mix every colour in the scene", () => {
  for (const mode of MODES) {
    for (const name of COLOURS) {
      if (name !== "sky") expect(blend(PALETTES[mode][name], PALETTES.dark[name], 0.5)).not.toContain("NaN");
    }
  }
});
