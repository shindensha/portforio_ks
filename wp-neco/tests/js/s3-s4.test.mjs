/** Brand WCAG invariants and independently selectable quick-fix proposals. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as colors from "../../packages/design-studio/src/color.ts";
import * as model from "../../packages/studio-editor/src/drag/model.ts";

// The interpreter uses block capabilities; exercise the rules independently of React.
const module = { exports: {} };
const source = readFileSync(
  new URL(
    "../../packages/studio-editor/src/design-bar/quick-fix.ts",
    import.meta.url,
  ),
  "utf8",
);
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText,
  {
    module,
    exports: module.exports,
    require: (id) =>
      id === "../drag/model"
        ? model
        : {
            getBlockSupport: (name, path) =>
              path === "__experimentalBorder" ? { radius: true } : true,
            getBlockType: () => ({ attributes: { textAlign: {} } }),
          },
    window: {
      necoMotion: {
        effects: [
          { id: "reveal.fade-up", label: "ふわっと上へ" },
          { id: "loop.float", label: "ふわふわ" },
        ],
      },
    },
  },
);
const { interpret, combined } = module.exports;
const plain = (v) => JSON.parse(JSON.stringify(v));
const tokens = {
  fontSizes: ["s", "m", "l", "xl"].map((slug) => ({ slug })),
  spacing: ["s", "m", "l"].map((slug) => ({ slug })),
  palette: [{ slug: "accent-1", color: "#123456" }],
  shadows: [{ slug: "m" }],
};
const original = {
  content: "Keep me",
  fontSize: "m",
  style: {
    color: { text: "#123456" },
    typography: { fontWeight: "500" },
    spacing: { padding: { top: "var:preset|spacing|m" } },
  },
};
const ctx = { name: "core/paragraph", attributes: original, tokens };

// Calculate WCAG independently of the implementation under test.
const ratio = (a, b) => {
  const L = (hex) => {
    const [r, g, b] = hex
      .replace("#", "")
      .match(/../g)
      .map((v) => parseInt(v, 16) / 255)
      .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return (Math.max(L(a), L(b)) + 0.05) / (Math.min(L(a), L(b)) + 0.05);
};
test("contrast correction chooses an achievable direction on medium backgrounds", () => {
  for (const bg of [
    "#999999",
    "#a0a0a0",
    "#808080",
    "#767676",
    "#111111",
    "#ffffff",
  ]) {
    const fg = colors.ensureContrast(bg, bg);
    assert.ok(ratio(fg, bg) >= 4.5, `${fg} / ${bg}`);
  }
});
test("generated palettes keep all four advertised text pairs AA for varied hues", () => {
  for (const main of [
    "#ff0000",
    "#00ff00",
    "#0000ff",
    "#ffff00",
    "#ffffff",
    "#000000",
    "#777777",
    "#ff00ff",
    "#00ffff",
    "#123456",
  ]) {
    const p = colors.paletteFrom(main);
    for (const [fg, bg] of [
      [p.contrast, p.base],
      [p["contrast-2"], p.base],
      [p["accent-1"], p.base],
      [p.base, p["accent-1"]],
    ]) {
      assert.ok(ratio(fg, bg) >= 4.5, `${main}: ${fg}/${bg}`);
    }
  }
});
test("sRGB round trip through OKLCH preserves representative colours", () => {
  for (const hex of [
    "#000000",
    "#ffffff",
    "#123456",
    "#ff0000",
    "#00ff00",
    "#0000ff",
  ]) {
    assert.equal(
      colors.rgbToHex(
        colors.oklchToRgb(colors.rgbToOklch(colors.hexToRgb(hex))),
      ),
      hex,
    );
  }
});
test("quick-fix example proposes font, padding and reveal without changing source", () => {
  const before = JSON.stringify(original);
  const r = interpret("もう少し大きく、余白を詰めて、ふわっと出して", ctx);
  assert.equal(r.proposals.length, 3);
  assert.equal(r.unknown.length, 0);
  const c = combined(r.proposals, original);
  assert.equal(c.fontSize, "l");
  assert.equal(c.style.spacing.padding.top, "var:preset|spacing|s");
  assert.equal(c.necoFx.anim[0].effect, "reveal.fade-up");
  assert.equal(JSON.stringify(original), before);
});
test("unchecking padding cannot leak it through a later weight proposal", () => {
  const r = interpret("余白を詰めて、太くして", ctx);
  const c = combined([r.proposals[1]], original);
  assert.equal(c.style.spacing.padding.top, "var:preset|spacing|m");
  assert.equal(c.style.typography.fontWeight, "700");
  assert.equal(c.style.color.text, "#123456");
});
test("unchecking an earlier font change cannot remove the existing custom size", () => {
  const a = {
    ...original,
    fontSize: undefined,
    style: {
      ...original.style,
      typography: { fontSize: "33px", fontWeight: "500" },
    },
  };
  const r = interpret("もう少し大きく、太く", { ...ctx, attributes: a });
  const c = combined([r.proposals[1]], a);
  assert.equal(c.style.typography.fontSize, "33px");
  assert.equal(c.style.typography.fontWeight, "700");
});
test("checked proposals keep unrelated styles and allow a deliberate removal", () => {
  const r = interpret("余白をなくして、太く", ctx);
  const c = combined(r.proposals, original);
  assert.equal(c.style.spacing?.padding, undefined);
  assert.equal(c.style.typography.fontWeight, "700");
  assert.equal(c.style.color.text, "#123456");
});
test("mood combination preserves all its typography changes", () => {
  const c = combined(interpret("上品に", ctx).proposals, original);
  assert.equal(c.style.typography.fontWeight, "300");
  assert.equal(c.style.typography.lineHeight, "1.9");
  assert.equal(c.style.typography.letterSpacing, "0.06em");
});
test("unknown phrases remain available for Assist", () => {
  assert.deepEqual(plain(interpret("猫のようにして", ctx)), {
    proposals: [],
    unknown: ["猫のようにして"],
  });
});
test("new drag controls use native font tokens, image radius and PC-only child gaps", () => {
  const text = model.specsFor("core/heading", {
    padding: false,
    margin: false,
    fontSize: true,
  })[0];
  assert.deepEqual(
    model.changesFor({}, text, "base", "var:preset|font-size|xl"),
    { fontSize: "xl", style: undefined },
  );
  assert.deepEqual(
    model.changesFor({ fontSize: "xl" }, text, "mobile", "20px"),
    { necoSize: { mobile: { fontSize: "20px" } } },
  );
  const specs = model.specsFor("core/image", {
    padding: false,
    margin: false,
    radius: true,
  });
  assert.equal(specs.find((s) => s.key === "radius").target, "img");
  const gap = model.specsFor("core/columns", {
    padding: false,
    margin: false,
    blockGap: true,
    gapAxis: "x",
  })[0];
  assert.deepEqual(gap.path, ["style", "spacing", "blockGap", "left"]);
  assert.equal(gap.baseOnly, true);
});

test("unchecking a reveal excludes it from a later loop proposal", () => {
  for (const existing of [
    undefined,
    {
      v: 1,
      anim: [
        { id: "old", effect: "reveal.slide-up", trigger: "inview", params: {} },
      ],
    },
  ]) {
    const a = { ...original, ...(existing ? { necoFx: existing } : {}) };
    const r = interpret("ふわっと出して、ふわふわさせて", {
      ...ctx,
      attributes: a,
    });
    assert.equal(r.proposals.length, 2);
    const snapshot = JSON.stringify(r.proposals);
    const c = combined([r.proposals[1]], a);
    assert.equal(JSON.stringify(r.proposals), snapshot);
    assert.equal(c.necoFx.v, 1);
    assert.deepEqual(plain(c.necoFx.anim.map((item) => item.effect)), [
      ...(existing ? ["reveal.slide-up"] : []),
      "loop.float",
    ]);
  }
});
