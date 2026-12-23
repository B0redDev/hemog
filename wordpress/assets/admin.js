// Draws the cards that are missing, one after the other, while someone is in the admin; previews them in the settings.
( function ( $, apiFetch ) {
	const PER_VISIT = 20; // cards at a time; the next heartbeat goes on
	let busy = false;
	let everything = false; // whoever asked for all of them waits here, and can stop
	let refused = false; // the template can't be drawn: the next page load tries again

	function draw( worker, card ) {
		return new Promise( ( resolve, reject ) => {
			worker.onmessage = ( { data } ) => resolve( data );
			worker.onerror = () => reject( new Error( 'hemog: the drawing worker did not start' ) );
			worker.postMessage( { card, nonce: apiFetch.nonceMiddleware.nonce, fontUrl: window.hemogFont } );
		} );
	}

	function say( text ) {
		const status = document.getElementById( 'hemog-status' );
		if ( status ) {
			status.textContent = text;
		}
	}

	// one tab at a time, where the browser can tell; elsewhere two of them may draw the same card twice
	function run() {
		if ( busy || refused ) {
			return;
		}
		busy = true;
		const done = () => {
			busy = false;
			askAll( false );
		};
		const drawing = navigator.locks ? navigator.locks.request( 'hemog', { ifAvailable: true }, ( lock ) => lock && drawAll() ) : drawAll();
		drawing.then( done, done );
	}

	/** Starts or stops drawing without a pause, and says so on the button of the settings. */
	function askAll( all ) {
		everything = all;
		const button = document.getElementById( 'hemog-all' );
		if ( button ) {
			button.textContent = all ? wp.i18n.__( 'Stop', 'hemog-social-cards' ) : wp.i18n.__( 'Draw all now', 'hemog-social-cards' );
		}
	}

	async function drawAll() {
		let worker;
		let drawn = 0;
		let more = true;
		try {
			while ( everything || drawn < PER_VISIT ) {
				const { card, left } = await apiFetch( { path: '/hemog/v1/next' } );
				if ( ! card ) {
					more = false;
					break;
				}
				worker = worker || new Worker( window.hemogWorker, { type: 'module' } );
				// translators: 1: a title, 2: a number
				say( wp.i18n.sprintf( wp.i18n.__( 'Drawing the card of “%1$s”… %2$d left', 'hemog-social-cards' ), card.title, left ) );
				const drawing = await draw( worker, card );
				if ( drawing.error ) {
					refused = true;
					// translators: %s: what is wrong with the template
					say( wp.i18n.sprintf( wp.i18n.__( 'Your template could not be drawn: %s', 'hemog-social-cards' ), drawing.error ) );
					return;
				}
				for ( const warning of drawing.warnings ) {
					window.console.warn( `hemog: ${ card.title }: ${ warning }` );
				}
				// an empty card marks one that can't be drawn, so that it doesn't hold up the others
				await apiFetch( {
					path: `/hemog/v1/cards/${ card.target }?key=${ card.key }&complete=${ drawing.complete ? 1 : 0 }&lacking=${ drawing.warnings.some( ( warning ) => warning.startsWith( 'no font has' ) ) ? 1 : 0 }`,
					method: 'POST',
					headers: { 'Content-Type': 'image/jpeg' },
					body: drawing.image,
				} );
				drawn++;
			}
			if ( more ) {
				say( wp.i18n.__( 'More cards are waiting: they go on in a minute, or with the button below.', 'hemog-social-cards' ) );
				return;
			}
			say( drawn ? wp.i18n.__( 'All cards are up to date. Reload to see the new one.', 'hemog-social-cards' ) : wp.i18n.__( 'All cards are up to date.', 'hemog-social-cards' ) );
		} catch ( error ) {
			// a post saved meanwhile, or a lost connection: the next heartbeat tries again
			window.console.warn( 'hemog:', error.message || error );
			say( '' );
		} finally {
			worker?.terminate();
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
		let picked; // the bytes of a font that isn't saved yet

		async function paint() {
			try {
				const target = field( 'preview-target' ).value;
				cards[ target ] = cards[ target ] || ( await apiFetch( { path: `/hemog/v1/preview/${ target }` } ) );
				const card = cards[ target ];
				worker = worker || new Worker( window.hemogWorker, { type: 'module' } );
				const { image, error, warnings } = await draw( worker, {
					...card,
					template: template.value,
					// without a template it is the wall, which on a post's card has no titles on its photos
					items: template.value || 'site' === target ? card.items : card.items.map( ( { photo } ) => ( { photo, title: '' } ) ),
					font: field( 'font' ).value,
					fontBytes: picked,
					brand: Object.fromEntries( Object.keys( card.brand ).map( ( name ) => [ name, field( name ).value ] ) ),
				} );
				// an error keeps the last good card
				if ( image?.size ) {
					const shown = field( 'card' );
					URL.revokeObjectURL( shown.src );
					shown.src = URL.createObjectURL( image );
					shown.hidden = false;
					problem.textContent = warnings.join( '. ' );
				} else {
					problem.textContent = error || wp.i18n.__( 'This card could not be drawn.', 'hemog-social-cards' );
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

		function setFont( name ) {
			field( 'font' ).value = name;
			field( 'font-own' ).hidden = ! name;
			field( 'font-none' ).hidden = !! name;
		}

		field( 'font-remove' ).addEventListener( 'click', () => {
			picked = undefined;
			setFont( '' );
			soon();
		} );

		field( 'all' ).addEventListener( 'click', () => {
			askAll( ! everything );
			refused = false;
			if ( everything ) {
				run(); // or it joins the one that is going on
			}
		} );

		// a design made in the editor: card.html, card.json and maybe card.font.woff2
		field( 'import' ).addEventListener( 'change', async ( { target } ) => {
			const files = [ ...target.files ];
			const ending = ( end ) => files.find( ( { name } ) => name.toLowerCase().endsWith( end ) );
			const status = field( 'import-status' );
			const taken = [];
			try {
				const { brand = {} } = ending( '.json' ) ? JSON.parse( await ending( '.json' ).text() ) : {};
				const font = ending( '.ttf' ) || ending( '.woff' ) || ending( '.woff2' );
				if ( font ) {
					const bytes = await font.arrayBuffer();
					const { font: name } = await apiFetch( { path: '/hemog/v1/font', method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes } );
					picked = new Uint8Array( bytes );
					setFont( name );
					taken.push( font.name );
				}
				if ( ending( '.html' ) ) {
					template.value = await ending( '.html' ).text();
					taken.push( ending( '.html' ).name );
				}
				for ( const name of [ 'background', 'text', 'accent' ] ) {
					if ( /^#[0-9a-f]{6}$/i.test( brand[ name ] ) ) {
						field( name ).value = brand[ name ];
					}
				}
				if ( ending( '.json' ) ) {
					taken.push( ending( '.json' ).name );
				}
				const lacking = brand.font && ! font ? wp.i18n.sprintf( wp.i18n.__( 'The design has a font of its own: choose %s too.', 'hemog-social-cards' ), brand.font ) : '';
				status.textContent = [ wp.i18n.sprintf( wp.i18n.__( 'Imported: %s. Save the changes to use it.', 'hemog-social-cards' ), taken.join( ', ' ) ), lacking ].join( ' ' );
				soon();
			} catch ( error ) {
				status.textContent = wp.i18n.sprintf( wp.i18n.__( 'This design could not be imported: %s', 'hemog-social-cards' ), error.message );
			}
			target.value = '';
		} );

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
	$( () => window.wp.heartbeat || setInterval( run, 60000 ) ); // some sites have it taken away
	// in the block editor, as soon as a post is saved: its link may be shared right after
	let saving = false;
	window.wp.data?.subscribe( () => {
		const now = !! window.wp.data.select( 'core/editor' )?.isSavingPost?.();
		if ( saving && ! now ) {
			run();
		}
		saving = now;
	} );
} )( window.jQuery, window.wp.apiFetch );
