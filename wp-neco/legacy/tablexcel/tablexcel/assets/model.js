/* Tablexcel's immutable table model. Shared by the block and the test suite. */
(function (root, factory) {
    'use strict';
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.TablexcelModel = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';
    const MAX_ROWS = 200, MAX_COLS = 50, MAX_TEXT = 20000, MIN_FONT_SIZE = 8, MAX_FONT_SIZE = 96;
    const clamp = (n, min, max, fallback) => Number.isFinite(Number(n))
        ? Math.min(max, Math.max(min, Math.round(Number(n)))) : fallback;
    const color = value => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '';
    const fontSize = value => typeof value === 'number' && value !== 0 ? clamp(value, MIN_FONT_SIZE, MAX_FONT_SIZE, 0) : 0;
    const cell = (value) => {
        const x = value && typeof value === 'object' ? value : {};
        return { text: typeof x.text === 'string' ? x.text.slice(0, MAX_TEXT) : '',
            rowspan: 1, colspan: 1, bg: color(x.bg), color: color(x.color),
            align: ['left', 'center', 'right'].includes(x.align) ? x.align : 'left', bold: x.bold === true,
            fontSize: fontSize(x.fontSize), italic: x.italic === true,
            vAlign: ['top', 'middle', 'bottom'].includes(x.vAlign) ? x.vAlign : 'middle' };
    };
    function create(rows = 5, cols = 4) {
        rows = clamp(rows, 1, MAX_ROWS, 5); cols = clamp(cols, 1, MAX_COLS, 4);
        return { version: 1, cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => cell())),
            widths: Array(cols).fill(160), heights: Array(rows).fill(44) };
    }
    function normalize(raw) {
        if (!raw || !Array.isArray(raw.cells) || !raw.cells.length || !Array.isArray(raw.cells[0]) || !raw.cells[0].length) return create();
        const nr = Math.min(raw.cells.length, MAX_ROWS), nc = Math.min(raw.cells[0].length, MAX_COLS);
        const out = create(nr, nc), occupied = Array.from({ length: nr }, () => Array(nc).fill(false));
        for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
            if (occupied[r][c]) continue;
            const input = Array.isArray(raw.cells[r]) ? raw.cells[r][c] : null;
            const next = cell(input);
            let rs = clamp(input && input.rowspan || 1, 1, nr - r, 1);
            let cs = clamp(input && input.colspan || 1, 1, nc - c, 1);
            let conflict = false;
            for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) if (occupied[y][x]) conflict = true;
            if (conflict) { rs = 1; cs = 1; }
            next.rowspan = rs; next.colspan = cs;
            for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) {
                occupied[y][x] = true; out.cells[y][x] = y === r && x === c ? next : null;
            }
        }
        out.widths = out.widths.map((_, c) => clamp(raw.widths && raw.widths[c], 48, 1200, 160));
        out.heights = out.heights.map((_, r) => clamp(raw.heights && raw.heights[r], 28, 800, 44));
        return out;
    }
    const clone = data => ({ version: 1, cells: data.cells.map(row => row.map(x => x ? { ...x } : null)), widths: data.widths.slice(), heights: data.heights.slice() });
    function anchors(data) {
        const out = [];
        data.cells.forEach((row, r) => row.forEach((value, c) => { if (value) out.push({ r, c, cell: value }); }));
        return out;
    }
    function owner(data, row, col) {
        row = clamp(row, 0, data.cells.length - 1, 0); col = clamp(col, 0, data.widths.length - 1, 0);
        if (data.cells[row][col]) return { r: row, c: col, cell: data.cells[row][col] };
        for (let r = row; r >= 0; r--) for (let c = col; c >= 0; c--) {
            const x = data.cells[r][c];
            if (x && r + x.rowspan > row && c + x.colspan > col) return { r, c, cell: x };
        }
        return { r: row, c: col, cell: cell() };
    }
    const intersects = (a, r, c, x) => r <= a.r1 && r + x.rowspan - 1 >= a.r0 && c <= a.c1 && c + x.colspan - 1 >= a.c0;
    function range(data, a, b = a) {
        const ar = clamp(a.r, 0, data.cells.length - 1, 0), ac = clamp(a.c, 0, data.widths.length - 1, 0);
        const br = clamp(b.r, 0, data.cells.length - 1, 0), bc = clamp(b.c, 0, data.widths.length - 1, 0);
        const box = { r0: Math.min(ar, br), c0: Math.min(ac, bc), r1: Math.max(ar, br), c1: Math.max(ac, bc) };
        const list = anchors(data);
        let changed;
        do {
            changed = false;
            list.forEach(({ r, c, cell: x }) => {
                if (!intersects(box, r, c, x)) return;
                const next = { r0: Math.min(box.r0, r), c0: Math.min(box.c0, c), r1: Math.max(box.r1, r + x.rowspan - 1), c1: Math.max(box.c1, c + x.colspan - 1) };
                if (Object.keys(box).some(k => box[k] !== next[k])) { Object.assign(box, next); changed = true; }
            });
        } while (changed);
        return box;
    }
    const selected = (data, box) => anchors(data).filter(({ r, c, cell: x }) => intersects(box, r, c, x));
    function patch(data, box, props) {
        const out = clone(data);
        selected(data, box).forEach(({ r, c }) => {
            const x = out.cells[r][c];
            if (typeof props.text === 'string') x.text = props.text.slice(0, MAX_TEXT);
            if ('bg' in props) x.bg = color(props.bg);
            if ('color' in props) x.color = color(props.color);
            if (['left', 'center', 'right'].includes(props.align)) x.align = props.align;
            if (typeof props.bold === 'boolean') x.bold = props.bold;
            if ('fontSize' in props) x.fontSize = fontSize(props.fontSize);
            if (typeof props.italic === 'boolean') x.italic = props.italic;
            if (['top', 'middle', 'bottom'].includes(props.vAlign)) x.vAlign = props.vAlign;
        });
        return out;
    }
    function merge(data, box) {
        box = range(data, { r: box.r0, c: box.c0 }, { r: box.r1, c: box.c1 });
        const out = clone(data), first = { ...out.cells[box.r0][box.c0] };
        first.text = selected(data, box).map(x => x.cell.text).filter(Boolean).join('\n');
        if (first.text.length > MAX_TEXT) throw new Error('MERGE_TEXT_LIMIT');
        first.rowspan = box.r1 - box.r0 + 1; first.colspan = box.c1 - box.c0 + 1;
        for (let r = box.r0; r <= box.r1; r++) for (let c = box.c0; c <= box.c1; c++) out.cells[r][c] = null;
        out.cells[box.r0][box.c0] = first;
        return out;
    }
    function split(data, box) {
        const out = clone(data);
        selected(data, box).forEach(({ r, c, cell: x }) => {
            for (let y = r; y < r + x.rowspan; y++) for (let z = c; z < c + x.colspan; z++) {
                out.cells[y][z] = cell({ ...x, text: y === r && z === c ? x.text : '' });
            }
        });
        return out;
    }
    function place(out, r, c, x) {
        for (let y = r; y < r + x.rowspan; y++) for (let z = c; z < c + x.colspan; z++) out.cells[y][z] = null;
        out.cells[r][c] = { ...x };
    }
    function insert(data, axis, at) {
        const row = axis === 'row', length = row ? data.heights.length : data.widths.length;
        if (length >= (row ? MAX_ROWS : MAX_COLS)) return data;
        at = clamp(at, 0, length, length);
        const out = create(data.heights.length + (row ? 1 : 0), data.widths.length + (row ? 0 : 1));
        out.widths = data.widths.slice(); out.heights = data.heights.slice();
        (row ? out.heights : out.widths).splice(at, 0, row ? 44 : 160);
        anchors(data).forEach(({ r, c, cell: x }) => {
            const pos = row ? r : c, span = row ? x.rowspan : x.colspan, next = { ...x };
            if (pos < at && pos + span > at) next[row ? 'rowspan' : 'colspan']++;
            place(out, r + (row && r >= at ? 1 : 0), c + (!row && c >= at ? 1 : 0), next);
        });
        return out;
    }
    function remove(data, axis, start, count = 1) {
        const row = axis === 'row', length = row ? data.heights.length : data.widths.length;
        start = clamp(start, 0, length - 1, 0); count = clamp(count, 1, length - start, 1);
        if (length - count < 1) return data;
        const out = create(data.heights.length - (row ? count : 0), data.widths.length - (row ? 0 : count));
        out.widths = data.widths.slice(); out.heights = data.heights.slice();
        (row ? out.heights : out.widths).splice(start, count);
        anchors(data).forEach(({ r, c, cell: x }) => {
            const pos = row ? r : c, span = row ? x.rowspan : x.colspan;
            const overlap = Math.max(0, Math.min(pos + span, start + count) - Math.max(pos, start));
            if (overlap === span) return;
            const next = { ...x, [row ? 'rowspan' : 'colspan']: span - overlap };
            const nextPos = pos < start ? pos : Math.max(start, pos - count);
            place(out, row ? nextPos : r, row ? c : nextPos, next);
        });
        return out;
    }
    function resize(data, axis, index, value) {
        const out = clone(data), list = axis === 'row' ? out.heights : out.widths;
        if (index < 0 || index >= list.length) return data;
        list[index] = axis === 'row' ? clamp(value, 28, 800, 44) : clamp(value, 48, 1200, 160);
        return out;
    }
    function parseTSV(text) {
        // Excel quotes fields containing newlines, tabs or double quotes.
        text = String(text).replace(/\r\n?/g, '\n');
        const rows = [[]]; let value = '', quoted = false, fieldStart = true;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (ch === '"' && (quoted || fieldStart)) {
                if (quoted && text[i + 1] === '"') { value += '"'; i++; }
                else quoted = !quoted;
            } else if (!quoted && (ch === '\t' || ch === '\n')) {
                rows[rows.length - 1].push(value.slice(0, MAX_TEXT)); value = ''; fieldStart = true;
                if (ch === '\n') {
                    if (rows.length >= MAX_ROWS && i !== text.length - 1) throw new Error('TOO_MANY_ROWS');
                    rows.push([]);
                }
                if (rows[rows.length - 1].length > MAX_COLS) throw new Error('TOO_MANY_COLUMNS');
                continue;
            } else value += ch;
            fieldStart = false;
        }
        rows[rows.length - 1].push(value.slice(0, MAX_TEXT));
        if (text.endsWith('\n') && rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') rows.pop();
        if (rows.some(row => row.length > MAX_COLS)) throw new Error('TOO_MANY_COLUMNS');
        return rows;
    }
    function paste(data, start, matrix) {
        if (!Array.isArray(matrix) || !matrix.length || matrix.some(row => !Array.isArray(row))) throw new Error('INVALID_PASTE');
        const nr = start.r + matrix.length, nc = start.c + Math.max(...matrix.map(row => row.length));
        if (nr > MAX_ROWS || nc > MAX_COLS) throw new Error('PASTE_LIMIT');
        let out = clone(data);
        while (out.heights.length < nr) out = insert(out, 'row', out.heights.length);
        while (out.widths.length < nc) out = insert(out, 'col', out.widths.length);
        out = split(out, { r0: start.r, c0: start.c, r1: nr - 1, c1: nc - 1 });
        matrix.forEach((row, r) => row.forEach((value, c) => { out.cells[start.r + r][start.c + c].text = String(value).slice(0, MAX_TEXT); }));
        return out;
    }
    function copy(data, box) {
        const quote = value => /[\t\n\r"]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
        const rows = [];
        for (let r = box.r0; r <= box.r1; r++) {
            const values = [];
            for (let c = box.c0; c <= box.c1; c++) values.push(quote(data.cells[r][c] ? data.cells[r][c].text : ''));
            rows.push(values.join('\t'));
        }
        return rows.join('\n');
    }
    function columnName(index) {
        let value = ''; index++;
        while (index > 0) { index--; value = String.fromCharCode(65 + index % 26) + value; index = Math.floor(index / 26); }
        return value;
    }
    function fromRows(rows) {
        // Lay out rowspans before measuring columns; row sums alone undercount them.
        if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROWS) throw new Error('IMPORT_LIMIT');
        const occupied = rows.map(() => Array(MAX_COLS).fill(false)), planned = [];
        let width = 1;
        rows.forEach((row, r) => {
            let c = 0;
            if (!Array.isArray(row)) throw new Error('INVALID_IMPORT');
            row.forEach(input => {
                while (c < MAX_COLS && occupied[r][c]) c++;
                const rs = clamp(input.rowspan || 1, 1, rows.length - r, 1);
                const cs = clamp(input.colspan || 1, 1, MAX_COLS + 1, 1);
                if (c + cs > MAX_COLS) throw new Error('IMPORT_LIMIT');
                for (let y = r; y < r + rs; y++) for (let x = c; x < c + cs; x++) {
                    if (occupied[y][x]) throw new Error('IMPORT_OVERLAP');
                    occupied[y][x] = true;
                }
                planned.push({ r, c, cell: { ...cell(input), rowspan: rs, colspan: cs } });
                width = Math.max(width, c + cs); c += cs;
            });
        });
        const out = create(rows.length, width);
        planned.forEach(({ r, c, cell: x }) => place(out, r, c, x));
        return out;
    }
    return { MAX_ROWS, MAX_COLS, MAX_TEXT, MIN_FONT_SIZE, MAX_FONT_SIZE, create, normalize, clone, anchors, owner, range, selected, patch, merge, split, insert, remove, resize, parseTSV, paste, copy, columnName, fromRows };
});
