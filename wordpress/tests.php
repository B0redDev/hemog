<?php
// wp eval-file wordpress/tests.php, on a throwaway site with the plugin active

namespace Hemog;

$check = function ( $what, $ok ) {
	echo $ok ? "ok   $what\n" : "FAIL $what\n";
	$ok || exit( 1 );
};
require_once ABSPATH . 'wp-admin/includes/user.php';
wp_set_current_user( 1 );
$exists = function ( $id ) {
	return stored( $id )[1] && file_exists( path_of( stored( $id )[1] ) );
};

$id    = wp_insert_post( array( 'post_title' => 'Tom &amp; <em>Jerry</em>', 'post_status' => 'publish' ) );
$first = key( $id );
$check( 'a published post without a photo gets a card', eligible( get_post( $id ) ) );
$check( 'titles are plain text', 'Tom & Jerry' === describe( $id )['title'] );
store( $id, $first, 'jpeg' );
$check( 'its card is stored', $exists( $id ) && stored( $id )[0] === $first );

wp_update_post( array( 'ID' => $id, 'post_content' => 'new text' ) );
$check( 'new text keeps it', stored( $id )[0] === $first );
$old = stored( $id )[1];
wp_update_post( array( 'ID' => $id, 'post_title' => 'Another title' ) );
$check( 'a new title makes a new one due, and keeps the old one meanwhile', '' === stored( $id )[0] && $exists( $id ) );
store( $id, key( $id ), 'jpeg' );
$check( 'the new one takes its place, under a new version', $exists( $id ) && path_of( $old ) === path_of( stored( $id )[1] ) && $old !== stored( $id )[1] );

update_option( LOOK, 'old' );
next_card();
$check( 'a new look makes every card due', '' === stored( $id )[0] && $exists( $id ) );
store( $id, key( $id ), '' );
$check( 'a card that cannot be drawn does not wait forever', '' !== stored( $id )[0] && ! $exists( $id ) );

store( $id, key( $id ), 'jpeg' );
$file = path_of( stored( $id )[1] );
wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
$check( 'a draft loses it', ! eligible( get_post( $id ) ) && ! file_exists( $file ) );
wp_delete_post( $id, true );

// a card without a photo is tried again, later and later
$id = wp_insert_post( array( 'post_title' => 'Again', 'post_status' => 'publish' ) );
next_card();
store( $id, key( $id ), 'jpeg', false );
$check( 'an incomplete card stays, and is not due yet', '' !== stored( $id )[0] && next_card()[0] !== $id && 1 === get_option( RETRY )[ $id ][1] );
update_option( RETRY, array( $id => array( time() - 1, 1 ) ), false );
next_card();
$check( 'then it is', '' === stored( $id )[0] && $exists( $id ) );
store( $id, key( $id ), 'jpeg', false );
$check( 'the wait grows', 2 === get_option( RETRY )[ $id ][1] && get_option( RETRY )[ $id ][0] > time() + 30 * MINUTE_IN_SECONDS );
store( $id, key( $id ), 'jpeg' );
$check( 'a complete one ends it', ! isset( get_option( RETRY )[ $id ] ) );
wp_delete_post( $id, true );

// a file named as it was before 0.6
$id = wp_insert_post( array( 'post_title' => 'Upgraded', 'post_status' => 'publish' ) );
write( "$id-abc.jpg", 'jpeg' );
update_post_meta( $id, FILE, "$id-abc.jpg" );
store( $id, key( $id ), 'jpeg' );
$check( 'an old file gives way to the new name', $exists( $id ) && ! file_exists( path_of( "$id-abc.jpg" ) ) );
wp_delete_post( $id, true );

// an author draws the cards of their own posts, and nothing else
$author = wp_insert_user( array( 'user_login' => 'ada' . wp_rand(), 'user_pass' => wp_generate_password(), 'role' => 'author' ) );
$other  = wp_insert_post( array( 'post_title' => 'Of someone else', 'post_status' => 'publish', 'post_author' => 1 ) );
$own    = wp_insert_post( array( 'post_title' => 'Their own', 'post_status' => 'publish', 'post_author' => $author, 'post_date' => '2020-01-01 00:00:00' ) );
wp_set_current_user( $author );
$post = function ( $target ) {
	$request = new \WP_REST_Request( 'POST', "/hemog/v1/cards/$target" );
	$request->set_query_params( array( 'key' => key( $target ) ) );
	$request->set_body( '' );
	return rest_do_request( $request )->get_status();
};
$check( 'an author is given their own post, and only that waits', array( $own, 1 ) === next_card() );
$check( 'and can store that card alone', array( 200, 403, 403 ) === array( $post( $own ), $post( $other ), $post( 'site' ) ) );
$check( 'a photo that is on no card is not theirs to read', 404 === rest_do_request( new \WP_REST_Request( 'GET', '/hemog/v1/photos/999999' ) )->get_status() );
wp_set_current_user( 0 );
$check( 'a visitor can do nothing', 401 === $post( $own ) && 401 === rest_do_request( new \WP_REST_Request( 'GET', '/hemog/v1/next' ) )->get_status() );
wp_set_current_user( 1 );
wp_delete_post( $own, true );
wp_delete_post( $other, true );
wp_delete_user( $author );

