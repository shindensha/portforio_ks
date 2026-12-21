/** Translation keeps every setting of the source (only text changes). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);
const parser = require("@wordpress/block-serialization-default-parser");
const source = readFileSync(new URL("../../packages/translate/src/content.ts", import.meta.url), "utf8");
const module = { exports: {} };
globalThis.window = {
  necoTranslate: {
    translatable: {
      "neco/shaped-cover": { attributes: { heading: "rich", body: "rich", buttonText: "text" } },
      "neco/hotspot": { attributes: { "spots[*].title": "text", "spots[*].text": "text" } },
    },
  },
};
new Function("module", "exports", "require",
  ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText,
)(module, module.exports, (id) => (id.includes("serialization-default-parser") ? parser : { hasText: () => true, restore: (t) => t, toSegment: (t) => ({ text: t, parts: [] }) }));
const { alignToSource, serializeRaw, mergeAttributes } = module.exports;
const raw = (html) => parser.parse(html);
const align = (src, translated, changed) => {
  const out = alignToSource(raw(src), raw(translated), (where) => changed.includes(where));
  return out && out.map(serializeRaw).join("\n\n");
};

test("unchanged source round-trips byte for byte", () => {
  const src = '<!-- wp:group {"layout":{"type":"constrained"},"oldSetting":"x"} -->\n<div class="wp-block-group">\n\n<!-- wp:paragraph -->\n<p>こんにちは</p>\n<!-- /wp:paragraph -->\n\n</div>\n<!-- /wp:group -->';
  assert.equal(align(src, src, []), src);
});

test("an attribute equal to its default (dropped by the editor) is kept", () => {
  const src = '<!-- wp:heading {"level":2} -->\n<h2 class="wp-block-heading">見出し</h2>\n<!-- /wp:heading -->';
  const editor = '<!-- wp:heading -->\n<h2 class="wp-block-heading">Heading</h2>\n<!-- /wp:heading -->';
  const out = align(src, editor, ["1"]);
  assert.equal(out, '<!-- wp:heading {"level":2} -->\n<h2 class="wp-block-heading">Heading</h2>\n<!-- /wp:heading -->');
});

test("settings unknown to the editor and nested blocks (1-1) keep the source's values", () => {
  const src = '<!-- wp:group {"align":"full","necoFx":{"v":1},"oldSetting":"x"} -->\n<div class="wp-block-group alignfull"><!-- wp:columns {"isStackedOnMobile":true} -->\n<div class="wp-block-columns"><!-- wp:column {"width":"33.33%"} -->\n<div class="wp-block-column" style="flex-basis:33.33%"><!-- wp:paragraph -->\n<p>本文</p>\n<!-- /wp:paragraph --></div>\n<!-- /wp:column --></div>\n<!-- /wp:columns --></div>\n<!-- /wp:group -->';
  // The editor dropped the unknown setting and the default "isStackedOnMobile", and changed the width format.
  const editor = '<!-- wp:group {"align":"full","necoFx":{"v":1}} -->\n<div class="wp-block-group alignfull"><!-- wp:columns -->\n<div class="wp-block-columns"><!-- wp:column {"width":"33.33333%"} -->\n<div class="wp-block-column" style="flex-basis:33.33333%"><!-- wp:paragraph -->\n<p>Body</p>\n<!-- /wp:paragraph --></div>\n<!-- /wp:column --></div>\n<!-- /wp:columns --></div>\n<!-- /wp:group -->';
  const out = raw(align(src, editor, ["1-1-1-1"]));
  assert.deepEqual(out[0].attrs, { align: "full", necoFx: { v: 1 }, oldSetting: "x" });
  assert.deepEqual(out[0].innerBlocks[0].attrs, { isStackedOnMobile: true });
  assert.deepEqual(out[0].innerBlocks[0].innerBlocks[0].attrs, { width: "33.33%" });
  assert.match(out[0].innerBlocks[0].innerBlocks[0].innerHTML, /33\.33%/);
  assert.equal(out[0].innerBlocks[0].innerBlocks[0].innerBlocks[0].innerHTML.trim(), "<p>Body</p>");
});

test("a declared text attribute is translated, the other settings stay (shaped cover)", () => {
  const src = '<!-- wp:neco/shaped-cover {"heading":"ようこそ","textColor":"#ffffff","overlayColor":"#101820","minHeight":480} /-->';
  const editor = '<!-- wp:neco/shaped-cover {"heading":"Welcome","minHeight":480} /-->';
  const out = raw(align(src, editor, ["1"]));
  assert.deepEqual(out[0].attrs, { heading: "Welcome", textColor: "#ffffff", overlayColor: "#101820", minHeight: 480 });
});

test("wildcard paths (hotspot spots) take each translated text", () => {
  const merged = mergeAttributes(
    "neco/hotspot",
    { spots: [{ x: 1, title: "一", text: "説明1" }, { x: 2, title: "二", text: "説明2" }], markerStyle: "number" },
    { spots: [{ x: 1, title: "One", text: "Text 1" }, { x: 2, title: "Two", text: "Text 2" }] },
  );
  assert.deepEqual(merged, { spots: [{ x: 1, title: "One", text: "Text 1" }, { x: 2, title: "Two", text: "Text 2" }], markerStyle: "number" });
});

test("a different block tree falls back (the server then reports it)", () => {
  const src = '<!-- wp:paragraph -->\n<p>一</p>\n<!-- /wp:paragraph -->';
  const editor = '<!-- wp:paragraph -->\n<p>One</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:paragraph -->\n<p>Two</p>\n<!-- /wp:paragraph -->';
  assert.equal(align(src, editor, ["1"]), null);
});

test("attributes are escaped like wp.blocks.serialize", () => {
  const out = serializeRaw({ blockName: "core/paragraph", attrs: { a: "<b> & -- \"q\" \\" }, innerBlocks: [], innerHTML: "x", innerContent: ["x"] });
  assert.equal(out, '<!-- wp:paragraph {"a":"\\u003cb\\u003e \\u0026 \\u002d\\u002d \\u0022q\\u0022 \\u005c"} -->x<!-- /wp:paragraph -->');
  assert.deepEqual(raw(out)[0].attrs, { a: "<b> & -- \"q\" \\" });
});
