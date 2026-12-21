/** 「ページ内の画像の効果」: the editor preview applies the same rules as the server (PageImages.php). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const module = { exports: {} };
const stub = (name) => {
  if (name === "@wordpress/i18n") {
    return { __: (s) => s, sprintf: (s, ...a) => a.reduce((t, v) => t.replace(/%[sd]/, v), s) };
  }
  return new Proxy({}, { get: () => () => null });
};
new Function("module", "exports", "require",
  ts.transpileModule(readFileSync(new URL("../../packages/motion-editor/src/page-images.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText,
)(module, module.exports, stub);
const { pageImageSettings, withPageImages, HOVER_OPTIONS, REVEAL_OPTIONS } = module.exports;
const effects = (fx) => (fx ? [...(fx.anim || []), ...(fx.interact || [])].map((i) => i.effect).sort().join(",") : null);
const all = pageImageSettings({ hover: "zoom", click: "lightbox", reveal: "fade-up" });

test("settings: unknown values dropped, nothing chosen → off", () => {
  assert.deepEqual(pageImageSettings({ hover: "zoom", click: "x", reveal: "evil" }), { hover: "zoom", click: "", reveal: "" });
  assert.equal(pageImageSettings({ hover: "" }), null);
  assert.equal(pageImageSettings(null), null);
});

test("the choices are the ones the server accepts", () => {
  const src = readFileSync(new URL("../../plugin/src/Core/Settings/PageMeta.php", import.meta.url), "utf8");
  const block = src.slice(src.indexOf("const IMAGES"), src.indexOf(");", src.indexOf("const IMAGES")));
  const images = Object.fromEntries([...block.matchAll(/'(\w+)'\s*=>\s*array\(([^)]*)\)/g)].map(([, k, v]) => [k, [...v.matchAll(/'([^']*)'/g)].map((m) => m[1])]));
  assert.deepEqual(HOVER_OPTIONS.map((o) => o.value), images.hover);
  assert.deepEqual(REVEAL_OPTIONS.map((o) => o.value), images.reveal);
  assert.deepEqual(["", "lightbox"], images.click);
});

test("same results as the server for images and galleries", () => {
  assert.equal(effects(withPageImages(all, "core/image", {}, false)), "click.lightbox,hover.zoom,reveal.fade-up");
  assert.equal(effects(withPageImages(all, "core/image", {}, true)), "hover.zoom,reveal.fade-up");
  assert.equal(effects(withPageImages(all, "core/gallery", { linkTo: "none" }, false)), "click.lightbox");
  assert.equal(withPageImages(all, "core/gallery", { linkTo: "attachment" }, false), undefined);
  assert.equal(effects(withPageImages(all, "core/image", { linkDestination: "custom" }, false)), "hover.zoom,reveal.fade-up");
  assert.equal(effects(withPageImages(all, "core/image", { lightbox: { enabled: true } }, false)), "hover.zoom,reveal.fade-up");
  assert.equal(withPageImages(all, "core/image", { className: "a neco-no-page-fx" }, false), undefined);
  assert.equal(withPageImages(all, "core/paragraph", {}, false), undefined);
  assert.equal(withPageImages(null, "core/image", {}, false), undefined);
});

test("the image's own effects come first (they win)", () => {
  const own = { v: 1, interact: [{ id: "hv", effect: "hover.lift", trigger: "hover" }] };
  const fx = withPageImages(all, "core/image", { necoFx: own }, false);
  assert.equal(fx.interact[0].effect, "hover.lift");
  assert.equal(fx.interact[1].effect, "hover.zoom");
  assert.equal(own.interact.length, 1, "the stored attribute is not changed");
});
