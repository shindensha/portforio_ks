/**
 * More context for the AI (design §7.7.1 ContextBuilder): settings related to the question
 * (from the settings registry that the guide and the Studio search share), with their current
 * value and the layer it comes from (Resolver); presets that can be used on the selected
 * block; and which settings the block sets itself. The guide dictionary (data/guides) comes in
 * M3; until then the related settings are the guide's source.
 */
import apiFetch from '@wordpress/api-fetch';
import {
	buildIndex,
	search,
	type SettingDef,
} from '../../studio-editor/src/search';
import type { ContextSection } from './context';

interface StudioWindow {
	necoStudio?: {
		settings: SettingDef[];
		site: Record< string, { value: unknown; layer: string } | null >;
	};
}

const LAYERS: Record< string, string > = {
	block: 'このブロック',
	page: 'このページ',
	template: 'テンプレート',
	site: 'サイト共通',
	theme: 'テーマの既定',
};

let index: ReturnType< typeof buildIndex > | null = null;

/**
 * Words of a Japanese / English question used for the search.
 *
 * @param question Question.
 */
export function terms( question: string ): string[] {
	return Array.from(
		new Set(
			question
				.split(
					/[\s、。，．,.!?！？「」『』（）()・:：/]+|(?:を|に|は|が|で|と|の|へ|も|や|から|まで|より|って|には|では|ため|したい|する|して|ください|どう|どこ|ですか|ますか|ません|たい)/
				)
				.map( ( t ) => t.trim() )
				.filter( ( t ) => t.length >= 2 )
		)
	).slice( 0, 12 );
}

/**
 * Settings related to the question, with the current site value and its layer.
 *
 * @param question Question.
 */
export function relatedSettings( question: string ): ContextSection | null {
	const studio = ( window as unknown as StudioWindow ).necoStudio;
	if ( ! studio?.settings?.length ) {
		return null;
	}
	index = index || buildIndex( studio.settings );
	const scores = new Map< string, { def: SettingDef; score: number } >();
	for ( const term of terms( question ) ) {
		for ( const hit of search( index, term, 10 ) ) {
			const prev = scores.get( hit.def.id );
			scores.set( hit.def.id, {
				def: hit.def,
				score: ( prev?.score || 0 ) + hit.score,
			} );
		}
	}
	const top = [ ...scores.values() ]
		.sort( ( a, b ) => b.score - a.score )
		.slice( 0, 6 );
	if ( ! top.length ) {
		return null;
	}
	const lines = top.map( ( { def } ) => {
		const current = studio.site[ def.id ];
		const value =
			current && current.value !== undefined
				? `現在値 ${ JSON.stringify( current.value ) }（${
						LAYERS[ current.layer ] || current.layer
				  }）`
				: `既定値 ${ JSON.stringify( def.default ) }`;
		const where = def.scopes.map( ( s ) => LAYERS[ s ] || s ).join( '・' );
		const help = ( ( window as any ).necoStudio?.guides?.help || {} )[
			def.id
		];
		return `- ${ def.label }：${ def.description }${
			help ? ` ${ help }` : ''
		}（設定できる場所：${ where }。${ value }）`;
	} );
	return {
		id: 'settings',
		label: '関連する設定（設定の辞書から）',
		text: lines.join( '\n' ),
		on: true,
	};
}

/**
 * Which WP-NECO settings the selected block sets itself (overriding the shared values).
 *
 * @param attributes Block attributes.
 */
export function blockSources(
	attributes: Record< string, any >
): ContextSection | null {
	const own: string[] = [];
	if ( attributes.style && Object.keys( attributes.style ).length ) {
		own.push(
			`見た目（${ Object.keys( attributes.style ).join( '・' ) }）`
		);
	}
	if ( attributes.necoSize ) {
		own.push(
			`端末別のサイズ（${ Object.keys( attributes.necoSize ).join(
				'・'
			) }）`
		);
	}
	if ( attributes.necoFx ) {
		const items = [
			...( attributes.necoFx.anim || [] ),
			...( attributes.necoFx.interact || [] ),
		].map( ( item: any ) => item.effect );
		own.push( `動き（${ items.join( '・' ) || '見た目の加工' }）` );
	}
	if ( attributes.necoCss ) {
		own.push( '要素CSS' );
	}
	if ( attributes.necoWritingMode ) {
		own.push( '縦書き' );
	}
	if ( attributes.className ) {
		own.push( `追加クラス（${ attributes.className }）` );
	}
	return own.length
		? {
				id: 'sources',
				label: '設定の出所',
				text: `このブロックで個別に指定：${ own.join(
					'、'
				) }。それ以外はページ・テンプレート・サイト共通・テーマの既定の順で決まります。`,
				on: true,
		  }
		: null;
}

let presets: Promise< any[] > | null = null;

/**
 * Presets that can be applied to a block.
 *
 * @param blockName Block name.
 */
export async function presetsFor(
	blockName: string
): Promise< ContextSection | null > {
	presets =
		presets ||
		( apiFetch( { path: '/neco/v1/presets' } ) as Promise< any > )
			.then( ( res ) =>
				Array.isArray( res?.presets ) ? res.presets : []
			)
			.catch( () => [] );
	const list = ( await presets )
		.filter(
			( p ) =>
				p.kind !== 'site' &&
				( p.targets || [] ).some(
					( t: string ) => t === '*' || t === blockName
				)
		)
		.slice( 0, 20 );
	if ( ! list.length ) {
		return null;
	}
	return {
		id: 'presets',
		label: 'このブロックに使えるプリセット',
		text: list
			.map(
				( p ) =>
					`- ${ p.name }（${ ( p.category || [] ).join( '／' ) }）：${
						p.description || ''
					}`
			)
			.join( '\n' ),
		on: true,
	};
}

/**
 * The guide's "やってみよう" steps for a block (data/guides/blocks.json), for the operation guide.
 *
 * @param blockName Block name.
 */
export function guideFor( blockName: string ): ContextSection | null {
	const tasks: any[] = ( window as any ).necoStudio?.guides?.tasks || [];
	const task = tasks.find( ( t ) => t.block === blockName );
	if ( ! task ) {
		return null;
	}
	return {
		id: 'guide',
		label: 'ガイドの手順（WP-NECO）',
		text: `${ task.title }\n${ task.steps
			.map( ( step: any, i: number ) => `${ i + 1 }. ${ step.text }` )
			.join( '\n' ) }`,
		on: true,
	};
}
