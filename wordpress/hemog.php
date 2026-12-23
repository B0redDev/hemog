<?php
/**
 * Plugin Name:       hemog – Social Cards
 * Plugin URI:        https://github.com/B0redDev/hemog
 * Description:       Gives every page without a social image a card filled with your latest photos. Drawn in your browser: no external service.
 * Version:           0.7.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            Matteo Serafini
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       hemog-social-cards
 *
 * Cards are drawn by the browser of whoever is in the admin (assets/admin.js), since many hosts can't run programs.
 * This file says which card to draw next, stores it, and puts it in the page.
 */

namespace Hemog;

defined( 'ABSPATH' ) || exit;

const VERSION    = '0.7.0';
const DRAWING    = 1; // what a card looks like: raise it when the same card would come out different
const FILE       = '_hemog_card'; // the file of a post's card, with its key as a version; empty when it could not be drawn
const KEY        = '_hemog_key'; // what that card shows; a post without it is waiting for a new one
const OPTION     = 'hemog_card'; // [ key, file ] of the site's own card
const LOOK       = 'hemog_look'; // what the cards of the posts were last drawn with
const RETRY      = 'hemog_retry'; // the cards drawn without a photo: target => [ when to try again, times tried ]
const UNREAD     = 'hemog_unread'; // the latest cards whose title has letters that the font lacks
const SETTINGS   = 'hemog_settings';
const DEFAULTS   = array(
	'background' => '#0b0b0b',
	'text'       => '#f5f5f5',
	'accent'     => '#d90429',
	'font'       => '', // a file in our folder; without it the engine's own
	'template'   => '', // HTML and CSS of one's own design; without it cards are the wall
	'over'       => '', // '1' to draw a card for the posts with a featured image too
);
const MAX_TEMPLATE = 60000; // bytes: the engine takes 64 KB once it is filled
const PHOTOS     = 12; // the boxes of the largest wall
const MAX_BYTES  = 4194304;
const MAX_FONT   = 16777216; // those of Chinese and Japanese are large
const TRIES      = 6;
const EVERYONE   = 'edit_others_posts'; // who draws any card
const THEIRS     = 'publish_posts'; // who draws those of their own posts

function settings() {
	return array_merge( DEFAULTS, array_intersect_key( (array) get_option( SETTINGS, array() ), DEFAULTS ) );
}

