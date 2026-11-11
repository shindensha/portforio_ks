/** Heading designs, numbered designs, colour themes and animations. */

export interface Design {
	slug: string;
	label: string;
	group: 'line' | 'shape' | 'number' | 'band';
}

export const DESIGNS: Design[] = [
	{ slug: 'left-line', label: '左ライン', group: 'line' },
	{ slug: 'underline', label: 'アクセント下線', group: 'line' },
	{ slug: 'double-line', label: 'ダブルライン', group: 'line' },
	{ slug: 'dot-line', label: 'ドットライン', group: 'line' },
	{ slug: 'center-line', label: 'センターライン', group: 'line' },
	{ slug: 'glow-line', label: 'グローライン', group: 'line' },
	{ slug: 'slash', label: 'スラッシュ', group: 'line' },
	{ slug: 'marker', label: 'マーカー', group: 'line' },
	{ slug: 'modern-frame', label: 'モダンフレーム', group: 'shape' },
	{ slug: 'brackets', label: 'ブラケット', group: 'shape' },
	{ slug: 'corner', label: 'コーナー', group: 'shape' },
	{ slug: 'circle-accent', label: 'サークルアクセント', group: 'shape' },
	{ slug: 'triangle', label: 'トライアングル', group: 'shape' },
	{ slug: 'diamond', label: 'ダイヤモンド', group: 'shape' },
	{ slug: 'square-stack', label: 'スクエアスタック', group: 'shape' },
	{ slug: 'shapes-trio', label: 'ジオメトリック', group: 'shape' },
	{ slug: 'orbit', label: 'オービット', group: 'shape' },
	{ slug: 'level-label', label: 'レベルラベル', group: 'shape' },
	{ slug: 'ring-number', label: 'リングナンバー', group: 'number' },
	{ slug: 'hexagon-number', label: 'ヘキサゴンナンバー', group: 'number' },
	{ slug: 'big-number', label: 'ビッグナンバー', group: 'number' },
	{ slug: 'step-label', label: 'ステップラベル', group: 'number' },
	{ slug: 'tag-number', label: 'タグナンバー', group: 'number' },
	{ slug: 'chapter', label: 'チャプター', group: 'number' },
	{ slug: 'ribbon', label: 'リボン', group: 'band' },
	{ slug: 'stripe-band', label: 'ストライプ', group: 'band' },
	{ slug: 'gradient-band', label: 'グラデーション', group: 'band' },
	{ slug: 'neo-brutal', label: 'ネオブルータル', group: 'band' },
	{ slug: 'frame-offset', label: 'オフセットフレーム', group: 'band' },
	{ slug: 'bubble', label: '吹き出し', group: 'band' },
];

export const GROUPS: Record< Design[ 'group' ], string > = {
	line: '線',
	shape: '図形',
	number: 'ナンバー',
	band: '帯・ボックス',
};

export const COUNTED = [
	'ring-number',
	'hexagon-number',
	'big-number',
	'step-label',
	'tag-number',
	'chapter',
];

/** Designs whose number has a word in front of it by default. */
export const DEFAULT_LABEL: Record< string, string > = {
	'step-label': 'STEP',
	chapter: 'CHAPTER',
	'tag-number': 'No.',
};

export const THEMES: Array< {
	slug: string;
	label: string;
	accent: string;
	sub: string;
} > = [
	{ slug: 'site', label: 'サイトの色', accent: '', sub: '' },
	{ slug: 'blue', label: 'ブルー', accent: '#2563eb', sub: '#06b6d4' },
	{ slug: 'green', label: 'グリーン', accent: '#15803d', sub: '#84cc16' },
	{ slug: 'red', label: 'レッド', accent: '#dc2626', sub: '#f97316' },
	{ slug: 'orange', label: 'オレンジ', accent: '#ea580c', sub: '#facc15' },
	{ slug: 'purple', label: 'パープル', accent: '#7c3aed', sub: '#ec4899' },
	{ slug: 'pink', label: 'ピンク', accent: '#db2777', sub: '#fb7185' },
	{ slug: 'mono', label: 'モノクロ', accent: '#111827', sub: '#9ca3af' },
];

/** Entrance animations: Motion effects heading.<value> (text and decoration move separately). */
export const ANIMATIONS: Array< { value: string; label: string } > = [
	{ value: '', label: 'なし' },
	{ value: 'fade', label: 'フェードアップ' },
	{ value: 'slide', label: 'スライドクロス（装飾←／文字→）' },
	{ value: 'draw', label: 'ドロー（線が伸びて文字が現れる）' },
	{ value: 'curtain', label: 'カーテン（帯が横切って文字が出現）' },
	{ value: 'chars', label: '一文字ずつ' },
	{ value: 'zoom', label: 'ぼかしからズーム' },
	{ value: 'pop', label: 'ポップ（文字の後に装飾が弾む）' },
];

export function colorToCss( value: string ): string | undefined {
	if ( ! value ) {
		return undefined;
	}
	const match = /^var:preset\|color\|([a-z0-9-]+)$/.exec( value );
	return match ? `var(--wp--preset--color--${ match[ 1 ] })` : value;
}

export function headingProps( attributes: any ) {
	const design = DESIGNS.some( ( d ) => d.slug === attributes.design )
		? attributes.design
		: 'left-line';
	const counted = COUNTED.includes( design );
	const style: Record< string, string > = {};
	const accent = colorToCss( attributes.accentColor );
	const sub = colorToCss( attributes.subColor );
	if ( accent ) {
		style[ '--neco-h-accent' ] = accent;
	}
	if ( sub ) {
		style[ '--neco-h-sub' ] = sub;
	}
	const label = counted
		? attributes.numberLabel || DEFAULT_LABEL[ design ] || ''
		: '';
	return {
		className: [
			`is-design-${ design }`,
			`is-level-${ attributes.level }`,
			counted ? 'is-counted' : '',
		]
			.filter( Boolean )
			.join( ' ' ),
		style: Object.keys( style ).length ? style : undefined,
		'data-level-label': `H${ attributes.level }`,
		'data-num':
			counted && attributes.number
				? String( attributes.number ).slice( 0, 8 )
				: undefined,
		'data-label': label ? label.slice( 0, 16 ) : undefined,
	};
}
