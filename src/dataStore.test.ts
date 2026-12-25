/// <reference types="bun" />
// Remembered files: the move out of localStorage, failures, the order of changes. All data is made up
import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { createDataStore, LEGACY_DATA_KEY, type DataSet, type RecordStorage } from './dataStore';

const files = (name: string): DataSet[] => [{ fileName: name, data: [['Symbol'], ['AAA']] }];

function setup(options: { legacy?: string; stored?: unknown; refuse?: boolean } = {}) {
    const local = new Map<string, string>([['other_app', 'keep']]);
    if (options.legacy !== undefined) local.set(LEGACY_DATA_KEY, options.legacy);
    const state = { stored: options.stored, refuse: options.refuse ?? false };
    const record: RecordStorage = {
        has: async () => state.stored !== undefined,
        read: async () => state.stored,
        write: async value => { if (state.refuse) throw new Error('quota'); state.stored = value; },
        remove: async () => { state.stored = undefined; },
    };
    const store = createDataStore(record, () => ({ getItem: key => local.get(key) ?? null, removeItem: key => { local.delete(key); } }));
    return { local, state, store };
}

let warn: ReturnType<typeof spyOn>;
beforeEach(() => { warn = spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); });

describe('data of older versions in localStorage', () => {
    test('is moved, its key removed, other keys stay', async () => {
        const { local, state, store } = setup({ legacy: JSON.stringify(files('old.csv')) });
        expect(await store.hasData()).toBe(true);
        expect(await store.load()).toEqual(files('old.csv'));
        expect(state.stored).toEqual(files('old.csv'));
        expect(Array.from(local.keys())).toEqual(['other_app']);
        expect(await store.load()).toEqual(files('old.csv'));
    });

    test('stays when the database refuses it, and is still shown', async () => {
        const { local, store } = setup({ legacy: JSON.stringify(files('old.csv')), refuse: true });
        expect(await store.load()).toEqual(files('old.csv'));
        expect(local.has(LEGACY_DATA_KEY)).toBe(true);
    });

    test('damaged: dropped, the database is read', async () => {
        const { local, store } = setup({ legacy: '{"dataSets": ', stored: files('new.csv') });
        expect(await store.load()).toEqual(files('new.csv'));
        expect(local.has(LEGACY_DATA_KEY)).toBe(false);
    });

    test('a newer save or a clear removes it', async () => {
        const saved = setup({ legacy: JSON.stringify(files('old.csv')) });
        expect(await saved.store.save(files('new.csv'))).toBe(true);
        expect(await saved.store.load()).toEqual(files('new.csv'));
        const cleared = setup({ legacy: JSON.stringify(files('old.csv')) });
        await cleared.store.clear();
        expect(await cleared.store.hasData()).toBe(false);
    });
});

describe('save and load', () => {
    test('nothing stored', async () => {
        const { store } = setup();
        expect([await store.hasData(), await store.load()]).toEqual([false, null]);
    });

    test('a refused save says so and leaves no older copy', async () => {
        const { state, store } = setup({ stored: files('older.csv'), refuse: true });
        expect(await store.save(files('big.csv'))).toBe(false);
        expect(state.stored).toBeUndefined();
    });

    test('a refused save does not remove what was saved after it', async () => {
        const { state, store } = setup({ refuse: true });
        const first = store.save(files('big.csv'));
        state.refuse = false;
        const second = store.save(files('small.csv'));
        expect([await first, await second]).toEqual([false, true]);
        expect(await store.load()).toEqual(files('small.csv'));
    });

    test('a foreign record is ignored', async () => {
        const { store } = setup({ stored: { dataSets: 'x' } });
        expect(await store.load()).toBeNull();
    });

    test('blocked storage is no data, not a crash', async () => {
        const fail = async () => { throw new Error('blocked'); };
        const store = createDataStore({ has: fail, read: fail, write: fail, remove: fail }, () => { throw new Error('blocked'); });
        expect([await store.hasData(), await store.load(), await store.save(files('a.csv'))]).toEqual([false, null, false]);
        await store.clear();
    });
});
