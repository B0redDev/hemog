// Draws the cards that are missing, one after the other, while someone is in the admin; previews them in the settings.
( function ( $, apiFetch ) {
	const PER_VISIT = 20; // cards at a time; the next heartbeat goes on
	let busy = false;
	let refused = false; // the template can't be drawn: the next page load tries again

	function draw( worker, card ) {
		return new Promise( ( resolve, reject ) => {
			worker.onmessage = ( { data } ) => resolve( data );
			worker.onerror = () => reject( new Error( 'hemog: the drawing worker did not start' ) );
			worker.postMessage( { card, nonce: apiFetch.nonceMiddleware.nonce } );
		} );
	}

	function say( text ) {
		const status = document.getElementById( 'hemog-status' );
		if ( status ) {
			status.textContent = text;
		}
	}

	async function run() {
		if ( busy || refused || document.hidden ) {
			return;
		}
		busy = true;
		let worker;
		let drawn = 0;
		try {
			while ( drawn < PER_VISIT ) {
				const { card } = await apiFetch( { path: '/hemog/v1/next' } );
				if ( ! card ) {
					break;
				}
				worker = worker || new Worker( window.hemogWorker, { type: 'module' } );
				say( wp.i18n.sprintf( wp.i18n.__( 'Drawing the card of “%s”…', 'hemog-social-cards' ), card.title ) );
				const image = await draw( worker, card );
				if ( image.error ) {
					refused = true;
					// translators: %s: what is wrong with the template
					say( wp.i18n.sprintf( wp.i18n.__( 'Your template could not be drawn: %s', 'hemog-social-cards' ), image.error ) );
					return;
				}
				// an empty card marks one that can't be drawn, so that it doesn't hold up the others
				await apiFetch( {
					path: `/hemog/v1/cards/${ card.target }?key=${ card.key }`,
					method: 'POST',
					headers: { 'Content-Type': 'image/jpeg' },
					body: image,
				} );
				drawn++;
			}
			say( drawn ? wp.i18n.__( 'All cards are up to date. Reload to see the new one.', 'hemog-social-cards' ) : wp.i18n.__( 'All cards are up to date.', 'hemog-social-cards' ) );
		} catch ( error ) {
			// a post saved meanwhile, or a lost connection: the next heartbeat tries again
			window.console.warn( 'hemog:', error.message || error );
			say( '' );
		} finally {
			worker?.terminate();
			busy = false;
		}
	}

	// On the settings page, the card is redrawn with what the form holds, before it is saved.
	function preview() {
		const page = document.getElementById( 'hemog-page' );
		if ( ! page ) {
			return;
		}
		const field = ( name ) => document.getElementById( `hemog-${ name }` );
		const template = field( 'template' );
		const problem = field( 'preview-error' );
		const cards = {};
		let worker; // not the one of run(), which may be in the middle of a card
		let timer;
		let drawing = false;
		let stale = false;

		async function paint() {
			try {
				const target = field( 'preview-target' ).value;
				cards[ target ] = cards[ target ] || ( await apiFetch( { path: `/hemog/v1/preview/${ target }` } ) );
				const card = cards[ target ];
				worker = worker || new Worker( window.hemogWorker, { type: 'module' } );
				const image = await draw( worker, {
					...card,
					template: template.value,
					// without a template it is the wall, which on a post's card has no titles on its photos
					items: template.value || 'site' === target ? card.items : card.items.map( ( { photo } ) => ( { photo, title: '' } ) ),
					brand: Object.fromEntries( Object.keys( card.brand ).map( ( name ) => [ name, field( name ).value ] ) ),
				} );
				// an error keeps the last good card
				if ( image.size ) {
					const shown = field( 'card' );
					URL.revokeObjectURL( shown.src );
					shown.src = URL.createObjectURL( image );
					shown.hidden = false;
					problem.textContent = '';
				} else {
					problem.textContent = image.error || wp.i18n.__( 'This card could not be drawn.', 'hemog-social-cards' );
				}
			} catch ( error ) {
				worker?.terminate();
				worker = undefined;
				problem.textContent = error.message;
			}
		}

		async function redraw() {
			// one at a time: what changes meanwhile is drawn afterwards
			if ( drawing ) {
				stale = true;
				return;
			}
			drawing = true;
			do {
				stale = false;
				await paint();
			} while ( stale );
			drawing = false;
		}

		function soon() {
			clearTimeout( timer );
			timer = setTimeout( redraw, 400 );
		}

		page.addEventListener( 'input', soon ); // the template, the colors and which card
		field( 'example' ).addEventListener( 'click', async () => {
			if ( template.value.trim() && ! window.confirm( wp.i18n.__( 'Replace your template with the example?', 'hemog-social-cards' ) ) ) {
				return;
			}
			const response = await fetch( new URL( 'engine/templates/cover.html', window.hemogWorker ) ).catch( () => null );
			if ( ! response?.ok ) {
				problem.textContent = wp.i18n.__( 'The example could not be loaded.', 'hemog-social-cards' );
				return;
			}
			template.value = await response.text();
			soon();
		} );
	}

	$( preview );
	$( run );
	$( document ).on( 'heartbeat-tick', run );
} )( window.jQuery, window.wp.apiFetch );
