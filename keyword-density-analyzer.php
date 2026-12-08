<?php
/**
 * Plugin Name:       Keyword Density Analyzer
 * Plugin URI:        https://github.com/oguz-ozturk9241/keyword-density-analyzer
 * Description:       Live keyword density for English and Turkish content. Counts single words and 2-, 3- and 4-word phrases while you write, and analyzes any published page, including theme-generated pages and pages on other sites. Optional stemming merges word forms (audits, auditing → audit; işyerinde, işyerlerinde → işyeri).
 * Version:           2.0.0
 * Requires at least: 5.0
 * Requires PHP:      7.0
 * Author:            Oğuz Öztürk
 * Author URI:        https://github.com/oguz-ozturk9241
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       keyword-density-analyzer
 * Domain Path:       /languages
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'KDA_VERSION', '2.0.0' );

function kda_load_textdomain() {
    load_plugin_textdomain( 'keyword-density-analyzer', false, dirname( plugin_basename( __FILE__ ) ) . '/languages' );
}
add_action( 'init', 'kda_load_textdomain' );

/* Post types that get the box: every type with an admin UI and the content
   editor (posts, pages and custom types). */
function kda_post_types() {
    $skip  = array( 'attachment', 'wp_block', 'wp_template', 'wp_template_part', 'wp_navigation' );
    $types = array();
    foreach ( get_post_types( array( 'show_ui' => true ), 'names' ) as $type ) {
        if ( post_type_supports( $type, 'editor' ) && ! in_array( $type, $skip, true ) ) {
            $types[] = $type;
        }
    }
    return apply_filters( 'kda_post_types', $types );
}

/* Link that analyzes an address on the Tools page. */
function kda_analyze_link( $url ) {
    return admin_url( 'tools.php?page=keyword-density&url=' . rawurlencode( $url ) );
}

// ═══════════════════════════════════════════════════════════
// 1. Edit screen: a box that counts the editor content live
// ═══════════════════════════════════════════════════════════
function kda_add_box() {
    add_meta_box(
        'kda_box',
        __( 'Keyword Density', 'keyword-density-analyzer' ),
        'kda_box_html',
        kda_post_types(),
        'normal',
        'high'
    );
}
add_action( 'add_meta_boxes', 'kda_add_box' );

/* kda.js fills the box; counting happens in the browser on the current
   editor content (no need to save). */
function kda_box_html( $post ) {
    $published = $post->post_status === 'publish';
    $link      = $published ? kda_analyze_link( get_permalink( $post ) ) : '';

    echo '<p id="kda-empty-note" class="kda-note" hidden>';
    echo esc_html__( 'The editor is empty. If this page gets its text from the theme (template),', 'keyword-density-analyzer' ) . ' ';
    if ( $published ) {
        echo '<a href="' . esc_url( $link ) . '">' . esc_html__( 'analyze the published page →', 'keyword-density-analyzer' ) . '</a>';
    } else {
        echo esc_html__( 'you can analyze it under Tools > Keyword Density after publishing.', 'keyword-density-analyzer' );
    }
    echo '</p>';
    echo '<div id="kda-app"><p>' . esc_html__( 'Calculating…', 'keyword-density-analyzer' ) . '</p></div>';
    if ( $published ) {
        echo '<p class="kda-bottom-link"><a href="' . esc_url( $link ) . '">' . esc_html__( 'Analyze the published version of this page →', 'keyword-density-analyzer' ) . '</a></p>';
    }
    echo '<noscript><p>' . esc_html__( 'JavaScript must be enabled for this box to work.', 'keyword-density-analyzer' ) . '</p></noscript>';
}

// ═══════════════════════════════════════════════════════════
// 2. Tools > Keyword Density: analyze a published page
// ═══════════════════════════════════════════════════════════
function kda_add_menu() {
    add_management_page(
        __( 'Keyword Density', 'keyword-density-analyzer' ),
        __( 'Keyword Density', 'keyword-density-analyzer' ),
        'edit_posts',
        'keyword-density',
        'kda_tools_page'
    );
}
add_action( 'admin_menu', 'kda_add_menu' );

/* Pages in the drop-down: home page, pages (hierarchical), posts and other
   public types; published only. */
