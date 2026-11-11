'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const JSZip = require('jszip');

(async () => {
    const root = path.resolve(__dirname, '..'), folder = path.join(root, 'tablexcel');
    const metadata = JSON.parse(await fs.readFile(path.join(folder, 'block.json'), 'utf8'));
    const zip = new JSZip();
    async function add(directory, relative) {
        const entries = (await fs.readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
            const name = relative + '/' + entry.name, absolute = path.join(directory, entry.name);
            if (entry.isDirectory()) await add(absolute, name);
            else if (entry.isFile()) zip.file(name, await fs.readFile(absolute), { date: new Date('2026-10-18T00:00:00Z') });
        }
    }
    await add(folder, 'tablexcel');
    const destination = path.join(root, 'dist', 'tablexcel-' + metadata.version + '.zip');
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }));
    const verification = await JSZip.loadAsync(await fs.readFile(destination));
    if (!verification.file('tablexcel/tablexcel.php') || !verification.file('tablexcel/assets/editor.js')) throw new Error('Invalid release structure');
    console.log(destination);
    console.log(Object.keys(verification.files).filter(x => !verification.files[x].dir).length + ' files, ' + (await fs.stat(destination)).size + ' bytes');
})().catch(error => { console.error(error); process.exitCode = 1; });
