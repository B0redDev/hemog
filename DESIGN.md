---
version: alpha
name: hemog
description: A two-ink gig poster, for a tool that prints social cards from photos.
colors:
  primary: "#dc1f3a"
  on-primary: "#ffffff"
  ink: "#0a0a0a"
  paper: "#ece9e4"
  on-ink: "#ffffff"
  muted: "#a3a09a"
  field: "#131211"
  line: "#35322f"
  edge: "#77746e"
  error: "#ff6b7f"
typography:
  poster-lg:
    fontFamily: Anton
    fontSize: 118px
    fontWeight: 400
    lineHeight: 1.04
  poster-md:
    fontFamily: Anton
    fontSize: 80px
    fontWeight: 400
    lineHeight: 1.05
  poster-sm:
    fontFamily: Anton
    fontSize: 22px
    fontWeight: 400
    lineHeight: 1.2
  tag:
    fontFamily: Anton
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.2
  card-body:
    fontFamily: JetBrains Mono
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.2
  body:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  heading:
    fontFamily: JetBrains Mono
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0.06em
rounded:
  none: 0px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  dot: 4px
  card-margin: 56px
motion:
  press:
    duration: 150ms
    timingFunction: cubic-bezier(0.23, 1, 0.32, 1)
components:
  page:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.on-ink}"
    typography: "{typography.body}"
  hint:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.muted}"
    typography: "{typography.body}"
  error-text:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.error}"
    typography: "{typography.body}"
  divider:
    backgroundColor: "{colors.line}"
    height: 1px
  control-border:
    backgroundColor: "{colors.edge}"
    height: 1px
  button:
    backgroundColor: "{colors.field}"
    textColor: "{colors.on-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: 10px
    height: 32px
  button-hover:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  button-main:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: 10px
    height: 32px
  option-chosen:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
  card:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.poster-md}"
    rounded: "{rounded.none}"
    padding: "{spacing.card-margin}"
  card-light:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.poster-md}"
    rounded: "{rounded.none}"
    padding: "{spacing.card-margin}"
  card-tag:
    backgroundColor: "{colors.primary}"
    typography: "{typography.tag}"
    rounded: "{rounded.none}"
    padding: 16px
---

# hemog

## Overview

A gig poster run off in two inks on a tired photocopier, and pasted up in the corridor of a blood bank.

hemog turns a site's photos into the picture people see when they share a link. Its name is short for *hem-OG-lobin*: the red cell that carries things around, with OG, for Open Graph, in the middle. Everything that is ours looks like it came off that photocopier: a page of black, one red, type cut to be read from across the street, and photos broken into dots because dots are all a cheap machine can print.

The people who use it write code or run a blog. They have seen a hundred developer tools with a gradient, a glow and rounded cards. They came to get a job done, so the poster is loud and the tool is quiet: big letters where someone is passing by, small plain ones where someone is working.

