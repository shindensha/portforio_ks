
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../packages/blocks/table/model.ts';
const box = (r0, c0, r1 = r0, c1 = c0) => ({ r0, c0, r1, c1 });

function valid(data) {
    assert.equal(data.cells.length, data.heights.length);
    const coverage = data.cells.map(() => Array(data.widths.length).fill(0));
    M.anchors(data).forEach(({ r, c, cell }) => {
        assert.ok(cell.rowspan >= 1 && cell.colspan >= 1);
        assert.ok(r + cell.rowspan <= data.cells.length);
        assert.ok(c + cell.colspan <= data.widths.length);
        for (let y = r; y < r + cell.rowspan; y++) for (let x = c; x < c + cell.colspan; x++) {
            coverage[y][x]++;
            if (r !== y || c !== x) assert.equal(data.cells[y][x], null);
        }
    });
    data.cells.forEach(row => assert.equal(row.length, data.widths.length));
    coverage.forEach(row => row.forEach(n => assert.equal(n, 1)));
    assert.deepEqual(M.normalize(data), data);
}

test('merge preserves all text, top-left style, and is immutable', () => {
    let data = M.create(3, 3);
    data = M.patch(data, box(0, 0), { text: '商品', bg: '#aabbcc' });
    data = M.patch(data, box(0, 1), { text: '価格' });
    data = M.patch(data, box(1, 0), { text: '日本語\n改行' });
    const before = JSON.stringify(data), merged = M.merge(data, box(0, 0, 1, 1));
    assert.equal(JSON.stringify(data), before);
    assert.equal(merged.cells[0][0].text, '商品\n価格\n日本語\n改行');
    assert.equal(merged.cells[0][0].bg, '#aabbcc');
    assert.equal(merged.cells[0][0].rowspan, 2);
    assert.equal(merged.cells[0][0].colspan, 2);
    assert.equal(M.owner(merged, 1, 1).r, 0);
    valid(merged);
});

test('selection expands transitively to include intersecting merged cells', () => {
    let data = M.create(4, 4);
    data = M.merge(data, box(0, 0, 1, 1));
    data = M.merge(data, box(2, 1, 3, 2));
    assert.deepEqual(M.range(data, { r: 1, c: 0 }, { r: 2, c: 1 }), box(0, 0, 3, 2));
    valid(data);
});

test('merge refuses to truncate text when the combined content exceeds the cell limit', () => {
    let data = M.patch(M.create(1, 2), box(0, 0), { text: 'a'.repeat(M.MAX_TEXT) });
    data = M.patch(data, box(0, 1), { text: 'b' });
    assert.throws(() => M.merge(data, box(0, 0, 0, 1)), /MERGE_TEXT_LIMIT/);
    assert.equal(data.cells[0][1].text, 'b');
});

test('core table import accounts for rowspans when measuring columns', () => {
    const data = M.fromRows([
        [{ text: 'A', rowspan: 2 }, { text: 'B' }],
        [{ text: 'C', colspan: 2 }]
    ]);
    assert.equal(data.widths.length, 3);
    assert.equal(data.cells[0][0].text, 'A');
    assert.equal(data.cells[1][1].text, 'C');
    assert.equal(data.cells[1][1].colspan, 2);
    valid(data);
    assert.throws(() => M.fromRows([Array.from({ length: 51 }, () => ({ text: 'x' }))]), /IMPORT_LIMIT/);
    assert.throws(() => M.fromRows([
        [{ text: 'A' }, { text: 'B', rowspan: 2 }], [{ text: 'C', colspan: 2 }]
    ]), /IMPORT_OVERLAP/);
});

test('bulk color and split preserve style and keep text in the top-left', () => {
    let data = M.merge(M.create(3, 3), box(0, 0, 1, 1));
    data = M.patch(data, box(0, 0, 1, 2), { text: '内容', bg: '#ABCDEF', color: '#112233', align: 'center', bold: true });
    assert.equal(data.cells[0][2].bg, '#abcdef');
    assert.equal(data.cells[2][2].bg, '');
    const split = M.split(data, box(0, 0));
    assert.equal(split.cells[0][0].text, '内容');
    assert.equal(split.cells[1][1].text, '');
    assert.equal(split.cells[1][1].color, '#112233');
    assert.equal(split.cells[1][1].bold, true);
    valid(split);
});