function kda_page_options_html() {
    $html  = '<option value="">' . esc_html__( '— Select a page —', 'keyword-density-analyzer' ) . '</option>';
    $html .= '<optgroup label="' . esc_attr__( 'General', 'keyword-density-analyzer' ) . '"><option value="' . esc_attr( home_url( '/' ) ) . '">' . esc_html__( 'Home page', 'keyword-density-analyzer' ) . '</option>';
    $blog  = (int) get_option( 'page_for_posts' );
    if ( $blog ) {
        /* translators: %s: title of the posts page */
        $html .= '<option value="' . esc_attr( get_permalink( $blog ) ) . '">' . esc_html( sprintf( __( '%s (posts page)', 'keyword-density-analyzer' ), get_the_title( $blog ) ) ) . '</option>';
    }
    $html .= '</optgroup>';

    foreach ( kda_post_types() as $type ) {
        $object = get_post_type_object( $type );
        if ( ! $object || ! $object->public ) {
            continue;
        }
        $items = $type === 'page'
            ? get_pages( array( 'post_status' => 'publish', 'sort_column' => 'menu_order,post_title' ) )
            : get_posts( array( 'post_type' => $type, 'post_status' => 'publish', 'posts_per_page' => 500, 'orderby' => 'date', 'order' => 'DESC', 'no_found_rows' => true ) );
        if ( ! $items ) {
            continue;
        }
        $html .= '<optgroup label="' . esc_attr( $object->labels->name ) . '">';
        foreach ( $items as $p ) {
            $indent = $type === 'page' ? str_repeat( '— ', count( get_post_ancestors( $p ) ) ) : '';
            $title  = trim( wp_strip_all_tags( get_the_title( $p ) ) );
            /* translators: %d: post ID */
            $label  = $title !== '' ? $title : sprintf( __( '(untitled #%d)', 'keyword-density-analyzer' ), $p->ID );
            $html  .= '<option value="' . esc_attr( get_permalink( $p ) ) . '">' . esc_html( $indent . $label ) . '</option>';
        }
        $html .= '</optgroup>';
    }
    return $html;
}

