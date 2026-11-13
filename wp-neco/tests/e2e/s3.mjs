/** S3 acceptance: handles, copy/bulk Undo, trials, section insertion and quality marks. */
import { BASE, launch, runner } from "./lib.mjs";
import { adminCookies, openEditor, wp, testImage } from "./wp.mjs";
const t = runner("WP-NECO S3 browser checks");
const browser = await launch();
let id;
let page;
try {
  const c = await browser.newContext({
    viewport: { width: 1600, height: 1100 },
  });
  c.setDefaultTimeout(15000);
  await c.addCookies(adminCookies());
  await c.addInitScript(() => {
    localStorage.setItem("neco-design-bar", "on");
    localStorage.setItem("neco-dual-preview", "off");
    localStorage.setItem("neco-drag-handles", "on");
    localStorage.setItem("neco-drag-hint", "seen");
  });
  page = await c.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  id = wp(
    "post",
    "create",
    "--post_type=page",
    "--post_status=publish",
    "--post_title=S3 acceptance fixture",
    "--porcelain",
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  const fixture = await page.evaluate((url) => {
    const b = window.wp.blocks.createBlock;
    const h = b("core/heading", {
      content: "S3 heading",
      style: { typography: { fontSize: "32px" }, border: { radius: "8px" } },
    });
    const image = b("core/image", {
      url,
      alt: "",
      width: "300px",
      height: "140px",
      scale: "cover",
      sizeSlug: "large",
      linkDestination: "none",
      style: { border: { radius: "8px" } },
    });
    const p = b("core/paragraph", {
      content: "Keep destination text",
      style: { color: { text: "#123456" } },
    });
    const q = b("core/paragraph", { content: "Keep second text" });
    const token = b("core/paragraph", {
      content: "Preset font test",
      necoId: window.neco.generateNecoId(),
      fontSize: "xl",
      necoSize: { mobile: { fontSize: "20px" } },
    });
    const g = b(
      "core/group",
      {
        style: {
          spacing: {
            blockGap: "20px",
            padding: { top: "16px", bottom: "16px" },
          },
        },
      },
      [h, image, p, q, token],
    );
    const after = b("core/group", {}, [
      b("core/paragraph", { content: "Following section" }),
    ]);
    window.wp.data.dispatch("core/block-editor").resetBlocks([g, after]);
    window.wp.data.dispatch("core/block-editor").selectBlock(h.clientId);
    return {
      token: token.clientId,
      h: h.clientId,
      image: image.clientId,
      p: p.clientId,
      q: q.clientId,
      g: g.clientId,
      after: after.clientId,
    };
  }, testImage());
  const bar = page.getByRole("toolbar", { name: "デザインバー（WP-NECO）" });
  await bar.waitFor();
  const attrs = (key) =>
    page.evaluate(
      (id) => window.wp.data.select("core/block-editor").getBlockAttributes(id),
      fixture[key],
    );
  const select = async (key) => {
    await page.keyboard.press("Escape");
    await page.evaluate(
      (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
      fixture[key],
    );
    await bar.waitFor();
  };
  const undo = () =>
    page.evaluate(() => window.wp.data.dispatch("core/editor").undo());
  const canvas = page.frameLocator('iframe[name="editor-canvas"]');
  const cats = await page.evaluate(() =>
    window.wp.blocks
      .getCategories()
      .map((c) => c.slug)
      .filter((s) => s.startsWith("neco-")),
  );
  t.check("seven inserter categories in intended order", cats, [
    "neco-layout",
    "neco-hero",
    "neco-text",
    "neco-media",
    "neco-data",
    "neco-interactive",
    "neco-site",
  ]);
  const font = page.locator('button[data-neco-size="fontSize"]');
  await font.waitFor();
  await font.focus();
  await page.keyboard.press("Alt+ArrowUp");
  t.check(
    "font handle writes a core font size",
    (await attrs("h")).style.typography.fontSize,
    "33px",
  );
  await undo();
  t.check(
    "one Undo restores font size",
    (await attrs("h")).style.typography.fontSize,
    "32px",
  );
  await bar.getByRole("button", { name: "スマホ", exact: true }).click();
  await font.focus();
  await page.keyboard.press("Alt+ArrowUp");
  t.ok(
    "mobile font handle creates a stable responsive override",
    Boolean(
      (await attrs("h")).necoSize?.mobile?.fontSize &&
        (await attrs("h")).necoId,
    ),
  );
  await bar.getByRole("button", { name: "PC", exact: true }).click();
  await select("image");
  const radius = page.locator('button[data-neco-size="radius"]');
  await radius.waitFor();
  await radius.focus();
  await page.keyboard.press("Alt+ArrowUp");
  t.check(
    "image radius handle writes native border radius",
    (await attrs("image")).style.border.radius,
    "9px",
  );
  const focal = page.getByRole("slider", { name: "見せたい位置（焦点）" });
  await focal.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  t.check(
    "focal handle supports coarse and fine keyboard adjustment",
    (await attrs("image")).necoFx.static.focal,
    { x: 0.55, y: 0.51 },
  );
  await page.waitForFunction((id) => {
    const d = document.querySelector(
      'iframe[name="editor-canvas"]',
    ).contentDocument;
    return (
      d.getElementById(`block-${id}`).getAttribute("data-neco-issue") ===
      "error"
    );
  }, fixture.image);
  t.ok("missing alternative text receives a quality mark", true);
  await page.evaluate(
    (id) =>
      window.wp.data
        .dispatch("core/block-editor")
        .updateBlockAttributes(id, { alt: "S3 described image" }),
    fixture.image,
  );
  await page.waitForFunction(
    (id) =>
      !document
        .querySelector('iframe[name="editor-canvas"]')
        .contentDocument.getElementById(`block-${id}`)
        .hasAttribute("data-neco-issue"),
    fixture.image,
  );
  t.ok("quality mark disappears after fixing the issue", true);
  await select("g");
  const gap = page.locator('button[data-neco-size="blockGap"]');
  await gap.waitFor();
  await gap.focus();
  await page.keyboard.press("Alt+ArrowUp");
  t.check(
    "group gap handle writes the native child gap",
    (await attrs("g")).style.spacing.blockGap,
    "21px",
  );
  const controls = await page.locator(".neco-drag__handle").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        key: el.dataset.necoSize,
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
      };
    }),
  );
  t.ok(
    "size handles have distinct reachable positions",
    controls.every((a, i) =>
      controls
        .slice(i + 1)
        .every((b) => Math.hypot(a.x - b.x, a.y - b.y) >= 12),
    ),
  );
  console.log("S3: handle and quality checks completed");
  // Copy and bulk preserve text and create one history step.
  await select("p");
  await bar.getByRole("button", { name: "見た目", exact: true }).click();
  let pop = page.locator(".neco-bar-popover");
  await pop
    .getByRole("button", { name: "見た目をコピー", exact: true })
    .click();
  await select("q");
  await bar.getByRole("button", { name: "見た目", exact: true }).click();
  await pop
    .getByRole("button", { name: "見た目を貼り付け", exact: true })
    .click();
  t.check(
    "copy/paste preserves destination text",
    (await attrs("q")).content,
    "Keep second text",
  );
  t.check(
    "copy/paste transfers source colour",
    (await attrs("q")).style.color.text,
    "#123456",
  );
  await undo();
  t.check(
    "one Undo restores destination look",
    (await attrs("q")).style,
    undefined,
  );
  await select("p");
  await bar.getByRole("button", { name: "見た目", exact: true }).click();
  await pop
    .getByRole("button", { name: /このページの同じ種類のブロック/ })
    .click();
  await pop
    .getByRole("button", { name: /適用する（取り消しで戻せます）/ })
    .click();
  t.check(
    "bulk apply reaches another paragraph",
    (await attrs("q")).style.color.text,
    "#123456",
  );
  await undo();
  t.check(
    "one Undo restores all bulk changes",
    (await attrs("q")).style,
    undefined,
  );
  t.check(
    "bulk apply preserves the other section text",
    await page.evaluate(
      (id) =>
        window.wp.data.select("core/block-editor").getBlock(id).innerBlocks[0]
          .attributes.content,
      fixture.after,
    ),
    "Following section",
  );
  // Preset trials must restore even if the entire popover is closed.
  await select("h");
  await bar.getByRole("button", { name: "プリセット", exact: true }).click();
  const tabs = pop.getByRole("tab", { name: "見た目", exact: true });
  if (await tabs.count()) await tabs.click();
  const candidate = pop.locator(".neco-preset__button").first();
  await candidate.waitFor();
  await page.evaluate(
    (id) =>
      window.wp.data
        .dispatch("core/block-editor")
        .updateBlockAttributes(id, { content: "S3 trial sentinel" }),
    fixture.h,
  );
  const beforeTrial = await attrs("h");
  await candidate.hover();
  await page.waitForTimeout(220);
  t.ok(
    "preset trial actually changes the selected block",
    JSON.stringify(await attrs("h")) !== JSON.stringify(beforeTrial),
  );
  await page.mouse.move(2, 2);
  await page.waitForTimeout(100);
  t.check(
    "leaving a preset restores all original attributes",
    await attrs("h"),
    beforeTrial,
  );
  await candidate.focus();
  await page.waitForTimeout(220);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(100);
  t.check(
    "closing a focused trial restores attributes",
    await attrs("h"),
    beforeTrial,
  );
  await undo();
  t.check(
    "trial adds no extra undo step",
    (await attrs("h")).content,
    "S3 heading",
  );
  // Insert one selected pattern immediately after the selected top-level section.
  await select("p");
  await canvas.locator(`#block-${fixture.g}`).scrollIntoViewIfNeeded();
  const add = page.getByRole("button", {
    name: "＋ セクションを追加",
    exact: true,
  });
  await add.waitFor();
  await add.click();
  const dialog = page.getByRole("dialog", {
    name: "セクションを追加",
    exact: true,
  });
  await dialog.waitFor();
  await dialog.getByRole("button", { name: "スマホ", exact: true }).click();
  t.ok(
    "section gallery offers phone previews",
    (await dialog.locator(".is-phone iframe").count()) > 0,
  );
  await dialog.locator(".neco-sections__tile").first().click();
  const order = await page.evaluate(() =>
    window.wp.data
      .select("core/block-editor")
      .getBlocks()
      .map((b) => b.clientId),
  );
  t.ok(
    "pattern is inserted before the following section",
    order.indexOf(fixture.after) > 1 && order[0] === fixture.g,
  );
  await undo();
  t.check(
    "one Undo removes the whole inserted section",
    await page.evaluate(() =>
      window.wp.data
        .select("core/block-editor")
        .getBlocks()
        .map((b) => b.clientId),
    ),
    [fixture.g, fixture.after],
  );
  // Save, parse again and verify the rendered phone value on the public page.
  await page.evaluate(() => window.wp.data.dispatch("core/editor").savePost());
  await page.waitForFunction(
    () => !window.wp.data.select("core/editor").isSavingPost(),
  );
  const stable = (await attrs("h")).necoId;
  const mobile = (await attrs("h")).necoSize.mobile.fontSize;
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  t.ok(
    "new handle attributes survive save/re-edit without validation errors",
    await page.evaluate(() =>
      window.wp.data
        .select("core/block-editor")
        .getClientIdsWithDescendants()
        .every(
          (id) =>
            window.wp.data.select("core/block-editor").getBlock(id).isValid,
        ),
    ),
  );
  const publicPage = await c.newPage();
  await publicPage.setViewportSize({ width: 390, height: 900 });
  await publicPage.goto(`${BASE}/?page_id=${id}`);
  t.check(
    "phone font size is rendered publicly",
    await publicPage
      .locator(`.neco-b-${stable}`)
      .evaluate((el) => getComputedStyle(el).fontSize),
    mobile,
  );

  t.check(
    "mobile font overrides a PC font preset",
    await publicPage
      .getByText("Preset font test", { exact: true })
      .evaluate((el) => getComputedStyle(el).fontSize),
    "20px",
  );
  await publicPage.setViewportSize({ width: 1280, height: 900 });
  t.ok(
    "PC font still resolves through its original preset",
    await publicPage
      .getByText("Preset font test", { exact: true })
      .evaluate((el) => {
        const probe = el.ownerDocument.createElement("span");
        probe.style.fontSize = "var(--wp--preset--font-size--xl)";
        el.ownerDocument.body.appendChild(probe);
        const expected = getComputedStyle(probe).fontSize;
        probe.remove();
        return getComputedStyle(el).fontSize === expected;
      }),
  );
  await publicPage.setViewportSize({ width: 390, height: 900 });
  t.check(
    "public image focal position matches the handle",
    await publicPage
      .locator(".wp-block-image img")
      .first()
      .evaluate((el) => getComputedStyle(el).objectPosition),
    "55% 51%",
  );
  t.check(
    "public image radius matches the handle",
    await publicPage
      .locator(".wp-block-image img")
      .first()
      .evaluate((el) => getComputedStyle(el).borderTopLeftRadius),
    "9px",
  );
  await page.evaluate(() => {
    const b = window.wp.blocks.createBlock;
    window.wp.data
      .dispatch("core/block-editor")
      .resetBlocks(
        Array.from({ length: 150 }, (_, i) =>
          b("core/paragraph", { content: "Large page " + i }),
        ),
      );
  });
  const largeFirst = page
    .frameLocator('iframe[name="editor-canvas"]')
    .locator('p[contenteditable="true"]')
    .first();
  await largeFirst.waitFor();
  await largeFirst.click();
  const started = Date.now();
  await largeFirst.pressSequentially(
    " S3 continuous typing checks 0123456789",
    { delay: 5 },
  );
  t.ok(
    "typing remains functional in a 150-block page",
    (await largeFirst.textContent()).includes(
      "S3 continuous typing checks 0123456789",
    ),
  );
  console.log(
    "S3: 150 blocks / sequential typing: " +
      (Date.now() - started) +
      " ms (includes 5 ms/key delay)",
  );
  t.check("no editor JavaScript exceptions", errors, []);
} catch (e) {
  t.done();
  if (page && process.env.NECO_AUDIT_ARTIFACTS)
    await page
      .screenshot({
        path: process.env.NECO_AUDIT_ARTIFACTS + "/s3-failure.png",
      })
      .catch(() => {});
  throw e;
} finally {
  await browser.close();
  if (id) wp("post", "delete", String(id), "--force");
}
t.done();