test('font size, italic and vertical alignment apply to a range and survive grid operations', () => {
    const original = M.create(4, 4);
    const styled = M.patch(original, box(0, 0, 1, 1), { fontSize: 24, italic: true, vAlign: 'bottom' });
    for (const { cell } of M.selected(styled, box(0, 0, 1, 1))) {
        assert.equal(cell.fontSize, 24); assert.equal(cell.italic, true); assert.equal(cell.vAlign, 'bottom');
    }
    assert.equal(styled.cells[2][2].fontSize, 0);
    assert.equal(original.cells[0][0].italic, false);
    const merged = M.merge(styled, box(0, 0, 1, 1));
    const inserted = M.insert(merged, 'row', 1);
    const removed = M.remove(inserted, 'row', 0);
    const split = M.split(removed, box(0, 0));
    const pasted = M.paste(merged, { r: 1, c: 1 }, [['new']]);
    for (const data of [merged, inserted, removed, split, pasted]) {
        assert.equal(data.cells[0][0].fontSize, 24);
        assert.equal(data.cells[0][0].italic, true);
        assert.equal(data.cells[0][0].vAlign, 'bottom');
        valid(data);
    }
    assert.equal(split.cells[1][1].italic, true);
    assert.equal(pasted.cells[1][1].fontSize, 24);
    const reset = M.patch(styled, box(0, 0, 1, 1), { fontSize: 0, italic: false, vAlign: 'middle' });
    assert.equal(reset.cells[1][1].fontSize, 0);
    assert.equal(reset.cells[1][1].italic, false);
    assert.equal(reset.cells[1][1].vAlign, 'middle');
    valid(reset);
});

test('old cell attributes use compatible defaults and new style values are bounded', () => {
    const old = M.normalize({ cells: [[{ text: '既存', bold: true, align: 'right', bg: '#aabbcc' }]], widths: [160], heights: [44] });
    assert.equal(old.cells[0][0].text, '既存'); assert.equal(old.cells[0][0].bold, true);
    assert.equal(old.cells[0][0].fontSize, 0); assert.equal(old.cells[0][0].italic, false); assert.equal(old.cells[0][0].vAlign, 'middle');
    const input = M.normalize({ cells: [[{ fontSize: Infinity, italic: 'true', vAlign: 'url(x)' }, { fontSize: -10 }, { fontSize: 1000 }, { fontSize: 23.6 }]] });
    assert.equal(input.cells[0][0].fontSize, 0); assert.equal(input.cells[0][0].italic, false); assert.equal(input.cells[0][0].vAlign, 'middle');
    assert.equal(input.cells[0][1].fontSize, 8); assert.equal(input.cells[0][2].fontSize, 96); assert.equal(input.cells[0][3].fontSize, 24);
    const patched = M.patch(old, box(0, 0), { fontSize: '24px;display:none', italic: 'true', vAlign: 'evil' });
    assert.equal(patched.cells[0][0].fontSize, 0); assert.equal(patched.cells[0][0].italic, false); assert.equal(patched.cells[0][0].vAlign, 'middle');
    [old, input, patched].forEach(valid);
});

test('inserting through a merge extends it; inserting at its origin shifts it', () => {
    let data = M.merge(M.create(4, 4), box(1, 1, 2, 2));
    data = M.patch(data, box(1, 1), { text: 'keep' });
    const row = M.insert(data, 'row', 2);
    assert.equal(row.cells[1][1].rowspan, 3); assert.equal(row.cells[1][1].text, 'keep');
    const col = M.insert(row, 'col', 2);
    assert.equal(col.cells[1][1].colspan, 3);
    const before = M.insert(data, 'row', 1);
    assert.equal(before.cells[2][1].text, 'keep');
    assert.equal(before.cells[1][1].rowspan, 1);
    [row, col, before].forEach(valid);
});

test('deleting a merge origin retains its content when part survives', () => {
    let data = M.merge(M.create(5, 5), box(1, 1, 3, 3));
    data = M.patch(data, box(1, 1), { text: 'survives' });
    const row = M.remove(data, 'row', 1, 2);
    assert.equal(row.cells[1][1].text, 'survives'); assert.equal(row.cells[1][1].rowspan, 1);
    const col = M.remove(row, 'col', 1, 1);
    assert.equal(col.cells[1][1].text, 'survives'); assert.equal(col.cells[1][1].colspan, 2);
    const all = M.remove(data, 'row', 0, 5);
    assert.equal(all, data);
    [row, col].forEach(valid);
});

