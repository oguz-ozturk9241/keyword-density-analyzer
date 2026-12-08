# Keyword Density Analyzer

A lightweight WordPress plugin that shows keyword density for **English and Turkish** content: single words and 2-, 3- and 4-word phrases, with count and percentage. It updates live while you write, and it can also analyze any published page.

No external services, no API keys, no tracking. All analysis runs in the browser.

## Features

- **Live analysis in the editor.** A box under the editor (Classic and Block editors, posts, pages and custom post types) recounts as you type, before you publish.
- **Single words and phrases.** Separate tables for 1, 2, 3 and 4-word phrases, sorted by frequency. Words at 3% and above are highlighted.
- **Published page analysis.** *Tools → Keyword Density* fetches any page of your site (including theme-generated pages such as the home page or archives) or a page on another site, and lets you limit the analysis to the main content area.
- **Language detection.** English or Turkish is detected automatically from the text. You can also set the language by hand.
- **Word-form merging (stemming).**
  - English uses the Porter algorithm: *audits, auditing, audited → audit*; *company's, companies → company*.
  - Turkish uses a suffix stripper built for Turkish morphology (vowel harmony, buffer letters, consonant softening): *işyerinde, işyerlerinde, işyerinizde → işyer…*; *kitabı, kitaplarda → kitap*.
  - Only forms that occur in the same text are merged, and each group shows the exact forms it contains.
- **Language-aware text handling.** Stop words for each language, Turkish dotted/dotless *İ/ı* lower-casing, acronyms with suffixes (*ISO'nun → iso*), and an option to count numbers (*9001, 27001*).
- **Translation ready.** The interface is in English, with a complete Turkish translation included (`languages/`).

## Installation

1. Download this repository as a ZIP (**Code → Download ZIP**).
2. In WordPress, go to **Plugins → Add New → Upload Plugin**, choose the ZIP and activate it.

Or copy the `keyword-density-analyzer` folder into `wp-content/plugins/`.

## Usage

- **While writing:** open any post or page. The *Keyword Density* box appears under the editor.
- **Published pages:** go to **Tools → Keyword Density**, pick a page or paste a URL, then click *Analyze*. The *Keyword density* link in the post and page lists opens a published page there directly.

## Requirements

- WordPress 5.0 or later
- PHP 7.0 or later

## Language support

| Language | Analysis (stop words, stemming) | Interface |
|---|---|---|
| English | ✓ | ✓ (default) |
| Turkish (Türkçe) | ✓ | ✓ (tr_TR translation included) |

## Development

```bash
node tests/stem-en.test.js     # English stemmer and grouping
node tests/stem-tr.test.js     # Turkish grouping
python tools/build-translations.py   # rebuild .mo files and check string coverage
```

`tests/browser-test.html` runs the full analysis in a browser and renders the real plugin UI with English and Turkish samples. Serve the plugin folder over HTTP (for example `python -m http.server`) and open `/tests/browser-test.html`.

### Filters

- `kda_post_types`: array of post types that get the editor box.

## License

[GPL-2.0-or-later](LICENSE), the same license as WordPress.
