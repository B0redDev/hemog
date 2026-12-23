import { engine } from './engine/core.js';

const wasm = async () => {
	// compiled from its bytes, because not every server gives .wasm files their type
	const response = await fetch( new URL( './engine/dist/hemog.wasm', import.meta.url ) );
	return WebAssembly.compile( await response.arrayBuffer() );
};
const { wall, render } = engine( wasm );
const DRAWABLE = [ 'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml' ];

/** What a file is, from its first bytes: servers and proxies don't always say. */
function typeOf( bytes ) {
	const head = String.fromCharCode( ...bytes.subarray( 0, 12 ) );
	if ( head.startsWith( '\xff\xd8' ) ) return 'image/jpeg';
	if ( head.startsWith( '\x89PNG' ) ) return 'image/png';
	if ( head.startsWith( 'GIF8' ) ) return 'image/gif';
	if ( head.startsWith( 'RIFF' ) && head.endsWith( 'WEBP' ) ) return 'image/webp';
	if ( head.trimStart().startsWith( '<' ) ) return 'image/svg+xml'; // a logo
	return '';
}

const loaded = new Map(); // the preview draws the same photos at every keystroke
function load( photo, nonce ) {
	if ( ! photo ) return null;
	if ( ! loaded.has( photo.url ) ) {
		loaded.set(
			photo.url,
			read( photo, nonce ).then( ( bytes ) => {
				if ( ! bytes ) loaded.delete( photo.url ); // tried again at the next card
				return bytes;
			} )
		);
	}
	return loaded.get( photo.url );
}

async function read( photo, nonce ) {
	const sources = [ [ photo.url ], [ photo.proxy, { headers: { 'X-WP-Nonce': nonce } } ] ];
	for ( const [ url, options ] of sources ) {
		try {
			const response = await fetch( url, options );
			if ( ! response.ok ) continue;
			const bytes = new Uint8Array( await response.arrayBuffer() );
			if ( DRAWABLE.includes( typeOf( bytes ) ) ) return bytes;
			// AVIF and whatever else the browser can read
			const bitmap = await createImageBitmap( new Blob( [ bytes ] ) );
			const canvas = new OffscreenCanvas( bitmap.width, bitmap.height );
			canvas.getContext( '2d' ).drawImage( bitmap, 0, 0 );
			return new Uint8Array( await ( await canvas.convertToBlob( { type: 'image/png' } ) ).arrayBuffer() );
		} catch {
			// a CDN that refuses other sites, or a file nobody can read: try the next source
		}
	}
	return null;
}

let font = {}; // the last one, as it is the same for every card
async function fontOf( name, root, nonce ) {
	if ( ! name ) return undefined;
	if ( font.name !== name ) {
		const response = await fetch( root, { headers: { 'X-WP-Nonce': nonce } } );
		if ( ! response.ok ) return undefined;
		font = { name, bytes: new Uint8Array( await response.arrayBuffer() ) };
	}
	return font.bytes;
}

self.onmessage = async ( { data: { card, nonce, fontUrl } } ) => {
	try {
		const [ logo, ...photos ] = await Promise.all(
			[ card.logo, ...card.items.map( ( { photo } ) => photo ) ].map( ( photo ) => load( photo, nonce ) )
		);
		const items = card.items.map( ( { title }, i ) => ( { title, photo: photos[ i ] } ) );
		const brand = { ...card.brand, logo, font: card.fontBytes || ( await fontOf( card.font, fontUrl, nonce ) ) };
		const { jpeg, complete, warnings } = card.template
			? await render( card.template, { title: card.title, items, data: card.data, brand } )
			: await wall( card.title, items, { brand } );
		self.postMessage( { image: new Blob( [ jpeg ], { type: 'image/jpeg' } ), complete, warnings } );
	} catch ( error ) {
		console.warn( 'hemog:', card.title, error );
		// whoever wrote a template must learn what is wrong with it
		self.postMessage( card.template ? { error: error.message || String( error ) } : { image: new Blob( [] ), complete: true, warnings: [] } );
	}
};
