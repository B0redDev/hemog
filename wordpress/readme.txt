=== hemog – Social Cards ===
Contributors: b0reddev
Tags: open graph, og image, social media, featured image, seo
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.8.2
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Pages without a social image get one: a wall of your latest photos, with your logo and the page's title.

== Description ==

When someone shares your home page, a category or a post without a photo, the link usually shows no image at all. hemog gives those pages a card filled with your latest featured images.

* **Nothing to do by hand.** Cards are drawn in the background while someone is in the admin, a few seconds after publishing.
* **No external service, no account.** Your own browser draws them, so it works on every host, and nothing leaves your site.
* **Fits in with your SEO plugin.** Images chosen in Yoast SEO, Rank Math, All in One SEO, SEOPress, The SEO Framework or Slim SEO always win. hemog only fills the gaps.
* **Your look.** It uses your Site Logo, and the colors you choose in Settings → hemog, or a design of your own.

Cards are ordinary JPEG files in `wp-content/uploads/hemog`.

= Source code =

The drawing engine, `assets/engine/dist/hemog.wasm`, is written in Blood. Its source and the build instructions are at https://github.com/B0redDev/hemog.

== Frequently Asked Questions ==

= Which posts get a card? =

Published posts and pages without a featured image. A post with a featured image uses that, unless you turn on "Draw a card for posts with a featured image too" in Settings → hemog: then its image goes on the card, with the title. An image you chose for a post in your SEO plugin wins either way. The home page, archives and search results share one card, with the site's name and the latest titles.

= Can I make my own design? =

Yes. Design it by clicking on the card with `npx hemog preview card.html`, on any computer with Node, and import its files in Settings → hemog. Or write a template there, in HTML and CSS. "Start from an example" gives you one to change, and the card on that page is redrawn as you type. Templates understand a small set of elements and properties, listed at https://github.com/B0redDev/hemog#templates. Besides the title, your latest photos and your logo, they can show `{{site}}` and, on a post's card, `{{author}}`, `{{date}}`, `{{category}}` and `{{excerpt}}`. Empty the field to go back to the wall.

= I have hundreds of old posts. =

They are drawn from the latest, 20 at a time, while an administrator or an editor has an admin page open. To have them all at once, press "Draw all now" in Settings → hemog and keep that page open. Until a post has its card, it shows the one of the site.

= My titles are in Japanese, Chinese or another script. =

The font of the plugin has Latin and Cyrillic letters. Import a design with a font that has yours: .ttf, .woff and .woff2 all work, also with every weight in one file. Settings → hemog says when a title has letters that the font lacks. Right-to-left scripts aren't supported yet.

= The page has no image yet. =

Open the admin with an administrator or editor account and wait a few seconds. If you use a page cache, empty it once after installing the plugin.

== Changelog ==

= 0.8.2 =
* Fixed: an SVG logo with another `<svg>` inside, or with some gradients, could come out wrong. Cards already drawn stay as they are.

= 0.8.1 =
* The same plugin as 0.8.0. In the editor that `npx hemog preview` opens, sliders follow the mouse again.

= 0.8.0 =
* New option: draw a card for posts with a featured image too, with that image on it. An image chosen for a post in your SEO plugin still wins.
* "Draw all now" in Settings → hemog draws every waiting card without a pause, and says how many are left.
* A design can bring a .woff or .woff2 font, also with every weight in one file, up to 16 MB.
* Settings → hemog says when a title has letters that the font lacks.
* Cards are drawn also on sites where another plugin removes the heartbeat.
* Designs can have borders, shadows, patterns, rotation and perspective, words in another color, and photos cropped where you say. Letters keep the distances their font wants.
* Fixed: long titles in Chinese, Japanese, Korean and Thai went on one small line in designs with `--min-font-size`.

= 0.7.0 =
* In an imported design, a title with `--min-font-size` finds its own size: it fits its column, and shrinks before a long word is broken.

= 0.6.0 =
* A post shows the site's card until its own is drawn, so a page shared right away has an image.
* Authors draw the cards of their own posts. Before, those waited for an editor or an administrator.
* Import a design made with `npx hemog preview card.html`, with its colors and font. There is a text color too.
* Files keep their names when a card changes, so pages in a cache never point to a missing image. Every card is drawn again once.
* A card drawn while a photo was missing is drawn again later.
* The photos come from every public post type, not only from posts.

= 0.5.1 =
* Nothing new in the plugin: this version is about the template editor on npm.

= 0.5.0 =
* Templates can print photos in dots, in the color you choose, with `--dither: 4px`. The five starting templates do.

= 0.4.1 =
* The plugin is now called hemog – Social Cards.

= 0.4.0 =
* Your own design: a template in HTML and CSS in Settings → hemog, with a live preview.

= 0.3.0 =
* First version.
