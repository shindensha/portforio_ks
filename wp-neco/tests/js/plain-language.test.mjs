/** Plain-language change proposals (presentation release §3): targets, devices, keeps. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as model from "../../packages/studio-editor/src/drag/model.ts";

const module = { exports: {} };
const source = readFileSync(
  new URL("../../packages/studio-editor/src/design-bar/plain.ts", import.meta.url),
  "utf8",
);
// Same realm as the test, so deepEqual compares plain objects.
new Function(
  "module",
  "exports",
  "require",
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
)(module, module.exports, () => model);
const plain = module.exports;

const HERO = { path: ["minHeight"], mobile: ["mobileMinHeight"], hideOn: ["tablet"] };
const SUPPORTS = {
  "core/group": { padding: true, margin: true, blockGap: true, gapAxis: "y", minHeight: { path: ["style", "dimensions", "minHeight"] } },
  "core/columns": { padding: true, margin: true, blockGap: true, gapAxis: "x", minHeight: { path: ["style", "dimensions", "minHeight"] } },
  "core/column": { padding: true, margin: false, blockGap: true, minHeight: { path: ["necoSize", "base", "minHeight"] } },
  "core/paragraph": { padding: true, margin: true, fontSize: true },
  "core/heading": { padding: true, margin: true, fontSize: true },
  "core/button": { padding: true, margin: false, fontSize: true },
  "core/buttons": { padding: true, margin: true, blockGap: true, gapAxis: "x" },
  "neco/hero": { padding: true, margin: true, minHeight: HERO },
};
const env = {
  spacing: [
    { slug: "xs", name: "XS", px: 8 },
    { slug: "s", name: "S", px: 16 },
    { slug: "m", name: "M", px: 24 },
    { slug: "l", name: "L", px: 40 },
    { slug: "xl", name: "XL", px: 64 },
  ],
  fontSizes: [
    { slug: "s", name: "小", px: 14 },
    { slug: "m", name: "中", px: 16 },
    { slug: "l", name: "大", px: 20 },
  ],
  specs: (name) => model.specsFor(name, { padding: false, margin: false, ...(SUPPORTS[name] || {}) }),
  title: (name) => ({ "core/columns": "カラム", "core/group": "グループ", "core/paragraph": "段落" })[name] || name,
};

function tree(selected, patch = {}) {
  const nodes = {};
  const add = (clientId, name, attributes, parent, children = []) => {
    nodes[clientId] = { clientId, name, attributes: { ...attributes, ...(patch[clientId] || {}) }, parent, children };
  };
  add("hero", "neco/hero", { minHeight: "70vh", mobileMinHeight: "60svh" }, undefined, ["h1", "cta1"]);
  add("h1", "core/heading", { level: 1, content: "猫カフェ" }, "hero");
  add("cta1", "core/buttons", {}, "hero", ["b1"]);
  add("b1", "core/button", { text: "メニューを見る" }, "cta1");
  add("sec", "core/group", { layout: { type: "constrained" } }, undefined, ["title", "lead", "cols"]);
  add("title", "core/heading", { level: 2, content: "選ばれる理由" }, "sec");
  add("lead", "core/paragraph", { content: "説明" }, "sec");
  add("cols", "core/columns", { style: { spacing: { blockGap: { top: "var:preset|spacing|m", left: "var:preset|spacing|m" } } } }, "sec", ["c1", "c2", "c3"]);
  for (const n of [1, 2, 3]) {
    add(`c${n}`, "core/column", {}, "cols", [`card${n}`]);
    add(`card${n}`, "core/group", { className: "is-style-neco-card", style: { spacing: { padding: { top: "var:preset|spacing|s", right: "var:preset|spacing|s", bottom: "var:preset|spacing|s", left: "var:preset|spacing|s" } } } }, `c${n}`, [`t${n}`]);
    add(`t${n}`, "core/paragraph", { content: `カード${n}` }, `card${n}`);
  }
  add("band", "core/group", {}, undefined, ["cta2"]);
  add("cta2", "core/buttons", {}, "band", ["b2"]);
  add("b2", "core/button", { text: "ご予約はこちら", className: "is-style-outline", fontSize: "s" }, "cta2");
  return { selected, nodes, roots: ["hero", "sec", "band"] };
}

test("normalize: full width, synonyms and device words", () => {
  assert.equal(plain.normalize("ＳＰだけ、ギャップを詰めて"), "スマホだけ、間隔を詰めて");
  assert.equal(plain.normalize("パディングを隙間なく"), "内側の余白をすき間なく");
  assert.equal(plain.deviceOf("モバイルで"), null); // raw text is normalized first
  assert.equal(plain.deviceOf(plain.normalize("モバイルで")), "mobile");
});

test("amounts: fractions of the screen, explicit units, auto, zero, steps, reset", () => {
  assert.deepEqual(plain.amountOf("画面の高さの3分の2くらいに", "minHeight"), { kind: "value", value: "66.7svh" });
  assert.deepEqual(plain.amountOf("画面の半分", "minHeight"), { kind: "value", value: "50svh" });
  assert.deepEqual(plain.amountOf("最大720px", "maxWidth"), { kind: "value", value: "720px" });
  assert.deepEqual(plain.amountOf("親幅いっぱい", "width"), { kind: "value", value: "100%" });
  assert.deepEqual(plain.amountOf("自動にして", "height"), { kind: "value", value: "auto" });
  assert.deepEqual(plain.amountOf("余白をなくして", "padding"), { kind: "value", value: "0" });
  assert.deepEqual(plain.amountOf("最大720pxで", "maxWidth"), { kind: "value", value: "720px" });
  assert.deepEqual(plain.amountOf("少し詰めて", "gap"), { kind: "step", steps: -1 });
  assert.deepEqual(plain.amountOf("かなり広げて", "gap"), { kind: "step", steps: 2 });
  assert.deepEqual(plain.amountOf("個別の指定をやめて", "gap"), { kind: "reset" });
});

test("A: スマホだけカード同士のすき間を詰める → the parent's phone gap, text kept", () => {
  const t = tree("card2");
  const r = plain.plan("スマホだけ、カード同士のすき間を少し詰めて。文字はそのまま", t, env);
  assert.equal(r.device, "mobile");
  assert.equal(r.changes.length, 1);
  const c = r.changes[0];
  assert.deepEqual(c.clientIds, ["cols"], "the row of cards, not the card");
  assert.equal(c.key, "gap");
  assert.equal(c.device, "mobile");
  assert.equal(c.before, "var:preset|spacing|m");
  assert.equal(c.source, "pc");
  assert.equal(c.sourceLabel, "PCの設定を使用");
  assert.equal(c.after, "var:preset|spacing|s");
  assert.match(c.reason, /親ブロック/);
  assert.ok(r.keeps.some((k) => /文字/.test(k)));
  assert.equal(r.rest.length, 0);
  const p = plain.patches(r.changes, t, env);
  assert.deepEqual(Object.keys(p), ["cols"]);
  assert.equal(p.cols.necoSize.mobile.blockGap, "var:preset|spacing|s");
  assert.equal(p.cols.style, undefined, "PC value untouched");
  assert.equal(t.nodes.cols.attributes.necoSize, undefined, "source not mutated");
});

test("the same works from the row or the section", () => {
  for (const selected of ["cols", "sec", "t1"]) {
    const r = plain.plan("スマホだけ、カード同士のすき間を少し詰めて", tree(selected), env);
    assert.deepEqual(r.changes[0]?.clientIds, ["cols"], selected);
  }
});

test("カードの中をゆったり → padding of the selected card", () => {
  const t = tree("card1");
  const r = plain.plan("カードの中をゆったりさせて", t, env);
  assert.equal(r.changes.length, 1);
  assert.equal(r.changes[0].key, "padding");
  assert.deepEqual(r.changes[0].clientIds, ["card1"]);
  assert.equal(r.changes[0].after, "var:preset|spacing|m");
  const p = plain.patches(r.changes, t, env);
  assert.deepEqual(Object.keys(p), ["card1"]);
  assert.deepEqual(plain.plan("カードの中をゆったりさせて", tree("t2"), env).changes[0].clientIds, ["card2"]);
  assert.deepEqual(plain.plan("全カードの中をゆったりさせて", t, env).changes[0].clientIds, ["card1", "card2", "card3"]);
  assert.equal(p.card1.style.spacing.padding.left, "var:preset|spacing|m");
});

test("余白を広げて (ambiguous) → candidates, the first chosen", () => {
  const r = plain.plan("余白を広げて", tree("cols"), env);
  assert.ok(r.changes.length >= 2);
  assert.ok(r.changes.every((c) => c.group === "space"));
  assert.equal(r.changes[0].key, "padding");
  assert.ok(!r.changes[0].optional);
  assert.ok(r.changes.slice(1).every((c) => c.optional));
});

test("ヒーローを画面の高さの3分の2くらいに → min-height 66.7svh; 固定 → height", () => {
  const t = tree("lead");
  const r = plain.plan("ヒーローを画面の高さの3分の2くらいに", t, env);
  assert.equal(r.changes.length, 1);
  assert.deepEqual(r.changes[0].clientIds, ["hero"]);
  assert.equal(r.changes[0].key, "minHeight");
  assert.equal(r.changes[0].after, "66.7svh");
  assert.equal(r.changes[0].before, "70vh");
  assert.equal(plain.patches(r.changes, t, env).hero.minHeight, "66.7svh");
  const fixed = plain.plan("ヒーローの高さを画面の3分の2に固定", t, env);
  assert.equal(fixed.changes[0].key, "height");
  assert.equal(plain.patches(fixed.changes, t, env).hero.necoSize.base.height, "66.7svh");
  assert.ok(fixed.notes.some((n) => /はみ出/.test(n)));
  const phone = plain.plan("スマホではヒーローを画面いっぱいに", t, env);
  assert.equal(plain.patches(phone.changes, t, env).hero.mobileMinHeight, "100svh");
});

test("本文は親幅いっぱい、最大720px → width 100% and max-width 720px on the same block", () => {
  const t = tree("lead");
  const r = plain.plan("本文は親幅いっぱい、最大720px", t, env);
  assert.deepEqual(r.changes.map((c) => [c.key, c.after, c.clientIds[0]]), [
    ["width", "100%", "lead"],
    ["maxWidth", "720px", "lead"],
  ]);
  const p = plain.patches(r.changes, t, env);
  assert.deepEqual(p.lead.necoSize, { base: { width: "100%", maxWidth: "720px" } });
});

test("negation: a kept property is not proposed even when asked later", () => {
  const r = plain.plan("文字は変えないで、文字を大きく", tree("lead"), env);
  assert.equal(r.changes.length, 0);
  assert.ok(r.notes.some((n) => /変えないよう/.test(n)));
});

test("reset removes only the phone value and shows where the value comes back from", () => {
  const t = tree("cols", { cols: { necoSize: { mobile: { blockGap: "8px" } } } });
  const r = plain.plan("スマホのカード同士のすき間の個別指定をやめて", t, env);
  assert.equal(r.changes[0].source, "own");
  assert.equal(r.changes[0].sourceLabel, "このブロックで指定");
  assert.equal(r.changes[0].after, undefined);
  assert.match(r.changes[0].afterLabel, /PC/);
  assert.equal(plain.patches(r.changes, t, env).cols.necoSize, undefined);
});

test("validation: finite, non-negative, unit allowlist per property", () => {
  assert.ok(plain.validValue("minHeight", "66.7svh"));
  assert.ok(!plain.validValue("gap", "10svh"));
  assert.ok(!plain.validValue("width", "-10px"));
  assert.ok(!plain.validValue("padding", "auto"));
  assert.ok(plain.validValue("maxWidth", "none"));
  assert.ok(plain.validValue("height", "0"));
});

test("diagnosis: スマホで予約ボタンが見つけやすいか → reasons and before/after, offline", () => {
  const t = tree("lead");
  const r = plain.plan("スマホで予約ボタンが見つけやすいか？", t, env);
  assert.ok(r.notes.some((n) => /3番目/.test(n)), r.notes.join("|"));
  const style = r.changes.find((c) => c.key === "buttonStyle");
  assert.deepEqual(style.clientIds, ["b2"]);
  assert.equal(style.afterLabel, "塗りつぶし");
  assert.match(style.reason, /見落とされ/);
  const font = r.changes.find((c) => c.key === "fontSize");
  assert.equal(font.device, "mobile");
  const p = plain.patches(r.changes, t, env);
  assert.equal(p.b2.className, undefined);
  assert.equal(p.b2.necoSize.mobile.fontSize, "var:preset|font-size|m");
  assert.equal(p.b2.fontSize, undefined, "PC size untouched");
});

test("phrases outside sizes are left to the dictionary", () => {
  const r = plain.plan("角を丸く、ふわっと出して、上品に", tree("lead"), env);
  assert.deepEqual(r.rest, ["角を丸く", "ふわっと出して", "上品に"]);
});

test("CSS view of a proposal", () => {
  const r = plain.plan("スマホだけ、カード同士のすき間を少し詰めて", tree("card1"), env);
  assert.match(plain.cssOf(r.changes[0], env.spacing), /@media \(max-width: 781px\)[\s\S]*gap: var\(--wp--preset--spacing--s\)/);
});
