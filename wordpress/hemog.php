<?php
/**
 * Plugin Name:       hemog
 * Plugin URI:        https://github.com/B0redDev/hemog
 * Description:       Gives every page without a social image a card filled with your latest photos. Drawn in your browser: no external service.
 * Version:           0.3.0
 * Requires at least: 6.5
 * Requires PHP:      7.4
 * Author:            Matteo Serafini
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       hemog
 *
 * Cards are drawn by the browser of whoever is in the admin (assets/admin.js), since many hosts can't run programs.
 * This file says which card to draw next, stores it, and puts it in the page.
 */

namespace Hemog;

defined( 'ABSPATH' ) || exit;

const VERSION    = '0.3.0';
const FILE       = '_hemog_card'; // the file of a post's card; empty when it could not be drawn
const KEY        = '_hemog_key'; // what that card shows; a post without it is waiting for a new one
const OPTION     = 'hemog_card'; // [ key, file ] of the site's own card
const LOOK       = 'hemog_look'; // what the cards of the posts were last drawn with
const SETTINGS   = 'hemog_settings';
const DEFAULTS   = array(
	'background' => '#0b0b0b',
	'accent'     => '#d90429',
);
const PHOTOS     = 12; // the boxes of the largest wall
const MAX_BYTES  = 4194304;
const CAPABILITY = 'edit_others_posts';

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

/** The latest posts with a photo. */
function latest() {
	return get_posts(
		array(
			'numberposts'      => PHOTOS,
			'has_password'     => false,
			'meta_key'         => '_thumbnail_id', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'suppress_filters' => false,
		)
	);
}

/** What every card has in common. */
function look() {
	return md5( wp_json_encode( array( VERSION, settings(), (int) get_theme_mod( 'custom_logo' ) ) ) );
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

function discard( $id ) {
	$file = stored( $id )[1];
	if ( $file ) {
		wp_delete_file( folder()[0] . '/' . $file );
	}
	// not delete_post_meta(): given a revision, it would clear the post itself
	delete_metadata( 'post', $id, KEY );
	delete_metadata( 'post', $id, FILE );
}

/** Whether a post gets a card: published, public and without a photo of its own. */
function eligible( $post ) {
	return $post && 'publish' === $post->post_status && in_array( $post->post_type, post_types(), true ) && ! has_post_thumbnail( $post );
}

/** The next card to draw: the site's, then those of the posts without one, from the latest. */
function next_target() {
	if ( look() !== get_option( LOOK ) ) {
		delete_post_meta_by_key( KEY );
		update_option( LOOK, look() );
	}
	if ( key( 'site' ) !== stored( 'site' )[0] ) {
		return 'site';
	}
	$posts = get_posts(
		array(
			'numberposts' => 1,
			'post_type'   => post_types(),
			'meta_query'  => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
				array(
					'key'     => KEY,
					'compare' => 'NOT EXISTS',
				),
				array(
					'key'     => '_thumbnail_id',
					'compare' => 'NOT EXISTS',
				),
			),
		)
	);
	return $posts ? $posts[0]->ID : null;
}

/** An image for the browser to fetch: a size large enough for a box, and the same through this site for CDNs that refuse. */
function photo( $id ) {
	$url = wp_get_attachment_image_url( $id, 'large' );
	return $url ? array(
		'url'   => $url,
		'proxy' => rest_url( "hemog/v1/photos/$id" ),
	) : null;
}

function describe( $target ) {
	$items = array();
	foreach ( latest() as $post ) {
		$items[] = array(
			'photo' => photo( get_post_thumbnail_id( $post ) ),
			// on a post's card the photos set the scene: their titles would compete with its own
			'title' => 'site' === $target ? plain( get_the_title( $post ) ) : '',
		);
	}
	$logo = get_theme_mod( 'custom_logo' );
	return array(
		'target' => $target,
		'key'    => key( $target ),
		'title'  => plain( 'site' === $target ? get_bloginfo( 'name' ) : get_the_title( $target ) ),
		'items'  => $items,
		'logo'   => $logo ? photo( $logo ) : null,
		'brand'  => settings(),
	);
}

function store( $target, $key, $jpeg ) {
	$file = '';
	if ( '' !== $jpeg ) {
		list( $path ) = folder();
		$file         = "$target-$key.jpg";
		// the folder is ours and the name is made of an ID and a hash; WP_Filesystem may want FTP credentials
		if ( ! wp_mkdir_p( $path ) || strlen( $jpeg ) !== file_put_contents( "$path/$file", $jpeg ) ) { // phpcs:ignore WordPress.WP.AlternativeFunctions
			return false;
		}
	}
	$old = stored( $target )[1];
	if ( $old && $old !== $file ) {
		wp_delete_file( folder()[0] . '/' . $old );
	}
	if ( 'site' === $target ) {
		update_option( OPTION, array( $key, $file ) );
	} else {
		update_post_meta( $target, KEY, $key );
		update_post_meta( $target, FILE, $file );
		clean_post_cache( $target ); // page caches listen to this
	}
	return true;
}

