---
title: "How to spot a moving object in infrared photos"
topic: tutorials
date: 2026-11-05
description: "Nearby stars, asteroids and cold brown dwarfs drift between visits. Learn the viewing modes that make them stand out."
thumb: /static/blog/diff.svg
cover: /static/blog/barnards-star.jpg
cover_alt: "Barnard’s Star: a bright star in the middle of a dense infrared star field."
cover_caption: "Barnard’s Star in SPHEREx detector D6 (4.4–5 µm), 12′ field, Aug 2025 · Data: NASA/JPL-Caltech, SPHEREx"
try: "/?q=17h57m47.1s+%2B4d46m03s&det=6&fov=12&mode=blink&stretch=faint#explore"
try_text: "Open Barnard’s Star and watch it jump between two visits a year apart."
---

Stars and galaxies hold still. The things that move are the ones with a story to tell: a neighbouring star, a passing asteroid, a cold object that barely shines in visible light. Here is how to find them.

## What counts as a mover

Nearby stars drift across the sky a little every year. Barnard’s Star moves faster than any other known star, about ten arcseconds a year, which covers the width of the Moon in under two centuries. Asteroids move much faster. Brown dwarfs, cold objects somewhere between a planet and a star, glow mostly in infrared, so an infrared survey is a natural place to look for them.

## Four ways to see motion

The [sky explorer](/#explore) offers four views. Frames plays single photos like a film. Stacks adds the photos from one visit together for a cleaner picture. Blink flips between two visits so a mover seems to hop. Diff subtracts one visit from the other: white means something appeared, black means it vanished, and grey means nothing changed.

<figure>
<img src="/static/blog/diff.svg" alt="Two visits and their difference: black where the dot was, white where it is now." width="320" height="130">
<figcaption>Diff view: the dot is black where it used to be and white where it is now.</figcaption>
</figure>

## Check whether it is known

Click any dot to ask the star catalogs about it. Known objects match an entry in catalogs such as Gaia or WISE. Unknown ones have no match, which makes them candidates worth a closer look, although real discoveries always need confirmation.

<figure>
<img src="/static/blog/known-unknown.svg" alt="A bar split into known and unknown objects." width="300" height="70">
<figcaption>Known objects match a catalog entry. Unknown ones do not.</figcaption>
</figure>

For a summary of everything that moved in your patch, open [sky analytics](/#analytics). It ranks moving candidates by speed and signal strength and draws each one’s brightness over time.

*Blink Comparator shows real SPHEREx data. Some tools mentioned here, such as catalog checks and lists of moving objects, are still coming soon.*
