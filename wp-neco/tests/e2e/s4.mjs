/** S4 acceptance: brand/parts, quick-fix selection, mode persistence and safe shortcuts. */
import { BASE, launch, runner } from "./lib.mjs";
import { adminCookies, openEditor, wp, wpEval, testImage } from "./wp.mjs";
const t = runner("WP-NECO S4 browser checks");
const browser = await launch();
let page, id, backup;
const image = testImage();
backup = wpEval(
  String.raw`$p=WPNeco\Plugin::instance();$c=new WPNeco\Modules\Studio\Changeset($p->registry(),$p->store());if($c->active())throw new RuntimeException('Existing draft; use a clean disposable site.');$s=WP_Theme_JSON_Resolver::get_user_data_from_wp_global_styles(wp_get_theme(),true);$u=get_users(['role'=>'administrator','number'=>1])[0]->ID;echo base64_encode(serialize(['style'=>$s['ID'],'content'=>get_post($s['ID'])->post_content,'site'=>get_option('neco_site',null),'logo'=>get_option('site_logo',null),'user'=>$u,'prefs'=>get_user_meta($u,'wp_persisted_preferences',true)]));$i=get_posts(['post_type'=>'attachment','name'=>'neco-e2e-image','numberposts'=>1,'fields'=>'ids']);update_option('site_logo',$i[0]);`,
);
try {
  const c = await browser.newContext({
    viewport: { width: 1600, height: 1100 },
  });
  c.setDefaultTimeout(15000);
  c.setDefaultNavigationTimeout(60000);
  await c.addCookies(adminCookies());
  await c.addInitScript(() => {
    localStorage.setItem("neco-design-bar", "on");
    localStorage.setItem("neco-dual-preview", "off");
  });
  page = await c.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = () =>
    page.evaluate(() => window.wp.apiFetch({ path: "/neco/v1/studio" }));
  const saved = () =>
    page.getByText("下書きに保存しました", { exact: true }).waitFor();
  await page.goto(`${BASE}/wp-admin/admin.php?page=neco-design-studio`);
  await page.locator(".neco-brand").waitFor();
  t.check("studio exposes all design studio fields (S4 + remaining items)", (await api()).fields.length, 95);
  t.check(
    "generated brand palette has no contrast warnings",
    await page.locator(".neco-brand .is-ng").count(),
    0,
  );
  await page
    .getByRole("button", { name: "ロゴから色を取る", exact: true })
    .click();
  await page
    .getByText("ロゴの色から配色を作りました。", { exact: true })
    .waitFor();
  t.ok(
    "logo sampling produces a valid main colour",
    /^#[a-f0-9]{6}$/i.test(
      await page.locator(".neco-brand__row code").textContent(),
    ),
  );
  await page
    .getByRole("button", { name: "この配色を使う", exact: true })
    .click();
  await saved();
  let data = await api();
  t.ok(
    "brand palette is saved as a draft of multiple tokens",
    Object.keys(data.draft.changes).filter((k) =>
      k.startsWith("studio.palette."),
    ).length >= 8,
  );
  const frame = page.frameLocator('iframe[title="サイトのプレビュー"]');
  await page.waitForFunction(
    () => document.querySelector("iframe")?.contentWindow?.necoStudioPreview,
  );
  const accent = data.draft.changes["studio.palette.accent-1"];
  await page.waitForFunction((value) => {
    const d = document.querySelector("iframe").contentDocument;
    return (
      d.defaultView
        .getComputedStyle(d.documentElement)
        .getPropertyValue("--wp--preset--color--accent-1")
        .trim() === value
    );
  }, accent);
  t.ok("brand palette reaches the live preview", true);
  await page.locator(".neco-brand__pair").last().click();
  await saved();
  data = await api();
  t.ok(
    "font pair saves installed font references",
    data.draft.changes["studio.type.bodyFont"]?.startsWith(
      "var:preset|font-family|",
    ) &&
      data.draft.changes["studio.type.headingFont"]?.startsWith(
        "var:preset|font-family|",
      ),
  );
  await page.getByRole("button", { name: "大胆", exact: true }).click();
  await saved();
  data = await api();
  t.ok(
    "heading scale updates H1 through H4 together",
    ["h1Size", "h2Size", "h3Size", "h4Size"].every(
      (k) => data.draft.changes["studio.type." + k],
    ),
  );
  await page
    .getByRole("slider", { name: "角の丸み（四角い ↔ 丸い）", exact: true })
    .focus();
  await page.keyboard.press("End");
  await saved();
  data = await api();
  t.check(
    "radius slider updates the three shared tokens",
    ["s", "m", "l"].map((k) => data.draft.changes["studio.shape.radius-" + k]),
    ["12px", "24px", "32px"],
  );
  const beforeFonts = [
    data.draft.changes["studio.type.bodyFont"],
    data.draft.changes["studio.type.headingFont"],
  ];
  await page
    .getByRole("button", { name: "配色だけ使う", exact: true })
    .last()
    .click();
  await saved();
  data = await api();
  t.check(
    "partial variation colour application preserves fonts",
    [
      data.draft.changes["studio.type.bodyFont"],
      data.draft.changes["studio.type.headingFont"],
    ],
    beforeFonts,
  );
  await page
    .locator(".neco-studio__sections")
    .getByRole("button", { name: /ボタンと部品/ })
    .click();
  const field = (k) => page.locator(`[data-field="${k}"]`);
  await field("studio.parts.headingStyle")
    .getByRole("combobox")
    .selectOption("bar");
  await field("studio.parts.quoteStyle")
    .getByRole("combobox")
    .selectOption("box");
  await field("studio.parts.tableStyle")
    .getByRole("combobox")
    .selectOption("stripe");
  await field("studio.parts.cardStyle")
    .getByRole("combobox")
    .selectOption("shadow");
  await field("studio.parts.imageRadius").getByRole("spinbutton").fill("16");
  await field("studio.parts.formRadius").getByRole("spinbutton").fill("8");
  await page.getByRole("button", { name: "線", exact: true }).click();
  await saved();
  data = await api();
  t.check(
    "outline button type saves a 2px border",
    data.draft.changes["studio.button.borderWidth"],
    "2px",
  );
  t.ok(
    "focus colour control is available",
    await field("studio.button.focusColor").isVisible(),
  );
  await field("studio.button.focusColor")
    .locator(".components-circular-option-picker__option")
    .first()
    .click();
  await field("studio.button.hoverText")
    .locator(".components-circular-option-picker__option")
    .first()
    .click();
  await page.getByRole("button", { name: "公開…", exact: true }).click();
  await page
    .getByRole("dialog", { name: "変更を公開", exact: true })
    .getByRole("button", { name: "今すぐ公開", exact: true })
    .click();
  await page
    .locator(".neco-studio__notice")
    .getByText("公開しました。", { exact: true })
    .waitFor();
  console.log("S4: brand and parts publication completed");
  id = wp(
    "post",
    "create",
    "--post_type=page",
    "--post_status=publish",
    "--post_title=S4 acceptance fixture",
    "--porcelain",
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  const fixture = await page.evaluate((url) => {
    const b = window.wp.blocks.createBlock;
    const h = b("core/heading", {
      content: "S4 title",
      style: { typography: { letterSpacing: "0.1em" } },
    });
    const p = b("core/paragraph", {
      content: "Original S4 text",
      fontSize: "m",
      style: {
        typography: { fontWeight: "500" },
        spacing: {
          padding: {
            top: "var:preset|spacing|m",
            bottom: "var:preset|spacing|m",
          },
        },
      },
    });
    const im = b("core/image", {
      url,
      alt: "S4 sample",
      sizeSlug: "large",
      linkDestination: "none",
    });
    const button = b("core/button", { text: "S4 link", url: "#example" });
    const buttons = b("core/buttons", {}, [button]);
    const quote = b("core/quote", {}, [
      b("core/paragraph", { content: "S4 quote" }),
    ]);
    const table = b("core/table", {
      body: [
        {
          cells: [
            { content: "S4 cell", tag: "td" },
            { content: "Other cell", tag: "td" },
          ],
        },
      ],
    });
    const card = b("neco/card", {}, [
      b("core/paragraph", { content: "S4 card" }),
    ]);
    const g = b("core/group", {}, [h, p, im, buttons, quote, table, card]);
    window.wp.data.dispatch("core/block-editor").insertBlocks([g]);
    window.wp.data.dispatch("core/block-editor").selectBlock(p.clientId);
    return { h: h.clientId, p: p.clientId };
  }, image);
  const bar = page.getByRole("toolbar", { name: "デザインバー（WP-NECO）" });
  await bar.waitFor();
  const attrs = () =>
    page.evaluate(
      (id) => window.wp.data.select("core/block-editor").getBlockAttributes(id),
      fixture.p,
    );
  await bar.getByRole("button", { name: "一言で直す", exact: true }).click();
  let pop = page.locator(".neco-bar-popover");
  let input = pop.getByRole("textbox", {
    name: "どう直したいですか？",
    exact: true,
  });
  const original = await attrs();
  await input.fill("もう少し大きく、余白を詰めて、ふわっと出して");
  await input.press("Enter");
  const preview = await attrs();
  t.ok("selected suggestions preview size, padding and motion", preview.fontSize !== original.fontSize && preview.style.spacing.padding.top !== original.style.spacing.padding.top && preview.necoFx?.anim[0]?.effect === "reveal.fade-up");
  await pop.getByRole("button", { name: "適用する", exact: true }).click();
  let a = await attrs();
  t.ok(
    "quick-fix applies native size, spacing and effect",
    a.fontSize !== original.fontSize &&
      a.style.spacing.padding.top !== original.style.spacing.padding.top &&
      a.necoFx.anim[0].effect === "reveal.fade-up",
  );
  await page.evaluate(() => window.wp.data.dispatch("core/editor").undo());
  t.check("one Undo restores the whole quick-fix", await attrs(), original);
  await page.evaluate(
    (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
    fixture.p,
  );
  if (!(await input.isVisible()))
    await bar.getByRole("button", { name: "一言で直す", exact: true }).click();
  await input.fill("内側の余白を詰めて、太くして");
  await input.press("Enter");
  await pop.getByRole("checkbox", { name: /余白|パディング/ }).uncheck();
  await pop.getByRole("button", { name: "適用する", exact: true }).click();
  a = await attrs();
  t.check(
    "unselected spacing change is excluded",
    a.style.spacing.padding,
    original.style.spacing.padding,
  );
  t.check("selected weight is applied", a.style.typography.fontWeight, "700");
  await page.evaluate(() => window.wp.data.dispatch("core/editor").undo());
  await page.evaluate(
    (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
    fixture.p,
  );
  if (!(await input.isVisible()))
    await bar.getByRole("button", { name: "一言で直す", exact: true }).click();
  await input.fill("ふわっと出して、ふわふわさせて");
  await input.press("Enter");
  await pop.getByRole("checkbox").first().uncheck();
  await pop.getByRole("button", { name: "適用する", exact: true }).click();
  const chosenFx = (await attrs()).necoFx;
  t.check(
    "unchecked reveal is excluded from a selected loop",
    [chosenFx.v, ...chosenFx.anim.map((item) => item.effect)],
    [1, "loop.float"],
  );
  await page.evaluate(() => window.wp.data.dispatch("core/editor").undo());
  await page.evaluate(
    (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
    fixture.p,
  );
  if (!(await input.isVisible()))
    await bar.getByRole("button", { name: "一言で直す", exact: true }).click();
  await input.fill("猫のようなデザイン");
  await input.press("Enter");
  await pop
    .getByRole("button", { name: "AI アシストに相談する", exact: true })
    .click();
  await page.getByRole("textbox", { name: "質問", exact: true }).waitFor();
  t.check(
    "unknown phrase fills the Assist question",
    await page.getByRole("textbox", { name: "質問", exact: true }).inputValue(),
    "猫のようなデザイン",
  );
  t.ok("unknown phrase is passed intact to Assist", true);
  await page.keyboard.press("Escape");
  const command = async (name) =>
    page.evaluate((name) => {
      const c = window.wp.data
        .select("core/commands")
        .getCommands()
        .find((c) => c.name === name);
      if (!c) throw new Error("Missing command " + name);
      c.callback({ close: () => {} });
    }, name);
  await command("neco/cmd-mode");
  await page.waitForFunction(() =>
    document.body.classList.contains("neco-ui-easy"),
  );
  t.check(
    "easy mode limits advanced typography",
    await page.evaluate(() =>
      window.wp.hooks.applyFilters(
        "blockEditor.useSetting.before",
        true,
        "typography.letterSpacing",
      ),
    ),
    false,
  );
  t.ok(
    "easy mode retains paragraph values",
    JSON.stringify(await attrs()) === JSON.stringify(original),
  );
  await bar.getByRole("button", { name: "動き", exact: true }).click();
  await pop.locator(".neco-gallery").waitFor();
  t.check(
    "easy motion gallery keeps four categories",
    await pop.getByRole("tab").count(),
    4,
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.wp.data.dispatch("core/editor").savePost());
  await page.waitForFunction(
    () => !window.wp.data.select("core/editor").isSavingPost(),
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  await page.waitForFunction(() =>
    document.body.classList.contains("neco-ui-easy"),
  );
  t.ok("UI mode persists after reloading", true);
  t.ok(
    "S4 fixture saves and reopens without block validation errors",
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
  await command("neco/cmd-mode");
  await page.waitForFunction(
    () => !document.body.classList.contains("neco-ui-easy"),
  );
  t.check(
    "detail mode restores advanced typography setting",
    await page.evaluate(() =>
      window.wp.hooks.applyFilters(
        "blockEditor.useSetting.before",
        true,
        "typography.letterSpacing",
      ),
    ),
    true,
  );
  // Keyboard events from editable fields must be ignored.
  const pId = await page.evaluate(() =>
    window.wp.data
      .select("core/block-editor")
      .getClientIdsWithDescendants()
      .find(
        (id) =>
          window.wp.data.select("core/block-editor").getBlockName(id) ===
          "core/paragraph",
      ),
  );
  await page.evaluate(
    (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
    pId,
  );
  await bar.waitFor();
  await bar.getByRole("button", { name: "一言で直す", exact: true }).click();
  input = pop.getByRole("textbox", {
    name: "どう直したいですか？",
    exact: true,
  });
  await input.fill("入力を続けます");
  await input.press("Alt+Shift+w");
  t.check(
    "typing in an input does not switch devices",
    await page.evaluate(() =>
      window.wp.data.select("neco/editing-context").getDevice(),
    ),
    "base",
  );
  await page.keyboard.press("Escape");
  await bar.getByRole("button", { name: "PC", exact: true }).focus();
  await page.keyboard.press("Alt+Shift+w");
  t.check(
    "device shortcut works outside inputs",
    await page.evaluate(() =>
      window.wp.data.select("neco/editing-context").getDevice(),
    ),
    "mobile",
  );
  await page.keyboard.press("Alt+Shift+w");
  const editorCanvas = page.frameLocator('iframe[name="editor-canvas"]');
  const paragraph = editorCanvas.locator(`#block-${pId}`);
  await paragraph.click();
  await paragraph.press("Alt+Shift+w");
  t.check(
    "typing in RichText does not switch devices",
    await page.evaluate(() =>
      window.wp.data.select("neco/editing-context").getDevice(),
    ),
    "base",
  );
  const partsInEditor = await editorCanvas
    .locator(".wp-block-heading")
    .first()
    .evaluate((el) => ({
      border: getComputedStyle(el).borderLeftWidth,
      image: getComputedStyle(
        el.ownerDocument.querySelector(".wp-block-image img"),
      ).borderTopLeftRadius,
    }));
  t.check("parts styles reach the editor canvas", partsInEditor, {
    border: "5px",
    image: "16px",
  });
  const publicPage = await c.newPage();
  await publicPage.goto(`${BASE}/?page_id=${id}`);
  t.check(
    "published parts match the editor",
    await publicPage
      .locator(".wp-block-heading")
      .first()
      .evaluate((el) => ({
        border: getComputedStyle(el).borderLeftWidth,
        image: getComputedStyle(
          el.ownerDocument.querySelector(".wp-block-image img"),
        ).borderTopLeftRadius,
      })),
    partsInEditor,
  );
  const parts = (el) => {
    const d = el.ownerDocument,
      style = (s) => getComputedStyle(d.querySelector(s));
    return {
      quote: style(".wp-block-quote").backgroundColor,
      table: style(".wp-block-table tbody tr").backgroundColor,
      card: style(".wp-block-neco-card").boxShadow,
    };
  };
  const editorParts = await editorCanvas
    .locator(".wp-block-quote")
    .evaluate(parts);
  t.ok(
    "quote and table use the chosen background and card gets a shadow",
    editorParts.quote !== "rgba(0, 0, 0, 0)" &&
      editorParts.table !== "rgba(0, 0, 0, 0)" &&
      editorParts.card !== "none",
  );
  t.check(
    "quote, table and card match between canvas and public page",
    await publicPage.locator(".wp-block-quote").evaluate(parts),
    editorParts,
  );
  const button = publicPage.locator(".wp-block-button__link").first();
  const base = await button.evaluate((el) => {
    const probe = el.ownerDocument.createElement("span");
    probe.style.color = "var(--wp--preset--color--base)";
    el.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  await button.focus();
  t.check(
    "published keyboard focus colour matches the chosen token",
    await button.evaluate((el) => getComputedStyle(el).outlineColor),
    base,
  );
  await button.hover();
  await publicPage.waitForFunction(
    (color) =>
      getComputedStyle(document.querySelector(".wp-block-button__link"))
        .color === color,
    base,
  );
  t.check(
    "published hover text matches the chosen token",
    await button.evaluate((el) => getComputedStyle(el).color),
    base,
  );
  await page.evaluate(() => window.wp.data.dispatch("core/commands").open());
  const palette = page.locator(".commands-command-menu");
  await palette.getByRole("combobox").fill("WP-NECO：スマホ");
  await palette
    .getByRole("option", {
      name: /WP-NECO：スマホの編集に切り替え/,
    })
    .click();
  t.check(
    "command palette selects the phone editing target",
    await page.evaluate(() =>
      window.wp.data.select("neco/editing-context").getDevice(),
    ),
    "mobile",
  );
  const effectLabel = await page.evaluate(
    () =>
      window.necoMotion.effects.find((item) => item.id === "reveal.fade-up")
        .label,
  );
  await page.evaluate(() => window.wp.data.dispatch("core/commands").open());
  await palette.getByRole("combobox").fill(effectLabel);
  await palette
    .getByRole("option", { name: /効果を付ける：/ })
    .first()
    .waitFor();
  t.ok("editable blocks offer effect commands", true);
  await page.keyboard.press("Escape");
  await page.evaluate(
    (id) =>
      window.wp.data
        .dispatch("core/block-editor")
        .setBlockEditingMode(id, "contentOnly"),
    pId,
  );
  await page.evaluate(() => window.wp.data.dispatch("core/commands").open());
  await palette.getByRole("combobox").fill(effectLabel);
  await page.waitForTimeout(800);
  t.check(
    "content-only blocks cannot receive effect commands",
    await palette.getByRole("option", { name: /効果を付ける：/ }).count(),
    0,
  );
  await page.keyboard.press("Escape");
  await page.evaluate(
    (id) =>
      window.wp.data.dispatch("core/block-editor").unsetBlockEditingMode(id),
    pId,
  );
  // The saved setting controls registration on the next editor load.
  await page.goto(`${BASE}/wp-admin/admin.php?page=wp-neco-editing`);
  await page.locator('select[name="shortcuts"]').selectOption("off");
  await Promise.all([
    page.waitForURL(/neco_saved=1/),
    page.getByRole("button", { name: "変更を保存", exact: true }).click(),
  ]);
  t.check(
    "shortcut setting is saved through the administration form",
    await page.locator('select[name="shortcuts"]').inputValue(),
    "off",
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  t.check(
    "shortcut off removes all five bindings",
    await page.evaluate(() =>
      [
        "neco/open-motion",
        "neco/open-presets",
        "neco/quick-fix",
        "neco/toggle-device",
        "neco/toggle-hover",
      ].every(
        (k) =>
          !window.wp.data
            .select("core/keyboard-shortcuts")
            .getShortcutKeyCombination(k),
      ),
    ),
    true,
  );
  t.check("no S4 JavaScript exceptions", errors, []);
} catch (e) {
  t.done();
  if (page && process.env.NECO_AUDIT_ARTIFACTS)
    await page
      .screenshot({
        path: process.env.NECO_AUDIT_ARTIFACTS + "/s4-failure.png",
      })
      .catch(() => {});
  throw e;
} finally {
  await browser.close();
  if (id) wp("post", "delete", String(id), "--force");
  if (backup)
    wpEval(
      String.raw`$b=unserialize(base64_decode('${backup}'));$p=WPNeco\Plugin::instance();$c=new WPNeco\Modules\Studio\Changeset($p->registry(),$p->store());if($d=$c->active())wp_delete_post($d->ID,true);wp_update_post(['ID'=>$b['style'],'post_content'=>$b['content']]);foreach(['site'=>'neco_site','logo'=>'site_logo'] as $key=>$name){if(null===$b[$key])delete_option($name);else update_option($name,$b[$key]);}if($b['prefs'])update_user_meta($b['user'],'wp_persisted_preferences',$b['prefs']);else delete_user_meta($b['user'],'wp_persisted_preferences');WP_Theme_JSON_Resolver::clean_cached_data();`,
    );
}
t.done();