The look borrows its red, its ink and its rough lettering from [Blood](https://blood-lang.org), the language the engine is written in. The drop is theirs. Ours is the cell, and the photo it carries.

## Colors

Black, one red, and the paper. A poster in three inks costs more, and says less.

- **Blood ({colors.primary})** is the only color. It marks what is chosen, what to press, and the one thing on a card that isn't the title or the photo. If two things on a screen are red for different reasons, one of them is wrong.
- **Ink ({colors.ink})** is the page. Not pure black: it is toner, not a hole.
- **Paper ({colors.paper})** is what the light parts of a photo are printed in, and the words over them. On a light card it is the ground, and the ink does the printing.
- **White ({colors.on-ink})** is for reading and for nothing else: text in the tool, and text on red.
- **Muted ({colors.muted})** is for what helps but can be skipped.
- **Field, line and edge** are toner at three strengths: the inside of a control, a rule between areas, the border of something that can be pressed.
- **Error ({colors.error})** is a lighter red, because blood on ink is only 4.1:1: enough for large letters, too little for a sentence. Never set small text in blood.

White on blood is 4.9:1 and fine at any size. Ink on blood is 4.1:1, so it is kept for the logo and for tags of 24px and more, in bold.

## Typography

One voice shouts and the other explains.

- **Anton** is the poster: condensed, heavy, set in capitals and tight, as large as the space allows. It has one weight, and it needs no second. A title is never small Anton; if it has to be small, it is not a title.
- **JetBrains Mono** is everything else: labels, code, captions, the line under the title. It is what the people who use this look at all day. Ligatures are off, because a template is code and `--` must look like two characters.

Section headings in the tool are the same size as the text, in spaced capitals with a red rule under them, like a form. Hierarchy comes from the poster and from the rule, not from a scale of sizes.

## Layout

A card is 1200 × 630 pixels with {spacing.card-margin} at the sides. It is mostly seen 300 pixels wide in a chat, so it says one thing: a title of six words or so, one photo or one wall of them, one tag. The words sit at the bottom left, where a poster puts them, and the photo takes what is left.

In the tool, the thing being made is in the middle and is the largest thing there. What it is made of is on the left, what can change about it on the right, its code underneath. On a phone the card stays on top while the rest scrolls below it.

Spacing goes in steps of 4px, which is also the side of a dot, so what is printed and what is laid out share one grid.

## Elevation & Depth

None. A photocopy is flat. There is no blur, no glass, and nothing floats. What is on top covers what is under it, with a hard edge. A dialog has a border and a dark page behind it, and that is as deep as it gets.

The one shadow there is is a second plate that slipped: a solid block of blood behind a print, off by its own thickness and as sharp as the print.

A photo gives way to the page in dots, never through a soft fade.

## Shapes

Square corners, everywhere: buttons, fields, photos, tags, dialogs. The things that are round are round in the world: blood cells, a score in its disc.

The wall is tilted by five degrees and its boxes have slightly rounded corners, because they are prints pinned to a board. A single print can lean too, when it is the subject of the card: the cover in a review, the screen in a showcase. Words never do, but for a score on its print.

The logo's edges are torn a little, as ink spreads in cheap paper. That roughness belongs to the logo and to headlines drawn as pictures. It is never a filter over a screen.

## Dots

This is what makes a picture ours, so it is worth being exact.

Photos are printed with ordered dithering on an 8 × 8 Bayer matrix: square dots on a fixed grid, each one ink or paper, nothing in between. In a template that is one line, on an image, on the wall or on a gradient:

```css
.photo { color: var(--text); --dither: 4px }
```

The `color` is the ink. The engine sees whether it is lighter or darker than the ground and prints the light parts or the dark ones, so a face never comes out as a negative.

- **4px** for a photo, **8px** for a field of dots with nothing in it, **2px** for a face the size of a thumb.
- One ink per photo. Red for one photo beside a title; paper or ink when the photo is the card.
- Words never sit on dots. Whatever is under them is solid, and the dots thin out before they get there.
- The grid is always square to the card, except on the wall, where the dots are part of the prints and tilt with them.
- A photo without a clear subject turns to noise. Choose one with a shape that reads at a glance.

`@js/templates/cover.html`, `@js/templates/article.html`, `@js/templates/wall.html`, `@js/templates/poster.html`, `@js/templates/words.html`, `@js/templates/showcase.html` and `@js/templates/review.html` are the reference for all of this.

## Motion

A poster doesn't move, and neither does the tool while it is being used. A button gives by three hundredths when it is pressed ({motion.press}), its color changes in the same time, and that is all the motion there is. Typing, sliders, undo and everything done from the keyboard answer at once: the new card simply is there. With `prefers-reduced-motion`, the button stays still too.

## Voice & Content Strategy

Plain words, short sentences, no selling. Say what a thing does, then stop: "Nothing to run or pay for."

- Name things as the person sees them: "Shrinks down to", not "Minimum font size"; "Try with…", not "Sample data".
- An error says what is wrong, where, and what to do: "unsupported CSS property: font-sise", "Go to line 9", "Use font-size".
- State limits next to the claim they belong to. A number comes with how it was measured.
- The blood jokes stay in the name, the logo and the pictures. The interface and the documentation keep a straight face.
- Everything public is in English.

## Components

- **Buttons** are rectangles with a border, and turn blood under the pointer. There is one `button-main` on a screen, for the thing people came to do.
- **Choices** between a few options are one bordered row, the chosen one filled with blood. Longer lists are the browser's own select.
- **Sliders** are a rule with a red block on it, for what is judged by eye; what is known in advance is typed.
- **The outline** of a chosen element is 2px of blood, edged in white so that it shows on a red card too, with a square on each side that can be pulled. The one under the pointer has 1px.
- **What moves** stays under the pointer, with no spring and no delay. Nothing else moves. A thin line of blood shows what it lines up with.
- **Code** marks in blood the names that will be replaced, `{{title}}`, since they are what a template is about. The rest stays quiet.
- **Tags** are solid blocks of blood behind one or two words in capitals.
- **Focus** is 2px of white, 2px away. It has to be seen on black and on red.

The tool's own stylesheet is `@js/preview/editor.css`. The social image is `@docs/social.png`, the banner `@wordpress/.wordpress-org/banner-1544x500.png`, the icon `@wordpress/.wordpress-org/icon-256x256.png`.

Two places don't wear this. Inside WordPress, the settings look like WordPress, because that is where people think they are. And a card belongs to the site that shares it: it takes that site's colors, font and logo. What we bring is the press, not the ink.

## Do's and Don'ts

- **Do** start from the photo. If the card works without it, the photo is the wrong one.
- **Do** make the title larger than feels polite.
- **Do** check a card at 300 pixels wide, with a very long title and with no photo, before calling it done.
- **Don't** add a second color to make something stand out. Make it larger, or remove what is beside it.
- **Don't** use a smooth gradient, a glow, a soft shadow or a rounded corner. Any one of them turns the poster back into a website.
- **Don't** dither text, logos or screenshots. Dots are for photos and for empty space.
- **Don't** draw a drop. It is the language's mark, and beside ours it says that we are them.
- **Don't** decorate with cells inside the tool. They live in the header and in pictures of hemog.
