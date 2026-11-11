(function (wp, M) {
    'use strict';
    const { createElement: h, createPortal, Fragment, useState, useRef, useMemo, useEffect, useLayoutEffect } = wp.element;
    const { useBlockProps, InspectorControls } = wp.blockEditor;
    const { PanelBody, ToggleControl, TextControl } = wp.components;
    const { __ } = wp.i18n;
    const t = text => __(text, 'tablexcel');
    const address = p => M.columnName(p.c) + (p.r + 1);
    // Omit default styles so content saved by 1.0.0 continues to validate unchanged.
    const cellStyle = x => ({ backgroundColor: x.bg || undefined, color: x.color || undefined,
        textAlign: x.align, fontWeight: x.bold ? 700 : undefined,
        fontSize: x.fontSize || undefined, fontStyle: x.italic ? 'italic' : undefined,
        verticalAlign: x.vAlign !== 'middle' ? x.vAlign : undefined });

    function FontSizeControl({ value, mixed, selectionKey, onChange, onDone }) {
        const [draft, setDraft] = useState(mixed || !value ? '' : String(value));
        const dirty = useRef(false);
        useEffect(() => {
            setDraft(mixed || !value ? '' : String(value)); dirty.current = false;
        }, [value, mixed, selectionKey]);
        function commit() {
            if (!dirty.current) return;
            const size = draft === '' ? 0 : Math.min(M.MAX_FONT_SIZE, Math.max(M.MIN_FONT_SIZE, Math.round(Number(draft)) || M.MIN_FONT_SIZE));
            dirty.current = false; setDraft(size ? String(size) : ''); onChange(size);
        }
        return h('label', { className: 'tx-font-size' }, h('span', {}, t('文字サイズ')),
            h('input', { type: 'number', min: M.MIN_FONT_SIZE, max: M.MAX_FONT_SIZE, step: 1,
                value: draft, placeholder: mixed ? t('混在') : t('標準'), 'aria-label': t('フォントサイズ'),
                title: t('8〜96px。空欄で標準サイズに戻します。'),
                onChange: e => {
                    const raw = e.target.value, size = Number(raw);
                    setDraft(raw); dirty.current = true;
                    // Keep partially typed numbers intact; apply valid sizes immediately.
                    if (raw === '' || Number.isInteger(size) && size >= M.MIN_FONT_SIZE && size <= M.MAX_FONT_SIZE) onChange(raw === '' ? 0 : size);
                }, onBlur: commit, onKeyDownCapture: e => {
                    e.stopPropagation();
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    if (e.key === 'Enter') { e.preventDefault(); commit(); onDone(); }
                } }), h('span', { className: 'tx-font-unit' }, 'px'));
    }

    function Edit({ attributes, setAttributes }) {
        const normalized = useMemo(() => M.normalize(attributes.data), [attributes.data]);
        const [preview, setPreview] = useState(null);
        const data = preview || normalized;
        const [selection, setSelection] = useState({ a: { r: 0, c: 0 }, b: { r: 0, c: 0 } });
        const [editing, setEditing] = useState(null);
        const [resizeInfo, setResizeInfo] = useState(null);
        const [message, setMessage] = useState('');
        const gridRef = useRef(null), inputRef = useRef(null), dataRef = useRef(data);
        const selectionRef = useRef(selection), dragRef = useRef(null), resizeRef = useRef(null);
        const frameRef = useRef(null), lastPoint = useRef(null), editInitial = useRef('');
        const editingRef = useRef(null), composingRef = useRef(false), compositionCell = useRef(null), compositionEnded = useRef(0);
        const helpId = useRef('tx-help-' + Math.random().toString(36).slice(2));
        dataRef.current = data; selectionRef.current = selection;
        const box = M.range(data, selection.a, selection.b);
        const active = M.owner(data, selection.a.r, selection.a.c);
        const chosen = M.selected(data, box);
        const hasMerge = chosen.some(({ cell }) => cell.rowspan > 1 || cell.colspan > 1);
        const rangeName = address({ r: box.r0, c: box.c0 }) + (box.r0 !== box.r1 || box.c0 !== box.c1 ? ':' + address({ r: box.r1, c: box.c1 }) : '');
        const width = data.widths.reduce((a, b) => a + b, 0);

        function apply(next) { dataRef.current = next; setAttributes({ data: next }); setMessage(''); }
        function choose(a, b = a) {
            finishEditing();
            const d = dataRef.current;
            const safe = p => ({ r: Math.max(0, Math.min(p.r, d.heights.length - 1)), c: Math.max(0, Math.min(p.c, d.widths.length - 1)) });
            const next = { a: safe(a), b: safe(b) };
            selectionRef.current = next; setSelection(next);
            if (inputRef.current && !composingRef.current) inputRef.current.value = '';
        }
        function focusGrid() { if (inputRef.current) inputRef.current.focus({ preventScroll: true }); }
        function currentBox() { const s = selectionRef.current; return M.range(dataRef.current, s.a, s.b); }
        function format(props) { apply(M.patch(dataRef.current, currentBox(), props)); }
        function writeText(point, value) {
            const d = dataRef.current;
            if (M.owner(d, point.r, point.c).cell.text === value) return;
            apply(M.patch(d, M.range(d, point), { text: value }));
        }
        function startNativeEdit() {
            if (editingRef.current) return;
            const s = selectionRef.current, x = M.owner(dataRef.current, s.a.r, s.a.c);
            editInitial.current = x.cell.text;
            const point = { r: x.r, c: x.c };
            const next = { a: point, b: point };
            selectionRef.current = next; setSelection(next);
            editingRef.current = point; setEditing(point);
        }
        function beginEdit(value) {
            if (composingRef.current) return;
            if (!editingRef.current) startNativeEdit();
            const input = inputRef.current;
            if (!input) return;
            input.value = value === undefined ? M.owner(dataRef.current, editingRef.current.r, editingRef.current.c).cell.text : value;
            focusGrid(); input.setSelectionRange(input.value.length, input.value.length);
            if (value !== undefined) writeText(editingRef.current, input.value);
        }
        function finishEditing(cancel = false) {
            if (!editingRef.current) return;
            const point = editingRef.current;
            writeText(point, cancel ? editInitial.current : inputRef.current.value);
            editingRef.current = null; setEditing(null);
            if (!composingRef.current && inputRef.current) inputRef.current.value = '';
        }
        function inputText(e) {
            e.stopPropagation();
            startNativeEdit();
            if (!composingRef.current && !e.nativeEvent.isComposing) writeText(editingRef.current, e.currentTarget.value);
        }
        function startComposition(e) {
            e.stopPropagation(); composingRef.current = true;
            startNativeEdit(); compositionCell.current = editingRef.current;
        }
        function endComposition(e) {
            e.stopPropagation(); composingRef.current = false; compositionEnded.current = Date.now();
            const point = compositionCell.current || editingRef.current;
            if (point) writeText(point, e.currentTarget.value);
            compositionCell.current = null;
            if (!editingRef.current) e.currentTarget.value = '';
        }
        function positionInput() {
            const grid = gridRef.current, input = inputRef.current;
            if (!grid || !input) return;
            const point = M.owner(dataRef.current, selectionRef.current.a.r, selectionRef.current.a.c);
            const td = grid.querySelector('[data-row="' + point.r + '"][data-col="' + point.c + '"]');
            if (!td) return;
            const rect = td.getBoundingClientRect(), parent = grid.getBoundingClientRect();
            input.style.left = rect.left - parent.left + grid.scrollLeft - grid.clientLeft + 'px';
            input.style.top = rect.top - parent.top + grid.scrollTop - grid.clientTop + 'px';
            input.style.width = rect.width + 'px'; input.style.height = rect.height + 'px';
            const style = grid.ownerDocument.defaultView.getComputedStyle(td);
            for (const key of ['fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'color', 'backgroundColor', 'textAlign']) input.style[key] = style[key];
        }
        // The same native textarea remains mounted and focused through the first
        // IME composition. Never rewrite its value or caret during composition.
        useLayoutEffect(positionInput, [data, selection, editing]);
        useEffect(() => {
            const grid = gridRef.current;
            const Observer = grid && grid.ownerDocument.defaultView.ResizeObserver;
            if (!Observer) return undefined;
            const observer = new Observer(positionInput);
            observer.observe(grid); observer.observe(grid.querySelector('table'));
            return () => observer.disconnect();
        }, []);
        function stopFrame() {
            const grid = gridRef.current;
            if (frameRef.current !== null && grid) grid.ownerDocument.defaultView.cancelAnimationFrame(frameRef.current);
            frameRef.current = null;
        }
        function finishPointer(event) {
            const resize = resizeRef.current;
            if (resize) { resizeRef.current = null; apply(dataRef.current); setPreview(null); setResizeInfo(null); }
            dragRef.current = null; lastPoint.current = null; stopFrame();
            const grid = gridRef.current;
            if (grid && event && grid.hasPointerCapture && grid.hasPointerCapture(event.pointerId)) grid.releasePointerCapture(event.pointerId);
        }
        useEffect(() => {
            const grid = gridRef.current;
            if (!grid) return undefined;
            const doc = grid.ownerDocument;
            // Document listeners also end a drag when a pointer is released outside the table.
            const end = event => finishPointer(event);
            doc.addEventListener('pointerup', end); doc.addEventListener('pointercancel', end);
            const blur = () => finishPointer();
            doc.defaultView.addEventListener('blur', blur);
            return () => {
                doc.removeEventListener('pointerup', end); doc.removeEventListener('pointercancel', end);
                doc.defaultView.removeEventListener('blur', blur); stopFrame();
            };
        }, []);
        function extendAt(x, y) {
            const grid = gridRef.current;
            if (!grid || !dragRef.current) return;
            const rect = grid.getBoundingClientRect();
            const node = grid.ownerDocument.elementFromPoint(Math.max(rect.left + 42, Math.min(rect.right - 12, x)), Math.max(rect.top + 36, Math.min(rect.bottom - 12, y)));
            const td = node && node.closest('[data-tx-cell]');
            if (td && grid.contains(td)) choose(dragRef.current.a, { r: Number(td.dataset.row), c: Number(td.dataset.col) });
        }
        function autoScroll() {
            if (!dragRef.current || !lastPoint.current || !gridRef.current) { frameRef.current = null; return; }
            const grid = gridRef.current, rect = grid.getBoundingClientRect(), p = lastPoint.current;
            const dx = p.x > rect.right - 32 ? 16 : p.x < rect.left + 54 ? -16 : 0;
            const dy = p.y > rect.bottom - 32 ? 14 : p.y < rect.top + 48 ? -14 : 0;
            if (dx || dy) { grid.scrollLeft += dx; grid.scrollTop += dy; extendAt(p.x, p.y); }
            frameRef.current = grid.ownerDocument.defaultView.requestAnimationFrame(autoScroll);
        }
        function startSelection(event, r, c) {
            if (event.button !== 0 || (event.target.tagName === 'TEXTAREA')) return;
            event.preventDefault(); event.stopPropagation();
            if (composingRef.current && inputRef.current) inputRef.current.blur();
            const point = { r, c }, a = event.shiftKey ? selectionRef.current.a : point;
            choose(a, point); focusGrid();
            dragRef.current = { a, pointerId: event.pointerId };
            lastPoint.current = { x: event.clientX, y: event.clientY };
            // Touch users can scroll with one finger; Shift+tap or headers extend selection.
            if (event.pointerType !== 'touch') {
                gridRef.current.setPointerCapture(event.pointerId);
                stopFrame(); frameRef.current = gridRef.current.ownerDocument.defaultView.requestAnimationFrame(autoScroll);
            } else dragRef.current = null;
        }
        function pointerMove(event) {
            const res = resizeRef.current;
            if (res) {
                event.preventDefault();
                const delta = (res.axis === 'col' ? event.clientX : event.clientY) - res.start;
                const next = M.resize(res.base, res.axis, res.index, res.size + delta);
                dataRef.current = next; setPreview(next);
                setResizeInfo({ axis: res.axis, index: res.index, size: (res.axis === 'col' ? next.widths : next.heights)[res.index], x: event.clientX, y: event.clientY }); return;
            }
            if (!dragRef.current) return;
            lastPoint.current = { x: event.clientX, y: event.clientY };
            extendAt(event.clientX, event.clientY);
        }
        function doubleClick(event) {
            if (event.target.tagName === 'TEXTAREA') return;
            const grid = gridRef.current, node = grid.ownerDocument.elementFromPoint(event.clientX, event.clientY);
            const td = node && node.closest('[data-tx-cell]');
            if (td && grid.contains(td)) {
                event.preventDefault(); event.stopPropagation();
                choose({ r: Number(td.dataset.row), c: Number(td.dataset.col) }); beginEdit();
            }
        }
        function startResize(event, axis, index) {
            if (event.button !== 0) return;
            event.preventDefault(); event.stopPropagation(); finishEditing(); focusGrid();
            const d = dataRef.current;
            resizeRef.current = { axis, index, base: d, start: axis === 'col' ? event.clientX : event.clientY, size: (axis === 'col' ? d.widths : d.heights)[index] };
            setResizeInfo({ axis, index, size: resizeRef.current.size, x: event.clientX, y: event.clientY });
            gridRef.current.setPointerCapture(event.pointerId);
        }
        function resizeHandle(axis, index, value) {
            return h('span', {
                className: 'tx-resize tx-resize-' + axis, role: 'separator', tabIndex: 0,
                'aria-label': axis === 'col' ? M.columnName(index) + t('列の幅') : (index + 1) + t('行目の高さ'),
                'aria-orientation': axis === 'col' ? 'vertical' : 'horizontal',
                'aria-valuemin': axis === 'col' ? 48 : 28, 'aria-valuemax': axis === 'col' ? 1200 : 800, 'aria-valuenow': value,
                onPointerDown: e => startResize(e, axis, index),
                onDoubleClick: e => { e.preventDefault(); e.stopPropagation(); apply(M.resize(dataRef.current, axis, index, axis === 'col' ? 160 : 44)); },
                onKeyDown: e => {
                    const keys = axis === 'col' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
                    if (!keys.includes(e.key)) return;
                    e.preventDefault(); e.stopPropagation(); apply(M.resize(dataRef.current, axis, index, value + (e.key === keys[0] ? -8 : 8)));
                }
            });
        }
        function navigate(key, shift, tab) {
            const d = dataRef.current, s = selectionRef.current;
            const p = M.owner(d, shift ? s.b.r : s.a.r, shift ? s.b.c : s.a.c);
            let r = p.r, c = p.c;
            if (key === 'ArrowRight') c += p.cell.colspan;
            if (key === 'ArrowLeft') c--;
            if (key === 'ArrowDown') r += p.cell.rowspan;
            if (key === 'ArrowUp') r--;
            if (tab) {
                let index = p.r * d.widths.length + p.c;
                do { index += tab; } while (index >= 0 && index < d.heights.length * d.widths.length && !d.cells[Math.floor(index / d.widths.length)][index % d.widths.length]);
                if (index < 0 || index >= d.heights.length * d.widths.length) return;
                r = Math.floor(index / d.widths.length); c = index % d.widths.length;
            }
            const next = { r: Math.max(0, Math.min(r, d.heights.length - 1)), c: Math.max(0, Math.min(c, d.widths.length - 1)) };
            const target = M.owner(d, next.r, next.c);
            const destination = shift ? next : { r: target.r, c: target.c };
            choose(shift ? s.a : destination, destination); focusGrid();
            const node = gridRef.current.querySelector('[data-row="' + target.r + '"][data-col="' + target.c + '"]');
            if (node) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        function keyDown(e) {
            if (e.target !== gridRef.current && e.target !== inputRef.current) return;
            const mod = e.ctrlKey || e.metaKey;
            // Keep WordPress undo/redo available when navigating the table.
            if (mod && ['z', 'y'].includes(e.key.toLowerCase()) && !editingRef.current && !composingRef.current) return;
            e.stopPropagation();
            if (composingRef.current || e.isComposing || e.nativeEvent && e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === 'Enter' && Date.now() - compositionEnded.current < 50) { e.preventDefault(); return; }
            const edit = editingRef.current;
            if (edit && e.key === 'Enter' && e.altKey) {
                e.preventDefault();
                const input = inputRef.current;
                input.setRangeText('\n', input.selectionStart, input.selectionEnd, 'end');
                writeText(edit, input.value); return;
            }
            if (edit && mod && e.key.toLowerCase() === 'a') return;
            if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); e.stopPropagation(); choose({ r: 0, c: 0 }, { r: data.heights.length - 1, c: data.widths.length - 1 }); return; }
            if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); e.stopPropagation(); format({ bold: !active.cell.bold }); return; }
            if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); e.stopPropagation(); format({ italic: !chosen.every(x => x.cell.italic) }); return; }
            if (mod || e.altKey) return;
            if (e.key.startsWith('Arrow')) {
                e.preventDefault(); finishEditing(); navigate(e.key, e.shiftKey);
            } else if (e.key === 'Tab') { e.preventDefault(); finishEditing(); navigate('', false, e.shiftKey ? -1 : 1); }
            else if (e.key === 'F2') { e.preventDefault(); beginEdit(); }
            else if (e.key === 'Enter') {
                if (edit && e.shiftKey) return;
                if (edit) { e.preventDefault(); finishEditing(); navigate('ArrowDown', false); }
                else { e.preventDefault(); beginEdit(); }
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && !edit) { e.preventDefault(); format({ text: '' }); }
            else if (e.key === 'Escape') { e.preventDefault(); finishEditing(true); choose(selectionRef.current.a); focusGrid(); }
            else if (e.key.length === 1 && e.target === gridRef.current) { e.preventDefault(); beginEdit(e.key); }
        }
        function copy(e, cut) {
            if (e.target === inputRef.current && editingRef.current) { e.stopPropagation(); return; }
            if ((e.target !== gridRef.current && e.target !== inputRef.current) || !e.clipboardData) return;
            e.preventDefault(); e.stopPropagation(); e.clipboardData.setData('text/plain', M.copy(dataRef.current, currentBox()));
            if (cut) format({ text: '' });
        }
        function paste(e) {
            if (e.target === inputRef.current && editingRef.current) { e.stopPropagation(); return; }
            if ((e.target !== gridRef.current && e.target !== inputRef.current) || !e.clipboardData) return;
            e.preventDefault(); e.stopPropagation();
            try {
                const text = e.clipboardData.getData('text/plain');
                if (text.length > 2000000) throw new Error('PASTE_LIMIT');
                const matrix = M.parseTSV(text), b = currentBox();
                if (matrix.length === 1 && matrix[0].length === 1) format({ text: matrix[0][0] });
                else {
                    const next = M.paste(dataRef.current, { r: b.r0, c: b.c0 }, matrix);
                    apply(next); choose({ r: b.r0, c: b.c0 }, { r: b.r0 + matrix.length - 1, c: b.c0 + Math.max(...matrix.map(row => row.length)) - 1 });
                }
            } catch (error) { setMessage(t('貼り付けできませんでした。上限は200行・50列、クリップボードは2MBです。')); }
        }
        function structure(axis, action, after) {
            const b = currentBox(), d = dataRef.current, start = axis === 'row' ? b.r0 : b.c0, end = axis === 'row' ? b.r1 : b.c1;
            const next = action === 'insert' ? M.insert(d, axis, after ? end + 1 : start) : M.remove(d, axis, start, end - start + 1);
            apply(next); choose({ r: Math.min(b.r0, next.heights.length - 1), c: Math.min(b.c0, next.widths.length - 1) }); focusGrid();
        }
        const button = (label, onClick, options = {}) => h('button', { type: 'button', className: 'tx-button' + (options.active ? ' is-active' : ''),
            title: options.title || label, 'aria-label': label, 'aria-pressed': options.active === undefined ? undefined : options.active,
            disabled: options.disabled, onMouseDown: e => e.preventDefault(), onClick, ...options.props }, options.content || label);
        function colorControl(key, label, fallback) {
            const mixed = chosen.some(x => x.cell[key] !== active.cell[key]);
            return h('div', { className: 'tx-color-control' }, h('label', {},
                h('input', { type: 'color', value: active.cell[key] || fallback, 'aria-label': label,
                    title: mixed ? label + t('（複数の色が選択されています）') : label,
                    onChange: e => format({ [key]: e.target.value }) }), h('span', {}, label)),
                button(label + t('をリセット'), () => format({ [key]: '' }), { content: '×', title: label + t('をリセット') }));
        }
        const blockProps = useBlockProps({ className: 'tx-editor', style: { width: width + 40 } });
        return h(Fragment, {},
            h(InspectorControls, {}, h(PanelBody, { title: t('テーブル設定'), initialOpen: true },
                h(ToggleControl, { label: t('先頭行を見出しにする'), checked: attributes.headerRow, onChange: headerRow => setAttributes({ headerRow }),
                    help: t('結合セルの見出しは列グループとして出力します。') }),
                h(TextControl, { label: t('キャプション'), value: attributes.caption, onChange: caption => setAttributes({ caption }) }),
                h('p', {}, t('最大200行・50列。行の高さは最小の高さで、文字が多いと内容に合わせて広がります。')))),
            h('div', blockProps,
                h('div', { className: 'tx-topbar' }, h('div', { className: 'tx-brand' }, h('span', { 'aria-hidden': true, className: 'tx-brand-icon' }, '▦'), 'Tablexcel'),
                    h('span', { className: 'tx-dimensions' }, data.heights.length + t('行') + ' × ' + data.widths.length + t('列'))),
                h('div', { className: 'tx-toolbar', role: 'group', 'aria-label': t('セルの書式') },
                    button(t('セルを結合'), () => {
                        try { apply(M.merge(dataRef.current, currentBox())); focusGrid(); }
                        catch (error) { setMessage(t('結合後の文字数が20,000文字を超えるため結合できません。文字数を減らしてからお試しください。')); }
                    }, { disabled: chosen.length < 2 }),
                    button(t('結合を解除'), () => { apply(M.split(dataRef.current, currentBox())); focusGrid(); }, { disabled: !hasMerge }),
                    h('span', { className: 'tx-divider', 'aria-hidden': true }),
                    colorControl('bg', t('背景色'), '#ffffff'), colorControl('color', t('文字色'), '#172b3a')),
                h('div', { className: 'tx-toolbar tx-text-toolbar', role: 'group', 'aria-label': t('文字と配置') },
                    h(FontSizeControl, { value: active.cell.fontSize, mixed: chosen.some(x => x.cell.fontSize !== active.cell.fontSize), selectionKey: rangeName,
                        onChange: fontSize => format({ fontSize }), onDone: focusGrid }),
                    h('span', { className: 'tx-divider', 'aria-hidden': true }),
                    button(t('太字'), () => format({ bold: !active.cell.bold }), { active: active.cell.bold, content: h('strong', {}, 'B') }),
                    button(t('斜字'), () => format({ italic: !chosen.every(x => x.cell.italic) }), { active: chosen.every(x => x.cell.italic), content: h('em', {}, 'I') }),
                    h('span', { className: 'tx-divider', 'aria-hidden': true }),
                    ...['left', 'center', 'right'].map((align, i) => button([t('左揃え'), t('中央揃え'), t('右揃え')][i], () => format({ align }),
                        { active: active.cell.align === align, content: h('span', { className: 'tx-align-icon', 'aria-hidden': true }, h('i'), h('i'), h('i')),
                            props: { key: align, className: 'tx-button tx-align-' + align + (active.cell.align === align ? ' is-active' : '') } })),
                    h('span', { className: 'tx-divider', 'aria-hidden': true }),
                    ...['top', 'middle', 'bottom'].map((vAlign, i) => button([t('上揃え'), t('上下中央揃え'), t('下揃え')][i], () => format({ vAlign }),
                        { active: chosen.every(x => x.cell.vAlign === vAlign),
                            content: h('span', { className: 'tx-valign-icon', 'aria-hidden': true }, h('i'), h('i')),
                            props: { key: vAlign, className: 'tx-button tx-valign-' + vAlign + (chosen.every(x => x.cell.vAlign === vAlign) ? ' is-active' : '') } }))),
                h('div', { className: 'tx-structure', role: 'group', 'aria-label': t('行と列の操作') },
                    button(t('上に行'), () => structure('row', 'insert', false), { disabled: data.heights.length >= M.MAX_ROWS }),
                    button(t('下に行'), () => structure('row', 'insert', true), { disabled: data.heights.length >= M.MAX_ROWS }),
                    button(t('左に列'), () => structure('col', 'insert', false), { disabled: data.widths.length >= M.MAX_COLS }),
                    button(t('右に列'), () => structure('col', 'insert', true), { disabled: data.widths.length >= M.MAX_COLS }),
                    h('span', { className: 'tx-divider', 'aria-hidden': true }),
                    button(t('選択行を削除'), () => structure('row', 'remove'), { disabled: box.r1 - box.r0 + 1 >= data.heights.length }),
                    button(t('選択列を削除'), () => structure('col', 'remove'), { disabled: box.c1 - box.c0 + 1 >= data.widths.length })),
                h('div', { className: 'tx-formula' }, h('output', { className: 'tx-address', 'aria-label': t('選択範囲') }, rangeName),
                    h('span', { className: 'tx-formula-label', 'aria-hidden': true }, 'fx'),
                    h('input', { type: 'text', 'aria-label': t('アクティブセルの内容'), value: active.cell.text, maxLength: M.MAX_TEXT,
                        placeholder: t('セルの内容を入力…'), onChange: e => {
                            const x = M.owner(dataRef.current, selectionRef.current.a.r, selectionRef.current.a.c);
                            apply(M.patch(dataRef.current, M.range(dataRef.current, x), { text: e.target.value }));
                        }, onKeyDownCapture: e => {
                            e.stopPropagation();
                            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                            if (e.key === 'Enter') { e.preventDefault(); focusGrid(); }
                        } })),
                h('div', { className: 'tx-grid-scroll', ref: gridRef, tabIndex: 0, role: 'group', 'aria-roledescription': t('編集可能な表'),
                    'aria-label': t('Tablexcel テーブル編集'), 'aria-describedby': helpId.current,
                    onPointerMove: pointerMove, onPointerUp: finishPointer, onLostPointerCapture: finishPointer, onDoubleClick: doubleClick,
                    onFocus: e => { if (e.target === gridRef.current) focusGrid(); },
                    onKeyDownCapture: keyDown, onCopy: e => copy(e, false), onCut: e => copy(e, true), onPaste: paste },
                    h('table', { className: 'tx-grid', role: 'grid', 'aria-label': attributes.caption || t('テーブル'),
                        'aria-rowcount': data.heights.length + 1, 'aria-colcount': data.widths.length + 1, style: { width: width + 38, minWidth: width + 38 } },
                        h('colgroup', {}, h('col', { style: { width: 38 } }), ...data.widths.map((w, c) => h('col', { key: c, style: { width: w } }))),
                        h('thead', {}, h('tr', {}, h('th', { className: 'tx-corner' }, button(t('すべてのセルを選択'), () => { choose({ r: 0, c: 0 }, { r: data.heights.length - 1, c: data.widths.length - 1 }); focusGrid(); }, { content: '◢' })),
                            ...data.widths.map((w, c) => h('th', { key: c, className: 'tx-col-heading', scope: 'col' },
                                h('button', { type: 'button', onClick: e => {
                                    choose(e.shiftKey ? { r: 0, c: selectionRef.current.a.c } : { r: 0, c }, { r: data.heights.length - 1, c }); focusGrid();
                                }, 'aria-label': M.columnName(c) + t('列を選択') }, M.columnName(c)), resizeHandle('col', c, w))))),
                        h('tbody', {}, ...data.cells.map((row, r) => h('tr', { key: r, style: { height: data.heights[r] } },
                            h('th', { className: 'tx-row-heading', scope: 'row' }, h('button', { type: 'button', onClick: e => {
                                choose(e.shiftKey ? { r: selectionRef.current.a.r, c: 0 } : { r, c: 0 }, { r, c: data.widths.length - 1 }); focusGrid();
                            }, 'aria-label': (r + 1) + t('行目を選択') }, r + 1), resizeHandle('row', r, data.heights[r])),
                            ...row.map((x, c) => {
                                if (!x) return null;
                                const selected = r <= box.r1 && r + x.rowspan - 1 >= box.r0 && c <= box.c1 && c + x.colspan - 1 >= box.c0;
                                const current = active.r === r && active.c === c;
                                const classes = ['tx-cell', selected ? 'is-selected' : '', current ? 'is-current' : '', attributes.headerRow && r === 0 ? 'is-header' : '',
                                    selected && r === box.r0 ? 'tx-edge-top' : '', selected && c === box.c0 ? 'tx-edge-left' : '',
                                    selected && r + x.rowspan - 1 === box.r1 ? 'tx-edge-bottom' : '', selected && c + x.colspan - 1 === box.c1 ? 'tx-edge-right' : ''].filter(Boolean).join(' ');
                                return h('td', { key: c, className: classes, rowSpan: x.rowspan, colSpan: x.colspan, style: cellStyle(x),
                                    'data-tx-cell': true, 'data-row': r, 'data-col': c, role: 'gridcell', 'aria-selected': selected,
                                    'aria-label': address({ r, c }) + (x.text ? ': ' + x.text : ''),
                                    onPointerDown: e => startSelection(e, r, c) }, h('div', { className: 'tx-cell-value' }, x.text || '\u00a0'));
                            }))))),
                    h('textarea', { ref: inputRef, className: 'tx-cell-input' + (editing ? ' is-editing' : ''), defaultValue: '', maxLength: M.MAX_TEXT, tabIndex: -1,
                        'aria-label': address(active) + t('を編集'), 'aria-describedby': helpId.current,
                        onInput: inputText, onBlur: () => finishEditing(), onBeforeInputCapture: e => e.stopPropagation(),
                        onCompositionStartCapture: startComposition, onCompositionUpdateCapture: e => e.stopPropagation(), onCompositionEndCapture: endComposition })),
                h('div', { className: 'tx-status' }, h('span', { 'aria-live': 'polite' }, rangeName + ' · ' + chosen.length + t('セルを選択')),
                    h('span', {}, resizeInfo ? (resizeInfo.axis === 'col' ? t('列幅') : t('行の高さ')) + ': ' + resizeInfo.size + ' px' : t('列・行見出しの境界をドラッグしてサイズ変更'))),
                message && h('p', { className: 'tx-notice', role: 'alert' }, message),
                h('p', { className: 'tx-help', id: helpId.current }, t('ドラッグで範囲選択 / Shift＋クリック・矢印で拡張 / ダブルクリック・Enterで編集 / Ctrl・⌘＋C/Vでコピー・貼り付け')),
                h('label', { className: 'tx-caption-field' }, h('span', {}, t('キャプション')), h('input', { type: 'text', value: attributes.caption,
                    placeholder: t('表の説明（任意）'), onChange: e => setAttributes({ caption: e.target.value }) }))),
            resizeInfo && gridRef.current && createPortal(h('output', { className: 'tx-resize-feedback', 'aria-label': t('サイズ変更中'),
                style: { left: Math.max(4, Math.min(resizeInfo.x + 14, gridRef.current.ownerDocument.defaultView.innerWidth - 160)),
                    top: Math.max(4, Math.min(resizeInfo.y + 14, gridRef.current.ownerDocument.defaultView.innerHeight - 44)) } },
                (resizeInfo.axis === 'col' ? M.columnName(resizeInfo.index) + t('列の幅') : (resizeInfo.index + 1) + t('行目の高さ')) + ': ' + resizeInfo.size + ' px'), gridRef.current.ownerDocument.body)
        );
    }

    function Save({ attributes }) {
        const data = M.normalize(attributes.data), width = data.widths.reduce((a, b) => a + b, 0);
        const blockProps = useBlockProps.save({ className: 'tx-table-block' });
        return h('figure', blockProps,
            h('div', { className: 'tx-table-scroll', role: 'region', tabIndex: 0,
                'aria-label': attributes.caption || t('横スクロールできるテーブル') },
                h('table', { className: 'tx-table', style: { width: width, minWidth: width } },
                    attributes.caption ? h('caption', { className: 'tx-table-caption' }, attributes.caption) : null,
                    h('colgroup', {}, ...data.widths.map((w, c) => h('col', { key: c, style: { width: w } }))),
                    // Keep a single row group: merged cells can cross the first row.
                    h('tbody', {}, ...data.cells.map((row, r) => h('tr', { key: r, style: { height: data.heights[r] } },
                        ...row.map((x, c) => x ? h(attributes.headerRow && r === 0 ? 'th' : 'td', {
                            key: c, rowSpan: x.rowspan > 1 ? x.rowspan : undefined, colSpan: x.colspan > 1 ? x.colspan : undefined,
                            scope: attributes.headerRow && r === 0 ? (x.colspan > 1 ? 'colgroup' : 'col') : undefined,
                            style: cellStyle(x)
                        }, x.text) : null)))))));
    }

    wp.blocks.registerBlockType('tablexcel/table', { apiVersion: 3,
        title: t('Tablexcel テーブル'), category: 'text', icon: 'editor-table',
        description: t('Excelのように範囲選択・結合・配色・サイズ変更ができるテーブル。'),
        keywords: ['table', 'excel', t('表')],
        attributes: { data: { type: 'object', default: {} }, caption: { type: 'string', default: '' }, headerRow: { type: 'boolean', default: false } },
        supports: { html: false, align: ['wide', 'full'] }, edit: Edit, save: Save,
        transforms: { from: [{ type: 'block', blocks: ['core/table'],
            isMatch: source => {
                try {
                    const rows = [...(source.head || []), ...(source.body || []), ...(source.foot || [])];
                    M.fromRows(rows.map(row => (row.cells || []).map(x => ({ rowspan: x.rowspan, colspan: x.colspan }))));
                    return true;
                } catch (error) { return false; }
            }, transform: source => {
            const rows = [...(source.head || []), ...(source.body || []), ...(source.foot || [])];
            const decode = html => {
                const doc = new DOMParser().parseFromString(String(html || '').replace(/<br\s*\/?\s*>/gi, '\n'), 'text/html');
                return doc.body.textContent || '';
            };
            const data = M.fromRows(rows.map(row => (row.cells || []).map(x => ({
                text: decode(x.content), rowspan: x.rowspan, colspan: x.colspan, align: x.align
            }))));
            return wp.blocks.createBlock('tablexcel/table', { data, caption: decode(source.caption), headerRow: !!(source.head && source.head.length) });
        } }] }
    });
})(window.wp, window.TablexcelModel);
