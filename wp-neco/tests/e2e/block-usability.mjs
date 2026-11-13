/** User-reported block behaviour: insertion, geometry, media, motion and saved markup. */
import { BASE, launch, runner } from "./lib.mjs";
import { adminCookies, openEditor, wp, wpEval } from "./wp.mjs";
const t = runner("WP-NECO block usability");
const browser = await launch();
let page, id;
const media = [];
try {
  const stamp = Date.now();
  media.push(
    ...JSON.parse(
      wpEval(String.raw`
 require_once ABSPATH.'wp-admin/includes/image.php';$out=[];
 foreach([[800,400,220,30,40],[400,600,20,60,220],[600,600,30,180,60]] as $n=>$v){
 [$w,$h,$r,$g,$b]=$v;$im=imagecreatetruecolor($w,$h);imagefill($im,0,0,imagecolorallocate($im,$r,$g,$b));ob_start();imagepng($im);$data=ob_get_clean();imagedestroy($im);
 $u=wp_upload_bits('neco-usability-${stamp}-'.$n.'.png',null,$data);if($u['error'])throw new RuntimeException($u['error']);
 $a=wp_insert_attachment(['post_title'=>'Usability ${stamp} '.$n,'post_mime_type'=>'image/png'],$u['file']);wp_update_attachment_metadata($a,wp_generate_attachment_metadata($a,$u['file']));
 $out[]=['id'=>$a,'url'=>wp_get_attachment_url($a),'alt'=>'Image '.$n,'width'=>$w,'height'=>$h];}echo wp_json_encode($out);`),
    ),
  );
  const c = await browser.newContext({
    viewport: { width: 1560, height: 1050 },
    reducedMotion: "no-preference",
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
    "--post_title=Block usability acceptance",
    "--porcelain",
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  const canvas = page.frameLocator('iframe[name="editor-canvas"]');
  const select = async (clientId) => {
    await page.keyboard.press("Escape");
    await page.evaluate(
      (id) => window.wp.data.dispatch("core/block-editor").selectBlock(id),
      clientId,
    );
  };
  const attrs = (id) =>
    page.evaluate(
      (id) => window.wp.data.select("core/block-editor").getBlockAttributes(id),
      id,
    );
  const reset = async (name, attributes = {}, inner = []) =>
    page.evaluate(
      ({ name, attributes, inner }) => {
        const b = window.wp.blocks.createBlock;
        const children = inner.map((item) => b(...item));
        const block = b(name, attributes, children);
        window.wp.data.dispatch("core/block-editor").resetBlocks([block]);
        window.wp.data
          .dispatch("core/block-editor")
          .selectBlock(block.clientId);
        return block.clientId;
      },
      { name, attributes, inner },
    );
  // The ordinary empty paragraph must remain an unobstructed insertion point.
  const empty = await reset("core/paragraph");
  await canvas.locator(`#block-${empty}`).waitFor();
  await page.waitForTimeout(100);
  t.check(
    "empty text line has no overlaid size or corner handles",
    await page.locator(".neco-drag__handle").count(),
    0,
  );
  await page
    .locator('.block-editor-inserter__toggle[aria-label="ブロックを追加"]')
    .first()
    .click();
  t.ok(
    "empty-line + opens the inserter",
    await page.locator(".neco-qi").isVisible(),
  );
  await page.keyboard.press("Escape");
  // Normal creation, then typing inside the actual cell; no recursive Group picker.
  const container = await reset("neco/container");
  await page.waitForFunction(
    (id) =>
      window.wp.data.select("core/block-editor").getBlock(id).innerBlocks
        .length === 2,
    container,
  );
  let cells = await page.evaluate(
    (id) =>
      window.wp.data
        .select("core/block-editor")
        .getBlock(id)
        .innerBlocks.map((b) => ({
          id: b.clientId,
          layout: b.attributes.layout,
          count: b.innerBlocks.length,
        })),
    container,
  );
  t.ok(
    "container starts with two ready-to-type cells",
    cells.length === 2 &&
      cells.every((b) => b.layout?.type === "constrained" && b.count === 1),
  );
  const parentAppender = canvas
    .locator(`#block-${container} > .block-list-appender button`)
    .first();
  await parentAppender.click();
  t.check(
    "container appender stays clickable beside size handles",
    await parentAppender.getAttribute("aria-expanded"),
    "true",
  );
  await page.keyboard.press("Escape");
  await canvas
    .locator(`#block-${cells[0].id} p[contenteditable="true"]`)
    .fill("Upper cell");
  await select(container);
  await page
    .getByRole("combobox", { name: "分割の向き", exact: true })
    .selectOption("column");
  await page
    .getByRole("textbox", { name: "上下分割の最小の高さ", exact: true })
    .fill("320px");
  const boxes = await canvas
    .locator(`#block-${container} > .wp-block-group`)
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      }),
    );
  t.ok(
    "vertical split lays out cells above and below",
    boxes.length === 2 &&
      Math.abs(boxes[0].x - boxes[1].x) < 2 &&
      boxes[1].y > boxes[0].y + boxes[0].h,
  );
  const rowHandle = canvas.locator(
    `#block-${container} > .neco-container__handle`,
  );
  await rowHandle.focus();
  await page.keyboard.press("ArrowDown");
  t.check(
    "row separator keyboard adjusts upper/lower ratio",
    (await attrs(container)).ratios.base,
    [1.1, 0.9],
  );
  await page.evaluate(() => window.wp.data.dispatch("core/editor").undo());
  t.check(
    "one Undo restores the vertical ratio",
    (await attrs(container)).ratios.base,
    [1, 1],
  );
  await select(container);
  const handleBox = await rowHandle.boundingBox();
  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    handleBox.x + handleBox.width / 2,
    handleBox.y + handleBox.height / 2 + 30,
    { steps: 5 },
  );
  await page.mouse.up();
  t.ok(
    "row separator pointer drag adjusts upper/lower ratio",
    (await attrs(container)).ratios.base[0] > 1,
  );
  t.check(
    "editing cells never adds unwanted nested layout blocks",
    await page.evaluate(
      (id) =>
        window.wp.data.select("core/block-editor").getBlock(id).innerBlocks
          .length,
      container,
    ),
    2,
  );
  // Old empty Groups are repaired, with existing text left intact.
  const legacy = await page.evaluate(() => {
    const b = window.wp.blocks.createBlock;
    const x = b("neco/container", {}, [
      b("core/group"),
      b("core/group", {}, [b("core/paragraph", { content: "Existing cell" })]),
    ]);
    window.wp.data.dispatch("core/block-editor").resetBlocks([x]);
    return x.clientId;
  });
  await page.waitForFunction(
    (id) =>
      window.wp.data.select("core/block-editor").getBlock(id).innerBlocks[0]
        .innerBlocks.length === 1,
    legacy,
  );
  t.check(
    "old empty cells gain a text entry without changing existing content",
    await page.evaluate(
      (id) =>
        window.wp.data.select("core/block-editor").getBlock(id).innerBlocks[1]
          .innerBlocks[0].attributes.content,
      legacy,
    ),
    "Existing cell",
  );
  const bento = await page.evaluate(() => {
    const v = window.wp.blocks
      .getBlockVariations("neco/container")
      .find((v) => v.name === "bento");
    const b = window.wp.blocks.createBlock(
      "neco/container",
      v.attributes,
      window.wp.blocks.createBlocksFromInnerBlocksTemplate(v.innerBlocks),
    );
    window.wp.data.dispatch("core/block-editor").resetBlocks([b]);
    window.wp.data.dispatch("core/block-editor").selectBlock(b.clientId);
    return b.clientId;
  });
  await canvas.locator(`#block-${bento} > .wp-block-group`).first().waitFor();
  t.check(
    "bento creates five editable cells",
    await page.evaluate(
      (id) =>
        window.wp.data
          .select("core/block-editor")
          .getBlock(id)
          .innerBlocks.map((b) => b.innerBlocks.length),
      bento,
    ),
    [1, 1, 1, 1, 1],
  );
  await canvas
    .locator(`#block-${bento} > .wp-block-group`)
    .nth(1)
    .locator('p[contenteditable="true"]')
    .fill("Bento content");
  t.check(
    "typing in bento does not split a cell",
    await page.evaluate(
      (id) =>
        window.wp.data.select("core/block-editor").getBlock(id).innerBlocks
          .length,
      bento,
    ),
    5,
  );
  console.log("Block usability: empty-line and container checks completed");
  // Representative content for every remaining reported issue, persisted once.
  const f = await page.evaluate((media) => {
    const b = window.wp.blocks.createBlock;
    const p = (text) => b("core/paragraph", { content: text });
    const galleries = ["masonry", "grid", "slider"].map((layout) =>
      b("neco/gallery", {
        layout,
        images: [...media, ...media],
        lightbox: false,
      }),
    );
    const shape = b("neco/shape");
    const marquee = b("neco/marquee", {}, [
      p("Flowing text one"),
      p("Flowing text two"),
    ]);
    const scene = b(
      "neco/scroll-scene",
      {
        stageHeight: "360px",
        backgrounds: [{ kind: "image", url: media[0].url, start: 0 }],
      },
      [b("core/heading", { content: "Background scene" })],
    );
    const slide = b("neco/hero-slide", { mediaType: "video", mediaUrl: "" }, [
      b("core/heading", { content: "Hero text stays" }),
    ]);
    const hero = b("neco/hero", { minHeight: "350px" }, [slide]);
    const steps = b(
      "neco/steps",
      {},
      [1, 2, 3].map((i) =>
        b("neco/step", { title: "Step heading " + i }, [
          p("Step content " + i),
        ]),
      ),
    );
    const coverNames = ["shaped-cover", "split-cover", "image-text-box"];
    const covers = coverNames.map((name, i) =>
      b("neco/" + name, {
        image: media[i],
        backgroundType: "image",
        background: media[i],
        heading: "Cover " + i,
        necoFx: {
          v: 1,
          anim: [
            {
              id: "bg",
              effect: "scroll.bg-parallax",
              params: { strength: 100 },
            },
          ],
        },
      }),
    );
    const vertical = b(
      "neco/container",
      { gridDirection: "column", rowMin: "320px" },
      [
        b("core/group", { layout: { type: "constrained" } }, [p("Top")]),
        b("core/group", { layout: { type: "constrained" } }, [p("Bottom")]),
      ],
    );
    const v = window.wp.blocks
      .getBlockVariations("neco/container")
      .find((item) => item.name === "bento");
    const bento = b(
      "neco/container",
      v.attributes,
      window.wp.blocks.createBlocksFromInnerBlocksTemplate(v.innerBlocks),
    );
    window.wp.data
      .dispatch("core/block-editor")
      .resetBlocks([
        ...galleries,
        shape,
        marquee,
        scene,
        hero,
        steps,
        ...covers,
        vertical,
        bento,
      ]);
    window.wp.data
      .dispatch("core/block-editor")
      .selectBlock(galleries[0].clientId);
    return {
      gallery: galleries.map((b) => b.clientId),
      shape: shape.clientId,
      marquee: marquee.clientId,
      scene: scene.clientId,
      slide: slide.clientId,
      hero: hero.clientId,
      covers: covers.map((b) => b.clientId),
    };
  }, media);
  const list = () =>
    canvas.locator(`#block-${f.gallery[0]} .neco-gallery__list`);
  for (const layout of ["grid", "slider", "masonry"]) {
    await select(f.gallery[0]);
    await page
      .getByRole("combobox", { name: "レイアウト", exact: true })
      .selectOption(layout);
    const result = await list().evaluate((el) => ({
      display: getComputedStyle(el).display,
      column: getComputedStyle(el).columnCount,
      flow: getComputedStyle(el).gridAutoFlow,
    }));
    t.ok(
      "editor gallery really changes to " + layout,
      layout === "masonry"
        ? result.display === "block" && result.column === "3"
        : result.display === "grid" &&
            result.flow === (layout === "slider" ? "column" : "row"),
    );
  }
  await canvas.locator(`#block-${f.gallery[1]}`).scrollIntoViewIfNeeded();
  await page.waitForFunction((id) => {
    const d = document.querySelector(
      'iframe[name="editor-canvas"]',
    ).contentDocument;
    const e = d.getElementById("block-" + id);
    return e.querySelector("img")?.naturalWidth > 0;
  }, f.gallery[1]);
  const gridPositions = await canvas
    .locator(`#block-${f.gallery[1]} .neco-gallery__item`)
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y));
  console.log("Gallery row positions", gridPositions);
  t.ok(
    "grid wraps the fourth image to the next row",
    Math.abs(gridPositions[0] - gridPositions[2]) < 2 &&
      gridPositions[3] > gridPositions[0],
  );
  t.ok(
    "horizontal gallery overflows instead of wrapping",
    await canvas
      .locator(`#block-${f.gallery[2]} .neco-gallery__list`)
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  );
  await canvas.locator("body").evaluate((el) => {
    const s = el.ownerDocument.createElement("style");
    s.id = "gallery-theme-test";
    s.textContent = "ul { display: flex; }";
    el.ownerDocument.head.appendChild(s);
  });
  t.check(
    "masonry resists generic theme list flex rules",
    await list().evaluate((el) => getComputedStyle(el).display),
    "block",
  );
  await canvas.locator("#gallery-theme-test").evaluate((el) => el.remove());
  await select(f.shape);
  await page
    .getByRole("checkbox", {
      name: "前のブロックとの間隔を手動で決める",
      exact: true,
    })
    .check();
  await page
    .getByRole("spinbutton", { name: "PC（px）", exact: true })
    .fill("32");
  await page
    .getByRole("spinbutton", { name: "スマホ（px）", exact: true })
    .fill("-16");
  t.check(
    "shape stores separate PC and phone spacing",
    (await attrs(f.shape)).spacing,
    { desktop: 32, mobile: -16 },
  );
  await select(f.marquee);
  await canvas.locator(`#block-${f.marquee}`).scrollIntoViewIfNeeded();
  await page
    .getByRole("button", { name: "流れる速度を調整", exact: true })
    .click();
  await page
    .locator(".components-popover")
    .getByRole("spinbutton", { name: "流れる速度（1周の秒数）", exact: true })
    .fill("8");
  t.check(
    "marquee toolbar changes its real speed",
    (await attrs(f.marquee)).speed,
    8,
  );
  await page.keyboard.press("Escape");
  await select(f.scene);
  await canvas.locator(`#block-${f.scene}`).scrollIntoViewIfNeeded();
  const sceneGeometry = await canvas
    .locator(`#block-${f.scene} .neco-scene__frame`)
    .evaluate((el) => ({
      height: el.getBoundingClientRect().height,
      image: el.querySelector("img").getBoundingClientRect().height,
      loaded: el.querySelector("img").naturalWidth > 0,
    }));
  t.ok(
    "scene background fills its full editor stage",
    sceneGeometry.height >= 359 &&
      sceneGeometry.image >= 359 &&
      sceneGeometry.loaded,
  );
  // Use the real media-library chooser. Choosing images must also leave video mode.
  await select(f.slide);
  await canvas.locator(`#block-${f.slide}`).scrollIntoViewIfNeeded();
  await page
    .getByRole("button", {
      name: "複数の画像で背景をスライドショーにする",
      exact: true,
    })
    .click();
  const modal = page.locator(".media-modal");
  await modal.waitFor();
  const library = modal.getByRole("tab", {
    name: "メディアライブラリ",
    exact: true,
  });
  if (await library.count()) await library.click();
  await modal.locator(`.attachment[data-id="${media[0].id}"]`).click();
  await modal
    .locator(`.attachment[data-id="${media[1].id}"]`)
    .click({ modifiers: ["Control"] });
  await modal.locator(".media-toolbar-primary .button-primary").last().click();
  if (await modal.isVisible())
    await modal
      .locator(".media-toolbar-primary .button-primary")
      .last()
      .click();
  await modal.waitFor({ state: "hidden" });
  const selected = await attrs(f.slide);
  t.ok(
    "choosing background images switches the slide out of video mode",
    selected.mediaType === "image" &&
      selected.backgrounds.length === 2 &&
      selected.mediaUrl === selected.backgrounds[0].url,
  );
  await page
    .getByRole("spinbutton", {
      name: "画像を切り替える間隔（秒）",
      exact: true,
    })
    .fill("2");
  await page
    .getByRole("checkbox", {
      name: "編集画面でスライドショーをプレビュー",
      exact: true,
    })
    .check();
  await page.waitForFunction((id) => {
    const d = document.querySelector(
      'iframe[name="editor-canvas"]',
    ).contentDocument;
    const el = d.getElementById("block-" + id);
    return (
      [...el.querySelectorAll(".neco-hero-slide__editor-bg")].findIndex((el) =>
        el.classList.contains("is-active"),
      ) === 1
    );
  }, f.slide);
  t.ok("hero editor preview advances to the second selected image", true);
  await page
    .getByRole("checkbox", {
      name: "編集画面でスライドショーをプレビュー",
      exact: true,
    })
    .uncheck();
  await select(f.covers[1]);
  await canvas.locator(`#block-${f.covers[1]}`).scrollIntoViewIfNeeded();
  const motionPanel = page
    .locator(".block-editor-block-inspector")
    .getByRole("button", { name: "動き", exact: true });
  if ((await motionPanel.getAttribute("aria-expanded")) !== "true")
    await motionPanel.click();
  await page
    .getByRole("button", { name: "背景パララックスを再生", exact: true })
    .click();
  await page.waitForFunction((id) => {
    const el = document
      .querySelector('iframe[name="editor-canvas"]')
      .contentDocument.getElementById("block-" + id);
    return Math.abs(parseFloat(el.style.getPropertyValue("--neco-bgpx-y"))) > 2;
  }, f.covers[1]);
  t.ok("cover parallax can be checked in the editor", true);
  await page.waitForFunction(
    (id) =>
      !document
        .querySelector('iframe[name="editor-canvas"]')
        .contentDocument.getElementById("block-" + id)
        .style.getPropertyValue("--neco-bgpx-y"),
    f.covers[1],
  );
  t.ok("editor parallax preview restores the still editing state", true);
  const strength = motionPanel
    .locator('xpath=ancestor::div[contains(@class,"components-panel__body")]')
    .getByRole("spinbutton", { name: "動きの強さ", exact: true });
  await strength.fill("0");
  await page
    .getByRole("button", { name: "背景パララックスを再生", exact: true })
    .click();
  await page.waitForTimeout(450);
  t.check(
    "zero-strength parallax preview remains still",
    await canvas
      .locator(`#block-${f.covers[1]}`)
      .evaluate((el) => parseFloat(el.style.getPropertyValue("--neco-bgpx-y"))),
    0,
  );
  await page.waitForFunction(
    (id) =>
      !document
        .querySelector('iframe[name="editor-canvas"]')
        .contentDocument.getElementById("block-" + id)
        .style.getPropertyValue("--neco-bgpx-y"),
    f.covers[1],
  );
  await strength.fill("100");
  await page.evaluate(() => window.wp.data.dispatch("core/editor").savePost());
  await page.waitForFunction(
    () => !window.wp.data.select("core/editor").isSavingPost(),
  );
  await openEditor(page, `${BASE}/wp-admin/post.php?post=${id}&action=edit`);
  t.ok(
    "all reported block types save and reopen without validation errors",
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
  console.log(
    "Block usability: editor media and save/re-edit checks completed",
  );
  const pub = await c.newPage();
  pub.on("pageerror", (e) => errors.push(e.message));
  await pub.goto(`${BASE}/?page_id=${id}`);
  const publicGalleries = pub.locator(".wp-block-neco-gallery");
  const verticalPositions = await pub
    .locator(".wp-block-neco-container.is-grid-rows > .wp-block-group")
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, h: r.height };
      }),
    );
  t.ok(
    "vertical split persists as two public rows",
    verticalPositions.length === 2 &&
      Math.abs(verticalPositions[0].x - verticalPositions[1].x) < 2 &&
      verticalPositions[1].y >= verticalPositions[0].y + verticalPositions[0].h,
  );
  const bentoPositions = await pub
    .locator(".wp-block-neco-container.is-bento-a > .wp-block-group")
    .evaluateAll((els) =>
      els.map((el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height };
      }),
    );
  t.ok(
    "bento persists as one large cell and four smaller cells",
    bentoPositions.length === 5 &&
      bentoPositions[0].w > bentoPositions[1].w &&
      bentoPositions[0].h > bentoPositions[1].h,
  );

  t.check(
    "public masonry has three columns",
    await publicGalleries
      .nth(0)
      .locator(".neco-gallery__list")
      .evaluate((el) => getComputedStyle(el).columnCount),
    "3",
  );
  t.check(
    "public grid lays out three columns",
    await publicGalleries
      .nth(1)
      .locator(".neco-gallery__list")
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      ),
    3,
  );
  t.ok(
    "public slider can scroll horizontally",
    await publicGalleries
      .nth(2)
      .locator(".neco-gallery__list")
      .evaluate((el) => el.scrollWidth > el.clientWidth),
  );
  t.check(
    "public shape uses PC spacing",
    await pub
      .locator(".wp-block-neco-shape")
      .evaluate((el) => getComputedStyle(el).marginTop),
    "32px",
  );
  t.check(
    "marquee uses the selected animation duration",
    await pub
      .locator(".neco-marquee__track")
      .first()
      .evaluate((el) => getComputedStyle(el).animationDuration),
    "8s",
  );
  t.ok(
    "scene background is visible on the public page",
    await pub
      .locator(".neco-scene__bg-media")
      .evaluate(
        (el) => el.naturalWidth > 0 && el.getBoundingClientRect().height >= 359,
      ),
  );
  const show = pub.locator(".neco-hero-slide__bgshow");
  await pub.locator(".neco-hero").scrollIntoViewIfNeeded();
  const first = await show.locator(".is-active").getAttribute("src");
  await pub.waitForFunction(
    (src) =>
      document
        .querySelector(".neco-hero-slide__bgshow .is-active")
        ?.getAttribute("src") !== src,
    first,
  );
  t.ok("public slideshow advances between the chosen images", true);
  await pub
    .getByRole("button", { name: "背景の切り替えを一時停止", exact: true })
    .click();
  const paused = await show.locator(".is-active").getAttribute("src");
  await pub.waitForTimeout(2200);
  t.check(
    "background slideshow can be paused",
    await show.locator(".is-active").getAttribute("src"),
    paused,
  );
  await pub
    .getByRole("button", { name: "背景の切り替えを再開", exact: true })
    .click();
  await pub.waitForFunction(
    (src) =>
      document
        .querySelector(".neco-hero-slide__bgshow .is-active")
        ?.getAttribute("src") !== src,
    paused,
  );
  t.ok("background slideshow resumes", true);
  const steps = pub.locator(".wp-block-neco-steps");
  await steps.locator(".neco-steps__progress button").nth(2).click();
  t.check(
    "third step keeps the number 3",
    await steps
      .locator(".wp-block-neco-step:not([hidden]) .neco-step__title")
      .evaluate((el) => getComputedStyle(el, "::before").content),
    '"3"',
  );
  await steps.locator(".neco-steps__progress button").nth(1).click();
  t.check(
    "second step keeps the number 2",
    await steps
      .locator(".wp-block-neco-step:not([hidden]) .neco-step__title")
      .evaluate((el) => getComputedStyle(el, "::before").content),
    '"2"',
  );
  for (const name of ["shaped-cover", "split-cover", "image-text-box"]) {
    const root = pub.locator(".wp-block-neco-" + name);
    await root.scrollIntoViewIfNeeded();
    await pub.waitForTimeout(100);
    const target = root.locator(
      name === "shaped-cover"
        ? ":scope > .neco-cover__bg"
        : ":scope > .neco-cover__media > img",
    );
    const before = await target.evaluate(
      (el) => getComputedStyle(el).translate,
    );
    await pub.evaluate(() => window.scrollBy(0, 120));
    await pub.waitForTimeout(100);
    t.ok(
      name + " background visibly moves during scrolling",
      (await target.evaluate((el) => getComputedStyle(el).translate)) !==
        before,
    );
  }
  await pub.setViewportSize({ width: 390, height: 850 });
  t.check(
    "phone grid uses its two-column setting",
    await publicGalleries
      .nth(1)
      .locator(".neco-gallery__list")
      .evaluate(
        (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
      ),
    2,
  );
  t.check(
    "shape uses its separate phone spacing",
    await pub
      .locator(".wp-block-neco-shape")
      .evaluate((el) => getComputedStyle(el).marginTop),
    "-16px",
  );
  await steps.locator(".neco-steps__progress button").nth(2).click();
  t.check(
    "phone step number also matches the selected step",
    await steps
      .locator(".wp-block-neco-step:not([hidden]) .neco-step__title")
      .evaluate((el) => getComputedStyle(el, "::before").content),
    '"3"',
  );
  const reduced = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const reducedPage = await reduced.newPage();
  await reducedPage.goto(`${BASE}/?page_id=${id}`);
  t.check(
    "reduced motion stops the background slideshow",
    await reducedPage.locator(".neco-hero__bg-pause").count(),
    0,
  );
  t.check(
    "reduced motion removes cover image travel",
    await reducedPage
      .locator(".wp-block-neco-split-cover > .neco-cover__media > img")
      .evaluate((el) => getComputedStyle(el).translate),
    "none",
  );
  t.check("no editor or public JavaScript errors", errors, []);
} catch (e) {
  t.done();
  if (page && process.env.NECO_AUDIT_ARTIFACTS)
    await page
      .screenshot({
        path: process.env.NECO_AUDIT_ARTIFACTS + "/usability-failure.png",
      })
      .catch(() => {});
  throw e;
} finally {
  await browser.close();
  if (id) wp("post", "delete", String(id), "--force");
  for (const m of media) wpEval(`wp_delete_attachment(${Number(m.id)},true);`);
}
t.done();
