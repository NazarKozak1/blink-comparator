# Talk material: Star Platinum (4–5 min)

Five slides (PNG, 1920×1080) and one GIF. All numbers come from `assets/targets/SUMMARY.md` and `docs/notes.md`. The
pictures are made from real SPHEREx data by `docs/ui/tools/presentation.py`, which uses the same code as the website.

## 01_scale.png — the data

- **On the picture.** One real SPHEREx frame of the Orion Nebula (12′ field) from each of the six detectors, shown
  from the shortest wavelength (blue, D1) to the longest (red, D6). The colours are illustrative: SPHEREx sees only
  infrared.
- **Say.** "SPHEREx photographs the whole sky in infrared, again and again. We indexed 1.6 million of its frames, and
  each one splits the light into 17 colours per detector, so 102 colours in total."
- **Key number.** 1,607,473 frames (24 Apr 2025 – 5 Oct 2026); 6 detectors × 17 bands; 0.75–5 µm.

## 02_barnard_shift.png — the main result

- **On the picture.** Barnard's Star in detector D6 (4.42–5.00 µm), first visit (Aug 2025, 18 frames stacked) and
  last visit (Aug 2026, 17 frames). Both crops have the same contrast and are enlarged without smoothing: every
  square is one SPHEREx pixel (6.15″). The blue ring stays at the August 2025 position on both crops. On the right,
  the orange dot is the new position and the arrow shows the shift.
- **Say.** "This is the fastest-moving star in the sky. In one year it moved about one and a half pixels to the
  north. We measured 10.3 arcseconds, and the Gaia space telescope predicts 10.29."
- **Key number.** 10.3″ (1.67 px) in 0.99 yr; Gaia DR3 predicts 10.29″.
- **Note.** The ring and dot are the light centres of the two stacks. Measured directly this way, the shift is 1.65 px
  (10.16″). The 10.3″ on the slide is the full measurement, made relative to 20 field stars
  (`demo/target_check.py`).
- **Live.** Blink:
  <https://blink-comparator.de/?q=17h57m47.1s+%2B4d46m03s&det=6&fov=4&mode=blink&same=1&ea=0&eb=3#explore>
  · Diff:
  <https://blink-comparator.de/?q=17h57m47.1s+%2B4d46m03s&det=6&fov=4&mode=diff&same=1&ea=0&eb=3#explore>

## 03_orion_spectrum.png — spectrum on one click

- **On the picture.**
  - **Left:** the Orion Nebula in D4 (Sep 2025 stack) with the measured area, a circle of 18.5″ south-east of the
    Trapezium.
  - **Right:** its spectrum from all six detectors over one visit, as flux against wavelength. The background is the
    Sky-model one: NASA's model of the zodiacal light is subtracted.
- **Say.** "Click any spot and the site measures its infrared spectrum from all the photos of that visit. Here it
  finds hydrogen, the Paschen-alpha line, and the glow of carbon-rich dust molecules called PAHs."
- **Key numbers.**
  - Paα at 1.875 µm: ×5.76 of the continuum, 24.2σ, confirmed in a second visit at 26.2σ.
  - PAH at 3.29 µm: ×4.36, 29.3σ.
  - σ is the measurement uncertainty.
- **Note.** The slide script measured the same circle again and got Paα 24.5σ (×5.84) and PAH 29.7σ (×4.38). The
  centre was entered from the rounded coordinates, so the circle is not in exactly the same place. The slide shows
  no σ numbers; if asked, quote the ones above.
- **Live.** <https://blink-comparator.de/?q=83.8221+-5.3911&det=4&fov=6&mode=stacks&same=1&i=0&tool=spectrum#explore>.
  Drag a circle of ~18″ starting at about 36% from the left and 80% from the top of the picture.

## 04_live_site.png — the website

- **On the picture.** The Explore view of the site with Barnard's Star, and a QR code to <https://blink-comparator.de>.
  The QR code was checked by decoding it from the slide image.
- **Say.** "Everything is live and open: scan the code, type any name or coordinates, and every view is a link you
  can share."
- **Key number.** Frame search 3.5–4.5 s; a picture ~0.3 s.

## 05_wise0855_limit.png — the honest limit

- **On the picture.** WISE 0855−0714 in D6, Nov 2025 stack (16 frames), the visit where it reaches S/N ≈ 5
  (signal-to-noise). The ring marks its expected position: a faint smudge, barely above the noise grain.
- **Say.** "WISE 0855 is the coldest known brown dwarf. SPHEREx detects it, but only just. Between its two
  well-covered visits it moves 0.6 of a pixel, which is below what we can measure. A second year of data should be
  enough."
- **Key number.**
  - S/N ≈ 5 per visit.
  - Expected shift 3.7″ = 0.6 px in 0.46 yr (Nov 2025 → Apr 2026).
  - It moves 8.2″/yr (≈ 1.3 px per year), so a ~2 yr baseline gives ~16″ ≈ 2.6 px.
- **Live.** <https://blink-comparator.de/?q=08h55m02.4s+-7d14m32s&det=6&fov=4&mode=stacks&same=1&i=1#explore>
  · Diff: <https://blink-comparator.de/?q=08h55m02.4s+-7d14m32s&det=6&fov=4&mode=diff&same=1&ea=1&eb=3#explore>

## barnard_blink.gif — backup for a live demo

The two Barnard's Star stacks (Aug 2025 / Aug 2026, D6, 4′, same contrast) alternate every 0.8 s. The crosshair stays
fixed and the star jumps north. It is 420×420 px, 21 KB, and the same file as `assets/targets/barnard/blink.gif`.

## Order and timing

| # | File | Time |
|---|---|---|
| 1 | 01_scale.png | ~30 s |
| 2 | 02_barnard_shift.png (+ barnard_blink.gif if there is a moment) | ~1.5 min |
| 3 | 03_orion_spectrum.png | ~1 min |
| 4 | 04_live_site.png | ~30 s |
| 5 | 05_wise0855_limit.png | ~30 s |
