# WP-NECO アニメーション開発用 Skills

2026年11月11日に取得した Codex 向けの参照資料。WP-NECO の設計書 §7.2 にあるブロック効果、スクロール演出、文字演出の開発に使える5件を選んだ。取得したコミットを各配布元リンクに固定している。

| Skill | WP-NECO で参照できる内容 | 原本・ライセンス |
| --- | --- | --- |
| [animations](animations/SKILL.md) | CSS の登場演出、スタッガー、ホバー、ページ遷移。ガラス・グロー・3D チルトのレシピと HTML サンプル。 | [mthines/agent-skills](https://github.com/mthines/agent-skills/tree/0ec47ca47cbebcf64b7678e22942d4de031073c2/skills/design/animations) · [MIT](https://github.com/mthines/agent-skills/blob/0ec47ca47cbebcf64b7678e22942d4de031073c2/LICENSE) |
| [zero-jank-scroll](zero-jank-scroll/SKILL.md) | パララックス、ピン留め、スクロール連動の方式選定。モバイルと `prefers-reduced-motion` の検証項目。 | [harshavarma02/zero-jank-scroll-agent-skill](https://github.com/harshavarma02/zero-jank-scroll-agent-skill/tree/6ffc62a844a3d5146d63cdce1a782114c30abed8/skills/zero-jank-scroll) · [MIT](https://github.com/harshavarma02/zero-jank-scroll-agent-skill/blob/6ffc62a844a3d5146d63cdce1a782114c30abed8/LICENSE) |
| [ui-animation](ui-animation/SKILL.md) | `clip-path` マスク、SVG の線描画・モーフィング、ドラッグやスワイプ、イージング。 | [mblode/agent-skills](https://github.com/mblode/agent-skills/tree/402a666823ddf9b8cd9be76c3314b1119078ff01/skills/ui-animation) · [MIT](https://github.com/mblode/agent-skills/blob/402a666823ddf9b8cd9be76c3314b1119078ff01/LICENSE.md) |
| [kinetic-typography](kinetic-typography/SKILL.md) | 見出しの文字・単語・行ごとの登場、クリップ・ぼかしのリビール、可変フォントの演出。 | [iart-ai/kinetic-typography-skills](https://github.com/iart-ai/kinetic-typography-skills/tree/fccc94bd325d824235ee9e715e65abde57b6513a/skills/kinetic-typography) · [MIT](https://github.com/iart-ai/kinetic-typography-skills/blob/fccc94bd325d824235ee9e715e65abde57b6513a/LICENSE) |
| [review-animations](review-animations/SKILL.md) | タイミング、イージング、途中で操作したときの挙動、描画負荷、アクセシビリティのコードレビュー。 | [emilkowalski/skills](https://github.com/emilkowalski/skills/tree/715c1807e08c497cfd1dc4feb450a2a3300ef2a9/skills/review-animations) · [MIT](https://github.com/emilkowalski/skills/blob/715c1807e08c497cfd1dc4feb450a2a3300ef2a9/LICENSE) |

各フォルダーに配布元のライセンス原文を同梱した。MIT は商用利用、改変、再配布を許可し、コピーまたは実質的な部分を再配布する場合は著作権表示と許諾文の保持が条件。Skill 内で例示される外部ライブラリや素材には、それぞれのライセンスが適用される。WP-NECO では設計書 §3.2・§7.2 の CSS とブラウザー標準 API を使う作例を参照できる。

`kinetic-typography/scripts/` には、同じコミットのリポジトリ直下から取得した補助スクリプトと説明書を収録した。`animations` が案内する収録・動画解析用の別 Skill は任意。各 Skill はダウンロード済みで、Codex への登録、補助スクリプトの実行、WordPress への実装は未実施。
