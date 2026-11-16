/**
 * Translation engines (design §7.5.1, §7.5.11). Same segments, placeholders and glossary for
 * both; only the inference differs (TranslationEngine).
 *
 * - "browser": PLaMo 3 Translate 0.8B (Q4_0) in this browser with wllama + WebGPU. The model is
 *   downloaded once from the official distribution and cached by the browser (about 548 MB).
 * - "local": PLaMo 3 Translate 8B on the editor's PC (llama-server, OpenAI-compatible API on
 *   127.0.0.1). The browser connects directly; WordPress is not involved.
 */
import { chunks } from './segment';

export interface Term {
	source: string;
	target: string;
	lang?: string;
	noTranslate?: boolean;
}

export interface TranslationEngine {
	id: 'browser' | 'local';
	load: (
		report: ( message: string ) => void,
		signal: AbortSignal
	) => Promise< void >;
	translate: (
		text: string,
		source: string,
		target: string,
		glossary: Term[],
		signal: AbortSignal
	) => Promise< string >;
}

const config = ( window as any ).necoTranslate || {};

/**
 * PLaMo language code from a Polylang slug / locale (lowercase, zh-hans / zh-hant).
 * @param slug
 * @param locale
 */
export function plamoLang( slug: string, locale = '' ): string {
	const value = ( slug || locale ).toLowerCase().replace( '_', '-' );
	if (
		value === 'zh' ||
		value === 'zh-cn' ||
		value === 'zh-sg' ||
		locale.toLowerCase() === 'zh_cn'
	) {
		return 'zh-hans';
	}
	if (
		value === 'zh-tw' ||
		value === 'zh-hk' ||
		locale.toLowerCase() === 'zh_tw'
	) {
		return 'zh-hant';
	}
	return value.split( '-' )[ 0 ];
}

/* ------------------------------------------------------------------ Browser (0.8B) */

const TAG = '<|plamo:tag|>';
const MESSAGE = '<|plamo:msg|>';
const LANGUAGE = '<|plamo:key|>lang<|plamo:val|>';
const STOP = [ TAG, '<|plamo:bos|>' ];

let browserModel: any = null;

/**
 * Loads the bundled wllama module. Some servers return the file with a type the browser does
 * not accept for a module (or block it); then its text is fetched and loaded from memory.
 *
 * @param url Module URL.
 */
export async function loadWllama( url: string ): Promise< any > {
	try {
		return await import( /* webpackIgnore: true */ url );
	} catch ( first ) {
		let response: Response;
		try {
			response = await fetch( url, { credentials: 'same-origin' } );
		} catch {
			throw new Error(
				`翻訳エンジンのファイルを取得できませんでした（${ url }）。通信環境か、サーバーのセキュリティ設定（WAF など）を確認してください。`
			);
		}
		if ( ! response.ok ) {
			throw new Error(
				`翻訳エンジンのファイルを取得できませんでした（HTTP ${ response.status }: ${ url }）。` +
					( response.status === 403
						? 'サーバーのセキュリティ設定（WAF など）で止められている可能性があります。'
						: 'プラグインのファイルがすべてアップロードされているか確認してください。' )
			);
		}
		const code = await response.text();
		const blob = URL.createObjectURL(
			new Blob( [ code ], { type: 'text/javascript' } )
		);
		try {
			return await import( /* webpackIgnore: true */ blob );
		} catch {
			throw new Error(
				`翻訳エンジンを読み込めませんでした（${
					( first as Error )?.message || url
				}）。サーバーのセキュリティ設定（Content-Security-Policy など）で止められている可能性があります。`
			);
		} finally {
			URL.revokeObjectURL( blob );
		}
	}
}

