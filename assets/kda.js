/**
 * Keyword Density Analyzer: counting core and result tables
 *
 * window.KDA.analyze(html, options) : counts single words and 2-, 3- and
 *     4-word phrases (percentage = count ÷ total words).
 *     options.lang:    'auto' | 'en' | 'tr'
 *     options.numbers: count 3+ digit numbers (9001, 27001…) as words
 *     options.stem:    merge word forms (kda-stem-en.js / kda-stem-tr.js)
 * window.KDA.plainText(html)       : the plain text that is counted
 * window.KDA.detectLanguage(text)  : 'en' or 'tr'
 * window.KDA.buildUi(root, config) : builds the 2 + 2 tables inside root; the
 *     returned object's text(html) method counts and shows the given HTML.
 *
 * On the edit screen (#kda-app) the editor content is counted shortly after
 * the author stops typing (no need to save or publish). Nothing is counted
 * while the box is collapsed or the browser tab is in the background.
 */
(function () {
    'use strict';

    // ── Translations (filled in by PHP; English defaults) ──
    var T = window.KDA_I18N || {};
    function t(key, fallback, value) {
        var s = T[key] || fallback;
        return value === undefined ? s : s.replace('%s', value);
    }
    var LOCALE = T.locale || document.documentElement.lang || 'en-US';
    function num(n, decimals) {
        try {
            return decimals
                ? n.toLocaleString(LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
                : n.toLocaleString(LOCALE);
        } catch (e) {
            return decimals ? n.toFixed(decimals) : String(n);
        }
    }

    // ── Stop words: hidden from the lists when the option is on (still counted in the total) ──
    function toSet(text) {
        var set = {};
        text.split(/\s+/).forEach(function (w) { set[w] = true; });
        return set;
    }
    var STOP = {
        tr: toSet(
            've veya ya yahut ile ama fakat ancak lakin çünkü zira için gibi kadar göre üzere dolayı ' +
            'karşı rağmen doğru beri önce sonra bir bu şu o bunu şunu onu bunun şunun onun bunlar şunlar ' +
            'onlar bunları onları buna şuna ona da de ki mi mı mu mü ne ise yani hem hiç bile diye eğer ' +
            'belki hep zaten sadece yalnızca yalnız ayrıca aynı diğer başka bazı birçok birkaç her tüm ' +
            'bütün çok az daha en pek gayet olan olarak olur olması olduğu olduğunu olup oldu değil var ' +
            'yok ben sen biz siz kendi bizim sizin benim senin nasıl neden niçin nerede hangi kim şey ' +
            'kez ayrı tarafından içinde arasında üzerinde altında ilgili'
        ),
        en: toSet(
            'a an the and or but nor so yet if then else when while as because since until unless ' +
            'of to in on at by for with from into onto upon about above below over under between among ' +
            'through during before after against without within along across around behind beyond ' +
            'is are was were be been being am do does did done doing have has had having will would ' +
            'shall should can could may might must not no yes this that these those it its it\'s ' +
            'i me my mine we us our ours you your yours he him his she her hers they them their theirs ' +
            'who whom whose which what where why how all any both each few more most other some such ' +
            'only own same than too very just also even still there here up down out off again once ' +
            'further one ones many much every either neither via per etc'
        )
    };
    // Letters and words that point to Turkish
    var TR_LETTERS = /[çğıöşüÇĞİÖŞÜ]/g;

    var ROW_LIMIT = 200; // rows drawn at first ("Show all" draws the rest)

    // Paragraph, heading, list item, table cell… boundaries: phrases never cross them.
    var BLOCK = /<\/?(?:p|div|h[1-6]|li|ul|ol|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|caption|blockquote|pre|section|article|aside|header|footer|main|nav|figure|figcaption|hr|br|details|summary|button|label)\b[^>]*>/gi;
    var WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*(?:-[\p{L}\p{M}\p{N}]+)*/gu;
    var BREAKER = /[^\s\p{L}\p{M}\p{N}'’-]/u; // punctuation: splits phrases

    function lowerFor(lang) {
        return lang === 'tr'
            ? function (s) { return s.toLocaleLowerCase('tr-TR'); }
            : function (s) { return s.toLowerCase(); };
    }

    /* HTML → plain text. Shortcodes, comments, script/style are dropped;
       block tags become line breaks. */
    function plainText(html) {
        html = String(html || '')
            .replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1>/gi, ' ')
            .replace(/<!--[\s\S]*?-->/g, ' ')
            .replace(/\[\/?[A-Za-z][\w-]*(?:\s[^\]]*)?\]/g, ' ')
            .replace(BLOCK, '\n')
            .replace(/<[^>]*>/g, ' ');
        var ta = document.createElement('textarea');
        ta.innerHTML = html; // decodes entities (&amp; &nbsp; …), never runs code
        return ta.value.replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n[\s]*/g, '\n').trim();
    }

    /* 'tr' when the text has Turkish letters or more Turkish than English stop words. */
    function detectLanguage(text) {
        var sample = String(text || '').slice(0, 20000);
        var words = sample.toLowerCase().match(/[\p{L}']+/gu) || [];
        if (!words.length) { return 'en'; }
        var tr = 0, en = 0;
        words.forEach(function (w) {
            if (STOP.tr[w]) { tr++; }
            if (STOP.en[w]) { en++; }
        });
        var letters = (sample.match(TR_LETTERS) || []).length;
        if (letters / words.length > 0.05) { tr += words.length * 0.1; }
        return tr > en ? 'tr' : 'en';
    }

    /* Splits text into word sequences. Punctuation and (uncounted) numbers act
       as separators (null). With numbers on, 3+ digit numbers count as words;
       an inflected form ("9001'in") is reduced to the number itself. */
    function tokenize(text, numbers) {
        var sequences = [];
        text.split(/\n+/).forEach(function (line) {
            var seq = [];
            var last = 0;
            var m;
            WORD.lastIndex = 0;
            while ((m = WORD.exec(line)) !== null) {
                if (BREAKER.test(line.slice(last, m.index))) {
                    seq.push(null);
                }
                last = m.index + m[0].length;
                var w = m[0].replace(/’/g, "'");
                if (/^\p{N}/u.test(w) || !/\p{L}/u.test(w)) {
                    var n = w.split("'")[0];
                    seq.push(numbers && /^\d{3,}$/.test(n) ? n : null);
                } else {
                    seq.push(w);
                }
            }
            sequences.push(seq);
        });
        return sequences;
    }

    /* Lower-case key of every word. Turkish only: acronyms written with a
       Latin capital "I" (ISO, IAF, IEC…) become "ıso" with Turkish rules; they
       are merged with the dotted form ("iso") when all their "ı" letters come
       from "I" and the dotted form also occurs, or the word is a short acronym. */
    function keyMap(sequences, lang) {
        var lower = lowerFor(lang);
        var map = {};
        if (lang !== 'tr') {
            sequences.forEach(function (seq) {
                seq.forEach(function (w) { if (w) { map[w] = lower(w); } });
            });
            return map;
        }
        var info = {};
        var keyOf = {};
        sequences.forEach(function (seq) {
            seq.forEach(function (w) {
                if (!w) { return; }
                var k = lower(w);
                keyOf[w] = k;
                var i = info[k] || (info[k] = { realDotless: false, acronym: false });
                // Only the part before an apostrophe counts: "ISO'nun", "ISO'yı" → "ISO"
                var base = w.split("'")[0];
                if (base.indexOf('ı') !== -1) { i.realDotless = true; }
                if (base.length <= 5 && base === base.toLocaleUpperCase('tr-TR') && base.indexOf('I') !== -1) { i.acronym = true; }
            });
        });
        var merged = {};
        Object.keys(info).forEach(function (k) {
            merged[k] = k;
            var cut = k.indexOf("'");
            var head = cut === -1 ? k : k.slice(0, cut), tail = cut === -1 ? '' : k.slice(cut);
            if (head.indexOf('ı') !== -1 && !info[k].realDotless) {
                var dotted = head.replace(/ı/g, 'i') + tail;
                if (info[dotted] || info[k].acronym) {
                    merged[k] = dotted;
                }
            }
        });
        Object.keys(keyOf).forEach(function (w) { map[w] = merged[keyOf[w]]; });
        return map;
    }

    /* Single words (n1) and 2-, 3-, 4-word phrases (n2…n4). Phrases do not
       cross punctuation or paragraph/heading boundaries. With options.stem the
       keys are group labels and result.forms[table][label] = { form: count }. */
    function analyze(html, options) {
        options = options || {};
        var text = plainText(html);
        var lang = options.lang === 'en' || options.lang === 'tr' ? options.lang : detectLanguage(text);
        var sequences = tokenize(text, options.numbers);
        var keys = keyMap(sequences, lang);
        var stemmer = lang === 'tr' ? window.KDA_STEM_TR : window.KDA_STEM_EN;
        var groupMap = null;
        if (options.stem && stemmer) {
            var all = {};
            Object.keys(keys).forEach(function (w) { all[keys[w]] = true; });
            groupMap = stemmer.group(Object.keys(all), STOP[lang]);
        }

        var result = {
            lang: lang, detected: options.lang !== 'en' && options.lang !== 'tr',
            total: 0, stem: !!groupMap,
            n1: {}, n2: {}, n3: {}, n4: {}, forms: { n1: {}, n2: {}, n3: {}, n4: {} }
        };
        sequences.forEach(function (seq) {
            var window4 = [], labels = []; // last 4 words
            seq.forEach(function (w) {
                if (!w) { window4 = []; labels = []; return; }
                var k = keys[w];
                result.total++;
                window4.push(k);
                labels.push(groupMap ? groupMap[k] : k);
                if (window4.length > 4) { window4.shift(); labels.shift(); }
                for (var n = 1; n <= window4.length; n++) {
                    var table = 'n' + n;
                    var key = labels.slice(-n).join(' ');
                    result[table][key] = (result[table][key] || 0) + 1;
                    if (groupMap) {
                        var form = window4.slice(-n).join(' ');
                        var f = result.forms[table][key] || (result.forms[table][key] = {});
                        f[form] = (f[form] || 0) + 1;
                    }
                }
            });
        });
        return result;
    }

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    // ── Tables: single + two-word on top, three + four-word below ──
    // config.live: adds the "Live count" and "Count now" controls for the edit screen
    function buildUi(root, config) {
        config = config || {};
        var state = { hideStop: false, stem: false, numbers: true, lang: config.lang || 'auto', tables: {} };
        var lastHtml = '';
        var result = analyze('', state);
        var TABLES = ['n1', 'n2', 'n3', 'n4'];

        function tableSkeleton(name, title) {
            state.tables[name] = { field: 'count', dir: -1, filter: '', all: false };
            return '<div class="kda-table" data-table="' + name + '">' +
                '<div class="kda-table-head"><strong>' + esc(title) + '</strong> <span class="kda-rows"></span>' +
                '<input type="search" class="kda-filter" placeholder="' + esc(t('search', 'Search…')) + '"></div>' +
                '<div class="kda-scroll"><table><thead><tr>' +
                '<th data-field="rank">#</th><th data-field="word">' + esc(t('colKeyword', 'Keyword')) + '</th>' +
                '<th data-field="count" class="kda-num">' + esc(t('colCount', 'Count')) + '</th>' +
                '<th data-field="percent" class="kda-num">%</th>' +
                '</tr></thead><tbody></tbody></table>' +
                '<button type="button" class="button-link kda-show-all" hidden></button></div></div>';
        }

        var langSelect =
            '<label class="kda-option">' + esc(t('language', 'Analysis language')) + ': <select class="kda-lang">' +
            '<option value="auto">' + esc(t('auto', 'Auto-detect')) + '</option>' +
            '<option value="en">' + esc(t('english', 'English')) + '</option>' +
            '<option value="tr">' + esc(t('turkish', 'Turkish')) + '</option>' +
            '</select></label>';

        root.classList.add('kda-root');
        root.innerHTML =
            (config.live
                ? '<div class="kda-live"><label><input type="checkbox" class="kda-live-toggle" checked> ' + esc(t('liveCount', 'Live count (updates when you stop typing)')) + '</label> ' +
                  '<button type="button" class="button button-small kda-count-now">' + esc(t('countNow', 'Count now')) + '</button> <span class="kda-live-status"></span></div>'
                : '') +
            '<div class="kda-summary"></div>' +
            '<div class="kda-options">' +
            langSelect +
            '<label class="kda-option"><input type="checkbox" class="kda-numbers-toggle" checked> ' + esc(t('countNumbers', 'Count numbers too (9001, 27001…)')) + '</label>' +
            '<label class="kda-option"><input type="checkbox" class="kda-stem-toggle"> <strong>' + esc(t('mergeForms', 'Merge word forms')) + '</strong> <span class="kda-hint"></span></label>' +
            '<label class="kda-option"><input type="checkbox" class="kda-stop-toggle"> ' + esc(t('hideStop', 'Hide stop words in the lists')) + ' <span class="kda-stop-hint"></span></label>' +
            '</div>' +
            '<div class="kda-grid">' +
            tableSkeleton('n1', t('single', 'Single words')) +
            tableSkeleton('n2', t('two', 'Two-word phrases')) +
            tableSkeleton('n3', t('three', 'Three-word phrases')) +
            tableSkeleton('n4', t('four', 'Four-word phrases')) +
            '</div>';
        root.querySelector('.kda-lang').value = state.lang;

        function drawTable(name) {
            var box = root.querySelector('[data-table="' + name + '"]');
            var ts = state.tables[name];
            var counts = result[name];
            var forms = result.stem ? result.forms[name] : null;
            var stop = STOP[result.lang];
            var lower = lowerFor(result.lang);
            var rows = [];
            Object.keys(counts).forEach(function (k) {
                if (state.hideStop) {
                    // Single words: the stop word itself. Phrases: those starting or ending with one.
                    var parts = k.split(' ');
                    if (stop[parts[0]] || stop[parts[parts.length - 1]]) { return; }
                }
                rows.push({ word: k, count: counts[k] });
            });
            // Rank is always by count, highest first
            rows.sort(function (a, b) { return b.count - a.count || a.word.localeCompare(b.word, result.lang); });
            rows.forEach(function (r, i) { r.rank = i + 1; r.percent = result.total ? r.count / result.total * 100 : 0; });

            // Stem mode: the forms merged into a row, most frequent first (also searchable)
            var formsOf = function (r) {
                if (!forms || !forms[r.word]) { return []; }
                var f = forms[r.word];
                var list = Object.keys(f);
                return list.length > 1 ? list.sort(function (a, b) { return f[b] - f[a]; }).map(function (x) { return [x, f[x]]; }) : [];
            };

            // First click: count/percent high → low, keyword A → Z, rank 1 → N
            var dir = (ts.field === 'word' || ts.field === 'rank') ? -ts.dir : ts.dir;
            var q = lower(ts.filter.trim());
            var visible = q ? rows.filter(function (r) {
                return r.word.indexOf(q) !== -1 || formsOf(r).some(function (f) { return f[0].indexOf(q) !== -1; });
            }) : rows;
            if (ts.field !== 'rank' || dir < 0) {
                visible = visible.slice().sort(function (a, b) {
                    var x = a[ts.field], y = b[ts.field];
                    var d = ts.field === 'word' ? x.localeCompare(y, result.lang) : x - y;
                    return d ? d * dir : a.rank - b.rank;
                });
            }

            box.querySelector('.kda-rows').textContent = '(' + num(rows.length) + ')';
            box.querySelectorAll('th').forEach(function (th) {
                th.classList.toggle('kda-sorted', th.getAttribute('data-field') === ts.field);
                th.setAttribute('data-dir', dir > 0 ? 'asc' : 'desc');
            });

            // Long tables: only the first ROW_LIMIT rows are drawn
            var drawn = ts.all ? visible : visible.slice(0, ROW_LIMIT);
            var html = '';
            drawn.forEach(function (r) {
                var f = formsOf(r);
                html += '<tr' + (r.percent >= 3 ? ' class="kda-high"' : '') + '><td>' + r.rank + '</td><td>' + esc(r.word) +
                    (f.length ? '<div class="kda-forms">' + f.map(function (x) { return esc(x[0]) + ' ' + x[1]; }).join(' · ') + '</div>' : '') +
                    '</td><td class="kda-num">' + r.count + '</td><td class="kda-num">' + num(r.percent, 2) + '</td></tr>';
            });
            if (!html) {
                html = '<tr><td colspan="4" class="kda-empty">' + esc(result.total ? t('noMatch', 'No matching entries.') : t('noText', 'No text yet.')) + '</td></tr>';
            }
            box.querySelector('tbody').innerHTML = html;
            var btn = box.querySelector('.kda-show-all');
            btn.hidden = drawn.length >= visible.length;
            btn.textContent = t('showAll', 'Show all (%s rows)', num(visible.length));
        }

        function drawAll() {
            var langName = result.lang === 'tr' ? t('turkish', 'Turkish') : t('english', 'English');
            root.querySelector('.kda-summary').innerHTML =
                esc(t('totalWords', 'Total words')) + ': <strong>' + num(result.total) + '</strong> · ' +
                esc(result.stem ? t('distinctGroups', 'Distinct word groups') : t('distinctWords', 'Distinct words')) +
                ': <strong>' + num(Object.keys(result.n1).length) + '</strong> · ' +
                esc(t('languageShort', 'Language')) + ': <strong>' +
                esc(result.detected ? t('detected', '%s (auto-detected)', langName) : langName) + '</strong> · ' +
                esc(t('percentNote', 'Percentage = count ÷ total words.')) +
                ' <span class="kda-high-note">' + esc(t('highNote', '3% and above is highlighted.')) + '</span>';
            root.querySelector('.kda-hint').textContent = result.lang === 'tr'
                ? t('mergeHintTr', '(işyerinde, işyerlerinde → işyeri)')
                : t('mergeHintEn', '(audits, auditing, audited → audit)');
            root.querySelector('.kda-stop-hint').textContent = result.lang === 'tr'
                ? t('stopHintTr', '(ve, bir, için, ile…)')
                : t('stopHintEn', '(the, and, of, to…)');
            TABLES.forEach(drawTable);
        }

        function recount() {
            result = analyze(lastHtml, state);
            drawAll();
        }

        root.querySelector('.kda-lang').addEventListener('change', function () {
            state.lang = this.value;
            try { localStorage.setItem('kda_lang', state.lang); } catch (e) { /* not important */ }
            recount();
        });
        root.querySelector('.kda-stop-toggle').addEventListener('change', function () {
            state.hideStop = this.checked;
            drawAll();
        });
        root.querySelector('.kda-stem-toggle').addEventListener('change', function () {
            state.stem = this.checked;
            recount();
        });
        root.querySelector('.kda-numbers-toggle').addEventListener('change', function () {
            state.numbers = this.checked;
            recount();
        });
        root.querySelectorAll('.kda-table').forEach(function (box) {
            var name = box.getAttribute('data-table');
            var timer = null;
            box.querySelector('.kda-filter').addEventListener('input', function () {
                var value = this.value;
                clearTimeout(timer);
                timer = setTimeout(function () {
                    state.tables[name].filter = value;
                    drawTable(name);
                }, 150);
            });
            box.querySelector('thead').addEventListener('click', function (e) {
                var th = e.target.closest('th');
                if (!th) { return; }
                var ts = state.tables[name];
                var field = th.getAttribute('data-field');
                if (ts.field === field) {
                    ts.dir = -ts.dir;
                } else {
                    ts.field = field;
                    ts.dir = -1;
                }
                drawTable(name);
            });
            box.querySelector('.kda-show-all').addEventListener('click', function () {
                state.tables[name].all = true;
                drawTable(name);
            });
        });

        drawAll();
        return {
            text: function (html) {
                lastHtml = html;
                recount();
                return result;
            }
        };
    }

    function savedLang() {
        try { return localStorage.getItem('kda_lang') || 'auto'; } catch (e) { return 'auto'; }
    }

    window.KDA = { analyze: analyze, plainText: plainText, detectLanguage: detectLanguage, buildUi: buildUi, savedLang: savedLang, t: t, esc: esc };

    // ── Edit screen: count the editor content ──
    var app = document.getElementById('kda-app');
    if (!app) {
        return;
    }

    var DELAY = 1500;         // ms after the author stops typing
    var BACKUP_CHECK = 5000;  // rare fallback check in case an event is missed (ms)

    function isBlockEditor() {
        return document.body.classList.contains('block-editor-page') && window.wp && wp.data && wp.data.select('core/editor');
    }

    /* Current editor content (unsaved changes included). */
    function editorContent() {
        try {
            if (isBlockEditor()) {
                return wp.data.select('core/editor').getEditedPostContent() || '';
            }
        } catch (e) { /* no block editor */ }
        if (window.tinymce) {
            var ed = window.tinymce.get('content');
            if (ed && !ed.isHidden()) {
                return ed.getContent();
            }
        }
        var ta = document.getElementById('content');
        return ta ? ta.value : '';
    }

    var ui = buildUi(app, { live: true, lang: savedLang() });
    var box = document.getElementById('kda_box');
    var emptyNote = document.getElementById('kda-empty-note');
    var liveToggle = app.querySelector('.kda-live-toggle');
    var liveStatus = app.querySelector('.kda-live-status');
    var lastContent = null;
    var pending = null;
    var changed = true;

    /* Do not count while the box is collapsed or the tab is in the background */
    function isVisible() {
        return !document.hidden && !(box && box.classList.contains('closed'));
    }

    function count(force) {
        pending = null;
        if (!force && (!liveToggle.checked || !isVisible())) {
            return;
        }
        var content = editorContent();
        changed = false;
        if (content === lastContent && !force) {
            return;
        }
        lastContent = content;
        var res = ui.text(content);
        liveStatus.textContent = t('lastCount', 'Last count: %s', new Date().toLocaleTimeString(LOCALE));
        if (emptyNote) {
            emptyNote.hidden = res.total > 0; // empty editor: suggest analysing the published page
        }
    }

    /* Restarts on every keystroke; counts DELAY ms after typing stops. */
    function schedule() {
        changed = true;
        clearTimeout(pending);
        pending = setTimeout(count, DELAY);
    }

    // Classic editor: Visual (TinyMCE) and Text tabs
    var EVENTS = 'input keyup paste cut change SetContent Undo Redo ExecCommand';
    function bindTinymce(ed) {
        if (ed && ed.id === 'content' && !ed._kdaBound) {
            ed._kdaBound = true;
            ed.on(EVENTS, schedule);
        }
    }
    if (window.tinymce) {
        bindTinymce(window.tinymce.get('content'));
        window.tinymce.on('AddEditor', function (e) { bindTinymce(e.editor); });
    }
    var textarea = document.getElementById('content');
    if (textarea) {
        textarea.addEventListener('input', schedule);
    }
    // Visual/Text tab switches, adding media, etc.
    document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('#wp-content-wrap, .wp-switch-editor, #insert-media-button')) {
            schedule();
        }
    });

    // Block editor: when the block list changes (cheap reference check)
    try {
        if (isBlockEditor() && wp.data.subscribe) {
            var lastBlocks = null;
            wp.data.subscribe(function () {
                var b = wp.data.select('core/block-editor') && wp.data.select('core/block-editor').getBlocks();
                if (b !== lastBlocks) {
                    lastBlocks = b;
                    schedule();
                }
            });
        }
    } catch (e) { /* no block editor */ }

    // Count pending changes when the box opens, the tab comes back or live count is switched on
    document.addEventListener('visibilitychange', function () {
        if (isVisible() && changed) { schedule(); }
    });
    if (box && window.MutationObserver) {
        new MutationObserver(function () {
            if (isVisible() && changed) { schedule(); }
        }).observe(box, { attributes: true, attributeFilter: ['class'] });
    }
    liveToggle.addEventListener('change', function () {
        if (this.checked) { schedule(); }
    });
    app.querySelector('.kda-count-now').addEventListener('click', function () {
        count(true);
    });

    // Fallback in case an event is missed (does not interrupt typing)
    setInterval(function () {
        if (!pending && liveToggle.checked && isVisible()) {
            count(false);
        }
    }, BACKUP_CHECK);

    count(true);
})();
