/**
 * Settings search in the editor. Same scoring as WPNeco\Core\Settings\Registry::search():
 * whole-phrase match first, then character bigrams (Japanese has no word boundaries).
 */

export interface SettingDef {
	id: string;
	label: string;
	labelEn: string;
	description: string;
	group: string;
	level: string;
	type: string;
	spec: Record< string, any >;
	default: unknown;
	scopes: string[];
	responsive: boolean;
	storage: Record< string, string >;
	css: { var: string; selectors: string[]; properties: string[] };
	appliesTo: { blocks: string[]; parts: string[] };
	search: { synonyms: string[]; cssNames: string[] };
	help: string;
	module: string;
	/** Place in the design studio (S2). */
	studio?: { section: string; control: string; order: number } | null;
}

export function normalize( text: string ): string {
	return ( text || '' )
		.normalize( 'NFKC' )
		.toLowerCase()
		.replace( /\s+/g, ' ' )
		.trim();
}

function bigramOverlap( term: string, text: string ): number {
	const chars = Array.from( term );
	if ( chars.length < 2 ) {
		return 0;
	}
	let hits = 0;
	for ( let i = 0; i < chars.length - 1; i++ ) {
		if ( text.includes( chars[ i ] + chars[ i + 1 ] ) ) {
			hits++;
		}
	}
	const ratio = hits / ( chars.length - 1 );
	return ratio >= 0.6 ? ratio : 0;
}

interface Indexed {
	def: SettingDef;
	fields: Array< [ string, number ] >;
}

export function buildIndex( settings: SettingDef[] ): Indexed[] {
	return settings.map( ( def ) => ( {
		def,
		fields: [
			[ normalize( def.label ), 10 ],
			[ normalize( def.labelEn ), 6 ],
			[ normalize( def.search.synonyms.join( ' ' ) ), 7 ],
			[
				normalize(
					[ ...def.search.cssNames, ...def.css.properties ].join(
						' '
					)
				),
				5,
			],
			[ normalize( def.description ), 2 ],
		],
	} ) );
}

export function search(
	index: Indexed[],
	query: string,
	limit = 20
): Array< { def: SettingDef; score: number } > {
	const q = normalize( query );
	if ( ! q ) {
		return [];
	}
	const terms = q.split( ' ' ).filter( Boolean );
	const results: Array< { def: SettingDef; score: number } > = [];
	for ( const entry of index ) {
		let score = 0;
		for ( const term of terms ) {
			let best = 0;
			for ( const [ text, weight ] of entry.fields ) {
				if ( ! text ) {
					continue;
				}
				best = Math.max(
					best,
					text.includes( term )
						? weight
						: weight * 0.6 * bigramOverlap( term, text )
				);
			}
			if ( best < 0.8 ) {
				score = 0;
				break;
			}
			score += best;
		}
		if ( score > 0 ) {
			results.push( { def: entry.def, score } );
		}
	}
	results.sort(
		( a, b ) => b.score - a.score || a.def.id.localeCompare( b.def.id )
	);
	return results.slice( 0, limit );
}

export const SCOPE_LABELS: Record< string, string > = {
	site: 'サイト全体',
	template: 'テンプレート',
	page: 'このページ',
	block: 'ブロック',
};

export const GROUP_LABELS: Record< string, string > = {
	header: 'ヘッダー',
	page: 'ページ',
	motion: '動き',
	studio: '編集',
	general: '全般',
};
