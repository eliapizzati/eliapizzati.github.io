# CLAUDE.md — eliapizzati.github.io

Working notes for Claude Code on this repo. Personal academic website for
**Elia Pizzati**, NHFP Einstein Fellow at the Center for Astrophysics | Harvard & Smithsonian
(previously Ph.D. at Leiden Observatory, ENIGMA group). Served via **GitHub Pages** at
`eliapizzati.github.io` — every push to `main` triggers a Jekyll build + deploy.

## Stack & structure (current — Jekyll, shipped 2026-05-31)

- **Jekyll** static site (GitHub Pages builds it server-side; no local build needed to deploy).
- Layout/includes: `_layouts/default.html`, `_includes/nav.html`, `_includes/footer.html`,
  config in `_config.yml`. Each page is a front-matter file (`layout: default`, `active:`,
  optional `mathjax: true`, `hero: large` for home, `heading:` for sub-page header band).
- Pages: `index.html` (hero, intro, highlights, research topics), `about_me.html`, `cv.html` (short: education, appointments, awards), `research.html` (one section per interest), `publications.html`,
  `talks.html` (talks and outreach),
  `baqaro.html` (project page, see its section below). Each page sets `title:` (browser tab,
  `<title>` = "title | Elia Pizzati") and `heading:` (the header band).
- **Publications are data-driven**: edit `_data/publications.yml` (3 lists: `first_author`,
  `second_third`, `contributing`; fields title/year/authors/venue, HTML+LaTeX allowed, plus
  the identifiers `doi` and `arxiv` (always quoted) from which the Journal / arXiv / ADS
  links are built, and optional `code`, `data`, `page`). `summary` is shown under the paper
  on `publications.html`. Don't hand-edit the lists in the pages.
- **Other data files**: `_data/talks.yml` (all talks, for `talks.html`, see below), `_data/baqaro.yml` (every BAQARO link). The News block and `_data/news.yml` were
  removed on 2026-12-15 (the user did not want them).
- **Home page (redesigned 2026-12-15, second round the same day).** What the user asked for, in
  short: no news, no selected publications (a repetition of the publications page), no sentence
  about themselves under the name ("too much like AI"), BAQARO under "Highlights" with the whole
  overview slide as one figure, research figures made for the page, and some room for what is not
  research. Order: hero, `.intro` (photo + text), Highlights (`.highlight` + the figure), Research
  (`.topics`, two by two, small figure + one plain line each). The "About me" block was dropped on
  2026-12-15: every version repeated the welcome text or the About page. The user still wants something on
  the home page that is not research (a skiing photo was mentioned; they have to send one): propose
  an idea first, do not bring the block back. No cards, shadows, pills, uppercase labels or
  question-style copy: whitespace and 1px rules instead. Keep it so.
- **Home hero** (`header.hero`, `_layouts/default.html`): the cover art of the Ph.D. thesis (by
  Monica Rocco, credited on the image), `images/home_cover.webp`, on the right two thirds; above the
  name below 640 px. No animation, no script. The bands of the inner pages (`header.page-header`)
  show the same art, small and dim (`images/cover_band.webp`). Hero, bands and footer share one
  dark, `--band` in site.css (equal to `--bg` in dark mode), and the art is blended with
  `mix-blend-mode: lighten`, so its black sky takes that dark: the user disliked pure black next to
  the dark grey of the site. An earlier hero with the cosmic web of the
  model was rejected by the user.
- **BAQARO figure of the home page** (`_includes/home_baqaro_figure.html`, `.slide` rules in
  site.css): the overview slide of the talks in ONE ROW under the text (the user found it too big, then
  disliked the blank space of a text column beside it). Simulation snapshot (`images/home_snapshot.webp`),
  merger trees (inline SVG, coloured by CSS variables so they follow dark mode), life of one black hole
  (`images/home_lightcurve.svg`, and `home_lightcurve_small.svg` below 640 px, where the parts are
  stacked). The one arrow (no second one between trees and lightcurve: the user did not want two shapes) is an SVG over the row; it starts at a massive halo, whose place in the
  picture is fixed by `snapshot()` in `tools/make_home_slide.py`, which makes the pictures. The curve is
  in `tools/home_lightcurve.json` (one black hole of the published model, the one of the slide and of
  `assets/story/story.json` `life.objects[0]`).
