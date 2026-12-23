<?php

defined( 'WP_UNINSTALL_PLUGIN' ) || exit;

delete_post_meta_by_key( '_hemog_card' );
delete_post_meta_by_key( '_hemog_key' );
foreach ( array( 'hemog_card', 'hemog_settings', 'hemog_look', 'hemog_retry', 'hemog_unread' ) as $hemog_option ) {
	delete_option( $hemog_option );
}
$hemog_folder = wp_upload_dir( null, false )['basedir'] . '/hemog';
foreach ( (array) glob( "$hemog_folder/*.{jpg,ttf,woff,woff2,tmp}", GLOB_BRACE ) as $hemog_file ) {
	wp_delete_file( $hemog_file );
}
@rmdir( $hemog_folder ); // phpcs:ignore
