/**
 * Keyword Density Analyzer: English stem grouping
 *
 * window.KDA_STEM_EN.stem(word)          → Porter stem ("auditing" → "audit")
 * window.KDA_STEM_EN.group(words, skip)  → { word: groupLabel }
 *
 * Uses the classic Porter (1980) algorithm. Words of the SAME text that share
 * a stem are merged into one group. The label is the stem itself when it
 * occurs in the text, otherwise the shortest member ("audits", "auditing",
 * "audited" → "audit" if present, else "audits").
 */
(function () {
    'use strict';

    function isConsonant(w, i) {
        var c = w[i];
        if ('aeiou'.indexOf(c) !== -1) { return false; }
        if (c === 'y') { return i === 0 ? true : !isConsonant(w, i - 1); }
        return true;
    }

    /* m = number of VC sequences in the stem */
    function measure(s) {
        var n = 0, i = 0, len = s.length;
        while (i < len && isConsonant(s, i)) { i++; }
        while (i < len) {
            while (i < len && !isConsonant(s, i)) { i++; }
            if (i >= len) { break; }
            while (i < len && isConsonant(s, i)) { i++; }
            n++;
        }
        return n;
    }

    function hasVowel(s) {
        for (var i = 0; i < s.length; i++) {
            if (!isConsonant(s, i)) { return true; }
        }
        return false;
    }

    function endsDoubleConsonant(s) {
        var l = s.length;
        return l >= 2 && s[l - 1] === s[l - 2] && isConsonant(s, l - 1);
    }

    /* cvc where the last c is not w, x or y */
    function endsCvc(s) {
        var l = s.length;
        if (l < 3) { return false; }
        if (!isConsonant(s, l - 1) || isConsonant(s, l - 2) || !isConsonant(s, l - 3)) { return false; }
        return 'wxy'.indexOf(s[l - 1]) === -1;
    }

    function ends(w, suffix) {
        return w.length >= suffix.length && w.slice(-suffix.length) === suffix;
    }

    /* Replace suffix when the remaining stem has m > minM */
    function replaceIf(w, rules, minM) {
        for (var i = 0; i < rules.length; i++) {
            var from = rules[i][0], to = rules[i][1];
            if (ends(w, from)) {
                var stem = w.slice(0, -from.length);
                return measure(stem) > minM ? stem + to : w;
            }
        }
        return w;
    }

    var STEP2 = [
        ['ational', 'ate'], ['tional', 'tion'], ['enci', 'ence'], ['anci', 'ance'], ['izer', 'ize'],
        ['bli', 'ble'], ['alli', 'al'], ['entli', 'ent'], ['eli', 'e'], ['ousli', 'ous'],
        ['ization', 'ize'], ['ation', 'ate'], ['ator', 'ate'], ['alism', 'al'], ['iveness', 'ive'],
        ['fulness', 'ful'], ['ousness', 'ous'], ['aliti', 'al'], ['iviti', 'ive'], ['biliti', 'ble'],
        ['logi', 'log']
    ];
    var STEP3 = [
        ['icate', 'ic'], ['ative', ''], ['alize', 'al'], ['iciti', 'ic'], ['ical', 'ic'], ['ful', ''], ['ness', '']
    ];
    var STEP4 = [
        'al', 'ance', 'ence', 'er', 'ic', 'able', 'ible', 'ant', 'ement', 'ment', 'ent',
        'ion', 'ou', 'ism', 'ate', 'iti', 'ous', 'ive', 'ize'
    ];
    // Longest suffix first so that "ement" wins over "ment" and "ent"
    STEP2.sort(function (a, b) { return b[0].length - a[0].length; });
    STEP3.sort(function (a, b) { return b[0].length - a[0].length; });
    STEP4.sort(function (a, b) { return b.length - a.length; });

    function stem(word) {
        var w = String(word || '').toLowerCase();
        if (w.length <= 2 || !/^[a-z]+$/.test(w)) { return w; }

        // Step 1a: plurals
        if (ends(w, 'sses')) { w = w.slice(0, -2); }
        else if (ends(w, 'ies')) { w = w.slice(0, -2); }
        else if (ends(w, 'ss')) { /* keep */ }
        else if (ends(w, 's')) { w = w.slice(0, -1); }

        // Step 1b: -eed, -ed, -ing
        var extra = false;
        if (ends(w, 'eed')) {
            if (measure(w.slice(0, -3)) > 0) { w = w.slice(0, -1); }
        } else if (ends(w, 'ed') && hasVowel(w.slice(0, -2))) {
            w = w.slice(0, -2); extra = true;
        } else if (ends(w, 'ing') && hasVowel(w.slice(0, -3))) {
            w = w.slice(0, -3); extra = true;
        }
        if (extra) {
            if (ends(w, 'at') || ends(w, 'bl') || ends(w, 'iz')) { w += 'e'; }
            else if (endsDoubleConsonant(w) && 'lsz'.indexOf(w[w.length - 1]) === -1) { w = w.slice(0, -1); }
            else if (measure(w) === 1 && endsCvc(w)) { w += 'e'; }
        }

        // Step 1c: y → i
        if (ends(w, 'y') && hasVowel(w.slice(0, -1))) { w = w.slice(0, -1) + 'i'; }

        // Steps 2 and 3: suffix mapping when m > 0
        w = replaceIf(w, STEP2, 0);
        w = replaceIf(w, STEP3, 0);

        // Step 4: remove suffixes when m > 1
        for (var i = 0; i < STEP4.length; i++) {
            var s = STEP4[i];
            if (ends(w, s)) {
                var base = w.slice(0, -s.length);
                if (measure(base) > 1 && (s !== 'ion' || /[st]$/.test(base))) { w = base; }
                break;
            }
        }

        // Step 5a: final e
        if (ends(w, 'e')) {
            var b = w.slice(0, -1), m = measure(b);
            if (m > 1 || (m === 1 && !endsCvc(b))) { w = b; }
        }
        // Step 5b: ll → l
        if (measure(w) > 1 && endsDoubleConsonant(w) && ends(w, 'l')) { w = w.slice(0, -1); }
        return w;
    }

    var cache = {};
    function cachedStem(word) {
        if (!(word in cache)) { cache[word] = stem(word); }
        return cache[word];
    }

    /* words: distinct lower-case words of one text. skip: { word: true }
       (stop words are not merged). Returns { word: groupLabel }. */
    function group(words, skip) {
        skip = skip || {};
        var byStem = {};
        words.forEach(function (w) {
            // Possessives join their base word: "company's", "companies'" → "company…"
            var base = w.replace(/'s?$/, '');
            var key = skip[w] || base.indexOf("'") !== -1 ? '\u0000' + w : cachedStem(base);
            if (key.length < 3 && key[0] !== '\u0000') { key = '\u0000' + w; }
            (byStem[key] = byStem[key] || []).push(w);
        });
        var map = {};
        Object.keys(byStem).forEach(function (key) {
            var members = byStem[key];
            var label = members[0];
            if (members.length > 1) {
                // Prefer the stem, else the shortest base form ("company's" counts as "company")
                var bases = members.map(function (w) { return w.replace(/'s?$/, ''); });
                label = members.indexOf(key) !== -1
                    ? key
                    : bases.sort(function (a, b) { return a.length - b.length || a.localeCompare(b); })[0];
            }
            members.forEach(function (w) { map[w] = label; });
        });
        return map;
    }

    var api = { stem: stem, group: group };
    if (typeof window !== 'undefined') { window.KDA_STEM_EN = api; }
    if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
})();
