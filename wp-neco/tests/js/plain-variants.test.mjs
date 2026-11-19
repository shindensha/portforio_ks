/** 一言で直す: spelling variants, colours on every kind of block, width kinds (全幅). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as model from "../../packages/studio-editor/src/drag/model.ts";

const module = { exports: {} };
new Function("module", "exports", "require",
  ts.transpileModule(readFileSync(new URL("../../packages/studio-editor/src/design-bar/plain.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
)(module, module.exports, () => model);
const plain = module.exports;
const blockJson = (name) => JSON.parse(readFileSync(new URL(`../../packages/blocks/${name}/block.json`, import.meta.url), "utf8"));

// Block capabilities as in the editor: core blocks as registered by WordPress, WP-NECO blocks from block.json.
const CORE = {
  "core/paragraph": { color: { text: true, background: true }, align: false },
  "core/heading": { color: { text: true, background: true }, align: ["wide", "full"] },
  "core/group": { color: { text: true, background: true }, align: ["wide", "full"] },
  "core/columns": { color: { text: true, background: true }, align: ["wide", "full"] },
  "core/column": { color: { text: true, background: true } },
  "core/button": { color: { text: true, background: true } },
  "core/buttons": { align: ["wide", "full"] },
  "core/image": { align: ["left", "center", "right", "wide", "full"] },
};
const info = (name) => {
  if (CORE[name]) return CORE[name];
  const d = blockJson(name.replace("neco/", ""));
  const c = d.supports?.color;
  return { color: c ? { text: c.text !== false, background: c.background !== false } : false, align: d.supports?.align, attributes: d.attributes };
};
const SUPPORTS = {
  "core/group": { padding: true, margin: true, blockGap: true, minHeight: { path: ["style", "dimensions", "minHeight"] } },
  "core/columns": { padding: true, margin: true, blockGap: true, gapAxis: "x" },
  "core/column": { padding: true, blockGap: true },
  "core/paragraph": { padding: true, margin: true, fontSize: true },
  "core/heading": { padding: true, margin: true, fontSize: true },
  "core/button": { padding: true, fontSize: true },
};
const env = {
  spacing: [{ slug: "s", name: "S", px: 16 }, { slug: "m", name: "M", px: 24 }, { slug: "l", name: "L", px: 40 }],
  fontSizes: [{ slug: "s", name: "小", px: 14 }, { slug: "m", name: "中", px: 16 }, { slug: "l", name: "大", px: 20 }],
  palette: [
    { slug: "base", name: "Base", color: "#ffffff" },
    { slug: "contrast", name: "Contrast", color: "#111111" },
    { slug: "accent-1", name: "Accent 1", color: "#c2410c" },
    { slug: "accent-2", name: "Accent 2", color: "#1565c0" },
  ],
  specs: (name) => model.specsFor(name, { padding: false, margin: false, ...(SUPPORTS[name] || {}) }),
  title: (name) => ({ "core/group": "グループ", "core/paragraph": "段落", "neco/shaped-cover": "シェイプカバー", "neco/hero": "ヒーロー" })[name] || name,
  blockInfo: info,
};

function tree(selected, patch = {}) {
  const nodes = {};
  const add = (id, name, attributes, parent, children = []) => {
    nodes[id] = { clientId: id, name, attributes: { ...attributes, ...(patch[id] || {}) }, parent, children };
  };
  add("cover", "neco/shaped-cover", { heading: "ようこそ", textColor: "#ffffff", overlayColor: "#101820", buttonText: "予約" }, undefined);
  add("hero", "neco/hero", {}, undefined, ["htitle", "hlead"]);
  add("htitle", "core/heading", { level: 1, content: "猫カフェ" }, "hero");
  add("hlead", "core/paragraph", { content: "紹介" }, "hero");
  add("sec", "core/group", { layout: { type: "constrained" } }, undefined, ["nh", "p", "btns", "cols"]);
  add("nh", "neco/heading", { content: "選ばれる理由" }, "sec");
  add("p", "core/paragraph", { content: "本文" }, "sec");
  add("btns", "core/buttons", {}, "sec", ["b1", "b2"]);
  add("b1", "core/button", { text: "予約する" }, "btns");
  add("b2", "core/button", { text: "詳しく" }, "btns");
  add("cols", "core/columns", {}, "sec", ["c1", "c2"]);
  add("c1", "core/column", {}, "cols", ["c1p"]);
  add("c1p", "core/paragraph", { content: "一" }, "c1");
  add("c2", "core/column", {}, "cols", []);
  add("top", "core/paragraph", { content: "最上位の段落" }, undefined);
  return { selected, nodes, roots: ["cover", "hero", "sec", "top"] };
}
const run = (text, selected, patch) => {
  const t = tree(selected, patch);
  const r = plain.plan(text, t, env);
  return { r, t, p: plain.patches(r.changes, t, env) };
};

test("text colour: many ways of saying 'make the text red' on a paragraph", () => {
  for (const text of ["文字を赤くして", "文字色を赤に", "赤字にして", "テキストカラーをレッドに", "あかくして", "字の色を赤色に変えてください", "文字を真っ赤に", "フォントの色を赤に", "文字をredに"]) {
    const { r, p } = run(text, "p");
    assert.equal(r.changes.length, 1, `${text}: ${JSON.stringify(r)}`);
    assert.equal(r.changes[0].key, "textColor", text);
    assert.equal(p.p.style?.color?.text, "#d32f2f", `${text}: ${JSON.stringify(p)}`);
    assert.equal(p.p.textColor, undefined, text);
  }
});

test("a red is not swapped for the theme's orange; a colour close to the palette uses it", () => {
  assert.equal(plain.colorOf("赤く", env.palette).value, "#d32f2f");
  assert.equal(plain.colorOf("青く", env.palette).value, "slug:accent-2");
  assert.equal(plain.colorOf("白く", env.palette).value, "slug:base");
  assert.equal(plain.colorOf("黒っぽく", env.palette).value, "slug:contrast");
  assert.equal(plain.colorOf("アクセントカラーに", env.palette).value, "slug:accent-1");
  assert.equal(plain.colorOf("#ff0000に", env.palette).value, "#ff0000");
  assert.equal(plain.colorOf("余白を広げて", env.palette), null, "余白 is not white");
  assert.equal(plain.colorOf("明るくして", env.palette), null, "あかるく is not red");
  assert.equal(plain.colorOf("面白く", env.palette), null);
});

test("palette colours are stored as presets on core blocks", () => {
  const { p } = run("文字を青に", "p");
  assert.equal(p.p.textColor, "accent-2");
  assert.equal(p.p.style, undefined);
});

test("シェイプカバー: own colour settings (text, overlay background, button, button text)", () => {
  let { r, p } = run("文字を赤くして", "cover");
  assert.equal(r.changes[0].key, "textColor");
  assert.deepEqual(p.cover, { textColor: "#d32f2f" });
  assert.equal(r.changes[0].beforeLabel, "#ffffff");
  ({ p } = run("背景を黒く", "cover"));
  assert.deepEqual(p.cover, { overlayColor: "#111111" });
  ({ p } = run("ボタンを青く", "cover"));
  assert.deepEqual(p.cover, { buttonColor: "#1565c0" });
  ({ p } = run("ボタンの文字を白く", "cover"));
  assert.deepEqual(p.cover, { buttonTextColor: "#ffffff" });
  ({ r, p } = run("文字色を元に戻して", "cover", { cover: { textColor: "#d32f2f" } }));
  assert.equal(r.changes[0].after, undefined);
  assert.deepEqual(p.cover, { textColor: undefined }, "back to the block's default");
});

test("WP-NECO 見出し: text colour through its colour setting", () => {
  const { r, p } = run("文字を赤くして", "nh");
  assert.equal(r.changes.length, 1, JSON.stringify(r));
  assert.equal(p.nh.style.color.text, "#d32f2f");
});

test("a block without a text colour (ヒーロー) colours the text blocks inside it", () => {
  const { r, p } = run("文字を白くして", "hero");
  assert.deepEqual(r.changes[0].clientIds, ["htitle", "hlead"]);
  assert.match(r.changes[0].target, /の中（2ブロック）/);
  assert.equal(p.htitle.textColor, "base");
  assert.equal(p.hlead.textColor, "base");
});

test("buttons: a standard button, and the buttons inside a section", () => {
  let { p } = run("ボタンを赤くして", "b1");
  assert.equal(p.b1.style.color.background, "#d32f2f");
  ({ p } = run("ボタンの文字を白に", "b1"));
  assert.equal(p.b1.textColor, "base");
  const { r } = run("ボタンを青く", "sec");
  assert.deepEqual(r.changes[0].clientIds, ["b1", "b2"]);
});

test("background colour of a group", () => {
  const { p } = run("背景色をアクセントカラーに", "sec");
  assert.equal(p.sec.backgroundColor, "accent-1");
});

test("全幅: many ways of asking, on a block that can be full width", () => {
  for (const text of ["全幅表示にして", "全幅にして", "全幅で表示", "フルワイドにして", "画面の幅いっぱいに", "端から端まで広げて", "横幅いっぱいにして", "ブラウザの幅いっぱいに", "full widthにして"]) {
    const { r, p } = run(text, "sec");
    assert.equal(r.changes.length, 1, `${text}: ${JSON.stringify(r)}`);
    assert.equal(r.changes[0].key, "align", text);
    assert.equal(p.sec.align, "full", text);
  }
  assert.equal(run("幅広にして", "sec").p.sec.align, "wide");
  assert.equal(run("ワイド表示に", "sec").p.sec.align, "wide");
  for (const text of ["全幅をやめて", "標準の幅に戻して", "全幅を解除"]) {
    const { p } = run(text, "sec", { sec: { align: "full" } });
    assert.equal(p.sec.align, undefined, text);
  }
});

test("全幅 on a block inside a group: the outer block becomes full width (and says so)", () => {
  const { r, p } = run("全幅表示にして", "p");
  assert.deepEqual(r.changes[0].clientIds, ["sec"]);
  assert.match(r.changes[0].target, /外側の/);
  assert.match(r.changes[0].reason, /囲む/);
  assert.equal(p.sec.align, "full");
});

test("全幅 where nothing can be full width: as wide as the parent instead", () => {
  const { r, p } = run("横幅いっぱいにして", "top");
  assert.equal(r.changes[0].key, "width");
  assert.equal(p.top.necoSize.base.width, "100%");
});

test("a fraction of the screen width is a width, not a width kind", () => {
  assert.equal(plain.alignOf("画面幅の半分に"), null);
  assert.equal(plain.alignOf("画面の幅の3分の2"), null);
});

test("hiragana and colloquial spellings reach the same rules", () => {
  let { r } = run("すまほだけ、かーど同士のすきまをちょっとつめて", "sec", { c1: { className: "is-style-neco-card" }, c2: { className: "is-style-neco-card" } });
  assert.equal(r.device, "mobile");
  assert.equal(r.changes[0]?.key, "gap", JSON.stringify(r));
  ({ r } = run("もじをおおきく", "p"));
  assert.equal(r.changes[0]?.key, "fontSize", JSON.stringify(r));
  ({ r } = run("フォントサイズを大きめに", "p"));
  assert.equal(r.changes[0]?.key, "fontSize", JSON.stringify(r));
  ({ r } = run("センタリングして", "p"));
  assert.deepEqual(r.rest, ["中央揃えして"], "handed to the dictionary as 中央揃え");
  ({ r } = run("よはくをすこし広げてください", "sec"));
  assert.ok(r.changes.length >= 2 && r.changes.every((c) => c.group === "space"), JSON.stringify(r));
});

test("keep words cover colours", () => {
  const { r } = run("色はそのまま、全幅にして", "sec");
  assert.ok(r.keeps.some((k) => /色/.test(k)));
  assert.equal(r.changes.length, 1);
  assert.equal(r.changes[0].key, "align");
  const kept = run("色は変えないで、文字を赤く", "p").r;
  assert.equal(kept.changes.length, 0);
});

test("other phrases are still left to the dictionary", () => {
  const { r } = run("影を付けて、角を丸く、ふわっと出して", "p");
  assert.deepEqual(r.rest, ["影を付けて", "角を丸く", "ふわっと出して"]);
});
