/**
 * Platform-level mu-plugin setup for legacy PHP (< 7) running old
 * WordPress (1.0–2.8). Self-contained mirror of
 * {@link setupPlatformLevelMuPlugins} in index.ts — the modern
 * function dispatches here when isLegacyPHPVersion(phpVersion) is
 * true, and this file owns every PHP string that differs from the
 * modern path.
 *
 * The database metadata preload and common mu-plugins are shared with
 * the modern path via {@link writeCommonPlatformMuPlugins}.
 */
import type { UniversalPHP } from '@php-wasm/universal';
/**
 * Full legacy version of {@link setupPlatformLevelMuPlugins}. Writes
 * a custom auto_prepend_file, legacy-aware preload env.php, legacy
 * auto-login mu-plugin, the common platform mu-plugins, and the PHP
 * 5.2 variant of the error handler.
 */
export declare function setupLegacyPlatformLevelMuPlugins(php: UniversalPHP): Promise<void>;
