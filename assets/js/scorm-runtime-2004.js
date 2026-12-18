/**
 * CourseRelay — SCORM 2004 Runtime API
 *
 * ARCHITECTURE: Same as scorm-runtime-12.js — runs in the launch page (parent).
 * SCORM 2004 content calls window.parent.API_1484_11.Initialize() etc.
 *
 * GPL-2.0+
 */
(function (w) {
	'use strict';

	if (typeof COURSERELAY === 'undefined') {
		console.error( '[CourseRelay] COURSERELAY config not found on launch page.' );
		return;
	}

	var ajaxUrl     = COURSERELAY.ajax_url;
	var scormVer    = '2004';
	var commitTimer = null;
	var initialized = false;
	var finished    = false;

	function buildPostBody(action) {
		var parts = [];
		parts.push( 'action=' + encodeURIComponent( action ) );
		parts.push( 'params%5Bnonce%5D=' + encodeURIComponent( COURSERELAY.nonce || '' ) );
		parts.push( 'params%5Bpost_id%5D=' + encodeURIComponent( COURSERELAY.post_id || 0 ) );
		parts.push( 'params%5Bscorm_version%5D=' + encodeURIComponent( scormVer ) );
		for (var key in cache) {
			if (Object.prototype.hasOwnProperty.call( cache, key )) {
				parts.push(
					'params%5Bdata%5D%5B' + encodeURIComponent( key ) + '%5D=' +
					encodeURIComponent( cache[key] !== null && cache[key] !== undefined ? cache[key] : '' )
				);
			}
		}
		return parts.join( '&' );
	}

	// ── Completion notice to the lesson page ────────────────────────────────────
	// See scorm-runtime-12.js: the lesson page re-checks with the server before
	// acting, so this notice is only a prompt, never trusted on its own.
	var notified = false;

	function notifyCompleted() {
		if (notified) {
			return;
		}
		notified = true;
		var msg = {
			courserelay_completed: true,
			content_id: COURSERELAY.content_id,
			post_id: COURSERELAY.post_id
		};
		if (w.parent && w.parent !== w && COURSERELAY.parent_origin) {
			try {
				w.parent.postMessage( msg, COURSERELAY.parent_origin );
			} catch (e) {}
		}
		if (typeof BroadcastChannel !== 'undefined') {
			try {
				var channel = new BroadcastChannel( 'courserelay' );
				channel.postMessage( msg );
				channel.close();
			} catch (e) {}
		}
	}

	function handleResponse(xhr) {
		if (xhr.status !== 200 || ! xhr.responseText) {
			return;
		}
		try {
			var res = JSON.parse( xhr.responseText );
			if (res && res.completed) {
				notifyCompleted();
			}
		} catch (e) {}
	}

	// sendBeacon is the only request a browser reliably delivers while a page is
	// closing: Chrome blocks synchronous XHR there, which is what Finish uses.
	function sendBeacon(body) {
		try {
			return !! ( w.navigator && w.navigator.sendBeacon &&
				w.navigator.sendBeacon( ajaxUrl, new Blob( [ body ], { type: 'application/x-www-form-urlencoded; charset=UTF-8' } ) ) );
		} catch (e) {
			return false;
		}
	}

	function sendAjax(action, async) {
		var isAsync = async !== false;
		var body    = buildPostBody( action );
		var xhr     = new XMLHttpRequest();
		xhr.open( 'POST', ajaxUrl, isAsync );
		xhr.setRequestHeader( 'Content-Type', 'application/x-www-form-urlencoded; charset=UTF-8' );
		if (isAsync) {
			xhr.onload = function () {
				handleResponse( xhr );
			};
		}
		try {
			xhr.send( body );
		} catch (e) {
			// Synchronous request refused (page closing): send it as a beacon.
			if ( ! isAsync) {
				sendBeacon( body );
			}
			return xhr;
		}
		if ( ! isAsync) {
			if (xhr.status === 200) {
				handleResponse( xhr );
			} else {
				sendBeacon( body );
			}
		}
		return xhr;
	}

	// ── Commit scheduling ───────────────────────────────────────────────────────
	// Content can call Commit many times a second. Each commit is a full
	// WordPress request, so: send at most one at a time, at most one every
	// MIN_COMMIT_GAP ms, and skip it when the data matches what the server last
	// saved. Finish/Terminate still saves synchronously, and leaving the page
	// sends any unsaved data, so batching never loses progress.
	var MIN_COMMIT_GAP = 2000;
	var MAX_RETRIES    = 3;
	var commitInFlight = false;
	var commitQueued   = false;
	var lastSentAt     = 0;
	var lastSavedBody  = null;
	var failures       = 0;

	function requestCommit(delay) {
		if (finished || commitTimer) {
			return;
		}
		var wait = Math.max( delay || 0, lastSentAt + MIN_COMMIT_GAP - Date.now(), 0 );
		commitTimer = setTimeout( flushCommit, wait );
	}

	function flushCommit() {
		commitTimer = null;
		if (finished) {
			return;
		}
		if (commitInFlight) {
			commitQueued = true;
			return;
		}
		var body = buildPostBody( 'courserelay_commit' );
		if (body === lastSavedBody) {
			return;
		}
		commitInFlight = true;
		lastSentAt     = Date.now();
		var xhr        = new XMLHttpRequest();
		xhr.open( 'POST', ajaxUrl, true );
		xhr.setRequestHeader( 'Content-Type', 'application/x-www-form-urlencoded; charset=UTF-8' );
		xhr.onloadend = function () {
			commitInFlight = false;
			if (xhr.status === 200) {
				lastSavedBody = body;
				failures      = 0;
				handleResponse( xhr );
			} else if (failures < MAX_RETRIES) {
				failures++;
				commitQueued = true;
			}
			if (commitQueued) {
				commitQueued = false;
				requestCommit( 0 );
			}
		};
		try {
			xhr.send( body );
		} catch (e) {
			commitInFlight = false;
		}
	}

	// Leaving the page without Finish/Terminate: send what has not been saved.
	if (w.addEventListener) {
		w.addEventListener(
			'pagehide',
			function () {
				if (finished) {
					return;
				}
				var body = buildPostBody( 'courserelay_commit' );
				if (body !== lastSavedBody) {
					sendBeacon( body );
				}
			}
		);
	}

	function shouldCommit() {
		var checks = COURSERELAY.commit_checks || [
			'cmi.suspend_data', 'cmi.completion_status', 'cmi.location'
		];
		var last   = COURSERELAY._last || {};
		for (var i = 0; i < checks.length; i++) {
			if (cache[checks[i]] !== last[checks[i]]) {
				return true;
			}
		}
		return false;
	}

	function snapshotCache() {
		COURSERELAY._last = {};
		for (var k in cache) {
			if (Object.prototype.hasOwnProperty.call( cache, k )) {
				COURSERELAY._last[k] = cache[k];
			}
		}
	}

	// ── SCORM 2004 API object (API_1484_11) ─────────────────────────────────────
	var API_1484_11 = {

		Initialize: function (param) {
			if (initialized) {
				return 'true';
			}
			initialized = true;
			finished    = false;
			snapshotCache();
			return 'true';
		},

		Terminate: function (param) {
			if (finished) {
				return 'true';
			}
			finished = true;
			if (commitTimer) {
				clearTimeout( commitTimer ); commitTimer = null; }
			sendAjax( 'courserelay_finish', false ); // synchronous
			return 'true';
		},

		GetValue: function (element) {
			var val = cache[element];
			return (val !== null && val !== undefined) ? String( val ) : '';
		},

		SetValue: function (element, value) {
			if (finished) {
				return 'false';
			}
			cache[element] = value;

			// Save promptly the first time the package reports a final status, so
			// the lesson unlocks. Later changes (such as the video position while a
			// learner rewatches) keep saving through the commit scheduler.
			var completionKey  = 'cmi.completion_status';
			var successKey     = 'cmi.success_status';
			var doneCompletion = { 'completed': true };
			var doneSuccess    = { 'passed': true, 'failed': true };
			var isDone         = ( cache[completionKey] && doneCompletion[ cache[completionKey] ] ) ||
						( cache[successKey] && doneSuccess[ cache[successKey] ] );

			if (isDone && ! COURSERELAY._completion_commit_sent) {
				COURSERELAY._completion_commit_sent = true;
				snapshotCache();
				requestCommit( 500 );
				return 'true';
			}

			if (shouldCommit()) {
				snapshotCache();
				requestCommit( 500 );
			}
			return 'true';
		},

		Commit: function (param) {
			requestCommit( 0 );
			return 'true';
		},

		GetLastError:   function () {
			return '0'; },
		GetErrorString: function (c) {
			return ''; },
		GetDiagnostic:  function (c) {
			return ''; }
	};

	w.API_1484_11 = API_1484_11;

	if (w.parent && w.parent !== w) {
		try {
			w.parent.API_1484_11 = API_1484_11; } catch (e) {
			}
	}

}(window));