- **The BAQARO page uses the look of the rest of the site (2026-12-15, the user's request)**: black
  headings, flat white plates (1px border, 0.3rem corners, no shadows), no pills or uppercase labels,
  paper / code / data as three columns. The cover is white (dark until 2026-12-16) and FILLS THE WINDOW below the menu
  (full width, the figure takes the height that is left; a cover as wide as the text "feels cramped").
  Figure colours are the site palette (`LIGHT`, and `COVER` for the cover, in baqaro-story.js, `TOL` in baqaro-plot.js):
  black holes and accretion green, quasars and mergers gold, then slate and rust. REDSHIFT is the
  exception: `Z_CMAP` / `zColour` in baqaro-plot.js are the colours of the papers (the user asked for
  them back), in the explorer and in the `hosts` figure. Any older note below on colours, cards or chips is superseded.
- **Figures of the home page** (`images/home_{growth,web,zone,inference}.webp`, also used in
  `research.html`, and `home_life.webp`, used in `talks.html`): `tools/make_home_figures.py` (one canvas, one palette, few words; all from
  public data, plus one radiative-transfer run at constant luminosity for `zone`, and two of the published
  chains for `inference`: luminosity function alone and all the data). Usage in the
  script's docstring; give it Inter as a .ttf with `--font`.
- **Palette** (`:root` in site.css): `--primary` #55700f, a deep apple green for text, links and
  buttons (5.7:1 on white; the old #8a9a13 had 3.1:1); `--primary-bright` #8fa51a for rules and
  markers only; gold #c8842f is the second colour of the figures. Links in running text are
  underlined at the weight of the text.
- **Research page (2026-12-15)**: says what interests the user, not detailed results. One short
  `section.interest` per topic (figure left, text right, a quiet line of papers), then "Earlier
  work" in three columns. No numbers and no unpublished results in the text. Keep every anchor id
  (`baqaro`, `simulations`, `clustering`, `jwst_clustering`, `prox_zones`, `mergers`, `lrd`,
  `machine_learning`, `outflows`, `discs`, `grav_waves`): other pages link to them. Figures: the
  `home_*` set, plus `home_merger.webp` (a sketch) and `home_lrd.webp` (a simple redraw of Fig. 3
  of Pizzati+25) from `tools/make_research_figures.py`, which also makes the three dark pictures of
  "Earlier work" (`earlier_*`: M82 and HD 163296, credited on the page, and a sketch of two chirps).
- **Talks page: UNDER CONSTRUCTION (2026-12-15, the user wants to redesign it later)**. `under_construction: true`
  in the front matter of `talks.html` shows one sentence (the user wants nothing else there); delete that line to see the
  full page again. Nothing else may promise the talks page meanwhile. The full page: public content first, then seminars and conferences by
  year. The `talks` list in `_data/talks.yml` is GENERATED from the CV repo (`~/projects/my_cv`,
  `sections/talks.tex`) by `make website` there: add talks in the CV, not here. `title`, `slides`, `video`
  and `image` are optional (added by hand, kept when the list is regenerated) and appear only when filled;
  `invited: 'yes'` marks invited conference talks; `years` is regenerated too. The map is
  `_includes/talk_map.html`, generated: after adding a talk in a new city put its coordinates in
  `tools/make_talk_map.py` and run it again (the coastline is Natural Earth, from the Marble data
  on the user's workstation). Never invent titles, slides or places; ask the user.
- **About page (2026-12-15)**: a few easygoing paragraphs and one photo
  (`images/about_dolomites.webp`), no sections. A version by place with several photos was rejected
  by the user. Keep the facts and the tone; do not add facts.
- **Page weight (2026-12-15)**: photos are served as reduced webp copies (`portrait`, `about_*`,
  `cover_small`, `cover_band`, `earlier_*`), never the originals; images below the first screen are
  `loading="lazy"`. First view of every page is below about 600 kB; keep it there.
- **Nav**: `_includes/nav.html`. Below 640 px the links fold behind a menu button (a small
  inline script adds `.js` to the nav and toggles `.open`; without scripts the links wrap as
  before). In the folded menu the "Resources" dropdown is flattened into two plain links.
- `thesis_webpage/index.html` has a sticky "back to main site" bar and a featured full-thesis card.
- Styling: `assets/css/site.css` — custom design system (Inter font, apple-green theme,
  light/dark via `prefers-color-scheme`). **No more jQuery / Arcana.**
  Icons are the inline SVG sprite `_includes/icons.html` (`<svg class="icon"><use href="#i-..."/>`);
  the Font Awesome CSS and webfonts were removed on 2026-12-14 (nothing referenced them).
  SVG favicon at `assets/favicon.svg`. The blocks "Home, publications and CV blocks" and
  "Shared fixes" sit just before the footer rules; the BAQARO block is the end of the file.
- SEO: canonical link, per-page titles, the Google verification tag, `jekyll-sitemap` in `_config.yml`,
  `robots.txt`, and `_includes/person_jsonld.html` (schema.org `WebSite` + `ProfilePage` + `Person`, on the
  home and About pages): update job title, employer and awards there when they change.
- **Codes page** (`codes.html`, in the Resources menu): the PUBLIC research codes of the user's GitHub, from
  `_data/codes.yml` (talks, teaching, thesis and website repositories were removed at the user's request).
  When a research code becomes public, add it there; never list a private one.
- `thesis_webpage/` is a separate self-contained page (same design language); site.css mirrors it.
- `documents/CV_Elia_Pizzati_website.pdf` — linked CV. `images/` — figures + photos (~3.5 MB
  after cleanup/compression).

### Gotchas
- Nav + footer now live in ONE place each (`_includes/`). Edit there, not per page.
- `cv.html` is SHORT on purpose (2026-12-15: "too much information"): no intro paragraph (repeats the other pages), no teaching, service, talks or press, they are in
  the PDF. "Last updated" beside the button is the month of the PDF: change it with the PDF.
  Its content is hand-maintained from the PDF CV — keep in sync when the PDF updates.
- Local full Jekyll build fails (system Ruby 2.6 too old; ffi/eventmachine need Ruby ≥3).
  GitHub Pages (Ruby 3.x) builds fine. To preview locally without Jekyll:
  `python3 tools/preview.py` → writes `_preview/` (gitignored), then
  `python3 tools/serve.py 8733`. `preview.py` implements only the Liquid the site uses
  (`include`, `if`/`else`, nested `for`, `{{ }}` with `default` / `strip_newlines` / `date`) and a
  small YAML reader: a `_data` file must be a mapping at top level (a bare list reads as
  empty), and every value is best single-quoted.

## Conventions
- Match existing indentation (tabs). Content pages are front-matter + HTML using `.prose`,
  `.cards`/`.card`, `.intro`, `.pub-list`, `.interest`, `.place`.
- Keep author name **bold** in publication lists (`<b>Elia Pizzati</b>`).
- `mathjax: true` in front matter loads MathJax for `\(...\)` LaTeX (research/publications).
- Contact: institute `elia.pizzati@cfa.harvard.edu`, personal `elia.pizzati@gmail.com`.
- Canonical links: ORCID `0000-0002-9712-0038`, Google Scholar user `Pl10rQoAAAAJ`,
  ADS author "Pizzati, Elia", GitHub `eliapizzati`, LinkedIn `elia-pizzati-9a3731271`.
- Paper counts on `publications.html` (lead and the three jump chips) come from
  `_data/publication_counts.yml`, generated by `make website` (below): never type them by hand.
- `_data/publications.yml` is kept in sync with NASA/ADS by `make website` in the CV repo
  (`~/projects/my_cv`, `scripts/website_sync.py`): it updates journal references and DOIs of existing
  entries (e.g. preprint -> published) and adds missing papers, but never touches titles, authors,
  `summary`, `code`, `data` or `page`. Write summaries for newly added papers by hand.
- `documents/CV_Elia_Pizzati_website.pdf` comes from the CV repo (`build/cv_website.pdf`), copied by
  `make website`, which also sets the "Last updated" date on `cv.html`.

## Migration status (branch `jekyll-migration`)

**Shipped 2026-05-31** (merged to `main`, live, GitHub Pages build verified): full Jekyll
migration + redesign + content refresh + cleanup. All P0/P1/P2 items below are DONE — kept
for history. Verified by rendering pages through a pure-Ruby Liquid script (system Ruby 2.6
can't run full Jekyll; GitHub Pages Ruby 3.x builds fine) and by checking the live site.

### Done
- Jekyll: `_config.yml`, `_layouts/default.html`, `_includes/nav.html`+`footer.html`, `Gemfile`.
  All pages → front-matter + shared layout; new `cv.html`. Nav/footer in one place (drift fixed).
- Content: publications rebuilt from 2026 CV (7 first / 5 second–third / 9 contributing, 21 total);
  fixed stale Leiden email, 2024 copyright, typos; removed compromised `polyfill.io`.
- Design: custom `assets/css/site.css` (Inter, apple-green, light/dark, glassmorphism cards,
  hero, FA icons), SVG favicon, meta description + Open Graph. Arcana template fully removed.
- Cleanup: deleted `main.css`/`assets/js`/`assets/sass`/`two-sidebar.html`/`README.txt`/
  `LICENSE.txt`/`.idea`; removed/compressed images (19 MB → 3.5 MB). Added `.gitignore`.

### Future ideas (not started)
- Convert remaining research figures to WebP; lazy-load images.

## BAQARO page (`baqaro.html` + `assets/js/baqaro-*.js` + `assets/emulator/`)
- Every slider (main explorer AND the tutorial panels, incl. the two lightcurve
  panels) takes its bounds from `shared.param_ranges` in `assets/emulator/emulators.json`,
  which is the emulators' TRAINING box and is what `outOfBounds()` warns against.
  Narrower display limits live in ONE place, `SLIDER_FLOOR` / `sliderRange()` in
  `assets/js/baqaro-explorer.js`, imported by `baqaro-tutorial.js`. Since 2026-09-10
  log τ starts at **4.0** (training box 3.5): the emulated statistics below that are
  not reliable. Never narrow `param_ranges` itself — the exporter
  (`swift_smbh_evolution/scripts/export_web_emulator.py`) would regenerate it anyway.
  Deliberately NOT mentioned in the page prose; `_data/baqaro.yml` keeps the paper's
  priors verbatim.
- `assets/emulator/obs_data.json` is written by `swift_smbh_evolution/scripts/export_web_obsdata.py`
  (`--out` this directory); edit the exporter, not the JSON. Since 2026-09-21 the BHMF panel
  shows only the local z ≈ 0 compilation (`bhmf_local`, five determinations, one grey band
  each, behind every redshift, clipped as in the paper's local-BHMF panel); the z = 4–6
  active BHMFs are no longer exported, so `bhmf` is empty.

### Page structure since 2026-12-14 (results as animated figures on the page's white plates)
- **History, so it is not repeated.** Four rounds with the user on 2026-12-14: (1) a tour
  with ~20 paper and talk figures in mixed styles: "figure format is terrible ... too many
  figures, confused structure"; (2) four scenes with matplotlib stills and MP4 movies under
  the old green banner: "looks broken", "too plain", "figures still wrong"; (3) a dark
  cover plus four large dark, glowing stages with big headlines, results first: "much much
  better, almost perfect ... I really like the cover", but "some things are a bit too
  much", "some figures are white, some black background, it's confusing", "the new
  additions and the old stuff don't talk to each other", flow to improve; (4) the present
  version. **The rules that came out of it** (the cover was the only dark figure until 2026-12-16): every
  figure sits on the white plate of the model and explorer panels, in their ink,
  grid and colours (`LIGHT` in `baqaro-story.js` mirrors `baqaro-plot.js`: ink `#1b1b1b`,
  muted `#5b6157`, the Tol colours); no slogan headlines, no numbered kickers in
  the body; new sections use the vocabulary the page already has (`h2.research-group`,
  green `.prose h3`, plates like `.tut-panel`, chips like `.zchip`, tabs like
  `.explorer-tabs`); the order is the paper's.
- **Cover**: `hero: baqaro` in the front matter makes `_layouts/default.html` include
  `_includes/baqaro_hero.html` in place of the green `header.page-header`: logo + tagline +
  two buttons ("How it works" to `#how`, then "Explore the results" to `#results`) on the
  left, the live "life of one black hole" figure on the right (stacked below 920 px). It
  plays on load and moves on to the next black hole by itself. **White since 2026-12-16**
  (the user's request; it was dark), with the colours of the lightcurve on the home page:
  `COVER` in `baqaro-story.js` (green `#3c7d3a`, red `#c9392c`, seed `#dd8a2e`). The logo file
  is white on transparent and is inverted in CSS. In dark mode the ground is the page's and
  the figure keeps a white plate. The black holes are `LIFE` in the exporter, in
  this order: one with 10^9 Msun at z = 7, #21 of the 100 earliest-born ones, one that switches
  on and off at all times. The user wants real growth at high redshift, bursts and quiet phases,
  no two alike, and none much above 10^10 Msun today; smooth tracks were "pretty dull". The caption is the user's choice: keep it. The luminosity never goes
  much beyond 3 times Eddington even in a burst, because the radiative efficiency drops.
- **Order**: cover, chapter bar, intro, cards (paper / code / data), **How the model
  works** (`#how`), **Observable predictions** (`#explorer`), **Fitting the model**
  (`#fit`), **Results** (`#results`: `#r-first`, `#r-population`, `#r-assembly`,
  `#r-local`, `#r-hosts`, then "Follow-up studies" (`#r-next`), text only),
  **Data products** (`#release`), Citation. The chapter bar (`nav.chapter-nav`, a sticky
  row of tabs in the explorer's style, opaque) must list the same ids.
- **A result** (`div.result`, since 2026-12-14): the animated figure on one side and the
  text (`div.result-text`: green `h3`, two short paragraphs) on the other, the sides
  alternating down the page (`.result.flip` puts the figure on the right). The user asked
  for this: the full-width figures were "just too wide". Figure column 1.3fr, plate 4:3;
  one column below 860 px (text, then figure). A canvas narrower than 500 px is drawn in
  the `small` look (phones), so the side-by-side figures (about 530 px) keep the full one.
  The figure is `<figure class="stage" data-story="KEY">` with a canvas. `assets/js/baqaro-story.js`
  (`initStory`) draws it: `class Stage` (play button, time slider, drag across the figure
  to move through time, plays once when 45 % in view, stops out of view, last frame under
  `prefers-reduced-motion`) and one builder per key (`stageLife`, `stageAnalogs`,
  `stageDensity`, `stageAssembly`, `stageCensus`, `stageHosts`). A stage inside `.stage-header` is drawn with
  the `COVER` look, any other with `LIGHT`; builders must take every colour from `C` at
  draw time (`C.over(a)` for a neutral line, `C.halo` behind text). To add a result: export its numbers, write one builder, add one `.result`.
- Axes: every x axis has minor ticks (`xm` in `drawFrame`); a twin axis (the cover's mass
  axis) gets its own coloured spine, tick marks and a label every dex. The user found the
  first, unmarked right axis "not clear at all".
- **The last three results were rebuilt on 2026-12-15** (the user: the mergers video only
  repeated the high-z growth of the first result, and "I don't like enough" the other two).
  Do not go back to one quasar's growth curve, to a lone mass function sliding up, or to a
  lone band sliding along the halo masses.
  - `assembly` (`#r-assembly`): merger trees of three black holes of 10^8, 10^9 and 10^10
    Msun today (tabs). Upper panel: one ribbon per black hole, width = mass^(1/3), lanes
    ordered so that no branch crosses another (`_branches` in the exporter; the 16
    largest branches at most). Lower panel: the running
    sums of the mass gained by accretion and brought by mergers (the mass of the partner at
    the merger), in units of today's mass. Each black hole has a merger share close to the
    median of 40 random ones of its mass, so "typical" is meant literally; do not quote the
    median itself (not in paper I).
  - `density` (`#r-population`): two panels that share the time (moved together on 2026-12-15 at
    the user's request). Top: the black holes above 10^7 Msun in a 160 x 120 x 20 Mpc slice of the
    simulation at the 21 redshifts of the RELEASED catalogues (nothing that is not public),
    quasars above 10^44.5 erg/s lit (the moment each one lights up is spread a little around its
    snapshot, display only), with their number beside the map. Bottom: number density of quasars
    in three luminosity bins of the whole box on the Shen+20 bands.
  - `census` (`#r-local`): the Soltan argument (third version; the counting of black holes by mass was
    "just confusing"). Two panels with the same LINEAR time axis and linear y axes, so that the lower one
    is visibly the sum of the upper one. COLOUR = the model, GREY = observations, in both panels (an
    earlier draft drew the Shen+20 light in gold next to the model in green, which was confusing). Above:
    light of all the quasars of the fiducial (full-catalogue run, private `scripts/build_web_light_cache.py`),
    smoothed by 0.05 dex in time, as the closely spaced snapshots make kinks; grey as in the paper's
    accretion-rate figure: range of Shen+20, Aird+15, Ananna+19 and Ueda+14 over z = 0.1 - 5, where all of
    them exist, and the points of Yang+23. Below: mass density in black holes above 10^6.5 Msun (6.9e5
    Msun/Mpc^3 at z = 0) and the local range of the paper's figure, 3.2e5 - 8.5e5. Do not write "not used in
    the fit" in the results: the user removed it.
  - `hosts` (`#r-hosts`): the whole paths of 14 black holes in the plane of black hole and halo mass,
    coloured by redshift as in the paper, then ~500 black holes today in grey. Paths are random ones that
    end evenly spread in halo mass inside the 16-84 per cent range (cache of `build_web_story_cache`).
    Second tab, a still picture (`Stage.setFixed`, the user's request): median and 68 per cent against
    stellar mass at z = 0 (cached histograms of the
    full-catalogue fiducial, black holes above 10^5 Msun; UniverseMachine, a function of halo mass
    alone) with the Graham & Sahu (2023) galaxies. Rejected: a band and a swarm of dots moving
    together, and one axis morphing into the other. Only what paper I shows.
  `--only assembly slab soltan hosts` (any of them) redoes parts of `story.json`.
- `COSMO_T` in `baqaro-story.js` (age at the redshifts of `COSMO_Z`, for the readouts and
  top axes) is colossus planck18, the exporter's cosmology. Until 2026-12-14 it was 4-6 %
  high at z > 1 (a quasar at z = 6.84 read "z = 7.1").
- **Data**: `assets/story/story.json`, written by `scripts/export_web_story.py`
  of the private BAQARO repository (moved there from `tools/` on 2026-12-15), run from its
  root in its environment (8 s):
  `NUMPY_MADVISE_HUGEPAGE=0 MPLBACKEND=Agg BAQARO_HEADLESS=1 python
  scripts/export_web_story.py --analogs-cache <npz>`, with the npz
  `/data3/pizzati/projects/swift_qso/plots/swift_smbh_evolution_local/conferences/cache/growth_analogs_website_fiducial.npz`.
  It draws the cover's lightcurves with `plotting_conferences.plotting_showcase_lightcurve` (`--only life`),
  the growth-analogue cache of `movie_mbh_growth_analogs` (the `--analogs-cache` npz; redo
  it with that movie script on the fiducial's `maxsnap_40 ... massthr11.2_fine`
  full-history file), the cache of `scripts/build_web_story_cache.py` (merger trees and
  black hole tracks of the K22 fiducial run, ~25 min, ~60 GB of RAM), the released catalogues, and the
  released `summary_statistics.hdf5`. Everything is the published fiducial
  `qcclfz7_adaf003_K22_v1`. Edit the exporter, not the JSON.
- `assets/js/baqaro-page.js` (`initPage`): the sticky chapter bar with its "you are here"
  marker, and click-to-enlarge for every `<img data-zoom>` (the corner plot).
- Styles are the last block of `assets/css/site.css` ("BAQARO page: the cover ...").
  `.stage` is the plate (white in both colour schemes, as `.tut-panel`); the cover's
  variants are scoped under `.stage-header`. `.prose section[id]` is still the card style,
  so new anchors go on `div`, `h2` or `h3`, never on a bare `section`.
- Not on this page, by decision: anything on little red dots, and any unpublished number
  ("Follow-up studies" names the two unpublished ones in words only).
- `corner`: the paper figure, as before (`merger_accretion_fraction` is
  no longer used by any page). `images/baqaro/model_overview.webp`
  (the paper's Fig. 1) is no longer used on this page or the home page.
- **How the model works (`#how`), rewritten 2026-12-14.** The user: the section "is good
  but should be improved and maybe shortened a bit", and the paper's Fig. 1 there "is not
  effective at all". The card with Fig. 1 is replaced by one short paragraph and an HTML
  flow diagram (`ol.flow`: subhalo merger trees, then 1 Seeding, 2 Accretion, 3 Coherence
  time with their parameters, then "a black hole in every subhalo"; a row on desktop, a
  column on a phone; the three steps link to `#step-seeding`, `#step-accretion`,
  `#step-coherence`, the ids of the three `h3`). The text of the three steps was shortened.
  The caveat that real accretion has many timescales is now said once, in the damped
  random walk fold. This was shown to the user as a proposal; check whether they kept it.
- **`baqaro.html` is edited directly.** The versions of 2026-12-14 were assembled by a
  scratch builder that no longer exists; there is no generator for this page.
- **Lightcurve panels (step 3 and its damped-random-walk fold): one random history, on the
  tau clock.** Two rounds with the user on 2026-12-14. (1) "the DRW and step engine sliders
  behave very differently when changing tau": the step engine took draw number `b` for step
  `b` (tau stretches the same sequence of bursts), the walk took its noise by time (tau
  smooths it in place). I moved the steps to the time-fixed noise. (2) "I kind of liked it
  more for the other type of noise, the one the step engine had". So now BOTH are on the
  step engine's original behaviour: `NOISE_CLOCK = "tau"` in `baqaro-physics.js`
  (`"time"` is the other mode, kept behind the same switch). `tauNoise` gives step `b` the
  draw `gaussAt(b, seed)`, exactly as the first version, and gives the walk the same draws
  split finer (Brownian midpoint refinement: the increments over each step stay the step's
  own draw), so the two panels show the same bursts and tau stretches both alike, with no
  change of behaviour anywhere on the slider. Both panels use one seed, `LC_SEED` in
  `baqaro-explorer.js`. It was 21 (the step panels' first history) until the user objected
  to its dip to log eta = -4, which stretched the luminosity axis downwards; it is now
  3884516, from a search over 8 million seeds for: first two draws high (+1.6, +1.3
  sigma; the text of step 3 says "opens with two strong bursts and stays ahead", change
  seed and text together), no draw of the first 150 beyond -2.4 / +2.7 sigma, none of the
  first 1000 beyond 3.3, ahead of the average in both models at every tau of the slider,
  and the walk's own starting draw (offset 50067) next to the steps' first draw. The walk
  must not start AT the first step's draw: that biases the growth (+8 % at tau = 20 Myr
  over 3000 histories). The search script was in the session scratchpad; the criteria
  above are enough to redo it.
  histories). Both engines were checked against the analytic mean growth (400 to 3000
  independent histories, tau from 10 kyr to 20 Myr: within 2 sigma, equal scatter).
  `gaussAt(i, seed)` seeds are shifted windows of ONE hash sequence (1013 indices per unit
  of seed): a statistical test must space its seeds by 20000 or more now that the
  refinement levels use seeds 1000 apart.
- **The damped-random-walk text must mention the rescaling** (user, 2026-12-14: "it is
  false without the rescaling, so don't go into the details here but also don't say wrong
  things"). The walk's damping time is not tau: it is tau / R(sigma) (`TAU_DRW_SCALE`,
  0.711 at the best fit), and only with it does the walk build the same masses. The page
  says so in one sentence and points to BAQARO II for the rest. Never
  write that a walk "with the same coherence time" grows the same black holes.
- **Observable predictions (`#explorer`) and Fitting the model (`#fit`), redone
  2026-12-14** over several rounds with the user. Predictions: a short paragraph, then
  `ul.obs-row`, six cards, one per statistic, each with a small inline-SVG sketch of its
  shape, one line saying what it is, and a tag ("used in the fit" for the luminosity
  function, Eddington ratios and clustering; "prediction" for the black hole mass function,
  the host halos and the black hole-host relation). A click on a card selects that
  statistic in the explorer (`initObservableCards` in `baqaro-page.js`, `data-goto-panel`);
  the sixth card (black hole-host relation, which has no emulator; the user asked for it)
  is a link to `#r-hosts`. The clustering sketch is points in groups with one pair and its
  separation (the user found the first, a declining curve, poorly drawn), and in the
  host-halo sketch the quasar hosts sit well below the dashed mass function of all halos.
  The opening paragraph says "three of them calibrate the model, and the rest are
  predictions" (the user wanted it less specific than a count). Then one paragraph on
  why the emulators matter (a run takes hours; one chain evaluates the model five million
  times = 100,000 steps x 50 walkers). The user asked for this ("focus more on explaining
  the observables, not only the emulators ... maybe some sketch with the observables")
  after a four-box model-to-emulator diagram; that diagram is gone. Fit: three short
  paragraphs (inference on two billion subhalos made possible by the emulators; what each
  combination of observables constrains; the fiducial model), then `div.fit-cols`: the
  corner plot on the left (click to enlarge) and the best-fit table on the right
  (parameter with its meaning in small print, best fit, prior), stacked below 860 px. The
  user asked for exactly this layout after rejecting a figure of per-parameter interval
  bars ("I really don't like the fitting the model diagram"): do not bring it back. The
  user wants this section to convey that inference is possible and that the constraining
  power of each observable can be assessed. Statements there about what constrains what
  come from the four released chains (16-84 % intervals): sigma_acc 0.26-0.54 with the
  luminosity function alone, 0.43-0.52 with the Eddington ratios added; log tau 3.9-5.8
  alone, 5.0-6.0 with clustering, 5.3-6.1 with all three. Box and card text is a plain
  label and a plain fact ("The sliders below, and the fit / every panel is recomputed in
  your browser" was called "way too AI like"). `research.html` links to
  `baqaro.html#explorer`: keep that id.
- **The cover's mass line never decreases (fixed 2026-12-14; the user: "the BH mass goes
  up and down instead of just up").** `plotting_showcase_lightcurve.drw_histories` is
  "anchored": the fine lightcurve of each interval between snapshots starts from the
  model's stored mass and integrates its own realisation, so the raw fine mass jumps back
  to the stored mass at every snapshot, down as often as up (up to 0.1 dex; the conference
  figure hides it under a 6 pt line). Fixed at the source: `land_on_snapshot_mass` in that
  script scales the growth in log mass within each interval so that it ends on the model's
  mass at the next snapshot, and scales the luminosity with it. `scripts/export_web_story.py`
  asserts that the mass never decreases; `--only life` redoes this part alone and keeps the
  rest of `story.json`.
- The y axis of the two accretion-rate panels is `rateAxis(mu, sigma)` in
  `baqaro-explorer.js`: -2 to 2 at the best fit (the user's choice, after -4 and then -3
  left the lower part of the panel empty; dips below -2 run off the frame), following the
  mean and the scatter sliders in steps of 0.5, not tau.
- **Nine observable cards (2026-12-15, replaces the six-card row described above; shown to
  the user as a proposal, check whether they kept it)**: three rows of three, "used in the
  fit", "prediction", and "in preparation" (proximity zones, black hole mergers,
  gravitational-wave background; they link to `#r-next`). Nothing unpublished is quoted
  there, only what each observable is. The user found the old black hole-host sketch bad.
  The emulator paragraph says "the first five statistics": keep the order of the cards.
- **"Where the model falls short" is gone (user, 2026-12-15)**: it is one short paragraph at
  the end of the text of "Fitting the model" instead.
- **Jumps inside the page** (`jumpTo` in `baqaro-page.js`, 2026-12-15) repeat themselves while
  the page grows, because the plots are built as they come near the screen and pushed the
  titles down by up to a screen. Every link must stop with the title just under the bars.
- **BAQARO II** (proximity zones) is on arXiv since 2026-12-15 (2612.25312): first in the publication
  list, in "The papers" and "Follow-up studies" (`#r-next`, "What comes next" until 2026-12-17) of the
  BAQARO page, in the damped-random-walk note and on the research page. Its data are the `paper2_*`
  fields of `_data/baqaro.yml`. The other two studies are still in preparation: no results of them.
- **Wording pass, 2026-12-15** (the user on "The emulators make the fit possible, and they
  are what the sliders below use": "very AI, use wordings that are rigorous but not AI
  like"; then "scan the entire page for similar stuff"). Write plain statements of what is
  computed or shown. Avoid: "That is not a detail. It is what...", "What evolves is...",
  "what comes out", "lucky". The user KEPT
  "The Eddington ratios fix the scatter, and clustering pins down the coherence time."
  The page's opening paragraphs (stochastic accretion, mergers) were flattened in this pass
  and the user wanted the livelier version back ("this is dull"): leave them as they are.
- **Captions are inside the white plate** (user, 2026-12-15): the plate is the `figure`
  itself (`.stage`, `.corner-fig`), not `.stage-body`. The cover figure has no plate.
- **Data products text follows the release README.** On 2026-12-14 the page still said
  "27 GB", "324 million quasars at 41 redshifts" after the release had become 34.8 GB with
  a catalogue of quasars and massive black holes at 21 redshifts (498 million entries).
  The source of truth is `MANIFEST.json` and `README.md` of the release folder; check the
  page against them before it goes live.
- Local preview: `python3 tools/preview.py && python3 tools/serve.py 8733`. Use
  `tools/serve.py`, not `python -m http.server`: it compresses text and sends no-cache headers, answered with 304 when nothing changed (the plain
  server lets a browser keep an old `site.css` or script, and a restyled page then looks
  broken) and answers byte-range requests. From a laptop the port has to be forwarded
  (VS Code: Ports panel, "Forward a Port").
- **Versioned addresses (cache busting).** The layout links `site.css?v={{ site.time | date: '%s' }}`
  and `baqaro.html` has an import map that gives every `assets/js/baqaro-*.js` the same
  `?v=`; `baqaro-story.js` reads `story.json` with its own `?v=`. Reason: on 2026-12-14 the
  user opened a rebuilt page and asked "everything is broken now?"; the servers were
  sending the right files, so the likely cause was the browser running the new HTML with a
  cached old stylesheet (new markup without its styles: a 1200 px logo, bare canvases). A
  new module of this page must be added to the import map.
- **Check before showing it**: `python3 tools/check_baqaro_page.py
  http://127.0.0.1:8733/baqaro.html 1280 900 <dir>` (and again at `450 850`): headless
  Firefox over the Marionette socket; PASS / FAIL for autoplay, controls and enlarge, then
  a screenshot of every screenful. `window.__baqaroStages[key]` is the hook (`.p` in
  [0, 1], `.render()`). `firefox --headless --screenshot` alone captures from the top,
  never scrolls and does not wait for the stages, so it cannot test this page. LOOK at the
  first screenful: the second rejected version had its opening figure below the fold.

## How to preview locally
No Jekyll needed: `python3 tools/preview.py` → `_preview/` (gitignored), then
`python3 tools/serve.py 8733`. With a modern Ruby: `bundle install && bundle exec jekyll serve`.
