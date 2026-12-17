# Blink Comparator: a data platform and sky viewer for NASA SPHEREx

Blink Comparator turns NASA's public SPHEREx all-sky survey into data you can query: about **135 TB of raw FITS
files** on S3 become a **Postgres index of ~1.9 million frames** that is updated every week. On top of it runs a
web viewer that reads only the bytes it needs. Enter a name or sky coordinates and you get every frame that covers
that place, ordered by date and infrared band. From there you can stack them per visit, blink two epochs, subtract
them, or measure a 0.75–5 µm spectrum from all six detectors.

**Live:** <https://blink-comparator.de>

![Barnard's Star blinked between Aug 2025 and Aug 2026 in SPHEREx D6](assets/targets/barnard/blink.gif)
![Difference of the two epochs: white = appeared, black = vanished](assets/targets/barnard/diff.png)

## Highlights

| | |
|---|---|
| **Scale** | ~1.9 M frames indexed (SPHEREx releases qr2 + qr3, 6 detectors), ~71 MB per file, ≈ 135 TB in the source bucket |
| **Incremental ingestion** | S3 listing → ETag diff → header-only reads → batched upserts → soft-delete sweep, with every run recorded in `ingest_runs` |
| **Throughput** | a full production run checks 1 902 032 files in **31 min** (1 845 s), with 0 errors; new files are read at ~280 headers/s on 128 threads |
| **I/O efficiency** | the indexer reads 30 KB of each 71 MB file; a cutout on the site costs **0.4–0.6 MB instead of 71 MB** (over 100× less) through HTTP byte ranges |
| **Latency** | a cold field scan takes 3.7–4 s and a cold stack 1.1–2.7 s; repeated requests take 1–3 ms from in-process caches |
| **Orchestration** | weekly systemd timer, Postgres advisory lock against overlapping runs, Docker Compose, CI/CD with GitHub Actions |
| **Data quality** | read a compressed FLAGS layer that the usual readers skipped, and validated results against Gaia DR3 to within 0.1″ |

## Data pipeline

```mermaid
flowchart LR
    S3[("s3://nasa-irsa-spherex<br/>SPHEREx L2 FITS<br/>≈135 TB")]
    IDX["Indexer<br/>src/utils/index<br/>list · diff · headers"]
    PG[("Postgres 16<br/>spherex_frames<br/>~1.9M rows")]
    API["FastAPI<br/>src/web/app.py"]
    PROC["image processing<br/>grid · background · stack · diff"]
    PHOT["photometry / spectrum<br/>apertures · FLAGS · features"]
    CAT["catalogs<br/>SIMBAD · Gaia DR3"]
    UI["Browser UI<br/>vanilla JS modules"]
    TIMER["systemd timer<br/>weekly"]
    TIMER --> IDX
    S3 -- "LIST + 30 KB header ranges" --> IDX --> PG
    UI -- "/api/frames, /api/windows" --> API
    API -- "cone search" --> PG
    API -- "row byte ranges" --> S3
    API --> PROC
    API --> PHOT
    API --> CAT
    API -- "PNG, JSON" --> UI
```

### 1. Ingestion: the frame index (`src/utils/index`)

The source is the public, anonymous AWS bucket `s3://nasa-irsa-spherex`, which holds SPHEREx Level-2 calibrated
images (`PRIMARY, IMAGE, FLAGS, VARIANCE, ZODI, PSF, WCS-WAVE`). Searching it directly would mean opening
millions of 71 MB files, so the indexer turns it into one Postgres row per frame: path, ETag, release, week,
detector, observation time and sky position.

- **Incremental by ETag.** Each listing page is matched against the table in a single `UPDATE … FROM unnest(…)`
  (`mark_seen`). Only new or changed files are passed on to the header readers.
- **Header-only reads.** A thread pool (128 workers, 400 requests in flight) fetches the first 30 536 bytes of each
  new file and parses the FITS header. A header that disagrees with its S3 path is rejected.
- **Batched upserts.** Rows are written in batches of 1 000 with `INSERT … SELECT FROM unnest(…) ON CONFLICT`.
  `RETURNING (xmax = 0)` tells inserted rows from updated ones without an extra query.
- **Soft deletes.** After a full run, files that were not seen are marked `deprecated` instead of being deleted.
  A partial run (`--last-weeks`) never sweeps, so it cannot hide data outside its own scope.
- **Run bookkeeping.** `ingest_runs` stores the scope, status, timings and the counts `listed / new / changed /
  deprecated / errors` of every run. One bad file is counted and retried on the next run, and the run itself
  carries on.
- **Concurrency safety.** Two overlapping runs could mark files that are still present as deprecated. Every run
  therefore takes `pg_try_advisory_lock` first. Postgres releases the lock when the connection closes, so a
  killed run never leaves a stale lock.
- **Scheduling.** `deploy/systemd/spherex-index.{service,timer}` runs the indexer inside the app container every
  Sunday night, with a random delay and `Persistent=true`, so a missed run catches up at boot.
- **Storage.** `fillfactor = 90` leaves room for HOT updates, because `last_seen_run` changes on every run and is
  not indexed. A partial index `(detector, dec_center) WHERE status = 'present'` serves the cone search.

**Production run (Dec 2026):** `listed = 1 902 032, new = 294 559, changed = 0, deprecated = 0, errors = 0` in
1 845 s. The previous index of 1 607 473 frames plus 294 559 new files adds up exactly to the listing, so no file
had been renamed or removed upstream.

### 2. Serving: reading only what is needed (`src/web`)

- **Two-stage spatial query.** A coarse cone search by frame centre in Postgres (radius 2.5°, because a frame is
  3.5° across), then an exact WCS check on a 120 KB header read. Frames that do not actually contain the target
  are dropped without downloading any pixels.
- **Byte-range reads.** Only the needed rows of IMAGE (plus VARIANCE, FLAGS or ZODI when a mode needs them) and
  a 32 KB suffix range for the wavelength table are read. A typical cutout costs 0.4–0.6 MB instead of 71 MB.
- **Caching.** Process-level LRU caches for headers (2 048 files), pixel blocks (1 024 per layer), wavelength
  tables, stacks and rendered PNGs. Catalog answers are cached in memory and on disk. The six showcase targets are
  warmed up in the background at start-up.
- **Fair sampling.** At most 200 frames per request, spread evenly over observation epochs, so that fields near
  the ecliptic pole (821 candidates for R Dra in D6) do not lose their later epochs.
- **Processing.** Cutouts are resampled to a common north-up grid (1 px = 6.15″), the background is removed,
  frames are stacked per visit with 1/VARIANCE weights and outlier rejection, and epoch differences are divided by
  their noise, so grey means "no change".
- **Resilient external sources.** SIMBAD and Gaia DR3 are queried once per field. When the Gaia archive returns
  503 or 429, the app switches to asynchronous TAP jobs, keeps a "busy" back-off and falls back to SIMBAD. Positions
  are propagated by proper motion to the date of each frame.

### 3. Data quality and validation

- **Wrong wavelengths in a standard library.** `astropy` applies the image's SIP distortion to the SPHEREx
  spectral lookup table, which shifts wavelengths by up to 0.014 µm. A raw bilinear lookup replaces it and agrees
  with the undistorted solution to 1e-15. Checked on Orion (D4): 3.616 → 3.713 → 3.812 µm over 5 minutes, each
  within 0.005 µm of the expected value.
- **Compressed quality flags.** Frames of processing version `l2b-v27` (from 20 Jul 2026) store FLAGS
  RICE-compressed, and these were not being read at first. Bad-pixel masks now work for both formats.
- **Off-centre reference pixels.** Real frames have their WCS reference pixel up to 230 px from the centre, and a
  too-strict parser check rejected valid frames. The limit was set from the data and covered by tests.
- **Publication lag.** New frames reach the bucket a median of 6 days after observation; the 5th percentile is
  1 day and the 95th is 108 days. This is why the index is refreshed regularly rather than built once.
- **Validation against an independent catalogue.** The proper motion of Barnard's Star measured from the data is
  **+10.26″** in a year, against **+10.27″** predicted by Gaia DR3. Field stars are stable between epochs to
  ≤ 0.1″ (median). The systematic floor of stack astrometry is 0.5–1″ (0.1–0.15 px) and is documented, not hidden.

## Results on known objects

Full table: [assets/targets/SUMMARY.md](assets/targets/SUMMARY.md). Each target has its own folder with screenshots,
a blink GIF and a README with reproducible URLs and numbers.

| Target | Looked for | Visible? | Key number |
|---|---|---|---|
| [Barnard's Star](assets/targets/barnard/) | proper motion | **Yes** | 10.3″ (1.67 px) in 0.99 yr in D6; Gaia DR3 predicts 10.29″ |
| [Epsilon Indi B](assets/targets/epsindi/) | proper motion | **Yes** (≈ 1 px) | 6.4″ in 1.41 yr; agrees with Gaia within 2.5σ |
| [WISE 0855−0714](assets/targets/wise0855/) | proper motion | **No** (detected only at the limit) | S/N ≈ 5 per epoch; expected shift 0.6 px; motion not constrained |
| [RW Aurigae](assets/targets/rwaur/) | brightness change | **Yes** | D5–D6 ×0.54 (−46%) in a year, D1–D2 brighter; controls 5% |
| [R Draconis](assets/targets/rdra/) | brightness change | **Partly** | Fading is visible; −44% from the PSF wings (core saturated in all detectors) |
| [Orion Nebula](assets/targets/orion/) | spectral features | **Yes** | Paα 24σ, PAH 3.3 µm 29σ |

## Features of the viewer

- **Search.** By name, with autocomplete and fuzzy trigram matching, or by any coordinate format. Fast movers such
  as Barnard's Star are stored at their 2025–2026 positions, not at J2000 (which is 4.5′ off).
- **Four view modes.**
  - **Frames:** every photo in time order, as recorded or with the background removed.
  - **Stacks:** one deep image per visit (minmax / sigma-clip / mean, 1/VARIANCE weights).
  - **Blink:** two epochs with identical contrast.
  - **Diff:** an epoch difference normalised by the noise.
- **Detectors and bands.** Six detectors (D1–D6, 0.75–5.0 µm), 17 bands per detector with a histogram picker,
  background from the frame median or NASA's zodiacal-light model, Faint / Normal / Bright contrast, optional
  bad-pixel masks.
- **Timeline.** Every photo at its real date, grouped into visits, with zoom down to minutes, scrubbing and
  playback.
- **Spectrum tool.** Click a source or drag a circle to get a spectrum from all six detectors over one visit.
  Aperture photometry runs on raw pixels with FLAGS masks, an empirical aperture correction and errors from
  VARIANCE plus 3% systematics. Emission and absorption features (Paα, PAH, ices) are found with a significance
  test and checked against other visits. "Compare with" gives a one-line summary ("46% fainter (D5–D6)") and
  follows a fast star along its proper motion. Saturated detectors are flagged and left out.
- **Catalogs and analytics.** Known objects from SIMBAD and Gaia DR3 for the whole field, "Objects near this
  point" in plain language, and an Analytics view with object types, epochs and a sortable table.
- **Shareable state.** The whole view is in the URL:
  `?q=…&det=6&fov=4&mode=diff&ea=0&eb=3&same=1&tool=spectrum#explore`, so every link reproduces exactly what was
  seen.
- **Site.** Home page with an infrared sky sphere, a gallery, a Markdown blog, floating windows, and a phone
  layout. The first interface is still at `/legacy`.

**Main endpoints**

| Endpoint | Purpose |
|---|---|
| `/api/frames`, `/api/windows` | frames and visits for a place |
| `/api/frame.png`, `/api/stack.png`, `/api/diff.png` | rendered images |
| `/api/point`, `/api/spectrum`, `/api/motion` | spectrum tool |
| `/api/catalog` | field objects |
| `/api/random`, `/api/warmup` | random field, cache warm-up |
| `/api/gallery` | gallery rows |

## Tech stack

- **Data:** PostgreSQL 16, psycopg 3, boto3 and HTTP byte ranges against S3, Astropy (FITS, WCS), NumPy.
- **Backend:** Python 3.12, FastAPI, Uvicorn, Jinja2.
- **Frontend:** plain HTML/CSS and ES-module JavaScript, with no build step.
- **Ops:** Docker, Docker Compose, Caddy (automatic HTTPS), systemd timers, GitHub Actions.

## Run locally

Requirements: Python 3.12, Docker (for Postgres), internet access to AWS S3.

```bash
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt          # Linux/macOS: .venv/bin/pip

# Postgres for the frame index (the app's default DSN points here)
docker run -d --name spherex-db -p 5435:5432 \
  -e POSTGRES_USER=spherex -e POSTGRES_PASSWORD=spherex -e POSTGRES_DB=spherex postgres:16

# Build the index from S3 headers (a quick test, then the full sweep)
.venv/Scripts/python -m src.utils.index.pipeline --last-weeks 2
.venv/Scripts/python -m src.utils.index.pipeline --release qr3 qr2 --detectors 1 2 3 4 5 6

# Start the app → http://127.0.0.1:8000/
.venv/Scripts/python -m uvicorn src.web.app:app --reload
```

Environment:

| Variable | Default | Meaning |
|---|---|---|
| `SPHEREX_DSN` | `postgresql://spherex:spherex@localhost:5435/spherex` | Postgres connection string of the frame index |
| `DB_PASSWORD` | – | used by `deploy/docker-compose.yml` for the production database |
| `SITE_URL` | – (the request's own address) | public address for absolute links in page previews (`og:image`); `https://blink-comparator.de` in `deploy/docker-compose.yml` |

No API keys are needed: S3, SIMBAD and the Gaia archive are queried anonymously.

## Deployment

- `Dockerfile` builds the app image (Python 3.12 slim, one Uvicorn worker).
- `deploy/docker-compose.yml` runs three services:
  - `db`: Postgres 16, not exposed outside Docker;
  - `app`: the viewer;
  - `caddy`: a reverse proxy with automatic HTTPS for `blink-comparator.de` (see `deploy/Caddyfile`).
- `deploy/systemd/`: user units that run the indexer weekly in the app container (setup in its `README.md`).
- GitHub Actions:
  - `.github/workflows/ci.yml` runs the tests on every push and pull request;
  - `.github/workflows/deploy.yml` deploys `main` over SSH after a successful CI run (`git pull`,
    `docker compose up -d --build`). Host, user and key are repository secrets.

## Gallery

The home page shows the featured rows of the `gallery` table, which lives in the same database as the frame
index; `/gallery` shows all rows, with a full-screen viewer (`/gallery#photo-<id>` opens one photo). Picture files
go to `src/web/static/gallery/` and are committed, so a deploy ships them. Rows are managed with
`python -m src.utils.gallery` (`list`, `add`, `set`, `remove`, `dump`, `load`; see the script's docstring). Pictures
look as on the site: the grey stack from `/api/stack.png` multiplied by its detector's colour (`DET` in
`src/web/static/app/js/util.js`), and the row's link opens the same detector, so the colour matches after a click:

```bash
# locally
.venv/Scripts/python -m src.utils.gallery add helix-nebula.jpg "Helix Nebula" "/?q=337.4108+-20.8372&det=3&fov=30&mode=stacks&i=0#explore" --date 2025-05-23 --featured
.venv/Scripts/python -m src.utils.gallery dump > deploy/gallery.json   # commit it with the pictures
# on the server: the app container already has SPHEREX_DSN, the database is not exposed outside Docker
cd ~/blink-comparator/deploy && docker compose run --rm -T app python -m src.utils.gallery load - < gallery.json
```

## Blog

Articles are Markdown files in `content/blog/<slug>.md` (the file name is the address: `/blog/<slug>`), with a
YAML header:

```yaml
---
title: "How to spot a moving object in infrared photos"
topic: tutorials            # one of TOPICS in src/web/blog.py (tutorials, dev)
date: 2026-11-05
description: "Lead under the title, also the text of the card on /blog."
thumb: /static/blog/diff.svg                  # optional: picture of the card
cover: /static/blog/barnards-star.jpg         # optional: picture under the lead
cover_alt: "…"
cover_caption: "…"
try: "/?q=17h57m47.1s+%2B4d46m03s&det=6&fov=12&mode=blink#explore"   # optional: "Try it yourself"
try_text: "…"
draft: true                 # optional: not shown
---
```

Pictures go to `src/web/static/blog/`. Reading time is counted from the words; "Next in …" is the next older
post of the same topic. A pushed commit to `main` publishes the article (the deploy rebuilds the image).

## Tests

```bash
.venv/Scripts/python -m pytest tests
```

123 tests cover:
- FITS header parsing, the indexer's run lock, stacking, epoch differences, time windows and visits;
- photometry and spectral features;
- catalog proper-motion propagation, merging and Gaia back-off;
- the motion lookup (Gaia → SIMBAD fallback, cache TTL);
- "objects near a point", name search and preset consistency;
- gallery image paths and links, the gallery and blog pages, article files.

## Limitations

- **Saturation.** Bright stars saturate the core: Barnard's Star in D1–D4, R Draconis in all six detectors. Fluxes
  there are too low, and the Spectrum window flags and skips such detectors.
- **Faint targets.** WISE 0855 reaches only S/N ≈ 5 per epoch in D6. With ~1.4 years of data its motion between
  well-covered epochs is below one pixel, so it is not measurable yet.
- **Pixel size and astrometry.** SPHEREx pixels are 6.15″, so close pairs blend (RW Aur A + B, Eps Indi Ba + Bb).
  Stack astrometry has a systematic floor of ~0.5–1″ (0.1–0.15 px).
- **Aperture photometry only.** There is no PSF fitting yet; blends and crowded fields are measured together.
- **Visual search only on the site.** Automated moving-object detection and shift-and-add along a trial motion
  exist as offline research scripts and are not part of the site.
- **Release `dr1` not indexed yet.** The bucket now also holds the `dr1` release; the index covers `qr2` and `qr3`.
- **Single process.** Caches live in one Uvicorn worker, and identical concurrent requests are not de-duplicated.
- **External services.** The NASA/IPAC IRSA services are not reachable from the production server, so proper
  motions come from the ESA Gaia archive and SIMBAD. During Gaia maintenance only SIMBAD is used.
- **No independent check of fluxes.** The photometry has not yet been compared with the IRSA SPHEREx
  Spectrophotometry Tool.

## Data and credits

- **SPHEREx:** data from NASA/JPL-Caltech/IPAC, distributed through the NASA/IPAC Infrared Science Archive and the
  AWS Open Data registry (`nasa-irsa-spherex`).
- **Gaia:** data from the European Space Agency mission *Gaia* (<https://www.cosmos.esa.int/gaia>), processed by the
  Gaia Data Processing and Analysis Consortium (DPAC).
- **SIMBAD:** the SIMBAD database, operated at CDS, Strasbourg, France.
- **Proper motion of WISE 0855−0714:** Kirkpatrick et al. (2019), via SIMBAD.
- **Sky sphere:** `src/web/static/app/data/sky.json` is reduced from [d3-celestial](https://github.com/ofrohn/d3-celestial)
  (`data/stars.6.json`, `constellations.lines.json`, `constellations.json`), © 2015 Olaf Frohn, BSD-3-Clause (full text:
  `src/web/static/app/data/LICENSE-d3-celestial.txt`); 10 constellations were kept and the coordinates rounded
  (`scripts/build_sky_data.py` rebuilds the file). Stars: *XHIP: An Extended Hipparcos Compilation*, Anderson E.,
  Francis C., 2012, Astronomy Letters 38, 331, [doi:10.1134/S1063773712050015](https://doi.org/10.1134/S1063773712050015),
  via CDS/VizieR (catalogue V/137D, 2013yCat.5137....0A). Constellation lines after the IAU and *Sky & Telescope*
  constellation charts (Roger Sinnott, Rick Fienberg, Alan MacRobert),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as adapted by Olaf Frohn.
- **Software:** Astropy, NumPy, FastAPI, Uvicorn, psycopg, PostgreSQL, Caddy, Docker.

## Use of AI

- Claude Code (Anthropic) was used as a pair programmer: it wrote much of the application code, tests and
  documentation from my specifications, under my review.
- Claude (chat) was used for consultation on astronomy concepts, architecture, deployment and code review.

## Origin

Blink Comparator started as a project for the NASA Space Apps Challenge 2026, challenge **"Planet X and
SPHEREx"**: a tool to search SPHEREx data for new objects near the Solar System and to check known ones, using the
motion of nearby stars and the brightness changes of variable stars. The five challenge targets are the validation
set above. Since the hackathon I have kept developing it as my own project: the weekly ingestion, the run lock,
the new site, the gallery and the blog all came later.

## Acknowledgements

Thanks to **Vira** for the design of the site, and to **Henry** for help with the physics.

## License

Code: MIT © 2026 Nazar Kozak (see [LICENSE](LICENSE)). Third-party data keeps its own licenses; see Data and
credits.

---

Author: **Nazar Kozak**, data engineer. Contact: support@blink-comparator.de.