export const browserEngine: TranslationEngine = {
	id: 'browser',
	async load( report, signal ) {
		if ( browserModel ) {
			return;
		}
		if ( ! window.isSecureContext ) {
			throw new Error(
				'管理画面を HTTPS で開いてください（ローカルの検証では localhost も使えます）。'
			);
		}
		if ( ! ( navigator as any ).storage?.getDirectory ) {
			throw new Error(
				'ブラウザーにモデルを保存できません。Chrome または Edge の通常のウィンドウでお試しください。'
			);
		}
		report( '翻訳モデルを準備しています…' );
		const module = await loadWllama( config.wllama.module );
		const engine = new module.Wllama(
			{ default: config.wllama.wasm },
			{ allowOffline: true, logger: module.LoggerWithoutDebug }
		);
		engine.setCompat?.( null );
		try {
			await engine.loadModelFromUrl( config.modelUrl, {
				n_ctx: 4096,
				n_parallel: 1,
				ctx_shift: false,
				log_level: 3,
				signal,
				progressCallback: ( {
					loaded,
					total,
				}: {
					loaded: number;
					total: number;
				} ) =>
					report(
						total && loaded >= total
							? 'モデルを読み込んでいます…'
							: `モデルを取得しています… ${
									total
										? Math.round(
												( 100 * loaded ) / total
										  ) + '%'
										: ''
							  }`
					),
			} );
			signal.throwIfAborted();
			browserModel = engine;
		} catch ( error ) {
			await engine.exit?.().catch( () => {} );
			throw error;
		}
	},
	async translate( text, source, target, glossary, signal ) {
		const compact = /^(ja|zh|th|km|my)/.test( target );
		// Glossary terms with a translation are given as context in the prompt.
		const context = glossary
			.filter(
				( term ) =>
					term.target &&
					! term.noTranslate &&
					( ! term.lang || term.lang === target ) &&
					text.includes( term.source )
			)
			.map( ( term ) => `${ term.source } = ${ term.target }` )
			.join( '\n' );
		const out: string[] = [];
		for ( const part of chunks( text ) ) {
			const prompt =
				TAG +
				'dataset' +
				MESSAGE +
				'translation' +
				( context ? TAG + 'context' + MESSAGE + context : '' ) +
				TAG +
				'input' +
				LANGUAGE +
				source +
				MESSAGE +
				part +
				TAG +
				'output' +
				LANGUAGE +
				target +
				MESSAGE;
			const response = await browserModel.createCompletion( {
				prompt,
				max_tokens: 1800,
				temperature: 0,
				stop: STOP,
				abortSignal: signal,
			} );
			signal.throwIfAborted();
			const choice = response.choices?.[ 0 ];
			const output = choice?.text?.trim();
			if ( ! output || choice.finish_reason !== 'stop' ) {
				throw new Error(
					'訳文を最後まで生成できませんでした。原文を確認して再試行してください。'
				);
			}
			out.push( output );
		}
		return out.join( compact ? '' : ' ' );
	},
};

/* ------------------------------------------------------------------ Local server (8B) */

export const localEngine: TranslationEngine = {
	id: 'local',
	async load( report, signal ) {
		report( 'PC の翻訳サーバーに接続しています…' );
		const response = await fetch( `${ config.local?.localUrl }/v1/models`, {
			signal,
		} ).catch( () => null );
		if ( ! response || ! response.ok ) {
			throw new Error(
				'PC の翻訳サーバー（8B）に接続できません。サーバーが起動していること、CORS にこの管理画面のオリジンを指定していることを確認してください。'
			);
		}
	},
	async translate( text, source, target, glossary, signal ) {
		const terms = glossary
			.filter(
				( term ) =>
					term.target &&
					! term.noTranslate &&
					( ! term.lang || term.lang === target ) &&
					text.includes( term.source )
			)
			.map( ( term ) => ( {
				source: term.source,
				target: term.target,
			} ) );
		const out: string[] = [];
		for ( const part of chunks( text, 1500 ) ) {
			const response = await fetch(
				`${ config.local?.localUrl }/v1/chat/completions`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					signal,
					body: JSON.stringify( {
						model: 'plamo-3-translate',
						temperature: 0,
						messages: [ { role: 'user', content: part } ],
						chat_template_kwargs: {
							source_lang: source,
							target_lang: target,
							...( terms.length ? { glossary: terms } : {} ),
						},
					} ),
				}
			);
			if ( ! response.ok ) {
				throw new Error(
					`PC の翻訳サーバーがエラーを返しました（${ response.status }）。`
				);
			}
			const data = await response.json();
			const output = data?.choices?.[ 0 ]?.message?.content?.trim();
			if ( ! output ) {
				throw new Error(
					'PC の翻訳サーバーから訳文を受け取れませんでした。'
				);
			}
			out.push( output );
		}
		return out.join( /^(ja|zh)/.test( target ) ? '' : ' ' );
	},
};

export function engineFor( id: string ): TranslationEngine {
	return id === 'local' && config.local?.localEnabled
		? localEngine
		: browserEngine;
}

/** Keep the PC awake while translating (Screen Wake Lock, where supported). */
export async function keepAwake(): Promise< () => void > {
	try {
		const lock = await ( navigator as any ).wakeLock?.request( 'screen' );
		return () => lock?.release?.();
	} catch {
		return () => {};
	}
}
