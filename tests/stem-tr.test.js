// Run: node tests/stem-tr.test.js
// Compares the rewritten Turkish grouping with the original v1.5 behaviour.
'use strict';
const assert = require('assert');
const { group } = require('../assets/kda-stem-tr.js');

const g = group(
    ['işyeri', 'işyerinde', 'işyerlerinde', 'işyerinizde', 'kitap', 'kitabı', 'kitaplarda', 'ev', 'evde',
     'denetim', 'denetimler', 'kurum', 'kuru', "iso'nun", 'iso', 've', 'renk', 'rengi'],
    { ve: true }
);

assert.strictEqual(g['işyerinde'], 'işyeri');
assert.strictEqual(g['işyerlerinde'], 'işyeri');
assert.strictEqual(g['işyerinizde'], 'işyeri');
assert.strictEqual(g['kitabı'], 'kitap');
assert.strictEqual(g['kitaplarda'], 'kitap');
assert.strictEqual(g['denetimler'], 'denetim');
assert.strictEqual(g["iso'nun"], 'iso');
assert.strictEqual(g['rengi'], 'renk');
assert.notStrictEqual(g['kurum'], g['kuru'], 'kurum and kuru must stay apart');
assert.strictEqual(g['ve'], 've');
assert.strictEqual(g['ev'], 'ev', 'two-letter words are not stemmed');

console.log('All Turkish grouping checks passed');
