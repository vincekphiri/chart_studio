# ChArt Studio – REDCap Dashboards, Charts and Data Visualisation

[![Release](https://img.shields.io/github/v/release/vincekphiri/chart_studio?label=release)](https://github.com/vincekphiri/chart_studio/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![REDCap External Module](https://img.shields.io/badge/REDCap-External%20Module-8b0000.svg)](https://projectredcap.org/)
[![REDCap 14.6.4+](https://img.shields.io/badge/REDCap-14.6.4%2B-blue.svg)](#requirements)

**Dashboard & Data Visualisation Builder for REDCap** - *Build. Visualise. Discover.*

**ChArt Studio** is a free, open-source **REDCap External Module** for building **interactive dashboards, charts, graphs and
maps** from REDCap project data - **without writing code** and without exporting data to R, Python, Excel, Power BI or Tableau.
Charts are drawn with [Plotly](https://plotly.com/javascript/) (the engine behind plotly in R and Python) and always show the
project's **live, real-time data**, while respecting REDCap user rights and data access groups.

![ChArt Studio REDCap dashboard in edit mode on a dark theme: 30,000 records with number tiles, a consent gauge, a recruitment line chart against target, an outcome donut, monthly enrolment by site and a bubble chart](docs/img/readme-dashboard.png)

**Use it for:** study recruitment and enrolment dashboards, clinical trial and cohort monitoring, data-quality and form-completion
tracking, public health and epidemiology surveillance, maps of participants, facilities and districts (GIS), and reporting
results to study teams, sponsors and site staff.

Developed by **Vincent Katunga-Phiri** (affiliation: Malawi Liverpool Wellcome Research Programme).

**Documentation:** [user manual](https://vincekphiri.github.io/chart_studio/manual.html) ·
[project website](https://vincekphiri.github.io/chart_studio/)

## Features at a glance

* **26 chart types** - bar, line, pie/donut, scatter, table/cross-tab, histogram, box plot, violin, heatmap, treemap, sunburst,
  Sankey, funnel, waterfall, population pyramid, timeline (Gantt), radar, 3D scatter, choropleth and point/heat maps.
* **No-code dashboard builder** with drag-and-drop layout, live preview and an automatic starter dashboard.
* **Calculated fields** (BMI, age groups, days between dates) in REDCap calculation syntax.
* **Interactive filtering** - click any bar to filter every chart; filters for data access group, event and date range.
* **Maps** with your own **KML, KMZ, GeoJSON and CSV** boundaries and points (e.g. districts and health facilities).
* **17 themes and 18 colour palettes**, including colour-blind-safe palettes.
* **Privacy by design** - only aggregates leave the server, small counts can be suppressed, user rights are enforced.

## Installation

**From the REDCap External Module Repository (recommended, once published):** in REDCap go to
*Control Center > External Modules > Manage > View modules available in the REDCap Repo*, find **ChArt Studio** and click
**Download**. Then enable it (below).

**Manually from GitHub:**

1. Download `chart_studio_vX.Y.Z.zip` from the [latest release](../../releases/latest).
2. Unzip it into your REDCap `modules` folder so the path is `<redcap-root>/modules/chart_studio_vX.Y.Z/`
   (the folder name must keep the `_vX.Y.Z` version suffix).
3. In *Control Center > External Modules > Manage*, click **Enable a module**, choose **ChArt Studio** and click **Enable**.

**Enable it in a project:** in the project, open *External Modules > Manage* (left menu), click **Enable a module** and choose
**ChArt Studio**. A **ChArt Studio** link then appears in the project's left-hand menu.

No database changes, cron jobs, Composer packages or extra server software are needed.

## Configuration

| Level | Setting | Default | Purpose |
|---|---|---|---|
| System | Allow online street maps | Off | Lets street and heat maps load map tiles from CARTO / OpenStreetMap in the viewer's browser. No project data is sent. |
| Project | Who can view dashboards? | All project users | Or only users with Project Design rights. Designers can always build dashboards. |
| Project | Hide small counts | Blank (off) | e.g. `5` shows any count from 1 to 4 as "<5" on every chart. |
| Project | Share identical results for (seconds) | 10 | Reduces load when many people view the same dashboard. `0` turns it off. |
| Project | Boundary files (GeoJSON) | None | Optional boundaries for choropleth maps. Layers can also be uploaded inside ChArt Studio. |

## Usage

1. Open **ChArt Studio** from the project menu.
2. Click **Create from my project** for a starter dashboard, or **Start blank**.
3. In edit mode use **Add chart**, **Theme**, **Settings** and **Calculated fields**, then **Save**.
4. Viewers open the same link; charts always show current data, filtered to what each user may see.

Full step-by-step instructions are in the user manual below.

## User manual

The user documentation is in [`docs/manual.html`](docs/manual.html), a single self-contained file laid out as a
conventional documentation site (sidebar navigation, full-text search, one page per topic, printable). It is the module's
documentation link in REDCap (External Modules > ChArt Studio > View documentation) and opens from the
**User manual** button inside ChArt Studio. It covers installation, a first-dashboard tutorial, choosing a chart, a reference
for all 26 chart types, calculated fields (with a formula tester), maps and layers, privacy, and an FAQ.

| | |
|---|---|
| Module directory | `chart_studio_vX.Y.Z` |
| Module class | `ChartStudioExternalModule` (namespace `ChartStudio\ChartStudioExternalModule`) |

## Chart types

| Family | Charts |
|---|---|
| Basic | Number tiles (number, gauge, bullet, sparkline, change vs last period, target), bar/column (stacked, grouped, 100%, error bars), line/area (line, smooth, steps, area, stacked, 100% stacked, columns, moving averages, range slider), pie/donut, scatter/bubble (trend line with r and R²), table/cross-tab |
| Statistics | Histogram (overlaid groups, mean/median), box plot, violin, 2D histogram / contour / 3D surface, scatter matrix, parallel coordinates, heatmap of two categories |
| Part of a whole & flow | Treemap, sunburst, icicle, Sankey, funnel and funnel area, waterfall, population pyramid |
| Time & specialised | Timeline (Gantt), radar, polar bar (rose), 3D scatter |
| Maps | Point maps on an offline outline map, street map or heat map; choropleths for world regions, US states, or your own uploaded boundaries (GeoJSON) |
| REDCap | Form completion overview, text/headings |

Number fields can be used as categories (they are grouped into ranges you choose).

## Calculated fields

Each dashboard can define its own calculated values, used like any other field. Nothing is saved to the project.

* **Formula** - REDCap-style syntax: `round([weight] / ([height]/100)^2, 1)`, `if([age] >= 65, 1, 0)`,
  `datediff([enrol_date], [fu_date], "d")`, plus `mean`, `sum`, `min`, `max`, `abs`, `sqrt`, `log`, `year`, `month`, `isblank` and more.
* **Number ranges** - e.g. age into 18-29, 30-44, 45-59, 60+.
* **Regroup categories** - merge choices (Recovered + Improving = "Good outcome") or clean up free text ("farmer", "Farmer" = "Farming").

The **Test** button shows how many records get a value and a summary of the results.

Formulas use **REDCap calculated-field syntax** (not XPath/ODK). ChArt Studio evaluates them itself with a safe
built-in parser (no `eval`) each time a dashboard loads, so they never write to the project.

**Available in**: a calculated field can belong to one dashboard, be shared with **all dashboards** in the project
(new dashboards included), or with **chosen dashboards**. Shared fields are stored once per project and are evaluated
before a dashboard's own fields.

## Your own map layers (KML, KMZ, GeoJSON, CSV)

Under **Edit > Settings & appearance > Map layers**, upload reference data such as a district or catchment
boundary, or a list of health facilities:

* **KML / KMZ** (e.g. exported from Google Earth or QGIS): points, lines and polygons; names, descriptions and extended data are kept.
* **GeoJSON**: any FeatureCollection.
* **CSV**: one point per row. Needs latitude and longitude columns (`latitude`/`lat`/`y` and `longitude`/`lon`/`lng`/`x`);
  all other columns appear when you hover a point. Comma, semicolon and tab separators work.

Then, in a chart's settings (**Style** next to each layer sets point icons and size, line width and dash, area fill and opacity):

* **Point / density map** - tick layers under *Map layers on top* to draw boundaries as outlines and points as markers (optionally labelled,
  in your choice of colour). A map can also show *only* layers, with no project data.
* **Choropleth** - choose an uploaded layer with areas as the boundaries, and the property that holds the area names.

Layers are saved to the project's file storage straight away and are shown to everyone who can view dashboards, so don't upload confidential locations.
Up to 30 layers per project, 20 MB and 25,000 features per file.

## Interactivity

* Click a bar, slice, table row, treemap tile or map area to filter **every** chart (click again to remove).
* Viewer filters: data access group, event, and a date range on any of the project's date fields the designer ticks (viewers choose which date when there are several).
* Full-screen view of any chart, table view and CSV download of the numbers, PNG download.
* Zoom and pan on time series, scatter plots and maps; legends toggle series.
* Presentation mode (full screen, for wall displays) and print / save as PDF.
* A **Refresh** button on every dashboard, plus optional automatic refresh every 30 seconds to 15 minutes.

## Building and styling

* **Create from my project** builds a starter dashboard from the data dictionary.
* In edit mode, drag charts to reorder them and **drag a chart's right edge, bottom edge or corner to resize it**.
* **Dashboard theme** (Edit > Theme): 17 themes, each with its own page, card, header and chart colours - Clean, REDCap classic,
  Navy, Slate, Paper, Ocean, Sunset, Forest, Pastel, Grey panel (ggplot-style), Soft grid (seaborn-style), Minimal white,
  Presentation (large text), High contrast, Midnight and Dark. Then fine-tune the page, chart, header and accent colours,
  corners, shadows, borders, spacing, fonts and title size. Every chart follows the dashboard theme by default.
* **Chart colours**: 18 palettes shown as colour strips - colour-blind checked (ChArt Studio, Okabe-Ito, REDCap, ggplot,
  ColorBrewer Dark2, Bold), popular (Tableau 10, seaborn, Set2, Pastel), themed (Ocean, Sunset, Earth, Forest, Neon) and ordered
  (Viridis, Cividis, Blues) - or your own custom colours (up to 8). Palettes not checked for colour-blind readers carry a warning.
* **Chart theme**: any chart can have its own theme and colours (chart settings > Appearance), e.g. one dark chart on a light
  dashboard. Leave it on "Same as dashboard" to follow the dashboard.
* Per chart: width and height, card style and background, colours, value labels, legend position, axis titles and ranges,
  log scale, target/reference lines, decimals, prefix and unit.
* Searchable field pickers (type part of a label or variable name).
* Confirmation before removing charts, calculated fields or map layers, discarding changes, or deleting a dashboard (type DELETE).
* Version history (last 10 saves), protection against two people overwriting each other, and JSON export/import to reuse dashboards across projects.

## Who sees what

* Only users with **Project Design rights** create, edit or delete dashboards.
* Project setting: all project users, or only designers, can view dashboards.
* Users in a **data access group** only ever see data from their own group.
* Charts that use a form the user cannot view are not shown to that user.
* Only aggregated numbers are sent to the browser - never record IDs. Point charts (scatter, violin, scatter matrix,
  parallel coordinates) send anonymous values only, sampled for large projects.
* **Hide small counts** (project setting, e.g. 5) hides any count below that number on every chart; map locations with fewer records are dropped.
* Free-text fields marked as identifiers cannot be charted.

## Settings

* Project: who can view, hide small counts, how long identical results are shared between viewers (default 10 seconds),
  and GeoJSON boundary files for choropleth maps.
* System: **Allow online street maps**. Street and heat maps load map images from CARTO / OpenStreetMap in the viewer's
  browser (no project data is sent). Off by default; the offline outline map always works.

## Requirements

REDCap 14.6.4 or later (External Module framework 16) and PHP 8.0 or later. No R, Python or other server software is needed.
Plotly and the map outlines are bundled.

## Credits and licences

ChArt Studio was developed by and is the work of **Vincent Katunga-Phiri**, who holds the copyright (see `LICENSE`).
Affiliation: Malawi Liverpool Wellcome Research Programme. The institution is listed as the author's affiliation only; it is
not the owner or publisher of this module. MIT licence. Bundles plotly.js 2.35.2 (MIT, `js/lib/LICENSE-plotly.txt`) and the Natural Earth-based outline files distributed with plotly.js (public domain).

## Version history

* **1.0.0** - First public release.

## Support

Please report problems or suggestions through this repository's **Issues** page.
