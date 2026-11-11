import { Wllama, LoggerWithoutDebug } from './wllama.mjs';

const TAG = '<|plamo:tag|>';
const MESSAGE = '<|plamo:msg|>';
const LANGUAGE = '<|plamo:key|>lang<|plamo:val|>';
const STOP = [TAG, '<|plamo:bos|>'];
const MAX_CHARS = 480;
let model;

async function loadModel(url, signal, report) {
    if (model) return model;
    if (!globalThis.isSecureContext) {
        throw new Error('WordPressの管理画面をHTTPSで開いてください。ローカル検証ではlocalhostを使用できます。');
    }
    if (!navigator.storage?.getDirectory) {
        throw new Error('ブラウザにモデルを保存できません。ChromeまたはEdgeの通常ウィンドウでお試しください。');
    }
    report('PLaMo 3 Translate 0.8Bを準備しています…');
    const engine = new Wllama(
        { default: new URL('./wllama.wasm', import.meta.url).href },
        { allowOffline: true, logger: LoggerWithoutDebug }
    );
    engine.setCompat(null);
    try {
        await engine.loadModelFromUrl(url, {
            n_ctx: 4096, n_parallel: 1, ctx_shift: false,
            log_level: 3,
            signal,
            progressCallback: ({ loaded, total }) => {
                report(total && loaded >= total
                    ? 'モデルを読み込んでいます…'
                    : 'モデルを取得しています… ' + (total ? Math.round(100 * loaded / total) + '%' : ''));
            }
        });
        signal.throwIfAborted();
        model = engine;
        return model;
    } catch (error) {
        await engine.exit().catch(() => {});
        throw error;
    }
}

function splitText(text, locale) {
    const sentences = typeof Intl.Segmenter === 'function'
        ? Array.from(new Intl.Segmenter(locale, { granularity: 'sentence' }).segment(text), part => part.segment)
        : [text];
    const parts = [];
    let current = [];
    for (const sentence of sentences) {
        const chars = Array.from(sentence);
        if (current.length && current.length + chars.length > MAX_CHARS) {
            parts.push(current.join('').trim());
            current = [];
        }
        for (let offset = 0; offset < chars.length; offset += MAX_CHARS) {
            const chunk = chars.slice(offset, offset + MAX_CHARS);
            if (offset + MAX_CHARS < chars.length) {
                parts.push(chunk.join('').trim());
            } else {
                current.push(...chunk);
            }
        }
    }
    if (current.length) parts.push(current.join('').trim());
    return parts.filter(Boolean);
}

export async function translateArticle(plan, target, url, signal, report) {
    const engine = await loadModel(url, signal, report);
    const translations = [];
    const compact = /^(ja|zh-|th|km|my)/.test(target.code);
    for (const [index, text] of plan.segments.entries()) {
        signal.throwIfAborted();
        report('翻訳中 ' + (index + 1) + ' / ' + plan.segments.length);
        const translated = [];
        // PFML3 is the model's translation prompt format.
        for (const part of splitText(text, plan.source.code)) {
            const input = TAG + 'dataset' + MESSAGE + 'translation'
                + TAG + 'input' + LANGUAGE + plan.source.code + MESSAGE + part
                + TAG + 'output' + LANGUAGE + target.code + MESSAGE;
            const response = await engine.createCompletion({
                prompt: input, max_tokens: 1800, temperature: 0, stop: STOP, abortSignal: signal
            });
            signal.throwIfAborted();
            const choice = response.choices[0];
            const output = choice?.text.trim();
            if (!output || choice.finish_reason !== 'stop') {
                throw new Error('訳文を生成しきれませんでした（' + (index + 1) + '区間目）。原文を確認して再試行してください。');
            }
            translated.push(output);
        }
        translations.push(translated.join(compact ? '' : ' '));
    }
    return translations;
}
