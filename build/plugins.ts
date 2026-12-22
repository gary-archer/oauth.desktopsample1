import tailwind from '@tailwindcss/postcss';
import cssnano from 'cssnano';
import fs from 'node:fs/promises';
import path from 'node:path';
import postcss from 'postcss';
import {Plugin} from 'rolldown';

/*
 * Build CSS with Tailwind, and minimize it for production builds
 */
export function buildCss(isDevelopment: boolean): Plugin {

    const plugins = [
        tailwind(),
        ...(isDevelopment ? [] : [cssnano()]),
    ];

    return {
        name: 'build-css',
        transform: {
            async handler(code, id) {

                if (!id.endsWith('.css')) {
                    return null;
                }

                const result = await postcss(plugins).process(code, { from: id });

                // In development mode, rebuild app.css after changes to JavaScript code that uses tailwind CSS classes
                if (isDevelopment) {

                    for (const message of result.messages) {

                        if (message.type === 'dependency' && message.file) {
                            this.addWatchFile(message.file);
                        }
                    }
                }

                this.emitFile({
                    type: 'asset',
                    fileName: 'app.css',
                    source: result.css,
                });

                // Return an empty module to prevent CSS being added to JavaScript bundles
                return 'export {}';
            },
        },
    };
}

/*
 * A simple file copy plugin
 */
export function copyFiles(outputDir: string, files: string[]): Plugin {

    return {
        name: 'copy-files',
        writeBundle: {
            async handler() {

                for (const file of files) {

                    const targetPath = path.join(outputDir, path.basename(file));
                    await fs.copyFile(file, targetPath);
                }
            },
        },
    };
}

/*
 * Notify the live reload server after edits, once the initial build completes
 */
let isBuilt = false;
export function notifyBrowser(): Plugin {

    const plugin: Plugin = {
        name: 'notify-browser',
        async writeBundle(): Promise<void> {

            if (!isBuilt) {
                isBuilt = true;
                return;
            }

            await fetch('http://localhost:35729/reload');
        },
    };

    return plugin;
}
