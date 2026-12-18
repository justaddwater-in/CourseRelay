/**
 * CourseRelay — SCORM 1.2 Runtime API
 *
 * ARCHITECTURE:
 *   This script runs in the LAUNCH PAGE (the parent window).
 *   The SCORM content iframe calls window.parent.API.LMSxxx().
 *   We set window.API on this page so the iframe can find it.
 *
 * Flow:
 *   1. Launch page loads → this script runs → window.API is set
 *   2. iframe loads SCORM content
 *   3. SCORM content calls: var API = window.parent.API (finds it here)
 *   4. API.LMSSetValue() updates local cache + schedules AJAX commit
 *   5. API.LMSFinish() sends final commit synchronously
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
	var scormVer    = '1.2';
	var commitTimer = null;
	var initialized = false;
	var finished    = false;

	// cache is already declared globally: var cache = COURSERELAY.cache;
	// We reference it directly since it's on the same window.

	// ── AJAX helpers ────────────────────────────────────────────────────────────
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
	// The server says in its commit/finish response whether this package is now
	// complete. When it is, tell the lesson page once so it can unlock the step
	// without polling. The lesson page re-checks with the server before acting,
	// so this notice is only a prompt, never trusted on its own.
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
		// Embedded and popup modes: the lesson page is the parent window.
		if (w.parent && w.parent !== w && COURSERELAY.parent_origin) {
			try {
				w.parent.postMessage( msg, COURSERELAY.parent_origin );
			} catch (e) {}
		}
		// New-tab mode: the lesson page is another tab of the same site.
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
			'cmi.suspend_data', 'cmi.core.lesson_status', 'cmi.core.lesson_location'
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

	// ── SCORM 1.2 API object ────────────────────────────────────────────────────
	var API = {

		LMSInitialize: function (param) {
			if (initialized) {
				return 'true';
			}
			initialized = true;
			finished    = false;
			snapshotCache();
			return 'true';
		},

		LMSFinish: function (param) {
			if (finished) {
				return 'true';
			}
			finished = true;
			if (commitTimer) {
				clearTimeout( commitTimer ); commitTimer = null; }
			// Synchronous so browser doesn't navigate away before it completes
			sendAjax( 'courserelay_finish', false );
			return 'true';
		},

		LMSGetValue: function (element) {
			var val = cache[element];
			return (val !== null && val !== undefined) ? String( val ) : '';
		},

		LMSSetValue: function (element, value) {
			if (finished) {
				return 'false';
			}
			cache[element] = value;

			// Save promptly the first time the package reports a final status, so
			// the lesson unlocks. Later changes (such as the video position while a
			// learner rewatches) keep saving through the commit scheduler, which
			// limits how often requests go out.
			var statusKey    = 'cmi.core.lesson_status';
			var doneStatuses = { 'completed': true, 'passed': true, 'failed': true };
			if ( cache[statusKey] && doneStatuses[ cache[statusKey] ] && ! COURSERELAY._completion_commit_sent ) {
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

		LMSCommit: function (param) {
			requestCommit( 0 );
			return 'true';
		},

		LMSGetLastError:   function () {
			return '0'; },
		LMSGetErrorString: function (errorCode) {
			return ''; },
		LMSGetDiagnostic:  function (errorCode) {
			return ''; }
	};

	// Compatibility bridge for packages declared SCORM 1.2 but coded against the
	// SCORM 2004 API. Keep the canonical storage in SCORM 1.2 CMI keys.
	var bridgeMap = {
		'cmi.completion_status': 'cmi.core.lesson_status',
		'cmi.location': 'cmi.core.lesson_location',
		'cmi.score.raw': 'cmi.core.score.raw',
		'cmi.session_time': 'cmi.core.session_time',
		'cmi.total_time': 'cmi.core.total_time',
		'cmi.mode': 'cmi.core.lesson_mode',
		'cmi.learner_id': 'cmi.core.student_id',
		'cmi.learner_name': 'cmi.core.student_name',
		'cmi.credit': 'cmi.core.credit',
		'cmi.entry': 'cmi.core.entry',
		'cmi.exit': 'cmi.core.exit',
		'cmi.suspend_data': 'cmi.suspend_data',
		'cmi.launch_data': 'cmi.launch_data',
		'cmi.interactions._count': 'cmi.interactions._count'
	};
	// True once the content sets cmi.score.raw itself through the bridge.
	var rawSetByContent = false;
	var API_1484_11 = {
		Initialize: function () { return API.LMSInitialize(''); },
		Terminate: function () { return API.LMSFinish(''); },
		GetValue: function (element) {
			if (element === 'cmi.success_status') {
				var status = API.LMSGetValue('cmi.core.lesson_status');
				return status === 'passed' || status === 'failed' ? status : 'unknown';
			}
			return API.LMSGetValue(bridgeMap[element] || element);
		},
		SetValue: function (element, value) {
			if (element === 'cmi.success_status') {
				return (value === 'passed' || value === 'failed') ? API.LMSSetValue('cmi.core.lesson_status', value) : 'true';
			}
			if (element === 'cmi.score.raw') {
				rawSetByContent = true;
			}
			if (element === 'cmi.score.scaled') {
				// SCORM 2004 defines scaled as -1..1, but some packages send a
				// percentage (e.g. 100). Multiplying that by 100 stored 10000, so
				// values above 1 are taken as a percentage already.
				var scaled = Number( value );
				if (isNaN( scaled ) || scaled < -1 || scaled > 100) {
					return 'true';
				}
				var percent = scaled > 1 ? scaled : scaled * 100;
				cache['cmi.score.scaled'] = String( Math.round( percent ) / 100 );
				// When the content reports its score only as scaled, the raw score
				// follows it. That also replaces a bad raw score saved earlier,
				// which is otherwise reloaded and written back on every launch.
				// A raw score the content sets itself this session is kept.
				if ( ! rawSetByContent) {
					return API.LMSSetValue( 'cmi.core.score.raw', String( Math.round( percent ) ) );
				}
				return 'true';
			}
			return API.LMSSetValue(bridgeMap[element] || element, value);
		},
		Commit: function () { return API.LMSCommit(''); },
		GetLastError: function () { return API.LMSGetLastError(); },
		GetErrorString: function (code) { return API.LMSGetErrorString(code); },
		GetDiagnostic: function (code) { return API.LMSGetDiagnostic(code); }
	};
	w.API_1484_11 = API_1484_11;
	if (w.parent && w.parent !== w) { try { w.parent.API_1484_11 = API_1484_11; } catch (e) {} }

	// Set on THIS window — the iframe will find it via window.parent.API
	w.API = API;

	// Some older content looks for it on window directly (when not in iframe)
	// or traverses up — safe to expose on both.
	if (w.parent && w.parent !== w) {
		try {
			w.parent.API = API; } catch (e) {
			}
	}

}(window));
