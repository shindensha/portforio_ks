import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { runCLI } from '@wp-playground/cli';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Keep temporary WordPress storage inside this workspace.
const temporary = path.join(root, '.cache', 'temporary');
fs.mkdirSync(temporary, { recursive: true });
process.env.TMP = temporary;
process.env.TEMP = temporary;
const server = await runCLI({
    command: 'server', port: Number(process.env.TABLEXCEL_PORT || 9400), wp: process.env.TABLEXCEL_WP || 'latest',
    php: process.env.TABLEXCEL_PHP || '8.3', login: true, intl: false, workers: 1,
    mount: [{ hostPath: path.join(root, 'tablexcel'), vfsPath: '/wordpress/wp-content/plugins/tablexcel' }],
    blueprint: { steps: [
        { step: 'activatePlugin', pluginPath: '/wordpress/wp-content/plugins/tablexcel/tablexcel.php' },
        { step: 'setSiteOptions', options: { blogname: 'Tablexcel 開発環境', WPLANG: 'ja' } },
        { step: 'runPHP', code: "<?php require '/wordpress/wp-load.php'; update_user_meta(1, 'show_welcome_panel', 0);" }
    ] }
});
console.log('TABLEXCEL_READY ' + server.serverUrl);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {
    await server[Symbol.asyncDispose](); process.exit(0);
});
