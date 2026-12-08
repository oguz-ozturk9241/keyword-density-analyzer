/**
 * Keyword Density Analyzer: Turkish stem grouping
 *
 * window.KDA_STEM_TR.group(words, skip) → { word: groupLabel }
 * window.KDA_STEM_TR.candidates(word)   → possible stems, the word included
 *
 * Turkish noun inflection suffixes are peeled off from the end, in order and
 * each one optionally:
 *   copula (-dır) → -ki → case suffix → possessive suffix → plural suffix
 * A suffix is removed only if it respects vowel harmony and the buffer-letter
 * rules (a vowel-initial suffix follows a consonant; a suffix starting with
 * y/s/n/m follows a vowel; -ta/-tan/-ça follow a voiceless consonant). When a
 * vowel-initial suffix is removed, consonant softening is undone
 * (kitab → kitap). Everything after an apostrophe is a proper-noun suffix
 * (ISO'nun → iso).
 *
 * Words of the SAME text that share a stem (3+ letters) form one group. The
 * label is the longest stem shared by all members, or their common prefix
 * followed by "…" (e.g. "işyer…").
 */
(function () {
    'use strict';

    var BACK = 'aıou', FRONT = 'eiöü', VOWELS = 'aeıioöuü';
    var VOICELESS = 'çfhkpsşt';

    var STAGES = [
        // copula
        ['dır', 'dir', 'dur', 'dür', 'tır', 'tir', 'tur', 'tür'],
        // -ki (evdeki, bugünkü)
        ['ki'],
        // case suffixes
        ['nda', 'nde', 'ndan', 'nden', 'da', 'de', 'ta', 'te', 'dan', 'den', 'tan', 'ten',
         'ya', 'ye', 'na', 'ne', 'a', 'e',
         'yı', 'yi', 'yu', 'yü', 'nı', 'ni', 'nu', 'nü', 'ı', 'i', 'u', 'ü',
         'nın', 'nin', 'nun', 'nün', 'ın', 'in', 'un', 'ün',
         'yla', 'yle', 'la', 'le', 'nca', 'nce', 'ca', 'ce', 'ça', 'çe'],
        // possessive suffixes. 1st/2nd person singular (-m, -ım, -n) are left
        // out on purpose: they are rare in articles and cause false merges
        // such as "kurum → kuru-m" and "denetim → deneti-m".
        ['ımız', 'imiz', 'umuz', 'ümüz', 'mız', 'miz', 'muz', 'müz',
         'ınız', 'iniz', 'unuz', 'ünüz', 'nız', 'niz', 'nuz', 'nüz',
         'ları', 'leri', 'sı', 'si', 'su', 'sü', 'ı', 'i', 'u', 'ü'],
        // plural
        ['lar', 'ler']
    ];
    STAGES.forEach(function (list) { list.sort(function (a, b) { return b.length - a.length; }); });

    var isVowel = function (ch) { return VOWELS.indexOf(ch) !== -1; };

    function lastVowel(s) {
        for (var i = s.length - 1; i >= 0; i--) {
            if (isVowel(s[i])) { return s[i]; }
        }
        return '';
    }

    /* Does the suffix vowel follow the last vowel of the stem? (2-way a/e, 4-way ı/i/u/ü) */
    function harmonious(stem, suffix) {
        var sv = lastVowel(suffix), kv = lastVowel(stem);
        if (!sv || !kv) { return true; }
        if (sv === 'a') { return BACK.indexOf(kv) !== -1; }
        if (sv === 'e') { return FRONT.indexOf(kv) !== -1; }
        var expected = { a: 'ı', ı: 'ı', o: 'u', u: 'u', e: 'i', i: 'i', ö: 'ü', ü: 'ü' }[kv];
        return sv === expected;
    }

    // Suffixes that come after a vowel (with a y/s/n buffer letter or directly)
    var AFTER_VOWEL = {};
    ('nda nde ndan nden nca nce ya ye na ne yı yi yu yü nı ni nu nü nın nin nun nün yla yle ' +
     'mız miz muz müz nız niz nuz nüz sı si su sü').split(' ').forEach(function (s) { AFTER_VOWEL[s] = true; });

    /* Buffer letter and consonant assimilation rules */
    function fits(stem, suffix) {
        var last = stem[stem.length - 1], first = suffix[0];
        if (AFTER_VOWEL[suffix]) { return isVowel(last); }               // ev-e / oda-ya, iş-i / işyeri-si
        if (isVowel(first)) { return !isVowel(last); }                     // -ı, -a… after a consonant
        if (first === 't' || first === 'ç') { return VOICELESS.indexOf(last) !== -1; } // kitap-ta, iş-te
        if (first === 'd' || first === 'c') { return VOICELESS.indexOf(last) === -1; } // ev-de, oda-da
        return true;                                                        // -lar, -la, -ki
    }

    function undoSoftening(stem) {
        var last = stem[stem.length - 1];
        var map = { b: 'p', c: 'ç', d: 't', 'ğ': 'k' };
        if (map[last]) { return stem.slice(0, -1) + map[last]; }
        if (last === 'g' && stem[stem.length - 2] === 'n') { return stem.slice(0, -1) + 'k'; } // rengi → renk
        return stem;
    }

    function validStem(s) {
        return s.length >= 3 && /[aeıioöuü]/.test(s);
    }

    /* Possible stems of a word (the word itself included). Cached while the page is open. */
    var cache = {};
    function candidates(word) {
        if (!cache[word]) {
            cache[word] = findCandidates(word);
        }
        return cache[word];
    }

    function findCandidates(word) {
        var result = {};
        var apostrophe = word.indexOf("'");
        if (apostrophe > 0) {
            var proper = word.slice(0, apostrophe);
            result[word] = true;
            if (validStem(proper) || proper.length >= 2) { result[proper] = true; }
            return Object.keys(result);
        }
        (function walk(w, stage) {
            result[w] = true;
            for (var s = stage; s < STAGES.length; s++) {
                var list = STAGES[s];
                for (var i = 0; i < list.length; i++) {
                    var suffix = list[i];
                    if (w.length - suffix.length < 3 || w.slice(-suffix.length) !== suffix) { continue; }
                    var stem = w.slice(0, -suffix.length);
                    if (!harmonious(stem, suffix) || !fits(stem, suffix)) { continue; }
                    if (isVowel(suffix[0])) { stem = undoSoftening(stem); }
                    if (validStem(stem)) { walk(stem, s + 1); }
                }
            }
        })(word, 0);
        return Object.keys(result);
    }

    function commonPrefix(list) {
        var p = list[0];
        for (var i = 1; i < list.length && p; i++) {
            var j = 0;
            while (j < p.length && j < list[i].length && p[j] === list[i][j]) { j++; }
            p = p.slice(0, j);
        }
        return p;
    }

    /* words: distinct lower-case words of one text. skip: { word: true }
       (stop words are not merged). Returns { word: groupLabel }. */
    function group(words, skip) {
        skip = skip || {};
        var parent = {};
        var find = function (x) {
            while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
            return x;
        };
        var byStem = {};       // stem → words that have it
        var candidateList = {};
        words.forEach(function (w) {
            parent[w] = w;
            if (skip[w]) { return; }
            candidateList[w] = candidates(w);
            candidateList[w].forEach(function (c) {
                if (!validStem(c) && c.indexOf("'") === -1 && c !== w) { return; }
                (byStem[c] = byStem[c] || []).push(w);
            });
        });
        Object.keys(byStem).forEach(function (c) {
            var members = byStem[c];
            for (var i = 1; i < members.length; i++) {
                var x = find(members[0]), y = find(members[i]);
                if (x !== y) { parent[y] = x; }
            }
        });
        var groups = {};
        words.forEach(function (w) { (groups[find(w)] = groups[find(w)] || []).push(w); });
        var map = {};
        Object.keys(groups).forEach(function (root) {
            var members = groups[root];
            var label = members[0];
            if (members.length > 1) {
                // Label: the longest stem all members share (kitabı + kitap → "kitap");
                // otherwise their common prefix. "…" marks a stem not found in the text.
                var shared = '';
                (candidateList[members[0]] || []).forEach(function (c) {
                    if (c.length > shared.length && validStem(c) && members.every(function (m) { return (candidateList[m] || []).indexOf(c) !== -1; })) {
                        shared = c;
                    }
                });
                if (!shared) {
                    shared = commonPrefix(members).replace(/'$/, '');
                }
                var shortest = members.slice().sort(function (a, b) { return a.length - b.length; })[0];
                if (members.indexOf(shared) !== -1) {
                    label = shared;
                } else if (shortest.indexOf(shared) === 0 && /^s?[ıiuü]$/.test(shortest.slice(shared.length))) {
                    label = shortest; // stem + -i/-si: show "işyeri" (found in the text) instead of "işyer"
                } else if (shared.length >= 3) {
                    label = shared + '…';
                } else {
                    label = shortest;
                }
            }
            members.forEach(function (w) { map[w] = label; });
        });
        return map;
    }

    var api = { group: group, candidates: candidates };
    if (typeof window !== 'undefined') { window.KDA_STEM_TR = api; }
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
