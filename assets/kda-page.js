/**
 * Keyword Density Analyzer: Tools > Keyword Density page
 *
 * Downloads the selected page the way a visitor sees it (no login cookies),
 * finds the main content area, removes common areas such as the menu, top
 * bar, breadcrumbs, table of contents, sidebar and footer, and counts the
 * rest. If the browser cannot fetch the page, it retries through the server
 * (admin-ajax).
 */
(function () {
    'use strict';

    var form = document.getElementById('kda-page-form');
    if (!form || !window.KDA) {
        return;
    }
    var t = window.KDA.t, esc = window.KDA.esc;
    var config = window.KDA_PAGE || {};
    var picker = document.getElementById('kda-pick');
    var address = document.getElementById('kda-url');
    var area = document.getElementById('kda-area');
    var statusEl = document.getElementById('kda-status');
    var textBox = document.getElementById('kda-text-box');
    var textArea = document.getElementById('kda-text');
    var resultRoot = document.getElementById('kda-page-result');
    var ui = null;

    /* Known article containers (in priority order). Without a match: main,
       then the whole page with common areas removed. */
    var CONTENT_AREAS = [
        '.entry-content', '.article-content', '.post-content', '.page-content',
        '[itemprop="articleBody"]', '.elementor-widget-theme-post-content',
        'main', '[role="main"]', '#main', '#primary', '#content', 'article'
    ];
    var NOISE = [
        'script', 'style', 'noscript', 'template', 'svg', 'iframe', 'canvas', 'video', 'audio', 'object',
        'nav', 'aside', 'form', 'button', 'select', 'textarea', 'input', 'footer',
        '[role="navigation"]', '[role="banner"]', '[role="contentinfo"]', '[role="complementary"]', '[role="search"]',
        '[hidden]', '[aria-hidden="true"]', '#wpadminbar'
    ].join(',');
    // A class or id ending in one of these patterns marks a common area
    // (e.g. "site-header", "main-navbar", "ez-toc-container", "article-meta").
    var COMMON_NAME = /^(?:[\w]+[-_])*(?:topbar|top-bar|navbar|nav-menu|main-menu|menu|breadcrumbs?|sidebar|widget-area|site-header|masthead|site-footer|footer[-\w]*|copyright[-\w]*|cookie[-\w]*|popup|modal|sharing|share-buttons|social-links|social-share|social-icons|related-posts|comments-area|comments|comment-respond|screen-reader-text|ez-toc[-\w]*|toc|table-of-contents|float-stack|floating[-\w]*|whatsapp[-\w]*|back-to-top|post-meta|entry-meta|article-meta|byline|article-tags|post-tags|tags-links|tag-pill|pagination|nav-links|author-box|post-navigation|edit-link|post-edit-link|editsection|jump-link|navbox|catlinks|printfooter)$/i;

    function isCommon(el) {
        if (el.id && COMMON_NAME.test(el.id)) {
            return true;
        }
        var classes = (el.getAttribute('class') || '').split(/\s+/);
        for (var i = 0; i < classes.length; i++) {
            if (classes[i] && COMMON_NAME.test(classes[i])) {
                return true;
            }
        }
        return /display\s*:\s*none/i.test(el.getAttribute('style') || '');
    }

    function describe(el) {
        var s = el.tagName.toLowerCase();
        if (el.id) { s += '#' + el.id; }
        var c = (el.getAttribute('class') || '').trim().split(/\s+/)[0];
        if (c) { s += '.' + c; }
        return s;
    }

    /* Extracts the content to count from downloaded HTML: { html, area } */
    function extractContent(html, selector) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var root = null;
        if (selector) {
            try {
                root = doc.querySelector(selector);
            } catch (e) {
                throw new Error(t('badSelector', 'Invalid content area selector: %s', selector));
            }
            if (!root) {
                throw new Error(t('selectorMissing', 'No "%s" area was found on the page.', selector));
            }
        } else {
            for (var i = 0; i < CONTENT_AREAS.length && !root; i++) {
                var candidate = doc.querySelector(CONTENT_AREAS[i]);
                if (candidate && candidate.textContent.replace(/\s+/g, '').length > 100) {
                    root = candidate;
                }
            }
            root = root || doc.body;
        }
        root.querySelectorAll(NOISE).forEach(function (el) { el.remove(); });
        // Site header: a common area when it holds a menu or has no H1
        root.querySelectorAll('header').forEach(function (el) {
            if (el.querySelector('nav, [class*="menu"]') || !el.querySelector('h1')) { el.remove(); }
        });
        Array.prototype.slice.call(root.querySelectorAll('[id], [class], [style]')).forEach(function (el) {
            if (el.isConnected && isCommon(el)) { el.remove(); }
        });
        return { html: root.innerHTML, area: root === doc.body ? t('wholePage', 'whole page (common areas removed)') : describe(root) };
    }

    /* Is the address on this site? (www is ignored) */
    function isOwnSite(url) {
        try {
            var host = function (u) { return new URL(u, location.href).hostname.replace(/^www\./i, '').toLowerCase(); };
            return host(url) === host(config.site || location.href);
        } catch (e) {
            return false;
        }
    }

    function fetchViaServer(url) {
        var fd = new FormData();
        fd.append('action', 'kda_fetch_page');
        fd.append('nonce', config.nonce || '');
        fd.append('url', url);
        return fetch(config.ajax, { method: 'POST', body: fd, credentials: 'same-origin' })
            .then(function (r) {
                return r.json().catch(function () { throw new Error(t('unexpected', 'Unexpected response from the server (HTTP %s).', r.status)); });
            })
            .then(function (j) {
                if (!j || !j.success) { throw new Error((j && j.data) || t('notFetched', 'The page could not be fetched.')); }
                return j.data.html;
            });
    }

    function fetchPage(url) {
        // Browsers cannot read other sites' pages (CORS): go through the server.
        if (!isOwnSite(url)) {
            return fetchViaServer(url);
        }
        var u = url + (url.indexOf('?') === -1 ? '?' : '&') + 'kda_nc=' + Date.now();
        return fetch(u, { credentials: 'omit', cache: 'no-store' }).then(function (r) {
            if (!r.ok) {
                var err = new Error(t('httpError', 'The page could not be opened (HTTP %s).', r.status));
                err.reached = true; // the page answered with an error: retrying through the server will not help
                throw err;
            }
            return r.text();
        }).catch(function (e) {
            if (e.reached) {
                throw e;
            }
            return fetchViaServer(url); // the browser could not reach the page at all: try the server
        });
    }

    function status(message, isError) {
        statusEl.innerHTML = message;
        statusEl.className = isError ? 'kda-status kda-error' : 'kda-status';
    }

    function run() {
        var url = address.value.trim();
        if (!url) {
            status(esc(t('pickOrType', 'Select a page or enter an address.')), true);
            return;
        }
        var selector = area.value.trim();
        try { localStorage.setItem('kda_area', selector); } catch (e) { /* not important */ }
        status(esc(isOwnSite(url) ? t('fetching', 'Fetching the page…') : t('fetchingServer', 'Fetching the page through the server (other site)…')));
        // Hide the previous page's results until the new ones arrive (or an error occurs)
        resultRoot.hidden = true;
        textBox.hidden = true;
        fetchPage(url).then(function (html) {
            var content = extractContent(html, selector);
            if (!ui) {
                ui = window.KDA.buildUi(resultRoot, { lang: window.KDA.savedLang() });
            }
            ui.text(content.html); // changing options in the tables recounts
            textArea.value = window.KDA.plainText(content.html);
            resultRoot.hidden = false;
            textBox.hidden = false;
            status(esc(t('pageLabel', 'Page')) + ': <a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(url) + '</a> · ' +
                esc(t('areaLabel', 'Counted area')) + ': <code>' + esc(content.area) + '</code>');
        }).catch(function (e) {
            status(esc(t('failed', 'Analysis failed: %s', e.message)), true);
        });
    }

    try { area.value = localStorage.getItem('kda_area') || ''; } catch (e) { /* not important */ }
    picker.addEventListener('change', function () {
        if (picker.value) {
            address.value = picker.value;
            run();
        }
    });
    form.addEventListener('submit', function (e) {
        e.preventDefault();
        run();
    });
    // Coming from the post list or the edit screen with ?url=: analyse right away
    if (address.value) {
        run();
    }

    window.KDA.extractContent = extractContent; // for testing
})();
