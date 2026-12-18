# CourseRelay - SCORM Support for LearnDash LMS

**Upload SCORM packages. Embed in LearnDash lessons. Track completion. No LRS. No subscription.**

CourseRelay is a free WordPress plugin that gives LearnDash a complete SCORM player, without any external LRS service or paid add-ons. LearnDash is required for learner access and completion tracking.

[![WordPress.org](https://img.shields.io/wordpress/plugin/v/courserelay?label=WordPress.org)](https://wordpress.org/plugins/courserelay/)
[![Tested up to](https://img.shields.io/wordpress/plugin/tested/courserelay)](https://wordpress.org/plugins/courserelay/)
[![License](https://img.shields.io/badge/license-GPL--2.0%2B-blue)](LICENSE)

---

## The Problem We Solved

Every WordPress LMS plugin treats SCORM as an afterthought. The usual way to get SCORM into LearnDash is GrassBlade xAPI Companion ($129/yr) **plus** GrassBlade Cloud LRS ($300+/yr), just to upload a Storyline course and mark a lesson complete. That's $400+/year for something that should be built in.

CourseRelay removes the LRS requirement entirely. Your SCORM data stays in your WordPress database. Completion happens automatically. Your learners never know the difference.

---

## Features

- ✅ Upload SCORM 1.2 and SCORM 2004 packages (.zip)
- ✅ Auto-detects version, launch file, and mastery score from `imsmanifest.xml`
- ✅ Gutenberg block: embed content in any LearnDash lesson or topic
- ✅ Four display modes: embedded, popup (modal), full screen in a new tab, or full screen in the same tab
- ✅ Automatic lesson mark-complete when SCORM reports completion
- ✅ Mastery score / passing percentage support
- ✅ Session resume (`suspend_data` and `lesson_location` preserved), saved on close down to the exact second for video packages
- ✅ Works with Articulate Storyline, Rise, Adobe Captivate, iSpring, Lectora, and more
- ✅ Completion reports in WordPress admin
- ✅ Per-package and per-block display settings (width, height, completion type)
- ✅ Learner data reset tool, no database access needed
- ✅ Light on shared hosting: commits are batched and never overlap, and completion is pushed to the lesson page instead of polled
- ✅ Compatible with LiteSpeed, WP Rocket, W3 Total Cache and WP Super Cache (auto-purges on completion)
- ✅ Debug logging mode
- ✅ GPL-2.0+ licensed

---

## Requirements

- WordPress 5.8+
- LearnDash LMS 3.0+
- PHP 7.4+ with ZipArchive extension
- No GrassBlade. No LRS. No external services.

---

## Installation

### From WordPress.org (recommended)

1. Go to **WordPress Admin → Plugins → Add New**
2. Search for **CourseRelay**
3. Click **Install Now**, then **Activate**

Or download it from [wordpress.org/plugins/courserelay](https://wordpress.org/plugins/courserelay/). Installing from WordPress.org gives you automatic update notifications.

### From GitHub (manual)

1. Download the latest release zip from the [Releases page](https://github.com/justaddwater-in/courserelay/releases)
2. Go to **WordPress Admin → Plugins → Add New → Upload Plugin**
3. Upload the zip and click **Install Now**
4. Click **Activate Plugin**

### Requirements Check

After activation, make sure:
- LearnDash LMS is active
- PHP `ZipArchive` extension is enabled (it is on most hosts)

---

## How to Use with LearnDash

### Step 1: Upload a SCORM Package

Go to **CourseRelay → Add New** in your WordPress admin.

![Upload Screen](https://github.com/user-attachments/assets/8d65333f-d0ba-4911-9362-14a297b950c7)

- **SCORM Package**: upload your `.zip` file (exported from Storyline, Rise, Captivate etc.)
- **Title**: auto-detected from the manifest, or enter your own
- **Passing Percentage**: score required to pass (overrides the manifest value)
- **Completion Type**: choose how the LearnDash Mark Complete button behaves:
  - **Hide Button (show on completion)**: the button is hidden until the SCORM content is complete
  - **Show Button on Completion**: the button appears once the content is complete
  - **Enable Button on Completion**: the button is visible but disabled until the content is complete
  - **Auto-redirect on Completion**: the learner moves to the next step automatically
- **Width / Height**: iframe dimensions (e.g. `100%` / `600px`)

Click **Upload & Process**. CourseRelay extracts the zip, parses the manifest, and stores the content.

---

### Step 2: Embed in a LearnDash Lesson

![Upload Screen](https://github.com/user-attachments/assets/e521ff3b-2785-4a4d-bfb5-fbc0d756683f)

1. Open a LearnDash lesson or topic in the **Gutenberg editor**
2. Click **+** to add a block → search for **SCORM Content**
3. Select your uploaded package from the dropdown
4. Choose a **Display Mode**: Same Page (Embedded), Popup (Modal Window), Full Screen Player (New Tab) or Full Screen Player (Same Tab)
5. Optionally override width, height, and completion tracking per-block
6. **Publish** the lesson

More screenshots are on the [WordPress.org plugin page](https://wordpress.org/plugins/courserelay/#screenshots).

---

### Step 3: Test as a Learner

1. Log in as a test student enrolled in the course
2. Navigate to the lesson; the SCORM content loads in the display mode you chose
3. Complete the content
4. The lesson is automatically marked complete in LearnDash
5. Course progress updates immediately

---

## Completion Flow

```
Learner completes SCORM content
        ↓
SCORM runtime sends LMSSetValue(lesson_status, completed)
        ↓
CourseRelay saves the commit (batched, one request at a time)
        ↓
Validates registration ID (security check)
        ↓
Finds correct LearnDash lesson (by enrollment)
        ↓
Calls learndash_process_mark_complete()
        ↓
Purges page cache (LiteSpeed, WP Rocket, W3TC, WP Super Cache)
        ↓
Player notifies the lesson page, which unlocks the step
        ↓
Lesson ✅  Course ✅  Certificate issued
```

---

## Authoring Tool Compatibility

Tested and working with:

| Tool | SCORM 1.2 | SCORM 2004 |
|---|---|---|
| Articulate Storyline 360 | ✅ | ✅ |
| Articulate Rise 360 | ✅ | ✅ |
| Adobe Captivate | ✅ | ✅ |
| iSpring Suite | ✅ | ✅ |
| Lectora | ✅ | ✅ |
| dominKnow Claro | ✅ | ✅ |

> If your authoring tool isn't listed, it will very likely work. SCORM 1.2 and 2004 are standardised specifications.

---

## Global Settings

Go to **CourseRelay → Settings**:

- **Default Width / Height**: applied to all packages unless overridden per-package
- **Default Completion Type**: applied to all packages unless overridden
- **Debug Mode**: writes detailed logs to `wp-content/courserelay-debug.log`

---

## Resetting Learner Progress (for Testing)

Go to **CourseRelay → Settings → Reset Learner Data**.

Enter the User ID, Content ID, Lesson/Post ID, and Course ID (all shown in the Completion Reports and the debug log). Click **Reset Learner Progress** to wipe the completion record and SCORM runtime data so the learner starts fresh.

No database access required.

---

## Limitations

We believe in being honest about what this plugin does and doesn't do.

**What CourseRelay does not include:**

| Feature | Status | Notes |
|---|---|---|
| xAPI (Tin Can) content | ❌ | xAPI requires an LRS to receive statements. SCORM only. |
| cmi5 content | ❌ | Same: requires an LRS. |
| SCORM reporting / analytics | ⚠️ Basic | Completion + score only. No interaction-level reporting. |
| Multi-SCO packages | ⚠️ Partial | Only the first SCO is launched. Multi-SCO sequences not supported. |
| SCORM sequencing (SCORM 2004) | ❌ | Navigation rules and sequencing are not implemented. |
| Offline / mobile app support | ❌ | Browser-based only. |
| Built-in video/H5P player | ❌ | SCORM packages only. |

**If you need xAPI, cmi5, or full SCORM reporting**, you need an LRS-based solution. GrassBlade and Tin Canny both do this well.

---

## Security

CourseRelay was built with security as a priority:

- **Zip Slip protection**: every zip entry path is validated before extraction
- **Executable files rejected on upload**: packages are refused if any part of a file name is a PHP extension (for example `file.php.jpg`), so protection does not depend on the web server
- **PHP execution blocked**: `.htaccess` rules for Apache 2.2 and 2.4 and LiteSpeed add a second layer, and existing installs are updated automatically
- **Registration ID validation**: each commit is validated against the user's stored registration UUID using `hash_equals()` (timing-safe)
- **Content ownership check**: users can only write SCORM data to content they have access to
- **Input sanitization**: all user input is validated, sanitized, and escaped
- **Completion type whitelist**: only known completion types are accepted

---

## Frequently Asked Questions

**Do I still need GrassBlade xAPI Companion?**
No. CourseRelay handles SCORM upload, serving, runtime, and completion entirely on its own.

**Which LearnDash versions are supported?**
LearnDash 3.0 and above. Tested on LearnDash 4.10.

**Will this work with LifterLMS / LearnPress / TutorLMS?**
Not yet. LearnDash is the only LMS adapter currently included. Support for other LMS plugins is in development. [Contact us](https://justaddwater.in/contact) if you need this urgently.

**Can I use the same SCORM package in more than one lesson?**
If learners should complete it separately in each lesson, upload the package again for each one. Lessons that share one upload share the learner's progress and completion.

**My SCORM content doesn't complete. What do I check?**
1. Enable debug mode in **CourseRelay → Settings**
2. Complete the lesson as a test user
3. Check `wp-content/courserelay-debug.log`
4. Use the Reset Learner Data tool to clear progress between tests

**The course page or the next lesson still shows the old status after completion.**
CourseRelay purges LiteSpeed, WP Rocket, W3 Total Cache and WP Super Cache automatically, including LiteSpeed's private (logged-in) cache and every step in the course. If you use Cloudflare proxy caching, add a page rule to bypass cache for logged-in users.

---

## For Developers

**Fallback poll interval.** The lesson page learns about completion from the SCORM player directly. A slow fallback check runs every 15 seconds. Tune it with a filter (seconds; minimum 5, `0` turns it off):

```php
add_filter( 'courserelay_poll_interval', function ( $seconds, $post_id ) {
    return 30;
}, 10, 2 );
```

---

## Support

**For bugs and feature requests**, please [open an issue](https://github.com/justaddwater-in/courserelay/issues) on GitHub, or use the [WordPress.org support forum](https://wordpress.org/support/plugin/courserelay/).

**Need SCORM support for a different WordPress LMS?**
We're actively developing adapters for LifterLMS, LearnPress, TutorLMS, MasterStudy, and Sensei. If you're struggling with SCORM integration in any WordPress LMS and need it working sooner, reach out:

📧 **[contact@justaddwater.in](mailto:contact@justaddwater.in)**
🌐 **[justaddwater.in](https://justaddwater.in)**

We offer:
- Custom LMS adapter development
- SCORM migration from other platforms
- LearnDash consultation and custom development
- Hosted eLearning setup and support

---

## Contributing

Pull requests are welcome. For major changes, please open an issue first to discuss what you'd like to change.

```bash
# Clone the repo
git clone https://github.com/justaddwater-in/courserelay.git

# Install into your local WordPress
cp -r courserelay /path/to/wordpress/wp-content/plugins/
```

---

## Changelog

### 1.1.2
- Fixed: lesson pages no longer send a completion check every 3 seconds, which could exhaust shared-hosting resources ([#3](https://github.com/justaddwater-in/courserelay/issues/3)). The player now notifies the lesson page directly; the fallback check runs every 15 seconds, never overlaps, and pauses in hidden tabs.
- Fixed: packages that commit many times a second no longer flood the server. Commits are batched to at most one every 2 seconds, never overlap, skip unchanged data, and reach the server in order.
- Fixed: the exact final position is saved when the learner closes the popup, closes the tab or leaves the page, and keeps saving after completion.
- Fixed: SCORM 1.2 packages that report `cmi.score.scaled` as a percentage no longer store a score of 10000; existing bad scores are corrected.
- Fixed: LiteSpeed private (logged-in) cache is now purged on completion, along with every step in the course.
- Fixed: block scripts and styles are versioned with the plugin, so updates are not hidden by caches.
- Security: stricter upload checks (double extensions such as `file.php.jpg`, trailing dots, `.pht`, `.phps`, `.shtml`) and rewritten `.htaccess` rules for Apache 2.2/2.4, applied to existing installs automatically.
- New: `courserelay_poll_interval` filter.

### 1.1.1
- Fixed saved progress details and the Resume button in Popup Modal mode.
- Restored Popup Modal in the block display-mode selector and improved SCORM persistence.

### 1.1.0
- New: Display Mode option (embedded, popup, full screen in a new tab or the same tab).
- New: closing the popup saves progress and re-checks completion straight away.
- New: support for SCORM 1.2 packages that call the SCORM 2004 API.
- New: CourseRelay admin menu icon.
- Fixed: completion polling for a lesson with a single SCORM package.
- Fixed: replacing the package in a lesson no longer leaves the old package blocking completion.

### 1.0.0
- Initial release
- SCORM 1.2 and 2004 support
- LearnDash lesson/topic/course mark-complete
- Gutenberg block
- Completion reports
- Security hardening (zip slip, registration validation, PHP execution block)
- Cache purge support (LiteSpeed, WP Rocket, W3TC, WP Super Cache)

---

## License

GPL-2.0+, same as WordPress. See [LICENSE](LICENSE) for details.

---

*Built by [Justaddwater](https://justaddwater.in), an enterprise eLearning development company.*