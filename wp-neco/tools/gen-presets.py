"""Generates the bundled block presets (design §7.1.6, D-20: about 60 — layout 20, look 20, motion 20).

Run: python3 tools/gen-presets.py  (writes plugin/data/presets/*.json)
Presets refer to theme tokens (inherit: site) so they follow the active style.
"""
import json, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'plugin', 'data', 'presets')

def p(id, name, cats, desc, targets, parts, **body):
    preset = {"schema": 1, "id": f"neco.{id}", "name": name, "category": cats, "description": desc,
              "targets": targets, "parts": parts, "inherit": "site"}
    preset.update(body)
    if body.get('effects'):
        preset.setdefault('requires', {"modules": ["motion"], "blocks": []})
    return preset

ANY_BOX = ["core/group", "neco/section", "neco/card", "neco/container", "core/column", "core/cover"]
R = lambda k: f"var(--wp--custom--radius--{k})"
SP = lambda k: f"var:preset|spacing|{k}"
C = lambda k: f"var:preset|color|{k}"
SH = lambda k: f"var:preset|shadow|{k}"

layout = [
    p("container.half", "2列（1:1）", ["レイアウト", "コンテナ"], "同じ幅の2列。スマホでは1列に並びます。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1, 1], "mobile": [1]}, "gap": SP("l"), "bento": ""}),
    p("container.wide-left", "2列（2:1）", ["レイアウト", "コンテナ"], "左を広く。本文＋補足の組み合わせに。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [2, 1], "mobile": [1]}, "gap": SP("l"), "bento": ""}),
    p("container.wide-right", "2列（1:2）", ["レイアウト", "コンテナ"], "右を広く。画像＋説明などに。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1, 2], "mobile": [1]}, "gap": SP("l"), "bento": ""}),
    p("container.golden", "2列（黄金比）", ["レイアウト", "コンテナ"], "約 1.6:1 の落ち着いた比率。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1.62, 1], "mobile": [1]}, "gap": SP("xl"), "bento": ""}),
    p("container.three", "3列", ["レイアウト", "コンテナ"], "特徴やサービスを3つ並べます。タブレットは2列、スマホは1列。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1, 1, 1], "tablet": [1, 1], "mobile": [1]}, "gap": SP("l"), "bento": ""}),
    p("container.four", "4列", ["レイアウト", "コンテナ"], "ロゴや小さなカードを4つ並べます。スマホは2列。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1, 1, 1, 1], "tablet": [1, 1], "mobile": [1, 1]}, "gap": SP("m"), "bento": ""}),
    p("container.sidebar", "サイドバー付き（3:1）", ["レイアウト", "コンテナ"], "本文と細いサイドバー。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [3, 1], "mobile": [1]}, "gap": SP("xl"), "bento": ""}),
    p("container.bento-a", "Bento A", ["レイアウト", "Bento"], "大きなセル1つと小さなセルの組み合わせ。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "bento": "a", "gap": SP("m")}),
    p("container.bento-b", "Bento B", ["レイアウト", "Bento"], "横長と縦長を組み合わせたタイル。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "bento": "b", "gap": SP("m")}),
    p("container.bento-c", "Bento C", ["レイアウト", "Bento"], "左右対称のタイル。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "bento": "c", "gap": SP("m")}),
    p("container.row-center", "横並び（中央揃え）", ["レイアウト", "コンテナ"], "ボタンやアイコンを中央に横並び。折り返します。", ["neco/container"], ["layout"],
      attrs={"mode": "flex", "flexDirection": "row", "flexWrap": True, "justify": "center", "alignItems": "center", "gap": SP("s")}),
    p("container.row-between", "横並び（両端揃え）", ["レイアウト", "コンテナ"], "左右の端に寄せて並べます。", ["neco/container"], ["layout"],
      attrs={"mode": "flex", "flexDirection": "row", "flexWrap": True, "justify": "space-between", "alignItems": "center", "gap": SP("m")}),
    p("group.stack-narrow", "縦積み（狭い幅・中央）", ["レイアウト", "グループ"], "読みやすい幅で中央に縦に並べます。", ["core/group"], ["layout"],
      attrs={"layout": {"type": "constrained", "contentSize": "640px"}}),
    p("group.row", "横並び", ["レイアウト", "グループ"], "中身を横に並べ、狭い画面では折り返します。", ["core/group"], ["layout"],
      attrs={"layout": {"type": "flex", "flexWrap": "wrap", "justifyContent": "left"}}),
    p("group.grid-auto", "自動グリッド", ["レイアウト", "グループ"], "幅に合わせて列数が変わるグリッド（最小 16rem）。", ["core/group"], ["layout"],
      attrs={"layout": {"type": "grid", "minimumColumnWidth": "16rem"}}),
    p("section.hero", "大きな見出しの帯", ["レイアウト", "セクション"], "画面の高さの7割、中央に内容を置く帯。", ["neco/section"], ["layout"],
      attrs={"minHeight": "70vh", "contentWidth": "wide", "verticalAlign": "center"}),
    p("section.narrow", "読み物の帯", ["レイアウト", "セクション"], "本文の幅で上から並べる帯。", ["neco/section"], ["layout"],
      attrs={"minHeight": "", "contentWidth": "content", "verticalAlign": "start"}),
    p("section.full", "全幅の帯", ["レイアウト", "セクション"], "内容も全幅に広げます。ギャラリーや地図に。", ["neco/section"], ["layout"],
      attrs={"contentWidth": "full", "verticalAlign": "center"}),
    p("card.horizontal", "横長カード", ["レイアウト", "カード"], "画像を左、文章を右に置くカード。", ["neco/card"], ["layout"],
      attrs={"layout": "horizontal", "mediaRatio": "4/3"}),
    p("card.square", "正方形の画像カード", ["レイアウト", "カード"], "画像を正方形にそろえたカード。", ["neco/card"], ["layout"],
      attrs={"layout": "vertical", "mediaRatio": "1/1"}),
    # Added (2026-11-15): more of the same kinds, no new features.
    p("container.center-wide", "3列（1:2:1）", ["レイアウト", "コンテナ"], "中央を広く、左右を細く。スマホでは1列。", ["neco/container"], ["layout"],
      attrs={"mode": "grid", "ratios": {"base": [1, 2, 1], "mobile": [1]}, "gap": SP("l"), "bento": ""}),
    p("section.screen", "画面いっぱいの帯", ["レイアウト", "セクション"], "画面の高さいっぱいに広げ、中央に内容を置きます。", ["neco/section"], ["layout"],
      attrs={"minHeight": "100vh", "contentWidth": "wide", "verticalAlign": "center"}),
    p("group.stack-form", "細い中央（フォーム向け）", ["レイアウト", "グループ"], "幅 480px の中央寄せ。フォームや短い案内に。", ["core/group"], ["layout"],
      attrs={"layout": {"type": "constrained", "contentSize": "480px"}}),
    p("card.wide", "横長の画像カード", ["レイアウト", "カード"], "画像を 21:9 の横長にそろえたカード。", ["neco/card"], ["layout"],
      attrs={"layout": "vertical", "mediaRatio": "21/9"}),
]

look = [
    p("look.soft-card", "やわらかいカード", ["見た目", "カード"], "大きめの角丸と薄い影。", ANY_BOX, ["style"],
      style={"border": {"radius": R("l")}, "shadow": SH("s"), "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}}),
    p("look.outline", "線で囲む", ["見た目", "ボックス"], "細い枠線と小さな角丸。", ANY_BOX, ["style"],
      style={"border": {"width": "1px", "style": "solid", "color": C("border"), "radius": R("m")}, "spacing": {"padding": {"top": SP("m"), "bottom": SP("m"), "left": SP("m"), "right": SP("m")}}}),
    p("look.surface", "面で区切る", ["見た目", "ボックス"], "薄い背景色で区切ります。", ANY_BOX, ["style"],
      style={"color": {"background": C("base-2")}, "border": {"radius": R("m")}, "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}}),
    p("look.accent", "アクセント面", ["見た目", "ボックス"], "アクセント色の背景に白い文字。", ANY_BOX, ["style"],
      style={"color": {"background": C("accent-1"), "text": C("base")}, "border": {"radius": R("m")}, "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}}),
    p("look.dark", "暗い面", ["見た目", "ボックス"], "暗い背景に明るい文字。", ANY_BOX, ["style"],
      style={"color": {"background": C("contrast"), "text": C("base")}, "spacing": {"padding": {"top": SP("xl"), "bottom": SP("xl"), "left": SP("l"), "right": SP("l")}}}),
    p("look.left-bar", "左に太線", ["見た目", "ボックス"], "左側に色の線を引いて強調します。", ANY_BOX + ["core/paragraph", "core/quote"], ["style"],
      style={"border": {"left": {"width": "4px", "style": "solid", "color": C("accent-1")}}, "spacing": {"padding": {"left": SP("m")}}}),
    p("look.floating", "浮いた面", ["見た目", "ボックス"], "大きな影で浮かせます。", ANY_BOX, ["style"],
      style={"shadow": SH("l"), "border": {"radius": R("l")}, "spacing": {"padding": {"top": SP("xl"), "bottom": SP("xl"), "left": SP("xl"), "right": SP("xl")}}}),
    p("look.pill", "丸い帯", ["見た目", "ボックス"], "完全に丸い角。ラベルや短い告知に。", ANY_BOX + ["core/button"], ["style"],
      style={"border": {"radius": R("pill")}, "spacing": {"padding": {"top": SP("xs"), "bottom": SP("xs"), "left": SP("m"), "right": SP("m")}}}),
    p("look.gradient", "やわらかいグラデーション", ["見た目", "ボックス"], "アクセント色の淡いグラデーション。", ANY_BOX, ["style"],
      style={"color": {"gradient": "var:preset|gradient|accent-soft"}, "border": {"radius": R("l")}, "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}}),
    p("look.compact", "詰めた余白", ["見た目", "余白"], "内側の余白を小さくします。", ANY_BOX, ["style"],
      style={"spacing": {"padding": {"top": SP("s"), "bottom": SP("s"), "left": SP("s"), "right": SP("s")}, "blockGap": SP("xs")}}),
    p("look.roomy", "ゆったり余白", ["見た目", "余白"], "内側と上下の余白を大きくします。", ANY_BOX, ["style"],
      style={"spacing": {"padding": {"top": SP("2xl"), "bottom": SP("2xl"), "left": SP("l"), "right": SP("l")}, "blockGap": SP("l")}}),
    p("look.image-round", "角丸の画像", ["見た目", "画像"], "画像の角を丸くします。", ["core/image"], ["style"],
      style={"border": {"radius": R("l")}}),
    p("look.image-circle", "丸い画像", ["見た目", "画像"], "正方形の画像を円にします（人物写真に）。", ["core/image"], ["style"],
      style={"border": {"radius": "9999px"}}, attrs={"aspectRatio": "1", "scale": "cover"}),
    p("look.image-frame", "白枠の写真", ["見た目", "画像"], "白い太枠と影で写真らしく。", ["core/image"], ["style"],
      style={"border": {"width": "8px", "style": "solid", "color": C("base")}, "shadow": SH("m")}),
    p("look.button-outline", "枠線ボタン", ["見た目", "ボタン"], "背景を透明にした枠線のボタン。", ["core/button"], ["style"],
      style={"color": {"background": "transparent", "text": C("accent-1")}, "border": {"width": "2px", "style": "solid", "color": C("accent-1"), "radius": R("pill")}}),
    p("look.button-solid", "塗りボタン（丸）", ["見た目", "ボタン"], "アクセント色の丸いボタン。", ["core/button"], ["style"],
      style={"color": {"background": C("accent-1"), "text": C("base")}, "border": {"radius": R("pill")}}),
    p("look.heading-large", "大きな見出し", ["見た目", "文字"], "見出しを大きく、行間を詰めます。", ["core/heading", "neco/heading"], ["style"],
      style={"typography": {"fontSize": "var:preset|font-size|3xl", "lineHeight": "1.25"}}),
    p("look.lead", "リード文", ["見た目", "文字"], "少し大きく、行間の広い導入文。", ["core/paragraph"], ["style"],
      style={"typography": {"fontSize": "var:preset|font-size|l", "lineHeight": "1.9"}}),
    p("look.note", "注記", ["見た目", "文字"], "小さく控えめな注記。", ["core/paragraph"], ["style"],
      style={"typography": {"fontSize": "var:preset|font-size|s"}, "color": {"text": C("contrast-2")}}),
    p("look.glass-panel", "すりガラスの面", ["見た目", "ボックス"], "背景をぼかした半透明の面（画像の上に）。", ANY_BOX, ["style", "effects"],
      style={"border": {"radius": R("l")}, "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}},
      effects={"static": {"glass": {"blur": 14, "alpha": 0.4}}}),
    # Added (2026-11-15).
    p("look.dashed", "点線で囲む", ["見た目", "ボックス"], "点線の枠と小さな角丸。メモや補足に。", ANY_BOX, ["style"],
      style={"border": {"width": "2px", "style": "dashed", "color": C("border"), "radius": R("m")}, "spacing": {"padding": {"top": SP("m"), "bottom": SP("m"), "left": SP("m"), "right": SP("m")}}}),
    p("look.top-bar", "上に色の線", ["見た目", "ボックス"], "上辺にアクセント色の太線を引きます。", ANY_BOX, ["style"],
      style={"border": {"top": {"width": "4px", "style": "solid", "color": C("accent-1")}}, "spacing": {"padding": {"top": SP("m"), "bottom": SP("m"), "left": SP("m"), "right": SP("m")}}}),
    p("look.accent-2", "第2アクセント面", ["見た目", "ボックス"], "2つめのアクセント色の背景に白い文字。", ANY_BOX, ["style"],
      style={"color": {"background": C("accent-2"), "text": C("base")}, "border": {"radius": R("m")}, "spacing": {"padding": {"top": SP("l"), "bottom": SP("l"), "left": SP("l"), "right": SP("l")}}}),
    p("look.surface-strong", "濃いめの面", ["見た目", "ボックス"], "base-3 の背景で、面の区切りをはっきりさせます。", ANY_BOX, ["style"],
      style={"color": {"background": C("base-3")}, "border": {"radius": R("l")}, "spacing": {"padding": {"top": SP("xl"), "bottom": SP("xl"), "left": SP("l"), "right": SP("l")}}}),
    p("look.image-soft", "角丸と影の画像", ["見た目", "画像"], "画像の角を少し丸め、やわらかい影を付けます。", ["core/image"], ["style"],
      style={"border": {"radius": R("m")}, "shadow": SH("m")}),
    p("look.button-link", "下線の文字ボタン", ["見た目", "ボタン"], "背景のない、下線付きの文字だけのボタン。", ["core/button"], ["style"],
      style={"color": {"background": "transparent", "text": C("accent-1")}, "typography": {"textDecoration": "underline"}, "spacing": {"padding": {"left": "0", "right": "0"}}}),
    p("look.heading-accent", "アクセント色の見出し", ["見た目", "文字"], "見出しをアクセント色にします。", ["core/heading", "neco/heading"], ["style"],
      style={"color": {"text": C("accent-1")}}),
    p("look.eyebrow", "見出しの上の小さなラベル", ["見た目", "文字"], "小さく字間を広げた英字ラベル（例：ABOUT）。", ["core/paragraph"], ["style"],
      style={"typography": {"fontSize": "var:preset|font-size|xs", "letterSpacing": "0.16em", "textTransform": "uppercase"}, "color": {"text": C("accent-1")}}),
]

ANY = ["*"]
def fx_reveal(effect, **params):
    item = {"trigger": "inview", "effect": effect}
    if params: item["params"] = params
    return {"anim": [item]}

motion = [
    p("motion.fade-up", "下からふわっと", ["動き", "登場"], "見えたときに下からフェードイン。", ANY, ["effects"], effects=fx_reveal("reveal.fade-up")),
    p("motion.fade", "フェードイン", ["動き", "登場"], "その場で静かに表示。", ANY, ["effects"], effects=fx_reveal("reveal.fade")),
    p("motion.zoom-in", "ズームイン", ["動き", "登場"], "少し小さい状態から拡大して表示。", ANY, ["effects"], effects=fx_reveal("reveal.zoom-in")),
    p("motion.slide-left", "右からスライド", ["動き", "登場"], "右から滑り込んで表示。", ANY, ["effects"], effects=fx_reveal("reveal.fade-left")),
    p("motion.blur-in", "ぼかしから表示", ["動き", "登場"], "ぼけた状態からはっきり表示。", ANY, ["effects"], effects=fx_reveal("reveal.blur-in")),
    p("motion.clip-up", "下から現れる（マスク）", ["動き", "登場"], "下から切り抜きが開いて表示。", ANY, ["effects"], effects=fx_reveal("reveal.clip-up")),
    p("motion.circle", "円形に広がる", ["動き", "登場"], "中央から円形に現れます。", ["core/image", "core/cover", "neco/card", "core/group"], ["effects"], effects=fx_reveal("reveal.clip-circle")),
    p("motion.stagger", "順番に表示", ["動き", "登場"], "中のブロックを1つずつ順に表示。", ["core/group", "core/columns", "core/buttons", "core/list", "neco/container", "core/gallery"], ["effects"], effects=fx_reveal("reveal.stagger")),
    p("motion.chars", "1文字ずつ", ["動き", "文字"], "見出しの文字が1文字ずつ現れます。", ["core/heading", "core/paragraph", "neco/heading"], ["effects"], effects=fx_reveal("reveal.fade-up", split="chars", stagger=40)),
    p("motion.typing", "タイピング", ["動き", "文字"], "文字が打ち込まれるように表示。", ["core/heading", "core/paragraph"], ["effects"], effects={"anim": [{"trigger": "inview", "effect": "text.typing"}]}),
    p("motion.count-up", "数字をカウントアップ", ["動き", "文字"], "実績などの数字が 0 から増えます。", ["core/heading", "core/paragraph", "neco/heading"], ["effects"], effects={"anim": [{"trigger": "inview", "effect": "text.count-up"}]}),
    p("motion.float", "ふわふわ", ["動き", "ループ"], "見えている間、ゆっくり上下に揺れます。", ANY, ["effects"], effects={"anim": [{"trigger": "visible", "effect": "loop.float"}]}),
    p("motion.pulse", "鼓動", ["動き", "ループ"], "ボタンなどを軽く拡大縮小して目立たせます。", ["core/button", "core/buttons", "core/image", "core/group"], ["effects"], effects={"anim": [{"trigger": "visible", "effect": "loop.pulse"}]}),
    p("motion.ken-burns", "ゆっくりズーム（写真）", ["動き", "ループ"], "写真がゆっくり拡大していきます。", ["core/image", "core/cover"], ["effects"], effects={"anim": [{"trigger": "visible", "effect": "loop.ken-burns"}]}),
    p("motion.hover-lift", "ホバーで浮く", ["動き", "ホバー"], "ポインターを重ねると少し浮き上がります。", ANY, ["effects"], effects={"interact": [{"trigger": "hover", "effect": "hover.lift"}]}),
    p("motion.hover-zoom", "ホバーで拡大", ["動き", "ホバー"], "画像をポインターで少し拡大。", ["core/image", "neco/card", "core/group"], ["effects"], effects={"interact": [{"trigger": "hover", "effect": "hover.zoom", "params": {"scale": 1.06}}]}),
    p("motion.tilt", "3D で傾く", ["動き", "ホバー"], "ポインターの位置に合わせて立体的に傾きます。", ["neco/card", "core/group", "core/image"], ["effects"], effects={"interact": [{"trigger": "hover", "effect": "hover.tilt", "params": {"max": 8}}]}),
    p("motion.parallax", "ゆるやかなパララックス", ["動き", "スクロール"], "スクロールに合わせて少しゆっくり動きます。", ANY, ["effects"], effects={"anim": [{"trigger": "scroll", "effect": "scroll.parallax", "params": {"y": -40}}]}),
    p("motion.scroll-zoom", "スクロールで拡大", ["動き", "スクロール"], "通り過ぎる間に少しずつ拡大します。", ["core/image", "core/cover", "neco/section"], ["effects"], effects={"anim": [{"trigger": "scroll", "effect": "scroll.zoom", "params": {"to": 1.15}}]}),
    p("motion.lightbox", "クリックで拡大表示", ["動き", "クリック"], "画像をクリックすると大きく表示します。", ["core/image", "core/gallery", "core/media-text"], ["effects"], effects={"interact": [{"trigger": "click", "effect": "click.lightbox"}]}),
    # Added (2026-11-15).
    p("motion.flip", "裏返って登場", ["動き", "登場"], "カードが縦に裏返りながら表示されます。", ANY, ["effects"], effects=fx_reveal("reveal.flip-x")),
    p("motion.bounce", "弾んで登場", ["動き", "登場"], "下から弾むように表示されます。", ANY, ["effects"], effects=fx_reveal("reveal.bounce-in-up")),
    p("motion.pop", "ポップアップ", ["動き", "登場"], "少し小さい状態から弾けるように表示。", ANY, ["effects"], effects=fx_reveal("reveal.pop-up")),
    p("motion.wipe-right", "左からワイプ", ["動き", "登場"], "左から右へ切り抜きが開いて表示。", ANY, ["effects"], effects=fx_reveal("reveal.clip-right")),
    p("motion.sway", "ゆらゆら", ["動き", "ループ"], "見えている間、左右にゆっくり揺れます。", ANY, ["effects"], effects={"anim": [{"trigger": "visible", "effect": "loop.sway"}]}),
    p("motion.hover-glow", "ホバーで光る", ["動き", "ホバー"], "ポインターを重ねるとふんわり光ります。", ["core/button", "core/group", "neco/card", "core/image"], ["effects"], effects={"interact": [{"trigger": "hover", "effect": "hover.glow"}]}),
    p("motion.hover-shine", "ホバーで光が走る", ["動き", "ホバー"], "ポインターを重ねると表面を光が横切ります。", ["core/button", "neco/card", "core/image", "core/group"], ["effects"], effects={"interact": [{"trigger": "hover", "effect": "hover.shine-sweep"}]}),
    p("motion.horizontal-cards", "横に流れるカード（スクロール連動）", ["動き", "スクロール"], "下にスクロールすると、中のカードが横に流れます。カード幅は PC 360px・スマホ 80%。スマホでは指で横にスワイプする列になります。", ["core/group", "neco/container", "core/columns"], ["effects"], effects={"anim": [{"trigger": "scroll", "effect": "scroll.horizontal", "params": {"width": 360, "widthMobile": 80}}]}),
    p("motion.scroll-blur", "スクロールでぼかしが晴れる", ["動き", "スクロール"], "近づくにつれて、ぼかしが取れていきます。", ["core/image", "core/cover", "core/group", "neco/section"], ["effects"], effects={"anim": [{"trigger": "scroll", "effect": "scroll.blur-reveal"}]}),
]

assert len(layout) == 24 and len(look) == 28 and len(motion) == 29
for name, items in (("layout", layout), ("look", look), ("motion", motion)):
    with open(os.path.join(OUT, f"{name}.json"), "w", encoding="utf-8") as f:
        json.dump({"schema": 1, "presets": items}, f, ensure_ascii=False, indent="\t")
        f.write("\n")
print("presets:", len(layout) + len(look) + len(motion))

# Structure presets (parts: structure, roles): replace the inner blocks; content moves by role.
def node(name, role=None, attrs=None, inner=None):
    n = {"name": name, "attrs": attrs or {}}
    if role: n["role"] = role
    if inner: n["inner"] = inner
    return n

BOXES = ["core/group", "neco/section", "neco/card", "core/column"]
IMG = lambda: node("core/image", "image", {"sizeSlug": "large"})
H = lambda level=3: node("core/heading", "heading", {"level": level})
P = lambda: node("core/paragraph", "body")
BTN = lambda: node("core/buttons", None, {}, [node("core/button", "button")])
COL = lambda *inner, **attrs: node("core/column", None, attrs, list(inner))

structure = [
    p("structure.stack", "画像・見出し・本文・ボタン（縦）", ["レイアウト", "構成"], "上から画像、見出し、本文、ボタンの順に並べ替えます。文章・画像・ボタンはそのまま移します。", BOXES, ["structure"],
      structure=[IMG(), H(), P(), BTN()]),
    p("structure.media-left", "画像左・文章右", ["レイアウト", "構成"], "2列にして左に画像、右に見出し・本文・ボタン。スマホでは縦に並びます。", ["core/group", "neco/section"], ["structure"],
      structure=[node("core/columns", None, {"verticalAlignment": "center"}, [COL(IMG(), width="45%"), COL(H(), P(), BTN())])]),
    p("structure.media-right", "文章左・画像右", ["レイアウト", "構成"], "2列にして左に見出し・本文・ボタン、右に画像。", ["core/group", "neco/section"], ["structure"],
      structure=[node("core/columns", None, {"verticalAlignment": "center"}, [COL(H(), P(), BTN()), COL(IMG(), width="45%")])]),
    p("structure.heading-two-cols", "見出し＋本文2段", ["レイアウト", "構成"], "見出しの下で本文を2段に分けます。", ["core/group", "neco/section"], ["structure"],
      structure=[H(2), node("core/columns", None, {}, [COL(P()), COL(P())])]),
    p("structure.features-3", "特徴を3つ並べる", ["レイアウト", "構成"], "見出しと本文の組を3列に並べます。既存の見出し・本文を順に移します。", ["core/group", "neco/section"], ["structure"],
      structure=[node("core/columns", None, {}, [COL(H(), P()), COL(H(), P()), COL(H(), P())])]),
]
with open(os.path.join(OUT, "structure.json"), "w", encoding="utf-8") as f:
    json.dump({"schema": 1, "presets": structure}, f, ensure_ascii=False, indent="\t")
    f.write("\n")
print("structure presets:", len(structure))
