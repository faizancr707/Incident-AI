import { Pool } from "pg";
export declare const pool: Pool | null;
export declare function initializeDatabase(): Promise<void>;
export declare function listRecords<T = any>(collection: string): Promise<T[]>;
export declare function readRecord<T = any>(collection: string, id: string): Promise<T | null>;
export declare function saveRecord(collection: string, id: string, value: unknown, insertOnly?: boolean): Promise<boolean>;
export declare function patchRecord(collection: string, id: string, changes: object, expectedStatus?: string): Promise<any>;
export declare function deleteRecord(collection: string, id: string): Promise<void>;
//# sourceMappingURL=index.d.ts.map