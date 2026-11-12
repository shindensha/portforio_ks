/**
 * Sending to the AI: OpenAI / Anthropic / Gemini through the server, Ollama and other local
 * servers directly from this browser (design §7.7.1).
 */
import apiFetch from '@wordpress/api-fetch';

export interface ProviderInfo {
	id: 'openai' | 'anthropic' | 'gemini' | 'ollama';
	label: string;
	configured: boolean;
	model: string;
	consented: boolean;
	browser: boolean;
}

export interface AssistConfig {
	providers: ProviderInfo[];
	provider: string;
	ollamaUrl: string;
	maxChars: number;
	hourly: number;
	geminiFree: boolean;
	maxTurns: number;
	prompts: Record< string, string >;
	canManage: boolean;
	settingsUrl: string;
}

export interface Turn {
	role: 'user' | 'assistant';
	text: string;
}

declare global {
	interface Window {
		necoAssist?: AssistConfig;
	}
}

export const config: AssistConfig = window.necoAssist || {
	providers: [],
	provider: '',
	ollamaUrl: 'http://localhost:11434',
	maxChars: 12000,
	hourly: 30,
	geminiFree: true,
	maxTurns: 20,
	prompts: {},
	canManage: false,
	settingsUrl: '',
};

const TIMEOUT = 60000;

export function consent( provider: string ): Promise< unknown > {
	return apiFetch( {
		path: '/neco/v1/assist/consent',
		method: 'POST',
		data: { provider },
	} );
}

/**
 * Models installed on the local server.
 *
 * @param base Server URL.
 */
export async function ollamaModels( base: string ): Promise< string[] > {
	const res = await fetch( `${ base }/api/tags`, {
		credentials: 'omit',
	} );
	if ( ! res.ok ) {
		throw new Error( `HTTP ${ res.status }` );
	}
	const data = await res.json();
	return ( data?.models || [] )
		.map( ( m: { name?: string } ) => m?.name || '' )
		.filter( Boolean );
}

function errorText( error: any ): string {
	if ( error?.name === 'AbortError' ) {
		return 'AI の応答が 60 秒以内に返りませんでした。質問を短くするか、時間をおいて試してください。';
	}
	return error?.message || String( error );
}

/**
 * Send the conversation; the context goes in front of the latest question.
 *
 * @param provider Provider.
 * @param model    Model (local servers).
 * @param mode     Mode.
 * @param context  Confirmed context.
 * @param turns    Conversation, user last.
 */
export async function send(
	provider: ProviderInfo,
	model: string,
	mode: string,
	context: string,
	turns: Turn[]
): Promise< string > {
	if ( ! provider.browser ) {
		try {
			const res = ( await apiFetch( {
				path: '/neco/v1/assist/chat',
				method: 'POST',
				data: { provider: provider.id, mode, context, messages: turns },
			} ) ) as { text: string };
			return res.text;
		} catch ( error ) {
			throw new Error( errorText( error ) );
		}
	}

	// Local server: count against the hourly limit first, then call it directly.
	try {
		await apiFetch( {
			path: '/neco/v1/assist/usage',
			method: 'POST',
			data: { provider: provider.id },
		} );
	} catch ( error ) {
		throw new Error( errorText( error ) );
	}
	const messages = turns.map( ( t, i ) => ( {
		role: t.role,
		content:
			i === turns.length - 1 && context
				? `【文脈】\n${ context }\n\n【質問】\n${ t.text }`
				: t.text,
	} ) );
	const controller = new AbortController();
	let timer = 0;
	try {
		timer = window.setTimeout( () => controller.abort(), TIMEOUT );
		const res = await fetch( `${ config.ollamaUrl }/api/chat`, {
			method: 'POST',
			credentials: 'omit',
			headers: { 'Content-Type': 'application/json' },
			signal: controller.signal,
			body: JSON.stringify( {
				model,
				stream: false,
				messages: [
					{ role: 'system', content: config.prompts[ mode ] || '' },
					...messages,
				],
			} ),
		} );
		if ( ! res.ok ) {
			throw new Error(
				`ローカルの AI サーバーがエラーを返しました（${ res.status }）。`
			);
		}
		const data = await res.json();
		const text = String( data?.message?.content || '' );
		if ( ! text.trim() ) {
			throw new Error( 'AI から回答が返りませんでした。' );
		}
		return text;
	} catch ( error: any ) {
		if ( error instanceof TypeError ) {
			throw new Error(
				'ローカルの AI サーバーに接続できませんでした。起動しているか、このサイトのオリジンが許可されているか（Ollama は OLLAMA_ORIGINS）を確認してください。'
			);
		}
		throw new Error( errorText( error ) );
	} finally {
		window.clearTimeout( timer );
	}
}
