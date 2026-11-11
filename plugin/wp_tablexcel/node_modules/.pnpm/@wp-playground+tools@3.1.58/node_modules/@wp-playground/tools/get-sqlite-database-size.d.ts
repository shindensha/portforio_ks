import type { UniversalPHP } from '@php-wasm/universal';
/** Stats the database inside PHP without copying its contents into JavaScript. */
export declare function getSqliteDatabaseSize(php: UniversalPHP, databasePath: string): Promise<number>;
