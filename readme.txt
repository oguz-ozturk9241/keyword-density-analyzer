=== Keyword Density Analyzer ===
Contributors: oguzozturk
Tags: keyword density, seo, content analysis, stemming, turkish
Requires at least: 5.0
Tested up to: 6.7
Requires PHP: 7.0
Stable tag: 2.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Live keyword density for English and Turkish content: single words and 2-4 word phrases, with optional word-form merging.

== Description ==

Keyword Density Analyzer shows how often each word and phrase appears in your content, with count and percentage. It updates live while you write and can also analyze any published page.

All analysis runs in the browser. The plugin uses no external services, no API keys and no tracking.

= Features =

* Live analysis box under the editor (Classic and Block editors, posts, pages and custom post types).
* Separate tables for single words and 2, 3 and 4-word phrases. Words at 3% and above are highlighted.
* Tools > Keyword Density analyzes any published page of your site, including theme-generated pages, or a page on another site.
* Automatic English / Turkish language detection, or set the language by hand.
* Optional stemming: Porter algorithm for English (audits, auditing, audited → audit) and a Turkish suffix stripper (işyerinde, işyerlerinde → işyer…).
* Stop words for each language, Turkish İ/ı lower-casing, acronyms with suffixes (ISO'nun → iso), optional number counting.
* English interface with a complete Turkish (tr_TR) translation included.

== Installation ==

1. Upload the `keyword-density-analyzer` folder to `/wp-content/plugins/`, or upload the ZIP under Plugins > Add New > Upload Plugin.
2. Activate the plugin.
3. Open a post or page to see the Keyword Density box, or go to Tools > Keyword Density.

== Frequently Asked Questions ==

= Does it send my content anywhere? =

No. Text is analyzed in your browser. When you analyze a published page, WordPress fetches that page from your own server.

= Which languages are supported? =

English and Turkish, for both the analysis (stop words, stemming) and the interface.

== Changelog ==

= 2.0.0 =
* English analysis with Porter stemming and English stop words.
* Automatic language detection with a manual language setting.
* English interface with Turkish translation.

= 1.5 =
* Turkish-only version.
