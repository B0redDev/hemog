<?php
// wp eval-file wordpress/tests.php, on a throwaway site with the plugin active

namespace Hemog;

$check = function ( $what, $ok ) {
	echo $ok ? "ok   $what\n" : "FAIL $what\n";
	$ok || exit( 1 );
};
$exists = function ( $id ) {
	return stored( $id )[1] && file_exists( folder()[0] . '/' . stored( $id )[1] );
};

$id    = wp_insert_post( array( 'post_title' => 'Tom &amp; <em>Jerry</em>', 'post_status' => 'publish' ) );
$first = key( $id );
$check( 'a published post without a photo gets a card', eligible( get_post( $id ) ) );
$check( 'titles are plain text', 'Tom & Jerry' === describe( $id )['title'] );
store( $id, $first, 'jpeg' );
$check( 'its card is stored', $exists( $id ) && stored( $id )[0] === $first );

wp_update_post( array( 'ID' => $id, 'post_content' => 'new text' ) );
$check( 'new text keeps it', stored( $id )[0] === $first );
$old = folder()[0] . '/' . stored( $id )[1];
wp_update_post( array( 'ID' => $id, 'post_title' => 'Another title' ) );
$check( 'a new title makes a new one due, and keeps the old one meanwhile', '' === stored( $id )[0] && $exists( $id ) );
store( $id, key( $id ), 'jpeg' );
$check( 'the new one replaces the old file', $exists( $id ) && ! file_exists( $old ) );

update_option( LOOK, 'old' );
next_target();
$check( 'a new look makes every card due', '' === stored( $id )[0] && $exists( $id ) );
store( $id, key( $id ), '' );
$check( 'a card that cannot be drawn does not wait forever', '' !== stored( $id )[0] && ! $exists( $id ) );

store( $id, key( $id ), 'jpeg' );
$file = folder()[0] . '/' . stored( $id )[1];
wp_update_post( array( 'ID' => $id, 'post_status' => 'draft' ) );
$check( 'a draft loses it', ! eligible( get_post( $id ) ) && ! file_exists( $file ) );
wp_delete_post( $id, true );

require_once ABSPATH . 'wp-admin/includes/template.php'; // add_settings_error()
delete_option( SETTINGS );
$id    = wp_insert_post( array( 'post_title' => 'Designed', 'post_content' => 'Some <em>words</em> &amp; more', 'post_status' => 'publish' ) );
$plain = key( $id );
next_target();
store( $id, $plain, 'jpeg' );
$template = '<h1>{{title}}</h1>';
update_option( SETTINGS, array( 'template' => $template ) );
next_target();
$check( 'a template makes cards due', '' === stored( $id )[0] && key( $id ) !== $plain );
$card = describe( $id );
$check(
	'it is described with its data',
	$template === $card['template'] && ! isset( $card['brand']['template'] )
		&& array( 'site', 'author', 'date', 'category', 'excerpt' ) === array_keys( $card['data'] )
		&& 'Some words & more' === $card['data']['excerpt']
);
$clean = sanitize_settings( array( 'template' => str_repeat( 'a', MAX_TEMPLATE + 1 ) ) );
$check( 'a template too long is refused', $template === $clean['template'] && get_settings_errors( SETTINGS ) );
delete_option( SETTINGS );
$check( 'removing it restores the previous key', key( $id ) === $plain );
wp_delete_post( $id, true );