function kda_tools_page() {
    if ( ! current_user_can( 'edit_posts' ) ) {
        return;
    }
    $url = isset( $_GET['url'] ) ? esc_url( wp_unslash( $_GET['url'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- read-only prefill
    ?>
    <div class="wrap kda-page">
        <h1><?php esc_html_e( 'Keyword Density', 'keyword-density-analyzer' ); ?></h1>
        <p>
            <?php esc_html_e( 'Counts a published page the way visitors see it, including pages whose text comes from the theme, such as the home page.', 'keyword-density-analyzer' ); ?>
            <strong><?php esc_html_e( 'You can also enter a page address from another site (for example a competitor).', 'keyword-density-analyzer' ); ?></strong>
            <?php esc_html_e( 'Common areas such as the menu, top bar, breadcrumbs, table of contents, date/author line, sidebar and footer are not counted. To count while writing, use the box on the edit screen.', 'keyword-density-analyzer' ); ?>
        </p>
        <form id="kda-page-form" class="kda-form">
            <p>
                <label for="kda-pick"><strong><?php esc_html_e( 'Page:', 'keyword-density-analyzer' ); ?></strong></label>
                <select id="kda-pick"><?php echo kda_page_options_html(); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- every value is escaped above ?></select>
            </p>
            <p>
                <label for="kda-url"><strong><?php esc_html_e( 'or address:', 'keyword-density-analyzer' ); ?></strong></label>
                <input type="url" id="kda-url" class="regular-text" placeholder="<?php esc_attr_e( 'https://… (this site or another site)', 'keyword-density-analyzer' ); ?>" value="<?php echo esc_attr( $url ); ?>">
                <button type="submit" class="button button-primary"><?php esc_html_e( 'Analyze', 'keyword-density-analyzer' ); ?></button>
            </p>
            <details class="kda-advanced">
                <summary><?php esc_html_e( 'Advanced: set the area to count manually', 'keyword-density-analyzer' ); ?></summary>
                <p>
                    <input type="text" id="kda-area" class="regular-text" placeholder="<?php esc_attr_e( 'e.g. .entry-content or main', 'keyword-density-analyzer' ); ?>">
                    <span class="description"><?php esc_html_e( 'Found automatically when empty. If menu or footer text gets mixed in on some themes, enter the CSS selector of the main content container.', 'keyword-density-analyzer' ); ?></span>
                </p>
            </details>
        </form>
        <p id="kda-status" class="kda-status"></p>
        <details id="kda-text-box" class="kda-text-box" hidden>
            <summary><?php esc_html_e( 'Show the counted text', 'keyword-density-analyzer' ); ?></summary>
            <textarea id="kda-text" readonly rows="12"></textarea>
        </details>
        <div id="kda-page-result"></div>
    </div>
    <?php
}

/* Addresses of this site only (www is ignored). */
function kda_is_own_site( $url ) {
    $a = wp_parse_url( $url );
    $s = wp_parse_url( home_url() );
    if ( empty( $a['host'] ) || empty( $s['host'] ) || ! in_array( isset( $a['scheme'] ) ? $a['scheme'] : '', array( 'http', 'https' ), true ) ) {
        return false;
    }
    $clean = function ( $h ) { return strtolower( preg_replace( '/^www\./i', '', $h ) ); };
    return $clean( $a['host'] ) === $clean( $s['host'] );
}

/* Converts the received HTML to UTF-8 (e.g. windows-1254 / iso-8859-9 sites). */
function kda_to_utf8( $body, $content_type ) {
    $charset = '';
    if ( preg_match( '/charset=["\']?([\w-]+)/i', (string) $content_type, $m ) ) {
        $charset = $m[1];
    } elseif ( preg_match( '/<meta[^>]+charset=["\']?([\w-]+)/i', substr( $body, 0, 4096 ), $m ) ) {
        $charset = $m[1];
    }
    if ( $charset && strcasecmp( $charset, 'utf-8' ) !== 0 && function_exists( 'mb_convert_encoding' ) ) {
        $converted = @mb_convert_encoding( $body, 'UTF-8', $charset ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
        if ( is_string( $converted ) && $converted !== '' ) {
            return $converted;
        }
    }
    return wp_check_invalid_utf8( $body, true );
}

/* Fetches a page on the server: other sites' pages (browsers cannot read them
   because of CORS) and own pages the browser could not get. Other sites go
   through wp_safe_remote_get: http/https only, no requests to the local
   network or the server itself (127.0.0.1, 192.168.x.x…), and redirects are
   checked the same way. */
function kda_fetch_page_ajax() {
    check_ajax_referer( 'kda_page', 'nonce' );
    if ( ! current_user_can( 'edit_posts' ) ) {
        wp_send_json_error( __( 'You are not allowed to do this.', 'keyword-density-analyzer' ), 403 );
    }
    $url  = isset( $_POST['url'] ) ? esc_url_raw( trim( wp_unslash( $_POST['url'] ) ), array( 'http', 'https' ) ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- sanitized by esc_url_raw
    $part = wp_parse_url( $url );
    if ( ! $url || empty( $part['host'] ) ) {
        wp_send_json_error( __( 'Enter a valid http/https address.', 'keyword-density-analyzer' ) );
    }

    $request = array(
        'timeout'             => 20,
        'redirection'         => 3,
        'limit_response_size' => 3 * MB_IN_BYTES,
        'user-agent'          => 'Mozilla/5.0 (compatible; KeywordDensityAnalyzer/' . KDA_VERSION . '; +' . home_url( '/' ) . ')',
        'headers'             => array( 'Accept' => 'text/html,application/xhtml+xml', 'Accept-Language' => 'en,tr;q=0.9' ),
    );
    $own = kda_is_own_site( $url );
    if ( ! $own && ! wp_http_validate_url( $url ) ) {
        wp_send_json_error( __( 'Requests to this address are not allowed (local/internal address, blocked port or invalid address).', 'keyword-density-analyzer' ) );
    }
    $response = $own ? wp_remote_get( $url, $request ) : wp_safe_remote_get( $url, $request );

    if ( is_wp_error( $response ) ) {
        /* translators: %s: error message */
        wp_send_json_error( sprintf( __( 'The page could not be fetched: %s', 'keyword-density-analyzer' ), $response->get_error_message() ) );
    }
    $code = (int) wp_remote_retrieve_response_code( $response );
    if ( $code !== 200 ) {
        /* translators: %d: HTTP status code */
        $message = sprintf( __( 'The page could not be opened (HTTP %d).', 'keyword-density-analyzer' ), $code );
        if ( in_array( $code, array( 401, 403, 429, 503 ), true ) ) {
            $message .= ' ' . __( 'The site may be blocking requests from servers.', 'keyword-density-analyzer' );
        }
        wp_send_json_error( $message );
    }
    $type = (string) wp_remote_retrieve_header( $response, 'content-type' );
    if ( $type && stripos( $type, 'html' ) === false ) {
        /* translators: %s: content type, e.g. application/pdf */
        wp_send_json_error( sprintf( __( 'This address is not an HTML page (%s).', 'keyword-density-analyzer' ), esc_html( strtok( $type, ';' ) ) ) );
    }
    wp_send_json_success( array( 'html' => kda_to_utf8( wp_remote_retrieve_body( $response ), $type ) ) );
}
add_action( 'wp_ajax_kda_fetch_page', 'kda_fetch_page_ajax' );

// "Keyword density" link in post and page lists (published items only)
function kda_row_action( $actions, $post ) {
    if ( $post->post_status === 'publish' && in_array( $post->post_type, kda_post_types(), true ) && current_user_can( 'edit_posts' ) ) {
        $actions['kda'] = '<a href="' . esc_url( kda_analyze_link( get_permalink( $post ) ) ) . '">' . esc_html__( 'Keyword density', 'keyword-density-analyzer' ) . '</a>';
    }
    return $actions;
}
add_filter( 'post_row_actions', 'kda_row_action', 10, 2 );
add_filter( 'page_row_actions', 'kda_row_action', 10, 2 );

// ═══════════════════════════════════════════════════════════
// 3. Assets and translations for JavaScript
// ═══════════════════════════════════════════════════════════
function kda_js_strings() {
    return array(
        'locale'         => str_replace( '_', '-', get_user_locale() ),
        'search'         => __( 'Search…', 'keyword-density-analyzer' ),
        'colKeyword'     => __( 'Keyword', 'keyword-density-analyzer' ),
        'colCount'       => __( 'Count', 'keyword-density-analyzer' ),
        'language'       => __( 'Analysis language', 'keyword-density-analyzer' ),
        'languageShort'  => __( 'Language', 'keyword-density-analyzer' ),
        'auto'           => __( 'Auto-detect', 'keyword-density-analyzer' ),
        'english'        => __( 'English', 'keyword-density-analyzer' ),
        'turkish'        => __( 'Turkish', 'keyword-density-analyzer' ),
        /* translators: %s: language name */
        'detected'       => __( '%s (auto-detected)', 'keyword-density-analyzer' ),
        'liveCount'      => __( 'Live count (updates when you stop typing)', 'keyword-density-analyzer' ),
        'countNow'       => __( 'Count now', 'keyword-density-analyzer' ),
        /* translators: %s: time of the last count */
        'lastCount'      => __( 'Last count: %s', 'keyword-density-analyzer' ),
        'countNumbers'   => __( 'Count numbers too (9001, 27001…)', 'keyword-density-analyzer' ),
        'mergeForms'     => __( 'Merge word forms', 'keyword-density-analyzer' ),
        'mergeHintEn'    => __( '(audits, auditing, audited → audit)', 'keyword-density-analyzer' ),
        'mergeHintTr'    => __( '(işyerinde, işyerlerinde → işyeri)', 'keyword-density-analyzer' ),
        'hideStop'       => __( 'Hide stop words in the lists', 'keyword-density-analyzer' ),
        'stopHintEn'     => __( '(the, and, of, to…)', 'keyword-density-analyzer' ),
        'stopHintTr'     => __( '(ve, bir, için, ile…)', 'keyword-density-analyzer' ),
        'single'         => __( 'Single words', 'keyword-density-analyzer' ),
        'two'            => __( 'Two-word phrases', 'keyword-density-analyzer' ),
        'three'          => __( 'Three-word phrases', 'keyword-density-analyzer' ),
        'four'           => __( 'Four-word phrases', 'keyword-density-analyzer' ),
        'noMatch'        => __( 'No matching entries.', 'keyword-density-analyzer' ),
        'noText'         => __( 'No text yet.', 'keyword-density-analyzer' ),
        /* translators: %s: number of rows */
        'showAll'        => __( 'Show all (%s rows)', 'keyword-density-analyzer' ),
        'totalWords'     => __( 'Total words', 'keyword-density-analyzer' ),
        'distinctWords'  => __( 'Distinct words', 'keyword-density-analyzer' ),
        'distinctGroups' => __( 'Distinct word groups', 'keyword-density-analyzer' ),
        'percentNote'    => __( 'Percentage = count ÷ total words.', 'keyword-density-analyzer' ),
        'highNote'       => __( '3% and above is highlighted.', 'keyword-density-analyzer' ),
        'pickOrType'     => __( 'Select a page or enter an address.', 'keyword-density-analyzer' ),
        'fetching'       => __( 'Fetching the page…', 'keyword-density-analyzer' ),
        'fetchingServer' => __( 'Fetching the page through the server (other site)…', 'keyword-density-analyzer' ),
        'pageLabel'      => __( 'Page', 'keyword-density-analyzer' ),
        'areaLabel'      => __( 'Counted area', 'keyword-density-analyzer' ),
        'wholePage'      => __( 'whole page (common areas removed)', 'keyword-density-analyzer' ),
        /* translators: %s: error message */
        'failed'         => __( 'Analysis failed: %s', 'keyword-density-analyzer' ),
        /* translators: %s: CSS selector */
        'badSelector'    => __( 'Invalid content area selector: %s', 'keyword-density-analyzer' ),
        /* translators: %s: CSS selector */
        'selectorMissing' => __( 'No "%s" area was found on the page.', 'keyword-density-analyzer' ),
        /* translators: %s: HTTP status code */
        'unexpected'     => __( 'Unexpected response from the server (HTTP %s).', 'keyword-density-analyzer' ),
        'notFetched'     => __( 'The page could not be fetched.', 'keyword-density-analyzer' ),
        /* translators: %s: HTTP status code */
        'httpError'      => __( 'The page could not be opened (HTTP %s).', 'keyword-density-analyzer' ),
    );
}

/* Shared assets: tables and counting (kda.js), English and Turkish stemming. */
function kda_common_assets() {
    wp_enqueue_style( 'kda', plugins_url( 'assets/kda.css', __FILE__ ), array(), KDA_VERSION );
    wp_enqueue_script( 'kda-stem-en', plugins_url( 'assets/kda-stem-en.js', __FILE__ ), array(), KDA_VERSION, true );
    wp_enqueue_script( 'kda-stem-tr', plugins_url( 'assets/kda-stem-tr.js', __FILE__ ), array(), KDA_VERSION, true );
    wp_enqueue_script( 'kda', plugins_url( 'assets/kda.js', __FILE__ ), array( 'kda-stem-en', 'kda-stem-tr' ), KDA_VERSION, true );
    wp_localize_script( 'kda', 'KDA_I18N', kda_js_strings() );
}

function kda_enqueue( $hook ) {
    if ( $hook === 'tools_page_keyword-density' ) {
        kda_common_assets();
        wp_enqueue_script( 'kda-page', plugins_url( 'assets/kda-page.js', __FILE__ ), array( 'kda' ), KDA_VERSION, true );
        wp_localize_script( 'kda-page', 'KDA_PAGE', array(
            'ajax'  => admin_url( 'admin-ajax.php' ),
            'nonce' => wp_create_nonce( 'kda_page' ),
            'site'  => home_url( '/' ),
        ) );
        return;
    }
    if ( ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
        return;
    }
    $screen = get_current_screen();
    if ( ! $screen || ! in_array( $screen->post_type, kda_post_types(), true ) ) {
        return;
    }
    kda_common_assets();
}
add_action( 'admin_enqueue_scripts', 'kda_enqueue' );
