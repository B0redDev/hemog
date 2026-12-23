=== hemog ===
Contributors: b0reddev
Tags: open graph, og image, social media, featured image, seo
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.3.0
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Pages without a social image get one: a wall of your latest photos, with your logo and the page's title.

== Description ==

When someone shares your home page, a category or a post without a photo, the link usually shows no image at all. hemog gives those pages a card filled with your latest featured images.

* **Nothing to do by hand.** Cards are drawn in the background while someone is in the admin, a few seconds after publishing.
* **No external service, no account.** Your own browser draws them, so it works on every host, and nothing leaves your site.
* **Fits in with your SEO plugin.** Images chosen in Yoast SEO, Rank Math, All in One SEO, SEOPress, The SEO Framework or Slim SEO always win. hemog only fills the gaps.
* **Your look.** It uses your Site Logo, and the colors you choose in Settings → hemog.

Cards are ordinary JPEG files in `wp-content/uploads/hemog`.

= Source code =

The drawing engine, `assets/engine/dist/hemog.wasm`, is written in Blood. Its source and the build instructions are at https://github.com/B0redDev/hemog.

== Frequently Asked Questions ==

= Which posts get a card? =

Published posts and pages without a featured image. A post with a featured image uses that. The home page, archives and search results share one card, with the site's name and the latest titles.

= I have hundreds of old posts. =

They are drawn from the latest, 20 at a time, while an administrator or an editor has an admin page open.

= The page has no image yet. =

Open the admin with an administrator or editor account and wait a few seconds. If you use a page cache, empty it once after installing the plugin.

== Changelog ==

= 0.3.0 =
* First version.
