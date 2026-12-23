// Draws the cards that are missing, one after the other, while someone is in the admin.
( function ( $, apiFetch ) {
	const PER_VISIT = 20; // cards at a time; the next heartbeat goes on
	let busy = false;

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
		if ( busy || document.hidden ) {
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
				say( wp.i18n.sprintf( wp.i18n.__( 'Drawing the card of “%s”…', 'hemog' ), card.title ) );
				// an empty card marks one that can't be drawn, so that it doesn't hold up the others
				await apiFetch( {
					path: `/hemog/v1/cards/${ card.target }?key=${ card.key }`,
					method: 'POST',
					headers: { 'Content-Type': 'image/jpeg' },
					body: await draw( worker, card ),
				} );
				drawn++;
			}
			say( drawn ? wp.i18n.__( 'All cards are up to date. Reload to see the new one.', 'hemog' ) : wp.i18n.__( 'All cards are up to date.', 'hemog' ) );
		} catch ( error ) {
			// a post saved meanwhile, or a lost connection: the next heartbeat tries again
			window.console.warn( 'hemog:', error.message || error );
			say( '' );
		} finally {
			worker?.terminate();
			busy = false;
		}
	}

	$( run );
	$( document ).on( 'heartbeat-tick', run );
} )( window.jQuery, window.wp.apiFetch );
