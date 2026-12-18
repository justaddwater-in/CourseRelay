/**
 * CourseRelay — Frontend completion watcher
 *
 * Detects when the SCORM package(s) in a LearnDash step are complete, then
 * shows/enables the LearnDash "Mark Complete" button or auto-redirects to the
 * next step, depending on the content's configured completion type.
 *
 * Completion is detected primarily by events:
 *   - the SCORM runtime posts a message when the server confirms completion
 *     (embedded and popup modes, via postMessage; new-tab mode, via
 *     BroadcastChannel);
 *   - the popup player fires 'courserelay:closed' when it is closed;
 *   - the tab becoming visible again (e.g. returning from a new-tab player).
 *
 * Each event triggers one server check; the lesson page never trusts a
 * message on its own. A slow background poll remains as a fallback only:
 *   - at most one check is in flight at a time (no request pile-up);
 *   - it pauses while the tab is hidden;
 *   - the interval comes from the courserelay_poll_interval filter
 *     (15 s by default, minimum 5 s, 0 disables the fallback poll).
 *
 * Localized data is provided via CourseRelayLD (see class-learndash.php).
 *
 * GPL-2.0+
 */
(function ($) {
	'use strict';

	if (typeof CourseRelayLD === 'undefined') {
		return;
	}

	var cfg        = CourseRelayLD;
	var type       = cfg.completion_type;
	var contentIds = Array.isArray( cfg.content_ids ) && cfg.content_ids.length ? cfg.content_ids : [ cfg.content_id ];
	var interval   = parseInt( cfg.poll_interval, 10 );
	if (isNaN( interval ) || interval < 0) {
		interval = 15000;
	}

	var done      = false;
	var inFlight  = false;
	var queued    = false;
	var pollTimer = null;
	var lastCheck = 0;

	// Tab switches can be frequent; don't let them cause a check more often
	// than this. Completion messages and closing the popup are not throttled.
	var MIN_VISIBILITY_GAP = 5000;

	// ── Server check ──────────────────────────────────────────────────────────

	// Ask the server whether every tracked package in this step is complete.
	// One request covers all packages, and only one request runs at a time.
	function checkCompletion() {
		if (done) {
			return;
		}
		if (inFlight) {
			// An event arrived mid-check: run one more check once this returns.
			queued = true;
			return;
		}
		inFlight  = true;
		lastCheck = Date.now();
		clearTimeout( pollTimer );

		$.ajax(
			{
				url: cfg.ajax_url,
				type: 'POST',
				timeout: 30000,
				data: {
					action: 'courserelay_check_completion',
					nonce: cfg.nonce,
					content_ids: contentIds,
					post_id: cfg.post_id
				}
			}
		).done(
			function (res) {
				if (res && res.success && res.data && res.data.completed) {
					onScormCompleted();
				}
			}
		).always(
			function () {
				inFlight = false;
				if (done) {
					return;
				}
				if (queued) {
					queued = false;
					checkCompletion();
					return;
				}
				schedulePoll();
			}
		);
	}

	// ── Fallback poll ─────────────────────────────────────────────────────────

	function schedulePoll() {
		clearTimeout( pollTimer );
		if (done || ! interval || document.hidden) {
			return;
		}
		pollTimer = setTimeout( checkCompletion, interval );
	}

	// ── Event triggers ────────────────────────────────────────────────────────

	function isCompletionMessage(data) {
		return data && data.courserelay_completed;
	}

	// Embedded and popup players: the runtime posts to this window. Accept it
	// only from this site's own origins, and verify with the server anyway.
	window.addEventListener(
		'message',
		function (e) {
			if (e.origin !== window.location.origin && e.origin !== cfg.launch_origin) {
				return;
			}
			if (isCompletionMessage( e.data )) {
				checkCompletion();
			}
		}
	);

	// New-tab player: same-origin tabs can talk over a BroadcastChannel.
	if (typeof BroadcastChannel !== 'undefined') {
		try {
			var channel = new BroadcastChannel( 'courserelay' );
			channel.onmessage = function (e) {
				if (isCompletionMessage( e.data )) {
					checkCompletion();
				}
			};
		} catch (err) {}
	}

	// Popup player closed: re-check straight away.
	window.addEventListener( 'courserelay:closed', checkCompletion );

	// Pause the poll in hidden tabs; check once when the learner comes back.
	document.addEventListener(
		'visibilitychange',
		function () {
			if (document.hidden) {
				clearTimeout( pollTimer );
			} else if (Date.now() - lastCheck >= MIN_VISIBILITY_GAP) {
				checkCompletion();
			} else {
				schedulePoll();
			}
		}
	);

	// ── Start ─────────────────────────────────────────────────────────────────

	if (cfg.is_completed) {
		onScormCompleted();
	} else {
		schedulePoll();
	}

	function onScormCompleted() {
		if (done) {
			return;
		}
		done = true;
		clearTimeout( pollTimer );

		if (type === cfg.types.redirect) {
			// Auto-redirect to next step
			if (cfg.next_url) {
				window.location.href = cfg.next_url;
			}
			return;
		}

		if (type === cfg.types.hide || type === cfg.types.hidden) {
			// Show the Mark Complete button
			$( '#sfwd-mark-complete, .sfwd-mark-complete, .learndash_mark_complete_button' ).show();
			return;
		}

		if (type === cfg.types.disable) {
			// Enable the disabled button
			$( '#learndash_mark_complete_button, .learndash_mark_complete_button' )
				.prop( 'disabled', false )
				.removeClass( 'courserelay-btn-disabled' )
				.css( { 'opacity': '1', 'cursor': 'pointer', 'pointer-events': 'auto' } );
			return;
		}
	}

}(jQuery));
