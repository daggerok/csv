/// <reference lib="esnext" />
// Remembered files live in IndexedDB (database `csvViewer`). Until 2026-12 they were in localStorage, whose few MB are
// shared by every app of the origin. No React here (tests: dataStore.test.ts)

/** `skippedRows`: rows of the file left out of the table; absent in data remembered before it was counted. */
export interface DataSet { fileName: string; data: string[][]; skippedRows?: number; }

/** The localStorage key of older versions: moved into the database on the first start, then removed. */
export const LEGACY_DATA_KEY = 'csvViewer_datasets';

const DB_NAME = 'csvViewer';
const STORE_NAME = 'datasets';
const RECORD_KEY = 'current';

/** One record in some asynchronous storage. */
export interface RecordStorage {
    has(): Promise<boolean>;
    read(): Promise<unknown>;
    write(value: unknown): Promise<void>;
    remove(): Promise<void>;
}

/** A damaged or foreign record must not reach the table code: check the DataSet shape. */
export function isDataSets(value: unknown): value is DataSet[] {
    return Array.isArray(value) && value.length > 0 && value.every(d =>
        d && typeof d.fileName === 'string' && Array.isArray(d.data) && d.data.every((row: unknown) => Array.isArray(row)));
}

export function indexedDbRecord(): RecordStorage {
    let opened: Promise<IDBDatabase> | null = null;
    const open = (): Promise<IDBDatabase> => {
        if (opened) return opened;
        const attempt = new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => { request.result.createObjectStore(STORE_NAME); };
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                const db = request.result;
                db.onclose = () => { opened = null; };
                db.onversionchange = () => { db.close(); opened = null; };
                resolve(db);
            };
        });
        opened = attempt;
        // a failed open is tried again by the next call
        attempt.catch(() => { opened = null; });
        return attempt;
    };
    const run = async <T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
        const db = await open();
        return new Promise<T>((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, mode);
            const request = action(tx.objectStore(STORE_NAME));
            // done only when the transaction is: a quota error comes at the commit, after the request succeeded
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error ?? request.error);
        });
    };
    return {
        has: async () => (await run('readonly', s => s.count(RECORD_KEY))) > 0,
        read: () => run<unknown>('readonly', s => s.get(RECORD_KEY)),
        write: async value => { await run('readwrite', s => s.put(value, RECORD_KEY)); },
        remove: async () => { await run('readwrite', s => s.delete(RECORD_KEY)); },
    };
}

export interface DataStore {
    /** Is there anything to restore: cheap, the data is not read. */
    hasData(): Promise<boolean>;
    /** The remembered files, null when there are none or they are damaged. */
    load(): Promise<DataSet[] | null>;
    /** False when the browser refused: then nothing is remembered, an older copy must not come back instead. */
    save(dataSets: DataSet[]): Promise<boolean>;
    clear(): Promise<void>;
}

/** `legacy` is a function: reading `window.localStorage` itself throws when storage is blocked. */
export function createDataStore(record: RecordStorage, legacy: () => Pick<Storage, 'getItem' | 'removeItem'>): DataStore {
    let lastChange = 0;
    const legacyText = (): string | null => { try { return legacy().getItem(LEGACY_DATA_KEY); } catch { return null; } };
    const dropLegacy = () => { try { legacy().removeItem(LEGACY_DATA_KEY); } catch { /* blocked storage */ } };

    const save = async (dataSets: DataSet[]): Promise<boolean> => {
        const change = ++lastChange;
        try {
            await record.write(dataSets);
            if (change === lastChange) dropLegacy();
            return true;
        } catch (err) {
            console.warn('[RememberData] Failed to remember the data:', err);
            if (change === lastChange) await clear();
            return false;
        }
    };
    const clear = async (): Promise<void> => {
        lastChange++;
        dropLegacy();
        try { await record.remove(); } catch (err) { console.warn('[RememberData] Failed to remove the remembered data:', err); }
    };
    // Every save and clear drops the old key, so when it is there it is the newest copy
    const moveLegacy = async (text: string): Promise<DataSet[] | null> => {
        let parsed: unknown = null;
        try { parsed = JSON.parse(text); } catch { /* damaged: dropped below */ }
        if (!isDataSets(parsed)) { dropLegacy(); return null; }
        // On a failure the old copy stays where it is and is tried again on the next start
        try { await record.write(parsed); dropLegacy(); } catch (err) { console.warn('[RememberData] The data stays in localStorage:', err); }
        return parsed;
    };

    return {
        save,
        clear,
        hasData: async () => {
            if (legacyText() !== null) return true;
            try { return await record.has(); } catch (err) { console.warn('[RememberData] No access to the remembered data:', err); return false; }
        },
        load: async () => {
            const text = legacyText();
            const moved = text === null ? null : await moveLegacy(text);
            if (moved) return moved;
            try {
                const stored = await record.read();
                if (isDataSets(stored)) return stored;
                if (stored !== undefined) console.warn('[RememberData] Ignoring remembered data with an unexpected shape');
            } catch (err) { console.warn('[RememberData] Failed to load the remembered data:', err); }
            return null;
        },
    };
}
