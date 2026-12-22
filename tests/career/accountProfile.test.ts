import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getOfficialPresidentProfile,
    getOfficialProfileStorageKey,
    saveOfficialPresidentProfile,
} from '../../services/accountProfileService';

test('BLOQUE 1: Single official president profile persists per account and preserves accumulated XP/trophies', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    const userId = 'user-abc-123';
    assert.equal(getOfficialPresidentProfile(userId), null);

    const created = saveOfficialPresidentProfile({
        name: 'Cristian Bordón',
        firstName: 'Cristian',
        lastName: 'Bordón',
        age: 38,
        nationality: 'Argentina',
        style: 'Canterano',
        experience: 120,
        trophiesTotal: 4,
    }, userId);

    assert.equal(created.accountProfileId, userId);
    assert.ok(store.has(getOfficialProfileStorageKey(userId)));

    const loaded = getOfficialPresidentProfile(userId)!;
    assert.equal(loaded.name, 'Cristian Bordón');
    assert.equal(loaded.experience, 120);
    assert.equal(loaded.trophiesTotal, 4);
    assert.equal(loaded.style, 'Canterano');
});
