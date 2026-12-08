// Run: node tests/stem-en.test.js
'use strict';
const assert = require('assert');
const { stem, group } = require('../assets/kda-stem-en.js');

// Reference outputs of the original Porter stemmer
const cases = {
    caresses: 'caress', ponies: 'poni', ties: 'ti', caress: 'caress', cats: 'cat',
    feed: 'feed', agreed: 'agre', plastered: 'plaster', bled: 'bled', motoring: 'motor', sing: 'sing',
    conflated: 'conflat', troubled: 'troubl', sized: 'size', hopping: 'hop', tanned: 'tan',
    falling: 'fall', hissing: 'hiss', fizzed: 'fizz', failing: 'fail', filing: 'file',
    happy: 'happi', sky: 'sky',
    relational: 'relat', conditional: 'condit', rational: 'ration', digitizer: 'digit',
    predication: 'predic', operator: 'oper', feudalism: 'feudal', decisiveness: 'decis',
    hopefulness: 'hope', callousness: 'callous', formative: 'form', formalize: 'formal',
    electrical: 'electr', hopeful: 'hope', goodness: 'good', revival: 'reviv', allowance: 'allow',
    inference: 'infer', airliner: 'airlin', gyroscopic: 'gyroscop', adjustable: 'adjust',
    defensible: 'defens', irritant: 'irrit', replacement: 'replac', adjustment: 'adjust',
    dependent: 'depend', adoption: 'adopt', communism: 'commun', activate: 'activ',
    homologous: 'homolog', effective: 'effect', bowdlerize: 'bowdler', probate: 'probat',
    rate: 'rate', cease: 'ceas', controlling: 'control', roll: 'roll',
    connection: 'connect', connections: 'connect', connected: 'connect', connecting: 'connect',
    generalizations: 'gener', oscillators: 'oscil', abilities: 'abil', abandoned: 'abandon',
    audits: 'audit', auditing: 'audit', audited: 'audit', management: 'manag', managers: 'manag'
};

let failed = 0;
for (const [word, expected] of Object.entries(cases)) {
    const got = stem(word);
    if (got !== expected) { failed++; console.log(`FAIL stem(${word}) = ${got}, expected ${expected}`); }
}

const g = group(['audit', 'audits', 'auditing', 'company', "company's", 'companies', 'the', 'quality'], { the: true });
assert.strictEqual(g.audits, 'audit');
assert.strictEqual(g.auditing, 'audit');
assert.strictEqual(g["company's"], 'company');
assert.strictEqual(g.companies, 'company');
assert.strictEqual(g.the, 'the');
assert.strictEqual(g.quality, 'quality');

console.log(failed ? `${failed} stem case(s) failed` : `All ${Object.keys(cases).length} stem cases and grouping checks passed`);
process.exit(failed ? 1 : 0);
