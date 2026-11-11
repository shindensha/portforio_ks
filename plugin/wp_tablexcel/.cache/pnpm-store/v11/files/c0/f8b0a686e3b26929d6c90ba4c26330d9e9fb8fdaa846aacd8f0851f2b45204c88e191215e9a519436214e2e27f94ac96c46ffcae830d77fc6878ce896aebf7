import type { StepHandler } from '.';
import type { Directory } from '../v1/resources';
/**
 * @inheritDoc writeFiles
 * @hasRunnableExample
 * @landingPage /test.php
 * @example
 *
 * <code>
 * {
 * 		"step": "writeFiles",
 * 		"writeToPath": "/wordpress/wp-content/plugins/my-plugin",
 * 		"filesTree": {
 * 			"name": "my-plugin",
 * 			"files": {
 * 				"index.php": "<?php echo '<a>Hello World!</a>'; ?>",
 * 				"public": {
 * 					"style.css": "a { color: red; }"
 * 				}
 * 			}
 * 		}
 * }
 * </code>
 */
export interface WriteFilesStep<DirectoryResource> {
    step: 'writeFiles';
    /** The path of the file to write to */
    writeToPath: string;
    /**
     * The 'filesTree' defines the directory structure. Inline directories can provide 'name' and
     * 'files' without a 'resource' property. Explicit 'literal:directory' and 'git:directory'
     * resources are also supported. The 'name' represents the root directory, while 'files' maps
     * file paths to contents or nested subdirectories.
     */
    filesTree: DirectoryResource | (Directory & {
        resource?: 'literal:directory';
    });
}
/**
 * Writes multiple files to a specified directory in the Playground
 * filesystem.
 * ```
 * my-plugin/
 * ├── index.php
 * └── public/
 *     └── style.css
 * ```
 */
export declare const writeFiles: StepHandler<WriteFilesStep<Directory>>;