test('quoted Excel TSV round trips multiline text, tabs and quotes', () => {
    const matrix = [['日本語', 'a\tb', 'a"b'], ['改行\nあり', '=SUM(A1:A2)', '']];
    const data = M.paste(M.create(1, 1), { r: 0, c: 0 }, matrix);
    assert.deepEqual(M.parseTSV(M.copy(data, box(0, 0, 1, 2))), matrix);
    assert.deepEqual(M.parseTSV('a\tb\r\nc\td\r\n'), [['a', 'b'], ['c', 'd']]);
    assert.deepEqual(M.parseTSV(''), [['']]);
    assert.deepEqual(M.parseTSV('a"b'), [['a"b']]);
    valid(data);
});

test('paste grows the grid and splits intersecting merged cells without dropping unrelated text', () => {
    let data = M.merge(M.create(3, 3), box(0, 0, 1, 1));
    data = M.patch(data, box(0, 0), { text: 'old', bg: '#abcdef' });
    data = M.paste(data, { r: 1, c: 1 }, [['new', 'x', 'y'], ['z', '', 'end']]);
    assert.equal(data.widths.length, 4);
    assert.equal(data.cells[0][0].text, 'old');
    assert.equal(data.cells[1][1].text, 'new');
    assert.equal(data.cells[1][1].bg, '#abcdef');
    assert.equal(data.cells[2][3].text, 'end');
    valid(data);
});

test('invalid attributes, styles and huge sizes are bounded', () => {
    const data = M.normalize({ cells: [[{ text: '<script>alert(1)</script>', rowspan: 999, colspan: 999, bg: 'url(x)', color: '#112233;display:none', align: 'evil', bold: 'yes' }], [null]], widths: [Infinity], heights: [-2, 99999] });
    assert.equal(data.widths[0], 160); assert.deepEqual(data.heights, [28, 800]);
    assert.equal(data.cells[0][0].bg, ''); assert.equal(data.cells[0][0].color, '');
    assert.equal(data.cells[0][0].align, 'left'); assert.equal(data.cells[0][0].bold, false);
    assert.equal(data.cells[0][0].rowspan, 2); assert.equal(data.cells[0][0].colspan, 1);
    assert.equal(M.resize(data, 'col', 0, 999999).widths[0], 1200);
    assert.equal(M.resize(data, 'row', 0, -999).heights[0], 28);
    valid(data); valid(M.normalize({ cells: [[null, null], 'broken'] }));
    assert.equal(M.columnName(25), 'Z'); assert.equal(M.columnName(26), 'AA');
    assert.throws(() => M.parseTSV(Array(202).fill('x').join('\n')), /ROWS/);
    assert.throws(() => M.parseTSV(Array(51).fill('x').join('\t')), /COLUMNS/);
    assert.throws(() => M.paste(data, { r: 199, c: 0 }, [['a'], ['b']]), /LIMIT/);
});

test('deterministic mixed operations keep every grid position covered exactly once', () => {
    let seed = 42391, data = M.create(8, 7);
    const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
    for (let i = 0; i < 500; i++) {
        const r = random(data.heights.length), c = random(data.widths.length), axis = random(2) ? 'row' : 'col';
        const b = M.range(data, { r, c }, { r: random(data.heights.length), c: random(data.widths.length) });
        switch (random(7)) {
            case 0: data = M.merge(data, b); break;
            case 1: data = M.split(data, b); break;
            case 2: if (data.heights.length < 15 && data.widths.length < 15) data = M.insert(data, axis, axis === 'row' ? r : c); break;
            case 3: data = M.remove(data, axis, axis === 'row' ? r : c); break;
            case 4: data = M.patch(data, b, { text: 'value ' + i, bg: '#abcdef' }); break;
            case 5: data = M.resize(data, axis, axis === 'row' ? r : c, random(500)); break;
            case 6: data = M.paste(data, { r, c }, [['paste']]); break;
        }
        valid(data);
    }
});

test('theme palette colours are kept as preset references; unsafe values are dropped', () => {
    let data = M.patch(M.create(2, 2), box(0, 0), { bg: 'var:preset|color|accent-1', color: 'var:preset|color|contrast' });
    assert.equal(data.cells[0][0].bg, 'var:preset|color|accent-1');
    assert.equal(M.colorCss(data.cells[0][0].bg), 'var(--wp--preset--color--accent-1)');
    data = M.patch(data, box(0, 1), { bg: 'var:preset|color|a;b', color: 'var(--x)' });
    assert.equal(data.cells[0][1].bg, ''); assert.equal(data.cells[0][1].color, '');
    valid(data);
});
