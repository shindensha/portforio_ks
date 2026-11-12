/**
 * Background transitions of the scroll scene (design §8.5: 28 kinds, as in the former
 * Parallax Studio feature list). The CSS keyframes are written for WP-NECO in style.css:
 * "neco-bgin-<key>" for the background that comes in and, for kinds that also move the
 * previous background, "neco-bgout-<key>".
 */
export const BG_TRANSITIONS: Array< [ string, string ] > = [
	[ 'none', '切り替えなし（即時）' ],
	[ 'fade', 'フェード' ],
	[ 'crossfade-zoom', 'クロスフェード＋ズーム' ],
	[ 'zoom-in', 'ズームイン' ],
	[ 'zoom-out', 'ズームアウト' ],
	[ 'blur', 'ぼかし' ],
	[ 'slide-up', 'スライド（下から）' ],
	[ 'slide-down', 'スライド（上から）' ],
	[ 'slide-left', 'スライド（右から）' ],
	[ 'slide-right', 'スライド（左から）' ],
	[ 'push-up', 'プッシュ（上へ押し出す）' ],
	[ 'push-down', 'プッシュ（下へ押し出す）' ],
	[ 'push-left', 'プッシュ（左へ押し出す）' ],
	[ 'push-right', 'プッシュ（右へ押し出す）' ],
	[ 'wipe-up', 'ワイプ（下から）' ],
	[ 'wipe-down', 'ワイプ（上から）' ],
	[ 'wipe-left', 'ワイプ（右から）' ],
	[ 'wipe-right', 'ワイプ（左から）' ],
	[ 'circle', 'サークル（中央から円形）' ],
	[ 'diamond', 'ダイヤモンド' ],
	[ 'curtain', 'カーテン（中央から左右）' ],
	[ 'split', 'スプリット（中央から上下）' ],
	[ 'diagonal', '斜めワイプ' ],
	[ 'blinds', 'ブラインド' ],
	[ 'rotate-zoom', '回転ズーム' ],
	[ 'flip', 'フリップ（3D）' ],
	[ 'iris-out', '旧背景が円形に閉じる' ],
	[ 'fade-black', '黒を挟んでフェード' ],
];

/** Kinds whose previous background also moves (it is drawn above the new one for iris-out). */
export const BG_OUT = [
	'push-up',
	'push-down',
	'push-left',
	'push-right',
	'iris-out',
	'fade-black',
];

/** Kinds where the previous background is drawn above the new one. */
export const BG_OUT_ON_TOP = [ 'iris-out' ];