require_once ABSPATH . 'wp-admin/includes/template.php'; // add_settings_error()
delete_option( SETTINGS );
$id    = wp_insert_post( array( 'post_title' => 'Designed', 'post_content' => 'Some <em>words</em> &amp; more', 'post_status' => 'publish' ) );
$plain = key( $id );
next_card();
store( $id, $plain, 'jpeg' );
$template = '<h1>{{title}}</h1>';
update_option( SETTINGS, array( 'template' => $template ) );
next_card();
$check( 'a template makes cards due', '' === stored( $id )[0] && key( $id ) !== $plain );
$card = describe( $id );
$check(
	'it is described with its data',
	$template === $card['template'] && array( 'background', 'text', 'accent' ) === array_keys( $card['brand'] )
		&& array( 'site', 'author', 'date', 'category', 'excerpt' ) === array_keys( $card['data'] )
		&& 'Some words & more' === $card['data']['excerpt']
);
$clean = sanitize_settings( array( 'template' => str_repeat( 'a', MAX_TEMPLATE + 1 ) ) );
$check( 'a template too long is refused', $template === $clean['template'] && get_settings_errors( SETTINGS ) );
delete_option( SETTINGS );
$check( 'removing it restores the previous key', key( $id ) === $plain );
wp_delete_post( $id, true );

delete_option( UNREAD );
lacks( 7, true );
lacks( 8, true );
lacks( 7, false );
$check( 'letters that a font lacks are remembered until they are drawn', array( 8 ) === get_option( UNREAD ) );
delete_option( UNREAD );

// posts with a featured image, only when asked for
$photo = wp_insert_attachment( array( 'post_title' => 'photo', 'post_mime_type' => 'image/jpeg', 'post_status' => 'inherit' ), wp_upload_dir()['basedir'] . '/2026/01/photo-scaled.jpg' );
update_post_meta( $photo, '_wp_attachment_metadata', array( 'file' => '2026/01/photo-scaled.jpg', 'width' => 2560, 'height' => 1440, 'original_image' => 'photo.jpg', 'sizes' => array( 'large' => array( 'file' => 'photo-1024x576.jpg', 'width' => 1024, 'height' => 576, 'mime-type' => 'image/jpeg' ) ) ) );
$id = wp_insert_post( array( 'post_title' => 'With a photo', 'post_status' => 'publish' ) );
set_post_thumbnail( $id, $photo );
$check( 'a post with a photo has no card', ! eligible( get_post( $id ) ) && next_card()[0] !== $id );
$look = look();
update_option( SETTINGS, sanitize_settings( array( 'over' => '1' ) ) );
$check( 'unless it is asked for, and no other card changes', eligible( get_post( $id ) ) && $look === look() );
$other = wp_insert_post( array( 'post_title' => 'Newer, with the same photo', 'post_status' => 'publish' ) );
set_post_thumbnail( $other, $photo );
$titles = wp_list_pluck( describe( $id, true )['items'], 'title' );
$check( 'its own photo comes first, once', array( 'With a photo', 'Newer, with the same photo' ) === array_slice( $titles, 0, 2 ) && 1 === count( array_keys( $titles, 'With a photo', true ) ) );
query_posts( array( 'p' => $id ) );
the_post();
$tags = function ( $url ) {
	return '<meta property="og:title" content="x" /><meta property="og:image" content="' . $url . '" /><meta property="og:image:width" content="9" /><meta name="twitter:image" content="' . $url . '" />';
};
$own = 'https://cdn.example/2026/01/photo-1024x576.jpg?w=9';
$check( 'until its card is drawn, its photo stays', $tags( $own ) === uncover( $tags( $own ) ) );
store( $id, key( $id ), 'jpeg' );
$check( 'then the card goes over it, in any size', '<meta property="og:title" content="x" />' === uncover( $tags( $own ) ) && false !== strpos( current_image()[0], "/hemog/$id.jpg" ) );
$check( 'an image that somebody chose stays', $tags( 'https://x.example/chosen.jpg' ) === uncover( $tags( 'https://x.example/chosen.jpg' ) ) );
delete_option( SETTINGS );
$check( 'without the setting the photo is back', $tags( $own ) === uncover( $tags( $own ) ) && false === strpos( (string) ( current_image()[0] ?? '' ), '/hemog/' ) );
wp_reset_query();
foreach ( array( $id, $other, $photo ) as $gone ) {
	wp_delete_post( $gone, true );
}
