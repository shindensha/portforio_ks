(function (wp, config) {
    'use strict';
    const { createElement: h, useEffect, useRef, useState } = wp.element;
    const { Button, Notice, SelectControl, Spinner } = wp.components;
    const { PluginSidebar, PluginSidebarMoreMenuItem } = wp.editor;
    const EDITOR = 'core/editor';

    function DraftTool() {
        const post = wp.data.useSelect(select => {
            const editor = select(EDITOR);
            return {
                id: editor.getCurrentPostId(),
                status: editor.getCurrentPostAttribute('status'),
                dirty: editor.isEditedPostDirty(),
                saving: editor.isSavingPost()
            };
        }, []);
        const [plan, setPlan] = useState(null);
        const [target, setTarget] = useState('');
        const [message, setMessage] = useState('');
        const [error, setError] = useState('');
        const [outcome, setOutcome] = useState(null);
        const [busy, setBusy] = useState(false);
        const [saving, setSaving] = useState(false);
        const active = useRef(null);
        const path = config.path + post.id;
        const canRead = config.hasPolylang && post.id && post.status !== 'auto-draft' && !post.dirty && !post.saving;

        useEffect(() => {
            if (!canRead) return;
            const request = new AbortController();
            wp.apiFetch({ path, signal: request.signal }).then(data => {
                if (request.signal.aborted) return;
                setPlan(data);
                setTarget(previous => data.targets.some(lang => lang.slug === previous)
                    ? previous : (data.targets.find(lang => lang.code === 'en') || data.targets[0])?.slug || '');
                setError('');
            }).catch(reason => {
                if (request.signal.aborted) return;
                setPlan(null);
                setError(reason.message || '記事を読み込めませんでした。');
            });
            return () => request.abort();
        }, [canRead, path]);

        useEffect(() => () => active.current?.abort(), []);

        async function create() {
            if (active.current || !canRead || !target) return;
            const request = new AbortController();
            active.current = request;
            setBusy(true);
            setError('');
            setOutcome(null);
            setMessage('保存済みの原文を確認しています…');
            try {
                const fresh = await wp.apiFetch({ path, signal: request.signal });
                const language = fresh.targets.find(item => item.slug === target);
                if (!language) throw new Error('翻訳先を選び直してください。');
                if (language.existing) {
                    setOutcome({ draft: language.existing, created: false });
                    return;
                }
                if (!fresh.segments.length) throw new Error('翻訳できる本文またはタイトルがありません。');
                const { translateArticle } = await import(config.module);
                request.signal.throwIfAborted();
                const texts = await translateArticle(fresh, language, config.model, request.signal, setMessage);
                if (wp.data.select(EDITOR).isEditedPostDirty()) {
                    throw new Error('編集中に原文が変更されました。保存してからもう一度翻訳してください。');
                }
                request.signal.throwIfAborted();
                setSaving(true);
                setMessage('翻訳下書きを保存し、原文と紐づけています…');
                const result = await wp.apiFetch({
                    path, method: 'POST',
                    data: { target, version: fresh.version, translations: texts }
                });
                setOutcome(result);
                setPlan({
                    ...fresh,
                    targets: fresh.targets.map(item => item.slug === target ? { ...item, existing: result.draft } : item)
                });
            } catch (reason) {
                if (request.signal.aborted) {
                    setMessage('翻訳をキャンセルしました。');
                } else {
                    setMessage('');
                    setError(reason.message || '翻訳に失敗しました。');
                }
            } finally {
                active.current = null;
                setSaving(false);
                setBusy(false);
            }
        }

        if (!config.hasPolylang) {
            return h(Notice, { status: 'warning', isDismissible: false },
                'Polylang 3.7 以降を有効にし、原文と翻訳先の言語を追加してください。');
        }
        const language = plan?.targets.find(item => item.slug === target);
        const notice = outcome || (language?.existing ? { draft: language.existing, created: false } : null);
        const hasNoTargets = canRead && plan && !plan.targets.length;
        return h('div', { style: { padding: '16px' } },
            !canRead && h('p', null, '原文の言語を指定し、記事を保存してから翻訳してください。'),
            canRead && !plan && !error && h(Spinner),
            error && h(Notice, { status: 'error', isDismissible: false }, error),
            plan && h('p', null, '原文の言語　' + plan.source.name),
            hasNoTargets && h('p', null, 'Polylangで翻訳先の言語を追加してください。'),
            !!plan?.targets.length && h(SelectControl, {
                label: '翻訳先', value: target, disabled: busy,
                options: plan.targets.map(item => ({ value: item.slug, label: item.name })),
                onChange: value => { setTarget(value); setOutcome(null); setError(''); setMessage(''); }
            }),
            plan?.skipped > 0 && h('p', null, '未対応ブロック、コードやショートコードを含む部分は原文のまま残ります。'),
            notice && h(Notice, { status: 'success', isDismissible: false },
                notice.created ? '原文と紐づけた翻訳下書きを作成しました。' : 'この言語の記事はすでに原文と紐づいています。',
                notice.draft.edit && h('p', null, h('a', { href: notice.draft.edit }, '翻訳記事を編集'))),
            !language?.existing && h(Button, {
                variant: 'primary', disabled: !canRead || !plan?.segments.length || !target || busy, onClick: create
            }, '翻訳下書きを作成'),
            busy && !saving && h(Button, { variant: 'tertiary', onClick: () => active.current?.abort() }, 'キャンセル'),
            busy && h(Spinner),
            h('p', { role: 'status' }, busy || !outcome ? message : ''),
            h('p', null, '初回のみモデルを約548 MB取得します。翻訳はブラウザ内で行い、訳文は確認できる下書きに保存します。')
        );
    }

    wp.plugins.registerPlugin('plamo3-drafts', {
        render: () => h(wp.element.Fragment, null,
            h(PluginSidebarMoreMenuItem, { target: 'translate-drafts', icon: 'translation' }, 'PLaMo 3 翻訳'),
            h(PluginSidebar, { name: 'translate-drafts', title: 'PLaMo 3 翻訳', icon: 'translation' }, h(DraftTool)))
    });
})(window.wp, window.plamo3Drafts);
