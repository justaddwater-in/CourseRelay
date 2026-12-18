/**
 * CourseRelay — SCORM block popup (modal) player.
 *
 * Opens the SCORM launch page in a full-window dialog. Closing the dialog
 * unloads the SCORM content so it saves its own final state, then tells the
 * lesson page to re-check completion.
 *
 * GPL-2.0+
 */
( function () {
	'use strict';

	var overlay = null;
	var frame = null;
	var lastFocus = null;

	function close() {
		if ( ! overlay ) {
			return;
		}
		// Removing the frame unloads the SCORM content first, so it can save its
		// exact final state (e.g. the video position) and finish the session
		// itself. The player sends that final save even while the frame is going
		// away, and saves anything the content left unsaved. Finishing the
		// session from here first would make the player reject that last save.
		document.removeEventListener( 'keydown', onKeydown, true );
		overlay.parentNode.removeChild( overlay );
		overlay = null;
		frame = null;
		document.body.classList.remove( 'courserelay-modal-open' );
		if ( lastFocus && typeof lastFocus.focus === 'function' ) {
			lastFocus.focus();
		}
		// Re-check completion now, and again once the final save has landed.
		window.dispatchEvent( new CustomEvent( 'courserelay:closed' ) );
		setTimeout( function () {
			window.dispatchEvent( new CustomEvent( 'courserelay:closed' ) );
		}, 2000 );
	}

	function onKeydown( e ) {
		if ( e.key === 'Escape' || e.keyCode === 27 ) {
			e.preventDefault();
			close();
		}
	}

	function getSafeFrameSrc( rawSrc ) {
		if ( ! rawSrc ) {
			return null;
		}
		try {
			var parsed = new URL( rawSrc, window.location.href );
			if ( parsed.protocol !== 'http:' && parsed.protocol !== 'https:' ) {
				return null;
			}
			return parsed.href;
		} catch ( e ) {
			return null;
		}
	}

	function open( btn ) {
		if ( overlay ) {
			return;
		}
		var src = getSafeFrameSrc( btn.getAttribute( 'data-courserelay-src' ) );
		if ( ! src ) {
			return;
		}
		var title = btn.getAttribute( 'data-courserelay-title' ) || '';
		var closeLabel = btn.getAttribute( 'data-courserelay-close' ) || 'Close';
		lastFocus = btn;

		overlay = document.createElement( 'div' );
		overlay.className = 'courserelay-modal';
		overlay.setAttribute( 'role', 'dialog' );
		overlay.setAttribute( 'aria-modal', 'true' );
		overlay.setAttribute( 'aria-label', title );

		var box = document.createElement( 'div' );
		box.className = 'courserelay-modal__box';

		var bar = document.createElement( 'div' );
		bar.className = 'courserelay-modal__bar';

		var heading = document.createElement( 'span' );
		heading.className = 'courserelay-modal__title';
		heading.textContent = title;

		var closeBtn = document.createElement( 'button' );
		closeBtn.type = 'button';
		closeBtn.className = 'courserelay-modal__close';
		closeBtn.textContent = '\u00d7 ' + closeLabel;
		closeBtn.addEventListener( 'click', close );

		bar.appendChild( heading );
		bar.appendChild( closeBtn );

		frame = document.createElement( 'iframe' );
		frame.className = 'courserelay-modal__frame';
		frame.setAttribute( 'title', title );
		frame.setAttribute( 'allowfullscreen', '' );
		frame.setAttribute( 'sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-presentation' );
		frame.setAttribute( 'allow', 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture' );
		frame.src = src;

		box.appendChild( bar );
		box.appendChild( frame );
		overlay.appendChild( box );
		document.body.appendChild( overlay );
		document.body.classList.add( 'courserelay-modal-open' );
		document.addEventListener( 'keydown', onKeydown, true );
		closeBtn.focus();
	}

	document.addEventListener( 'click', function ( e ) {
		var btn = e.target && e.target.closest ? e.target.closest( '[data-courserelay-modal]' ) : null;
		if ( btn ) {
			e.preventDefault();
			open( btn );
		}
	} );

}() );