add_action(
	'rest_api_init',
	function () {
		$allowed = function () {
			return current_user_can( CAPABILITY );
		};
		register_rest_route(
			'hemog/v1',
			'/next',
			array(
				'permission_callback' => $allowed,
				'callback'            => function () {
					$target = next_target();
					return array( 'card' => null === $target ? null : describe( $target ) );
				},
			)
		);
		register_rest_route(
			'hemog/v1',
			'/cards/(?P<target>site|\d+)',
			array(
				'methods'             => 'POST',
				'permission_callback' => $allowed,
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
					return store( $target, $key, $jpeg ) ? array( 'stored' => true )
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
					$id    = (int) $request['id'];
					$sized = image_get_intermediate_size( $id, 'large' );
					$file  = $sized && ! empty( $sized['path'] ) ? wp_upload_dir( null, false )['basedir'] . '/' . $sized['path'] : get_attached_file( $id );
					if ( ! wp_attachment_is_image( $id ) || ! $file || ! is_readable( $file ) ) {
						return new \WP_Error( 'hemog_photo', 'No such photo.', array( 'status' => 404 ) );
					}
					nocache_headers();
					header( 'Content-Type: application/octet-stream' );
					header( 'X-Content-Type-Options: nosniff' );
					readfile( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions
					exit;
				},
			)
		);
	}
);

add_action(
	'admin_enqueue_scripts',
	function () {
		if ( ! current_user_can( CAPABILITY ) ) {
			return;
		}
		wp_enqueue_script( 'hemog', plugins_url( 'assets/admin.js', __FILE__ ), array( 'wp-api-fetch', 'wp-i18n', 'heartbeat', 'jquery' ), VERSION, true );
		wp_add_inline_script( 'hemog', 'window.hemogWorker = ' . wp_json_encode( plugins_url( 'assets/worker.js?ver=' . VERSION, __FILE__ ) ) . ';', 'before' );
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

/** The image of the current page, as [ URL, width, height ]: a post's own photo, or else a card. */
function current_image() {
	$target = is_singular() && ! is_front_page() ? get_queried_object_id() : 'site';
	if ( 'site' !== $target && has_post_thumbnail( $target ) ) {
		return wp_get_attachment_image_src( get_post_thumbnail_id( $target ), 'full' );
	}
	$card = stored( $target );
	return $card[1] ? array( folder()[1] . '/' . $card[1], 1200, 630 ) : null;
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
		$head  = ob_get_clean();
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

add_action(
	'admin_init',
	function () {
		register_setting(
			'hemog',
			SETTINGS,
			array(
				'type'              => 'object',
				'default'           => DEFAULTS,
				'sanitize_callback' => function ( $input ) {
					$clean = array();
					foreach ( DEFAULTS as $name => $default ) {
						$value          = is_array( $input ) ? ( $input[ $name ] ?? '' ) : '';
						$clean[ $name ] = is_string( $value ) && preg_match( '/^#[0-9a-f]{6}$/i', $value ) ? $value : $default;
					}
					return $clean;
				},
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
	$card   = stored( 'site' );
	$labels = array(
		'background' => __( 'Background', 'hemog' ),
		'accent'     => __( 'Accent', 'hemog' ),
	);
	?>
	<div class="wrap">
		<h1>hemog</h1>
		<p><?php esc_html_e( 'Pages without a social image get a card with their title and your latest featured images. Cards are drawn in the background while someone is in the admin. The logo comes from the Site Logo of your theme.', 'hemog' ); ?></p>
		<?php if ( $card[1] ) : ?>
			<p><img src="<?php echo esc_url( folder()[1] . '/' . $card[1] ); ?>" width="600" height="315" alt="<?php esc_attr_e( 'The card of your home page', 'hemog' ); ?>" /></p>
		<?php endif; ?>
		<p id="hemog-status" role="status"></p>
		<form method="post" action="options.php">
			<?php settings_fields( 'hemog' ); ?>
			<table class="form-table" role="presentation">
				<?php foreach ( settings() as $name => $value ) : ?>
					<tr>
						<th scope="row"><label for="hemog-<?php echo esc_attr( $name ); ?>"><?php echo esc_html( $labels[ $name ] ); ?></label></th>
						<td><input type="color" id="hemog-<?php echo esc_attr( $name ); ?>" name="<?php echo esc_attr( SETTINGS . "[$name]" ); ?>" value="<?php echo esc_attr( $value ); ?>" /></td>
					</tr>
				<?php endforeach; ?>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