/** Text as it reads, without markup or entities. */
function plain( $text ) {
	return trim( html_entity_decode( wp_strip_all_tags( $text ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
}

function post_types() {
	return array_values( array_diff( get_post_types( array( 'public' => true ) ), array( 'attachment' ) ) );
}

/** The latest posts with a photo, of every type but pages, which aren't news. */
function latest() {
	return get_posts(
		array(
			'numberposts'      => PHOTOS,
			'post_type'        => array_values( array_diff( post_types(), array( 'page' ) ) ),
			'has_password'     => false,
			'meta_key'         => '_thumbnail_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'suppress_filters' => false,
		)
	);
}

/** What every card has in common. */
function look() {
	$settings = settings();
	unset( $settings['over'] ); // it changes which posts have a card, not the cards
	// without the empty template, which leaves cards as they are
	return md5( wp_json_encode( array( DRAWING, array_filter( $settings, 'strlen' ), (int) get_theme_mod( 'custom_logo' ) ) ) );
}

/** What a template can name, besides the title, the photos and the logo. */
function data( $target ) {
	$data = array( 'site' => plain( get_bloginfo( 'name' ) ) );
	if ( 'site' === $target ) {
		return $data;
	}
	$post       = get_post( $target );
	$categories = get_the_category( $post->ID );
	// the card is public: its date is in the site's language, not in that of whoever is in the admin
	$switched = switch_to_locale( get_locale() );
	$date     = get_the_date( '', $post );
	if ( $switched ) {
		restore_previous_locale();
	}
	return $data + array(
		'author'   => plain( get_the_author_meta( 'display_name', $post->post_author ) ),
		'date'     => plain( $date ),
		'category' => $categories ? plain( $categories[0]->name ) : '',
		'excerpt'  => $post->post_password ? '' : mb_substr( plain( get_the_excerpt( $post ) ), 0, 200 ),
	);
}

/** A card is drawn again when its key changes. New posts change the site's card, not those of the other posts. */
function key( $target ) {
	if ( 'site' === $target ) {
		$shown = array_map(
			function ( $post ) {
				return array( $post->ID, $post->post_title, get_post_thumbnail_id( $post ) );
			},
			latest()
		);
		$what  = array( get_bloginfo( 'name' ), $shown );
	} else {
		$what = get_the_title( $target );
		if ( '' !== settings()['template'] ) {
			$what = array( $what, data( $target ) );
		}
		if ( has_post_thumbnail( $target ) ) {
			$what = array( $what, get_post_thumbnail_id( $target ) );
		}
	}
	return substr( md5( wp_json_encode( array( look(), $what ) ) ), 0, 12 );
}

/** The card a target has now, as [ key, file ]. The key is empty when a new one is due. */
function stored( $target ) {
	return 'site' === $target ? (array) get_option( OPTION, array( '', '' ) )
		: array( get_post_meta( $target, KEY, true ), get_post_meta( $target, FILE, true ) );
}

function folder() {
	$uploads = wp_upload_dir( null, false );
	return array( $uploads['basedir'] . '/hemog', $uploads['baseurl'] . '/hemog' );
}

/** Where a stored card is on the disk, without its version. */
function path_of( $file ) {
	return folder()[0] . '/' . strtok( $file, '?' );
}

function discard( $id ) {
	$file = stored( $id )[1];
	if ( $file ) {
		wp_delete_file( path_of( $file ) );
	}
	// not delete_post_meta(): given a revision, it would clear the post itself
	delete_metadata( 'post', $id, KEY );
	delete_metadata( 'post', $id, FILE );
}

/** Whether a post gets a card: published, public, and without a photo of its own unless the settings say so. */
function eligible( $post ) {
	return $post && 'publish' === $post->post_status && in_array( $post->post_type, post_types(), true ) && ( '' !== settings()['over'] || ! has_post_thumbnail( $post ) );
}

/** Makes the cards due again whose photo may be back by now. */
function try_again() {
	$waiting = (array) get_option( RETRY, array() );
	$due     = array_filter(
		$waiting,
		function ( $try ) {
			return $try[0] <= time();
		}
	);
	foreach ( $due as $target => list( , $tries ) ) {
		if ( 'site' === $target ) {
			update_option( OPTION, array( '', stored( 'site' )[1] ) );
		} elseif ( eligible( get_post( $target ) ) ) {
			delete_post_meta( $target, KEY );
		} else {
			unset( $waiting[ $target ] );
			continue;
		}
		$waiting[ $target ] = array( time() + HOUR_IN_SECONDS, $tries ); // store() has the last word
	}
	if ( $due ) {
		update_option( RETRY, $waiting, false );
	}
}

/** Remembers to draw a card again when a photo was missing: in 10 minutes, then later and later, and not forever. */
function remember( $target, $complete ) {
	$waiting = (array) get_option( RETRY, array() );
	if ( $complete && ! isset( $waiting[ $target ] ) ) {
		return;
	}
	$tries = $complete ? 0 : ( $waiting[ $target ][1] ?? 0 ) + 1;
	unset( $waiting[ $target ] );
	if ( $tries && $tries < TRIES ) {
		$waiting[ $target ] = array( time() + min( DAY_IN_SECONDS, 10 * MINUTE_IN_SECONDS * 4 ** ( $tries - 1 ) ), $tries );
	}
	update_option( RETRY, $waiting, false );
}

/** The posts whose card this user can draw and that wait for one, from the latest. */
function waiting() {
	$missing = array(
		array(
			'key'     => KEY,
			'compare' => 'NOT EXISTS',
		),
	);
	if ( '' === settings()['over'] ) {
		$missing[] = array(
			'key'     => '_thumbnail_id',
			'compare' => 'NOT EXISTS',
		);
	}
	return new \WP_Query(
		( current_user_can( EVERYONE ) ? array() : array( 'author' => get_current_user_id() ) ) + array(
			'posts_per_page'      => 1,
			'fields'              => 'ids',
			'post_type'           => post_types(),
			'post_status'         => 'publish',
			'ignore_sticky_posts' => true,
			'meta_query'          => $missing, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
		)
	);
}

/** The next card for this user to draw, and how many posts wait: the site's, then those of the posts without one. */
function next_card() {
	if ( look() !== get_option( LOOK ) ) {
		delete_post_meta_by_key( KEY );
		update_option( LOOK, look() );
	}
	try_again();
	$waiting = waiting();
	if ( current_user_can( EVERYONE ) && key( 'site' ) !== stored( 'site' )[0] ) {
		return array( 'site', $waiting->found_posts + 1 );
	}
	return array( $waiting->posts[0] ?? null, $waiting->found_posts );
}

/** An image for the browser to fetch: a size large enough for a box, and the same through this site for CDNs that refuse. */
function photo( $id ) {
	$url = wp_get_attachment_image_url( $id, 'large' );
	return $url ? array(
		'url'   => $url,
		'proxy' => rest_url( "hemog/v1/photos/$id" ),
	) : null;
}

/** Whether an image is on some card: whoever may only draw their own can't use us to read the others. */
function is_shown( $id ) {
	return (int) get_theme_mod( 'custom_logo' ) === $id || in_array( $id, array_map( 'get_post_thumbnail_id', latest() ), true )
		|| get_posts( // or on that of a post of theirs
			array(
				'numberposts' => 1,
				'fields'      => 'ids',
				'author'      => get_current_user_id(),
				'post_type'   => post_types(),
				'meta_key'    => '_thumbnail_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'meta_value'  => $id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			)
		);
}

/** What to draw. The preview asks for what a template needs even before one is saved. */
function describe( $target, $preview = false ) {
	$brand    = settings();
	$template = $brand['template'];
	$font     = $brand['font'];
	unset( $brand['template'], $brand['font'], $brand['over'] );
	$templated = $preview || '' !== $template;
	$items     = array();
	$photos    = latest();
	if ( 'site' !== $target && has_post_thumbnail( $target ) ) {
		// its own photo first, which is the {{cover}} of a template
		$others = array_filter(
			$photos,
			function ( $post ) use ( $target ) {
				return $post->ID !== (int) $target;
			}
		);
		$photos = array_slice( array_merge( array( get_post( $target ) ), $others ), 0, PHOTOS );
	}
	foreach ( $photos as $post ) {
		$items[] = array(
			'photo' => photo( get_post_thumbnail_id( $post ) ),
			// on the wall of a post's card the photos set the scene: their titles would compete with its own
			'title' => 'site' === $target || $templated ? plain( get_the_title( $post ) ) : '',
		);
	}
	$logo = get_theme_mod( 'custom_logo' );
	$card = array(
		'target' => $target,
		'key'    => key( $target ),
		'title'  => plain( 'site' === $target ? get_bloginfo( 'name' ) : get_the_title( $target ) ),
		'items'  => $items,
		'logo'   => $logo ? photo( $logo ) : null,
		'brand'  => $brand,
		'font'   => $font,
	);
	if ( $templated ) {
		$card['template'] = $template;
		$card['data']     = data( $target );
	}
	return $card;
}

/** Writes a file of ours, whole or not at all: someone may be reading the old one. */
function write( $name, $bytes ) {
	list( $path ) = folder();
	// the folder is ours and so are the names in it; WP_Filesystem may want FTP credentials
	// phpcs:disable WordPress.WP.AlternativeFunctions
	return wp_mkdir_p( $path ) && strlen( $bytes ) === file_put_contents( "$path/$name.tmp", $bytes ) && rename( "$path/$name.tmp", "$path/$name" );
	// phpcs:enable
}

/** Remembers whether a card left letters out, to say it in the settings. */
function lacks( $target, $lacking ) {
	$known = array_values( array_diff( (array) get_option( UNREAD, array() ), array( $target ) ) );
	update_option( UNREAD, $lacking ? array_slice( array_merge( array( $target ), $known ), 0, 5 ) : $known, false );
}

/** Puts a card in its place. The file keeps its name, so that a page in a cache never points to one that is gone. */
function store( $target, $key, $jpeg, $complete = true ) {
	$file = '' === $jpeg ? '' : "$target.jpg?v=$key";
	if ( $file && ! write( "$target.jpg", $jpeg ) ) {
		return false;
	}
	$old = stored( $target )[1];
	if ( $old && ( ! $file || path_of( $old ) !== path_of( $file ) ) ) {
		wp_delete_file( path_of( $old ) );
	}
	remember( $target, $complete );
	if ( 'site' === $target ) {
		update_option( OPTION, array( $key, $file ) );
	} else {
		update_post_meta( $target, KEY, $key );
		update_post_meta( $target, FILE, $file );
		clean_post_cache( $target ); // page caches listen to this
	}
	return true;
}

/** Answers with a file, as bytes that no browser takes for a page. */
function send( $file ) {
	nocache_headers();
	header( 'Content-Type: application/octet-stream' );
	header( 'X-Content-Type-Options: nosniff' );
	readfile( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	exit;
}

add_action(
	'rest_api_init',
	function () {
		$allowed = function () {
			return current_user_can( EVERYONE ) || current_user_can( THEIRS );
		};
		$manager = function () {
			return current_user_can( 'manage_options' );
		};
		register_rest_route(
			'hemog/v1',
			'/next',
			array(
				'permission_callback' => $allowed,
				'callback'            => function () {
					list( $target, $left ) = next_card();
					return array(
						'card' => null === $target ? null : describe( $target ),
						'left' => $left,
					);
				},
			)
		);
		register_rest_route(
			'hemog/v1',
			'/preview/(?P<target>site|post)',
			array(
				'permission_callback' => $manager,
				'callback'            => function ( $request ) {
					if ( 'site' === $request['target'] ) {
						return describe( 'site', true );
					}
					$posts = get_posts(
						array(
							'numberposts'  => 1,
							'has_password' => false,
						)
					);
					return $posts ? describe( $posts[0]->ID, true )
						: new \WP_Error( 'hemog_target', __( 'There is no published post yet.', 'hemog-social-cards' ), array( 'status' => 404 ) );
				},
			)
		);
		register_rest_route(
			'hemog/v1',
			'/cards/(?P<target>site|\d+)',
			array(
				'methods'             => 'POST',
				'permission_callback' => function ( $request ) {
					return current_user_can( EVERYONE ) || ( 'site' !== $request['target'] && current_user_can( THEIRS ) && current_user_can( 'edit_post', (int) $request['target'] ) );
				},
				'callback'            => function ( $request ) {
					$target = 'site' === $request['target'] ? 'site' : (int) $request['target'];
					$key    = $request->get_query_params()['key'] ?? '';
					if ( 'site' !== $target && ! eligible( get_post( $target ) ) ) {
						return new \WP_Error( 'hemog_target', 'This post has no card.', array( 'status' => 404 ) );
					}
					if ( key( $target ) !== $key ) {
						return new \WP_Error( 'hemog_stale', 'This card changed while it was drawn.', array( 'status' => 409 ) );
					}
					$jpeg = $request->get_body();
					$size = '' === $jpeg ? null : ( strlen( $jpeg ) <= MAX_BYTES ? @getimagesizefromstring( $jpeg ) : false ); // phpcs:ignore WordPress.PHP.NoSilencedErrors
					if ( false === $size || ( $size && array( 1200, 630, IMAGETYPE_JPEG ) !== array_slice( $size, 0, 3 ) ) ) {
						return new \WP_Error( 'hemog_image', 'A card is a 1200×630 JPEG.', array( 'status' => 400 ) );
					}
					lacks( $target, '1' === ( $request->get_query_params()['lacking'] ?? '' ) );
					return store( $target, $key, $jpeg, '0' !== ( $request->get_query_params()['complete'] ?? '1' ) ) ? array( 'stored' => true )
						: new \WP_Error( 'hemog_write', 'The uploads folder is not writable.', array( 'status' => 500 ) );
				},
			)
		);
		register_rest_route(
			'hemog/v1',
			'/photos/(?P<id>\d+)',
			array(
				'permission_callback' => $allowed,
				'callback'            => function ( $request ) {
					$id = (int) $request['id'];
					if ( ! current_user_can( EVERYONE ) && ! is_shown( $id ) ) {
						return new \WP_Error( 'hemog_photo', 'No such photo.', array( 'status' => 404 ) );
					}
					$sized = image_get_intermediate_size( $id, 'large' );
					$file  = $sized && ! empty( $sized['path'] ) ? wp_upload_dir( null, false )['basedir'] . '/' . $sized['path'] : get_attached_file( $id );
					if ( ! wp_attachment_is_image( $id ) || ! $file || ! is_readable( $file ) ) {
						return new \WP_Error( 'hemog_photo', 'No such photo.', array( 'status' => 404 ) );
					}
					send( $file );
				},
			)
		);
		register_rest_route(
			'hemog/v1',
			'/font',
			array(
				array(
					'permission_callback' => $allowed,
					'callback'            => function () {
						$file = path_of( settings()['font'] );
						if ( '' === settings()['font'] || ! is_readable( $file ) ) {
							return new \WP_Error( 'hemog_font', 'No such font.', array( 'status' => 404 ) );
						}
						send( $file );
					},
				),
				array(
					'methods'             => 'POST',
					'permission_callback' => $manager,
					'callback'            => function ( $request ) {
						$font = $request->get_body();
						$ends = array(
							"\0\1\0\0" => 'ttf',
							'true'     => 'ttf',
							'wOFF'     => 'woff',
							'wOF2'     => 'woff2',
						)[ substr( $font, 0, 4 ) ] ?? '';
						if ( strlen( $font ) > MAX_FONT || ! $ends ) {
							return new \WP_Error( 'hemog_font', __( 'The font must be a .ttf, .woff or .woff2 file of at most 16 MB, with TrueType outlines.', 'hemog-social-cards' ), array( 'status' => 400 ) );
						}
						$name = 'font-' . substr( md5( $font ), 0, 12 ) . ".$ends";
						return write( $name, $font ) ? array( 'font' => $name )
							: new \WP_Error( 'hemog_write', 'The uploads folder is not writable.', array( 'status' => 500 ) );
					},
				),
			)
		);
	}
);

add_action(
	'admin_enqueue_scripts',
	function () {
		if ( ! current_user_can( EVERYONE ) && ! current_user_can( THEIRS ) ) {
			return;
		}
		wp_enqueue_script( 'hemog', plugins_url( 'assets/admin.js', __FILE__ ), array( 'wp-api-fetch', 'wp-i18n', 'jquery' ), VERSION, true );
		// not something ours needs: where a plugin takes it away, ours would go with it
		wp_enqueue_script( 'heartbeat' );
		wp_add_inline_script( 'hemog', 'window.hemogWorker = ' . wp_json_encode( plugins_url( 'assets/worker.js?ver=' . VERSION, __FILE__ ) ) . '; window.hemogFont = ' . wp_json_encode( rest_url( 'hemog/v1/font' ) ) . ';', 'before' );
	}
);

// a card stays in place until the new one is drawn
add_action(
	'wp_after_insert_post',
	function ( $id, $post ) {
		if ( ! eligible( $post ) ) {
			discard( $id );
		} elseif ( key( $id ) !== stored( $id )[0] ) {
			delete_post_meta( $id, KEY );
		}
	},
	10,
	2
);
add_action( 'before_delete_post', __NAMESPACE__ . '\discard' );

/** The image of the current page, as [ URL, width, height ]: a post's own photo, its card, or the site's until it has one. */
function current_image() {
	$target = is_singular() && ! is_front_page() ? get_queried_object_id() : 'site';
	if ( 'site' !== $target && has_post_thumbnail( $target ) && ! ( eligible( get_post( $target ) ) && stored( $target )[1] ) ) {
		return wp_get_attachment_image_src( get_post_thumbnail_id( $target ), 'full' );
	}
	$file = stored( $target )[1] ? stored( $target )[1] : stored( 'site' )[1];
	return $file ? array( folder()[1] . '/' . $file, 1200, 630 ) : null;
}

/** Whether a URL is an image of the library in any of its sizes, also through a CDN. */
function is_size_of( $url, $id ) {
	$meta  = (array) wp_get_attachment_metadata( $id );
	$names = array_merge( array( get_attached_file( $id ), $meta['original_image'] ?? '' ), array_column( $meta['sizes'] ?? array(), 'file' ) );
	return in_array( wp_basename( (string) wp_parse_url( html_entity_decode( $url ), PHP_URL_PATH ) ), array_filter( array_map( 'wp_basename', $names ) ), true );
}

/** Takes the featured image out of the tags of a page whose card goes over it. An image that somebody chose stays. */
function uncover( $head ) {
	$id = is_singular() && ! is_front_page() ? get_queried_object_id() : 0;
	if ( ! $id || ! has_post_thumbnail( $id ) || ! eligible( get_post( $id ) ) || ! stored( $id )[1] ) {
		return $head;
	}
	$photo = get_post_thumbnail_id( $id );
	$shown = function ( $tag ) use ( $photo ) {
		return preg_match( '/content=(["\'])(.*?)\1/i', $tag, $found ) && is_size_of( $found[2], $photo );
	};
	if ( ! preg_match( '/<meta[^>]+property=["\']og:image["\'][^>]*>/i', $head, $first ) || ! $shown( $first[0] ) ) {
		return $head;
	}
	$head = preg_replace( '/<meta[^>]+property=["\']og:image(:\w+)?["\'][^>]*>\s*/i', '', $head );
	return preg_replace_callback(
		'/<meta[^>]+name=["\']twitter:image(:src)?["\'][^>]*>\s*/i',
		function ( $tag ) use ( $shown ) {
			return $shown( $tag[0] ) ? '' : $tag[0];
		},
		$head
	);
}

// every SEO plugin prints its tags its own way, so look at what the page ends up with: if nothing gave it an image, we do
add_action(
	'wp_head',
	function () {
		ob_start();
	},
	PHP_INT_MIN
);
add_action(
	'wp_head',
	function () {
		$head  = uncover( ob_get_clean() );
		$image = is_404() || preg_match( '/<meta[^>]+property=["\']og:image["\']/i', $head ) ? null : current_image();
		if ( ! $image ) {
			echo $head; // phpcs:ignore WordPress.Security.EscapeOutput
			return;
		}
		// without an image they may have asked for the small preview, which would crop this one to a square
		echo preg_replace( '/(<meta[^>]+name=["\']twitter:card["\'][^>]+content=["\'])summary(["\'])/i', '$1summary_large_image$2', $head ); // phpcs:ignore WordPress.Security.EscapeOutput
		printf( "<meta property=\"og:image\" content=\"%s\" />\n", esc_url( $image[0] ) );
		printf( "<meta property=\"og:image:width\" content=\"%d\" />\n<meta property=\"og:image:height\" content=\"%d\" />\n", (int) $image[1], (int) $image[2] );
		if ( ! preg_match( '/<meta[^>]+name=["\']twitter:card["\']/i', $head ) ) {
			echo "<meta name=\"twitter:card\" content=\"summary_large_image\" />\n";
		}
	},
	PHP_INT_MAX
);

/** The settings as they are stored. The Settings API has already removed the slashes of the request. */
function sanitize_settings( $input ) {
	$input = is_array( $input ) ? $input : array();
	$clean = array();
	foreach ( DEFAULTS as $name => $default ) {
		$value          = $input[ $name ] ?? '';
		$clean[ $name ] = is_string( $value ) && preg_match( '/^#[0-9a-f]{6}$/i', $value ) ? $value : $default;
	}
	// no kses, which would break it: it is never printed as HTML, only escaped in its field and given to the engine
	$template = $input['template'] ?? '';
	$template = is_string( $template ) ? str_replace( "\r\n", "\n", $template ) : null;
	if ( null === $template || strlen( $template ) > MAX_TEMPLATE || ! preg_match( '//u', $template ) ) {
		add_settings_error( SETTINGS, 'hemog_template', __( 'The template was not saved: it must be UTF-8 text of at most 60,000 bytes.', 'hemog-social-cards' ) );
		$template = settings()['template'];
	}
	$clean['template'] = $template;
	$clean['over']     = empty( $input['over'] ) ? '' : '1';
	$font              = $input['font'] ?? '';
	$clean['font']     = is_string( $font ) && preg_match( '/^font-[0-9a-f]{12}\.(ttf|woff2?)$/', $font ) && file_exists( path_of( $font ) ) ? $font : '';
	return $clean;
}

// a font that was replaced isn't left behind
add_action(
	'update_option_' . SETTINGS,
	function ( $old, $new ) {
		$font = is_array( $old ) ? ( $old['font'] ?? '' ) : '';
		if ( $font && ( $new['font'] ?? '' ) !== $font ) {
			wp_delete_file( path_of( $font ) );
		}
	},
	10,
	2
);

add_action(
	'admin_init',
	function () {
		register_setting(
			'hemog',
			SETTINGS,
			array(
				'type'              => 'object',
				'default'           => DEFAULTS,
				'sanitize_callback' => __NAMESPACE__ . '\sanitize_settings',
			)
		);
	}
);

add_action(
	'admin_menu',
	function () {
		add_options_page( 'hemog', 'hemog', 'manage_options', 'hemog', __NAMESPACE__ . '\settings_page' );
	}
);

function settings_page() {
	$card     = stored( 'site' );
	$settings = settings();
	$labels   = array(
		'background' => __( 'Background', 'hemog-social-cards' ),
		'text'       => __( 'Text', 'hemog-social-cards' ),
		'accent'     => __( 'Accent', 'hemog-social-cards' ),
	);
	?>
	<div class="wrap" id="hemog-page">
		<h1>hemog</h1>
		<p><?php esc_html_e( 'Pages without a social image get a card with their title and your latest featured images. Cards are drawn in the background while someone is in the admin. The logo comes from the Site Logo of your theme.', 'hemog-social-cards' ); ?></p>
		<p><img id="hemog-card" <?php echo $card[1] ? 'src="' . esc_url( folder()[1] . '/' . $card[1] ) . '"' : 'hidden'; ?> width="600" height="315" style="max-width: 100%; height: auto" alt="<?php esc_attr_e( 'Preview of the card', 'hemog-social-cards' ); ?>" /></p>
		<p id="hemog-preview-error" role="status"></p>
		<p>
			<label for="hemog-preview-target"><?php esc_html_e( 'Preview', 'hemog-social-cards' ); ?></label>
			<select id="hemog-preview-target">
				<option value="site"><?php esc_html_e( 'Home page', 'hemog-social-cards' ); ?></option>
				<option value="post"><?php esc_html_e( 'Latest post', 'hemog-social-cards' ); ?></option>
			</select>
		</p>
		<?php
		$unread = array_filter(
			(array) get_option( UNREAD, array() ),
			function ( $target ) {
				return 'site' === $target || eligible( get_post( $target ) );
			}
		);
		if ( $unread ) :
			$titles = array_map(
				function ( $target ) {
					return plain( 'site' === $target ? get_bloginfo( 'name' ) : get_the_title( $target ) );
				},
				$unread
			);
			?>
			<div class="notice notice-warning inline"><p>
				<?php
				// translators: %s: titles of posts
				printf( esc_html__( 'These titles have letters that the font lacks, and that their cards leave out: %s. Import a design with a font that has them.', 'hemog-social-cards' ), esc_html( implode( ', ', $titles ) ) );
				?>
			</p></div>
		<?php endif; ?>
		<p id="hemog-status" role="status"></p>
		<p><button type="button" class="button" id="hemog-all"><?php esc_html_e( 'Draw all now', 'hemog-social-cards' ); ?></button></p>
		<form method="post" action="options.php">
			<?php settings_fields( 'hemog' ); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="hemog-import"><?php esc_html_e( 'Import a design', 'hemog-social-cards' ); ?></label></th>
					<td>
						<input type="file" id="hemog-import" multiple accept=".html,.json,.ttf,.woff,.woff2" aria-describedby="hemog-import-hint" />
						<p class="description" id="hemog-import-hint">
							<?php
							// translators: %s: a command
							printf( esc_html__( 'Made with %s: choose its .html and .json files together, and the font if there is one. It fills the fields below: save them to use it.', 'hemog-social-cards' ), '<code>npx hemog preview card.html</code>' );
							?>
						</p>
						<p id="hemog-import-status" role="status"></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'Featured images', 'hemog-social-cards' ); ?></th>
					<td>
						<label><input type="checkbox" name="<?php echo esc_attr( SETTINGS . '[over]' ); ?>" value="1" aria-describedby="hemog-over-hint" <?php checked( '1', $settings['over'] ); ?> /> <?php esc_html_e( 'Draw a card for posts with a featured image too', 'hemog-social-cards' ); ?></label>
						<p class="description" id="hemog-over-hint"><?php esc_html_e( 'The image is the first photo of the card, and the card is shared in its place. An image chosen for a post in your SEO plugin still wins. It looks best with a design of your own.', 'hemog-social-cards' ); ?></p>
					</td>
				</tr>
				<?php foreach ( $labels as $name => $label ) : ?>
					<tr>
						<th scope="row"><label for="hemog-<?php echo esc_attr( $name ); ?>"><?php echo esc_html( $label ); ?></label></th>
						<td><input type="color" id="hemog-<?php echo esc_attr( $name ); ?>" name="<?php echo esc_attr( SETTINGS . "[$name]" ); ?>" value="<?php echo esc_attr( $settings[ $name ] ); ?>" /></td>
					</tr>
				<?php endforeach; ?>
				<tr>
					<th scope="row"><?php esc_html_e( 'Font', 'hemog-social-cards' ); ?></th>
					<td>
						<input type="hidden" id="hemog-font" name="<?php echo esc_attr( SETTINGS . '[font]' ); ?>" value="<?php echo esc_attr( $settings['font'] ); ?>" />
						<span id="hemog-font-own" <?php echo $settings['font'] ? '' : 'hidden'; ?>><?php esc_html_e( 'Yours', 'hemog-social-cards' ); ?> <button type="button" class="button" id="hemog-font-remove"><?php esc_html_e( 'Remove', 'hemog-social-cards' ); ?></button></span>
						<span id="hemog-font-none" <?php echo $settings['font'] ? 'hidden' : ''; ?>><?php esc_html_e( 'Geist. A design you import can bring its own.', 'hemog-social-cards' ); ?></span>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="hemog-template"><?php esc_html_e( 'Template', 'hemog-social-cards' ); ?></label></th>
					<td>
						<textarea id="hemog-template" name="<?php echo esc_attr( SETTINGS . '[template]' ); ?>" rows="16" class="large-text code" spellcheck="false" aria-describedby="hemog-template-hint"><?php echo esc_textarea( $settings['template'] ); ?></textarea>
						<p class="description" id="hemog-template-hint">
							<?php esc_html_e( 'Your own design for the cards, in HTML and CSS. Leave it empty for the wall of photos.', 'hemog-social-cards' ); ?>
							<a href="https://github.com/B0redDev/hemog#templates"><?php esc_html_e( 'What a template can do', 'hemog-social-cards' ); ?></a>
						</p>
						<p><button type="button" class="button" id="hemog-example"><?php esc_html_e( 'Start from an example', 'hemog-social-cards' ); ?></button></p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
