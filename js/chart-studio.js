/* ChArt Studio - browser app.
 * Talks to the module only through the External Module framework's module.ajax(), so the
 * framework handles authentication and CSRF. Uses REDCap's own Bootstrap, button classes and
 * Font Awesome icons so it looks like the rest of REDCap.
 */
(function () {
  'use strict';

  var CFG = window.ChartStudioConfig || {};
  var root = document.getElementById('ds-app');
  if (!root) return;
  var module = (CFG.jsObject || '').split('.').reduce(function (o, k) { return o ? o[k] : undefined; }, window);
  if (!module || typeof module.ajax !== 'function' || typeof window.Plotly === 'undefined') {
    root.textContent = 'ChArt Studio could not start (module object or Plotly missing).';
    return;
  }

  /* ================================================================== */
  /* Palettes and themes                                                 */
  /* ================================================================== */

  // Categorical palettes, each checked with the colour-vision validator (fixed order, never cycled).
  // Chart colour palettes. "safe" = passes the colour-vision validator (lightness band, chroma, and
  // colour-blind separation of neighbouring colours). Others are offered for style, with a warning.
  var PALETTES = {
    'default': { name: 'ChArt Studio', group: 'safe', safe: true, colors: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
      dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] },
    okabe: { name: 'Okabe-Ito', group: 'safe', safe: true, colors: ['#0072b2', '#e69f00', '#009e73', '#cc79a7', '#56b4e9', '#d55e00'] },
    redcap: { name: 'REDCap', group: 'safe', safe: true, colors: ['#337ab7', '#b03a2e', '#e09b1a', '#2e7d32', '#6f42c1', '#17a2b8'] },
    ggplot: { name: 'ggplot', group: 'safe', safe: true, colors: ['#f8766d', '#b79f00', '#00bfc4', '#00ba38', '#619cff', '#f564e3'] },
    dark2: { name: 'ColorBrewer Dark2', group: 'safe', safe: true, colors: ['#1b9e77', '#d95f02', '#7570b3', '#e7298a', '#66a61e', '#e6ab02'] },
    bold: { name: 'Bold (Set1)', group: 'safe', safe: true, colors: ['#e41a1c', '#377eb8', '#4daf4a', '#984ea3', '#ff7f00', '#a65628'] },
    tableau: { name: 'Tableau 10', group: 'popular', colors: ['#4e79a7', '#f28e2b', '#e15759', '#76b7b2', '#59a14f', '#edc948', '#b07aa1', '#ff9da7', '#9c755f', '#bab0ac'] },
    seaborn: { name: 'seaborn deep', group: 'popular', colors: ['#4c72b0', '#dd8452', '#55a868', '#c44e52', '#8172b3', '#937860', '#da8bc3', '#8c8c8c', '#ccb974', '#64b5cd'] },
    set2: { name: 'Soft (Set2)', group: 'popular', colors: ['#66c2a5', '#fc8d62', '#8da0cb', '#e78ac3', '#a6d854', '#ffd92f'] },
    pastel: { name: 'Pastel', group: 'popular', colors: ['#8dd3c7', '#bebada', '#fb8072', '#80b1d3', '#fdb462', '#b3de69'] },
    ocean: { name: 'Ocean', group: 'themed', colors: ['#023e8a', '#0096c7', '#2a9d8f', '#48cae4', '#264653', '#90e0ef'] },
    sunset: { name: 'Sunset', group: 'themed', colors: ['#7c1d6f', '#e34f6f', '#faa476', '#dc3977', '#f0746e', '#fcde9c'] },
    earth: { name: 'Earth', group: 'themed', colors: ['#8c510a', '#35978f', '#bf812d', '#01665e', '#dfc27d', '#543005'] },
    forest: { name: 'Forest', group: 'themed', colors: ['#2d6a4f', '#bc6c25', '#52b788', '#6d597a', '#dda15e', '#1b4332'] },
    neon: { name: 'Neon (for dark themes)', group: 'themed', colors: ['#00e5ff', '#ff4081', '#ffd740', '#69f0ae', '#b388ff', '#ff6e40'] },
    viridis: { name: 'Viridis', group: 'ordered', colors: ['#440154', '#414487', '#2a788e', '#22a884', '#7ad151', '#fde725'] },
    cividis: { name: 'Cividis', group: 'ordered', colors: ['#00204d', '#31446b', '#666970', '#958f78', '#cbba69', '#ffea46'] },
    blues: { name: 'Blues', group: 'ordered', colors: ['#0b3c5d', '#1d6fa5', '#4f9fd6', '#8cc4ec', '#c5e2f7'] }
  };
  var PALETTE_GROUPS = [['safe', 'Colour-blind safe'], ['popular', 'Popular'], ['themed', 'Themed'], ['ordered', 'Ordered (dark to light, for ranked groups)']];
  var STATUS = { complete: '#0aac23', unverified: '#fbb315', incomplete: '#dc3c3d', notStarted: '#c2c2c2' };
  var OTHER = '__other__';

  // Themes: page and card look plus their own chart colours (palette), so switching theme visibly changes the charts.
  var PRESETS = {
    clean: { name: 'Clean (default)', palette: 'default', pageBg: '#f6f7f9', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#191919', ink2: '#5f6368', line: '#e7e7e7', accent: '#257de0', radius: 12, shadow: 'soft', border: 'off', headerStyle: 'plain', font: 'system' },
    redcap: { name: 'REDCap classic', palette: 'redcap', pageBg: '#ffffff', cardBg: '#ffffff', headerBg: '#f0f0f0', ink: '#000000', ink2: '#555555', line: '#d4d4d4', accent: '#800000', radius: 4, shadow: 'none', border: 'on', headerStyle: 'band', font: 'inherit' },
    navy: { name: 'Navy', palette: 'tableau', pageBg: '#e8edf4', cardBg: '#ffffff', headerBg: '#1e3a5f', ink: '#16253a', ink2: '#52627a', line: '#d3dbe6', accent: '#1e3a5f', radius: 8, shadow: 'soft', border: 'off', headerStyle: 'band', font: 'system' },
    slate: { name: 'Slate', palette: 'dark2', pageBg: '#dfe5ee', cardBg: '#f8fafc', headerBg: '#e2e8f0', ink: '#1e293b', ink2: '#5b6b82', line: '#cbd5e1', accent: '#334155', radius: 10, shadow: 'soft', border: 'off', headerStyle: 'band', font: 'system' },
    paper: { name: 'Paper', palette: 'earth', pageBg: '#ede3d1', cardBg: '#fffaf0', headerBg: '#fffaf0', ink: '#2b2621', ink2: '#6b6157', line: '#e0d3bd', accent: '#8a5a2b', radius: 4, shadow: 'none', border: 'on', headerStyle: 'plain', font: 'serif' },
    ocean: { name: 'Ocean', palette: 'ocean', pageBg: '#cfeafa', pageBg2: '#e3faf3', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#0f2a3a', ink2: '#4a6476', line: '#d6e6ef', accent: '#0077b6', radius: 14, shadow: 'lifted', border: 'off', headerStyle: 'accent', font: 'humanist' },
    sunset: { name: 'Sunset', palette: 'sunset', pageBg: '#ffe8de', pageBg2: '#ffe0ef', cardBg: '#fffdfb', headerBg: '#fffdfb', ink: '#3b1f2b', ink2: '#7a5563', line: '#f3d9d6', accent: '#e34f6f', radius: 16, shadow: 'lifted', border: 'off', headerStyle: 'accent', font: 'geometric' },
    forest: { name: 'Forest', palette: 'forest', pageBg: '#e3ece1', cardBg: '#fbfdf8', headerBg: '#edf3ea', ink: '#1f2d1f', ink2: '#53624f', line: '#d3dfd0', accent: '#2d6a4f', radius: 8, shadow: 'soft', border: 'off', headerStyle: 'band', font: 'humanist' },
    pastel: { name: 'Pastel', palette: 'pastel', pageBg: '#fbf3fa', pageBg2: '#eef6ff', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#3a3350', ink2: '#77708f', line: '#ece6f3', accent: '#9b7bd4', radius: 18, shadow: 'soft', border: 'off', headerStyle: 'plain', font: 'geometric' },
    ggplot: { name: 'Grey panel (ggplot-style)', palette: 'ggplot', pageBg: '#f2f2f2', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#1a1a1a', ink2: '#4d4d4d', line: '#e0e0e0', accent: '#3366cc', radius: 4, shadow: 'soft', border: 'off', headerStyle: 'plain', font: 'system', plotBg: '#ebebeb', gridColor: '#ffffff' },
    seaborn: { name: 'Soft grid (seaborn-style)', palette: 'seaborn', pageBg: '#f7f7fb', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#262626', ink2: '#555555', line: '#e6e6ee', accent: '#4c72b0', radius: 8, shadow: 'soft', border: 'off', headerStyle: 'plain', font: 'system', plotBg: '#eaeaf2', gridColor: '#ffffff' },
    minimal: { name: 'Minimal white', palette: 'blues', pageBg: '#ffffff', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#111111', ink2: '#666666', line: '#ececec', accent: '#111111', radius: 0, shadow: 'none', border: 'on', headerStyle: 'plain', font: 'system', gridColor: 'rgba(0,0,0,0.05)' },
    presentation: { name: 'Presentation (large text)', palette: 'bold', pageBg: '#eef2f7', cardBg: '#ffffff', headerBg: '#ffffff', ink: '#14213d', ink2: '#4a5568', line: '#dde3ea', accent: '#2563eb', radius: 14, shadow: 'lifted', border: 'off', headerStyle: 'accent', font: 'system', fontSize: 14 },
    contrast: { name: 'High contrast', palette: 'okabe', pageBg: '#ffffff', cardBg: '#ffffff', headerBg: '#000000', ink: '#000000', ink2: '#1a1a1a', line: '#000000', accent: '#0047ab', radius: 0, shadow: 'none', border: 'on', headerStyle: 'band', font: 'system', gridColor: 'rgba(0,0,0,0.28)', fontSize: 13 },
    midnight: { name: 'Midnight (dark)', palette: 'neon', pageBg: '#0b1222', cardBg: '#1e293b', headerBg: '#1e293b', ink: '#e2e8f0', ink2: '#94a3b8', line: '#334155', accent: '#38bdf8', radius: 10, shadow: 'none', border: 'off', headerStyle: 'plain', font: 'system' },
    dark: { name: 'Dark', palette: 'default', pageBg: '#111111', cardBg: '#1b1b1b', headerBg: '#262626', ink: '#efefef', ink2: '#9c9c9c', line: '#303030', accent: '#338ced', radius: 6, shadow: 'none', border: 'on', headerStyle: 'band', font: 'system' }
  };
  var FONTS = {
    inherit: 'inherit',
    opensans: '"Open Sans", -apple-system, "Segoe UI", Roboto, Arial, sans-serif',
    system: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    humanist: '"Segoe UI", "Gill Sans", "Trebuchet MS", Calibri, "Open Sans", sans-serif',
    geometric: '"Century Gothic", Futura, "Avenir Next", Avenir, "Open Sans", sans-serif',
    serif: 'Georgia, "Iowan Old Style", "Palatino Linotype", "Book Antiqua", serif',
    mono: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace'
  };
  var PLOT_FONT = '"Open Sans", -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

  /** Resolved theme tokens for the active dashboard (CSS variables + Plotly colours). */
  var T = null;

  function luminance(hex) {
    var n = parseInt(hex.slice(1), 16);
    var c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function hexToRgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function resolveTheme(theme) {
    theme = theme || {};
    var base = PRESETS[theme.preset] || PRESETS.clean;
    var t = Object.assign({}, base);
    ['pageBg', 'pageBg2', 'cardBg', 'headerBg', 'accent'].forEach(function (k) { if (theme[k]) t[k] = theme[k]; });
    if (theme.radius !== undefined && theme.radius >= 0) t.radius = theme.radius;
    if (theme.shadow) t.shadow = theme.shadow;
    if (theme.border) t.border = theme.border;
    if (theme.headerStyle) t.headerStyle = theme.headerStyle;
    if (theme.font && theme.font !== 'inherit') t.font = theme.font;
    t.gap = theme.gap || (base === PRESETS.redcap ? 12 : 16);
    t.titleSize = theme.titleSize || 'md';
    t.gridlines = theme.gridlines !== false;
    t.density = theme.density || 'comfortable';
    t.dark = luminance(t.cardBg) < 0.25;
    if (theme.cardBg && (t.dark !== (luminance(base.cardBg) < 0.25))) {
      // Custom card colour flipped light/dark: pick readable inks automatically
      t.ink = t.dark ? '#efefef' : '#191919';
      t.ink2 = t.dark ? '#a3a3a3' : '#5f6368';
      t.line = t.dark ? '#3a3a3a' : '#e2e2e2';
      if (!theme.headerBg) t.headerBg = t.cardBg;
    }
    t.pageInk = luminance(t.pageBg) < 0.25 ? '#efefef' : '#191919';
    t.grid = t.gridlines ? (base.gridColor && !theme.cardBg ? base.gridColor : (t.dark ? hexToRgba('#ffffff', 0.09) : hexToRgba('#000000', 0.08))) : 'rgba(0,0,0,0)';
    t.plotBg = base.plotBg && !theme.cardBg ? base.plotBg : 'rgba(0,0,0,0)';
    t.fontSize = base.fontSize || 12;
    t.axis = t.dark ? hexToRgba('#ffffff', 0.25) : hexToRgba('#000000', 0.25);
    // Chart colours: an explicit choice, else the theme's own palette
    t.paletteKey = theme.palette || base.palette || 'default';
    var pal = t.paletteKey === 'custom'
      ? { colors: (theme.customColors || []).filter(function (c) { return /^#[0-9a-f]{6}$/i.test(c); }) }
      : (PALETTES[t.paletteKey] || PALETTES['default']);
    if (!pal.colors.length) pal = PALETTES['default'];
    t.series = t.dark && pal.dark ? pal.dark : pal.colors;
    t.seq = seqRamp(t.series[0], t.dark, t.cardBg);
    t.headInk = t.headerStyle === 'band' && luminance(t.headerBg) < 0.3 ? '#ffffff' : t.ink;
    t.other = t.dark ? '#6b6b6b' : '#a3a3a3';
    return t;
  }

  /** CSS variables for a theme (used on the dashboard and on cards with their own theme). */
  function themeVars(t) {
    return {
      '--ds-card': t.cardBg, '--ds-head': t.headerBg, '--ds-ink': t.ink, '--ds-ink-2': t.ink2, '--ds-line': t.line, '--ds-accent': t.accent,
      '--ds-accent-wash': hexToRgba(t.accent, t.dark ? 0.22 : 0.1), '--ds-radius': t.radius + 'px', '--ds-font': FONTS[t.font] || 'inherit',
      '--ds-shadow': { none: 'none', soft: '0 0 0 1px rgba(11,11,11,.06), 0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.08)', lifted: '0 6px 18px rgba(16,24,40,.12), 0 2px 4px rgba(16,24,40,.06)' }[t.shadow] || 'none',
      '--ds-border': t.border === 'off' ? '0' : '1px',
      '--ds-head-ink': t.headInk
    };
  }
  /** Dashboard theme; a chart may override it with its own theme and/or colour palette. */
  var TD = null;
  function themeFor(w) {
    if (!w || (!w.theme && !w.palette)) return TD || T;
    var d = (activeDashboard() && activeDashboard().theme) || {};
    var pal = w.palette ? { palette: w.palette, customColors: w.customColors } : (w.theme ? { palette: '' } : {});
    var spec = w.theme ? Object.assign({ preset: w.theme, font: d.font, gridlines: d.gridlines }, pal) : Object.assign({}, d, pal);
    return resolveTheme(spec);
  }
  /** Runs fn with T set to a chart's theme (the chart renderers all read T). */
  function withTheme(t, fn) { var saved = T; T = t; try { return fn(); } finally { T = saved; } }

  function mix(a, b, f) {
    var x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
    return '#' + [16, 8, 0].map(function (s) { var v = Math.round((x >> s & 255) * (1 - f) + (y >> s & 255) * f); return ('0' + v.toString(16)).slice(-2); }).join('');
  }
  /** One-hue ramp for heatmaps and choropleths, built from the palette's first colour. */
  function seqRamp(c, dark, surface) {
    if (dark) return [mix(c, surface, 0.8), mix(c, surface, 0.6), mix(c, surface, 0.4), mix(c, surface, 0.2), c, mix(c, '#ffffff', 0.25), mix(c, '#ffffff', 0.5), mix(c, '#ffffff', 0.72)];
    return [mix(c, '#ffffff', 0.92), mix(c, '#ffffff', 0.78), mix(c, '#ffffff', 0.58), mix(c, '#ffffff', 0.32), c, mix(c, '#000000', 0.2), mix(c, '#000000', 0.38), mix(c, '#000000', 0.55)];
  }

  function applyTheme(dash) {
    T = resolveTheme(dash && dash.theme);
    TD = T;
    var s = root.style;
    s.setProperty('--ds-page', T.pageBg2 ? 'linear-gradient(135deg,' + T.pageBg + ',' + T.pageBg2 + ')' : T.pageBg);
    s.setProperty('--ds-page-ink', T.pageInk);
    s.setProperty('--ds-card', T.cardBg);
    s.setProperty('--ds-head', T.headerBg);
    s.setProperty('--ds-ink', T.ink);
    s.setProperty('--ds-ink-2', T.ink2);
    s.setProperty('--ds-line', T.line);
    s.setProperty('--ds-accent', T.accent);
    s.setProperty('--ds-accent-wash', hexToRgba(T.accent, T.dark ? 0.22 : 0.1));
    s.setProperty('--ds-radius', T.radius + 'px');
    s.setProperty('--ds-gap', T.gap + 'px');
    s.setProperty('--ds-font', FONTS[T.font] || 'inherit');
    s.setProperty('--ds-shadow', { none: 'none', soft: '0 0 0 1px rgba(11,11,11,.06), 0 1px 2px rgba(16,24,40,.05), 0 1px 3px rgba(16,24,40,.08)', lifted: '0 6px 18px rgba(16,24,40,.12), 0 2px 4px rgba(16,24,40,.06)' }[T.shadow] || 'none');
    s.setProperty('--ds-border', T.border === 'off' ? '0' : '1px');
    s.setProperty('--ds-head-ink', T.headInk);
    root.dataset.headerStyle = T.headerStyle;
    root.dataset.titleSize = T.titleSize;
    root.dataset.density = T.density;
    root.classList.toggle('ds-dark', T.dark);
  }

  /* ================================================================== */
  /* Chart types                                                         */
  /* ================================================================== */

  var C = ['cat'], CM = ['cat', 'multi'], CMT = ['cat', 'multi', 'text'], CT = ['cat', 'text'], CX = ['cat', 'multi', 'text', 'num'];
  var N = ['num'], D = ['date'], ND = ['num', 'date'], ANY = ['cat', 'multi', 'text', 'num', 'date'];

  var MEASURES = [['count', 'Number of records'], ['percent', 'Percentage of records'], ['mean', 'Average (mean) of a number'], ['median', 'Median of a number'], ['sum', 'Total (sum) of a number']];
  var STATS = [['count', 'Number of records'], ['pct', 'Percentage meeting a condition'], ['mean', 'Average (mean)'], ['median', 'Median'], ['sum', 'Total (sum)'], ['min', 'Lowest'], ['max', 'Highest']];
  var INTERVALS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['quarter', 'Quarter'], ['year', 'Year']];
  var isStatMeasure = function (w) { return ['mean', 'median', 'sum'].indexOf(w.measure) >= 0; };

  // Each chart type: data controls (in order) and which appearance options apply.
  var TYPES = [
    { id: 'kpi', family: 'Basic', label: 'Number / gauge', icon: 'fa-hashtag', w: 3, h: 'sm',
      data: [
        { k: 'style', type: 'seg', label: 'Show as', options: [['number', 'Number'], ['gauge', 'Gauge'], ['bullet', 'Bullet']] },
        { k: 'stat', type: 'select', label: 'Statistic', options: STATS, rebuild: true },
        { k: 'field', type: 'field', label: 'Of field', kinds: N, when: function (w) { return ['count', 'pct'].indexOf(w.stat) < 0; } },
        { k: 'field', type: 'field', label: 'Only records with a value in', kinds: ANY, optional: 'Any record', when: function (w) { return ['count', 'pct'].indexOf(w.stat) >= 0; } },
        { k: 'target', type: 'text', label: 'Target (optional)', hint: 'Shows progress toward a goal, e.g. 400 records or 95%.' },
        { k: 'dateField', type: 'field', label: 'Trend over time by', kinds: D, optional: 'No trend line', hint: 'Adds a sparkline and the change between the last two complete periods.', when: function (w) { return w.stat !== 'pct'; }, rebuild: true },
        { k: 'interval', type: 'select', label: 'Trend period', options: INTERVALS, when: function (w) { return !!w.dateField && w.stat !== 'pct'; } }
      ],
      style: ['decimals', 'prefix', 'suffix', 'color'] },
    { id: 'bar', family: 'Basic', label: 'Bar / column', icon: 'fa-chart-column', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Categories from', kinds: CX, rebuild: true, hint: 'Number fields are grouped into equal ranges.' },
        { k: 'binWidth', type: 'text', label: 'Range width', hint: 'e.g. 10 for 0-9, 10-19, ... Leave blank for automatic.', when: function (w) { return fieldKind(w.field) === 'num'; } },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: CM, optional: 'Nothing (one colour)', rebuild: true },
        { k: 'measure', type: 'select', label: 'Bar length shows', options: MEASURES, rebuild: true },
        { k: 'valueField', type: 'field', label: 'Number field', kinds: N, when: isStatMeasure },
        { k: 'errorBars', type: 'select', label: 'Error bars', options: [['none', 'None'], ['sd', 'Standard deviation'], ['se', 'Standard error'], ['ci95', '95% confidence interval']], when: function (w) { return w.measure === 'mean'; } },
        { k: 'orientation', type: 'seg', label: 'Direction', options: [['v', 'Columns'], ['h', 'Bars']] },
        { k: 'barmode', type: 'seg', label: 'Series', options: [['stack', 'Stacked'], ['group', 'Side by side'], ['percent', '100% stacked']], when: function (w) { return !!w.groupBy; } },
        { k: 'sort', type: 'select', label: 'Order', options: [['choice', 'As coded'], ['desc', 'Largest first'], ['asc', 'Smallest first'], ['label', 'Alphabetical']] }
      ],
      style: ['color', 'showValues', 'legend', 'xTitle', 'yTitle', 'yMin', 'yMax', 'logY', 'target', 'decimals', 'suffix'] },
    { id: 'line', family: 'Basic', label: 'Line / area (over time)', icon: 'fa-chart-line', w: 6, h: 'md',
      data: [
        { k: 'dateField', type: 'field', label: 'Date field', kinds: D },
        { k: 'interval', type: 'select', label: 'Group dates by', options: INTERVALS },
        { k: 'measure', type: 'select', label: 'Values', options: [['count', 'Number of records'], ['mean', 'Average of a number'], ['median', 'Median of a number'], ['sum', 'Total of a number']], rebuild: true },
        { k: 'valueField', type: 'field', label: 'Number field', kinds: N, when: isStatMeasure },
        { k: 'cumulative', type: 'check', label: 'Running total', when: function (w) { return w.measure === 'count'; } },
        { k: 'rolling', type: 'select', label: 'Smoothing', options: [[0, 'None'], [3, '3-period moving average'], [6, '6-period moving average'], [12, '12-period moving average']] },
        { k: 'groupBy', type: 'field', label: 'Separate lines for', kinds: CM, optional: 'Nothing (one line)', rebuild: true },
        { k: 'style', type: 'select', label: 'Style', options: [['line', 'Line'], ['spline', 'Smooth line'], ['step', 'Steps'], ['area', 'Filled area'], ['stacked', 'Stacked area'], ['stacked100', '100% stacked area'], ['columns', 'Columns']] }
      ],
      style: ['color', 'legend', 'xTitle', 'yTitle', 'yMin', 'yMax', 'logY', 'target', 'rangeslider', 'showValues', 'decimals', 'suffix'] },
    { id: 'pie', family: 'Basic', label: 'Pie / donut', icon: 'fa-chart-pie', w: 4, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Slices from', kinds: CMT, hint: 'Up to 7 slices; the rest are grouped as Other.' },
        { k: 'style', type: 'seg', label: 'Shape', options: [['donut', 'Donut'], ['pie', 'Pie']] },
        { k: 'sort', type: 'select', label: 'Order', options: [['choice', 'As coded'], ['desc', 'Largest first']] }
      ],
      style: ['legend', 'showValues'] },
    { id: 'scatter', family: 'Basic', label: 'Scatter / bubble', icon: 'fa-braille', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'X axis', kinds: ND },
        { k: 'yField', type: 'field', label: 'Y axis', kinds: N },
        { k: 'sizeField', type: 'field', label: 'Bubble size', kinds: N, optional: 'Same size (scatter)' },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: C, optional: 'One colour' },
        { k: 'trendline', type: 'check', label: 'Add a trend line (least squares) with r and R²' }
      ],
      style: ['color', 'legend', 'xTitle', 'yTitle', 'yMin', 'yMax', 'logY'] },
    { id: 'table', family: 'Basic', label: 'Table / cross-tab', icon: 'fa-table', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Rows from', kinds: CX, rebuild: true },
        { k: 'binWidth', type: 'text', label: 'Range width', when: function (w) { return fieldKind(w.field) === 'num'; } },
        { k: 'groupBy', type: 'field', label: 'Columns from', kinds: CM, optional: 'Nothing (counts only)' },
        { k: 'sort', type: 'select', label: 'Order', options: [['choice', 'As coded'], ['desc', 'Largest first'], ['asc', 'Smallest first'], ['label', 'Alphabetical']] }
      ],
      style: ['showValues'] },

    { id: 'histogram', family: 'Statistics', label: 'Histogram', icon: 'fa-chart-simple', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Number field', kinds: N },
        { k: 'groupBy', type: 'field', label: 'Overlay groups', kinds: CM, optional: 'Nothing (one histogram)' },
        { k: 'bins', type: 'select', label: 'Number of bars', options: [[0, 'Automatic'], [5, '5'], [10, '10'], [20, '20'], [30, '30'], [50, '50']] },
        { k: 'binWidth', type: 'text', label: 'Or bar width', hint: 'e.g. 5 for 0-4, 5-9, ...' },
        { k: 'showMean', type: 'check', label: 'Mark the mean (the median is always marked)' }
      ],
      style: ['color', 'legend', 'xTitle', 'yTitle'] },
    { id: 'box', family: 'Statistics', label: 'Box plot', icon: 'fa-grip-lines-vertical', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Number field', kinds: N },
        { k: 'groupBy', type: 'field', label: 'Compare groups by', kinds: CM, optional: 'Nothing (one box)' },
        { k: 'orientation', type: 'seg', label: 'Direction', options: [['v', 'Vertical'], ['h', 'Horizontal']] },
        { k: 'showMean', type: 'check', label: 'Show the mean (dashed)' }
      ],
      style: ['color', 'xTitle', 'yTitle', 'yMin', 'yMax', 'target'] },
    { id: 'violin', family: 'Statistics', label: 'Violin', icon: 'fa-guitar', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Number field', kinds: N },
        { k: 'groupBy', type: 'field', label: 'Compare groups by', kinds: C, optional: 'Nothing (one violin)' },
        { k: 'showMean', type: 'check', label: 'Show the mean line' }
      ],
      style: ['color', 'xTitle', 'yTitle', 'yMin', 'yMax'] },
    { id: 'density2d', family: 'Statistics', label: '2D histogram / contour', icon: 'fa-border-all', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'X axis', kinds: N },
        { k: 'yField', type: 'field', label: 'Y axis', kinds: N },
        { k: 'valueField', type: 'field', label: 'Colour shows', kinds: N, optional: 'Number of records' },
        { k: 'style', type: 'seg', label: 'Style', options: [['heatmap', 'Grid'], ['contour', 'Contour'], ['surface', '3D surface']] },
        { k: 'bins', type: 'select', label: 'Grid size', options: [[0, 'Automatic (20)'], [10, '10'], [15, '15'], [30, '30'], [40, '40']] }
      ],
      style: ['xTitle', 'yTitle'] },
    { id: 'splom', family: 'Statistics', label: 'Scatter matrix', icon: 'fa-table-cells-large', w: 8, h: 'lg',
      data: [
        { k: 'fields', type: 'fields', label: 'Number fields (2 to 6)', kinds: N, min: 2, max: 6 },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: C, optional: 'One colour' }
      ],
      style: ['legend'] },
    { id: 'parcoords', family: 'Statistics', label: 'Parallel coordinates', icon: 'fa-bars-staggered', w: 8, h: 'md',
      data: [
        { k: 'fields', type: 'fields', label: 'Number fields (2 to 8)', kinds: N, min: 2, max: 8 },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: C, optional: 'Colour by the first field' }
      ],
      style: [] },
    { id: 'heatmap', family: 'Statistics', label: 'Heatmap (two categories)', icon: 'fa-table-cells', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Rows from', kinds: CX },
        { k: 'groupBy', type: 'field', label: 'Columns from', kinds: CX },
        { k: 'measure', type: 'select', label: 'Colour shows', options: [['count', 'Number of records'], ['percent', 'Row percentage'], ['mean', 'Average of a number'], ['median', 'Median of a number']], rebuild: true },
        { k: 'valueField', type: 'field', label: 'Number field', kinds: N, when: isStatMeasure }
      ],
      style: ['showValues', 'xTitle', 'yTitle', 'decimals'] },

    { id: 'hierarchy', family: 'Part of a whole & flow', label: 'Treemap / sunburst / icicle', icon: 'fa-sitemap', w: 6, h: 'md',
      data: [
        { k: 'style', type: 'seg', label: 'Shape', options: [['treemap', 'Treemap'], ['sunburst', 'Sunburst'], ['icicle', 'Icicle']] },
        { k: 'field', type: 'field', label: 'First level', kinds: CMT },
        { k: 'groupBy', type: 'field', label: 'Second level', kinds: CMT, optional: 'None', rebuild: true },
        { k: 'field3', type: 'field', label: 'Third level', kinds: CMT, optional: 'None', when: function (w) { return !!w.groupBy; } }
      ],
      style: [] },
    { id: 'sankey', family: 'Part of a whole & flow', label: 'Sankey (flow)', icon: 'fa-shuffle', w: 8, h: 'md',
      data: [{ k: 'fields', type: 'fields', label: 'Stages, in order (2 to 5 category fields)', kinds: CMT, min: 2, max: 5, hint: 'e.g. Diagnosis → Severity → Outcome' }],
      style: [] },
    { id: 'funnel', family: 'Part of a whole & flow', label: 'Funnel', icon: 'fa-filter', w: 6, h: 'md',
      data: [
        { k: 'style', type: 'seg', label: 'Shape', options: [['funnel', 'Funnel'], ['funnelarea', 'Funnel area']] },
        { k: 'steps', type: 'steps', label: 'Steps (each counts the records matching its logic)', signs: false }
      ],
      style: ['color'] },
    { id: 'waterfall', family: 'Part of a whole & flow', label: 'Waterfall', icon: 'fa-stairs', w: 6, h: 'md',
      data: [{ k: 'steps', type: 'steps', label: 'Steps: "=" starts from a count, "+"/"−" add or remove records', signs: true }],
      style: ['yTitle'] },
    { id: 'pyramid', family: 'Part of a whole & flow', label: 'Population pyramid', icon: 'fa-people-arrows', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Bands from (e.g. age)', kinds: CX, rebuild: true },
        { k: 'binWidth', type: 'text', label: 'Band width', hint: 'e.g. 10 for 10-year age bands', when: function (w) { return fieldKind(w.field) === 'num'; } },
        { k: 'groupBy', type: 'field', label: 'Left / right split (e.g. sex)', kinds: C, hint: 'The first two categories are used.' }
      ],
      style: ['legend', 'xTitle'] },

    { id: 'gantt', family: 'Time & specialised', label: 'Timeline (Gantt)', icon: 'fa-bars-progress', w: 6, h: 'md',
      data: [
        { k: 'groupBy', type: 'field', label: 'One bar per', kinds: CMT },
        { k: 'dateField', type: 'field', label: 'Start date', kinds: D },
        { k: 'endField', type: 'field', label: 'End date', kinds: D, optional: 'Same as start date' },
        { k: 'sort', type: 'select', label: 'Order', options: [['choice', 'As coded'], ['desc', 'By start date']] }
      ],
      style: ['color'] },
    { id: 'radar', family: 'Time & specialised', label: 'Radar (spider)', icon: 'fa-bullseye', w: 6, h: 'md',
      data: [
        { k: 'fields', type: 'fields', label: 'Number fields (3 to 8 axes)', kinds: N, min: 3, max: 8 },
        { k: 'measure', type: 'select', label: 'Value', options: [['mean', 'Average'], ['median', 'Median'], ['sum', 'Total']] },
        { k: 'groupBy', type: 'field', label: 'One shape per', kinds: C, optional: 'All records (one shape)' },
        { k: 'normalize', type: 'check', label: 'Scale each axis to its largest value (compare shapes, not units)' }
      ],
      style: ['legend'] },
    { id: 'polarbar', family: 'Time & specialised', label: 'Polar bar (rose)', icon: 'fa-compass', w: 6, h: 'md',
      data: [
        { k: 'field', type: 'field', label: 'Directions / categories from', kinds: CX },
        { k: 'groupBy', type: 'field', label: 'Stack by', kinds: CM, optional: 'Nothing' }
      ],
      style: ['legend'] },
    { id: 'scatter3d', family: 'Time & specialised', label: '3D scatter', icon: 'fa-cube', w: 6, h: 'lg',
      data: [
        { k: 'field', type: 'field', label: 'X axis', kinds: N },
        { k: 'yField', type: 'field', label: 'Y axis', kinds: N },
        { k: 'zField', type: 'field', label: 'Z axis', kinds: N },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: C, optional: 'One colour' }
      ],
      style: ['color', 'legend'] },

    { id: 'map', family: 'Maps', label: 'Point / density map', icon: 'fa-map-location-dot', w: 6, h: 'lg',
      data: [
        { k: 'latField', type: 'field', label: 'Latitude field', kinds: N, optional: 'None (show map layers only)' },
        { k: 'lonField', type: 'field', label: 'Longitude field', kinds: N, optional: 'None (show map layers only)' },
        { k: 'groupBy', type: 'field', label: 'Colour by', kinds: C, optional: 'One colour' },
        { k: 'style', type: 'select', label: 'Map', options: [['bubbles', 'Bubbles on outline map (offline)'], ['street', 'Bubbles on street map (online)'], ['density', 'Heat map on street map (online)']] },
        { k: 'precision', type: 'select', label: 'Location detail', options: [[0, 'About 100 km'], [1, 'About 10 km'], [2, 'About 1 km']], hint: 'Nearby records are combined into one circle. Coarser is safer for privacy.' },
        { k: 'overlays', type: 'overlays', label: 'Map layers on top (boundaries, facilities\u2026)' }
      ],
      style: ['color', 'legend'] },
    { id: 'choropleth', family: 'Maps', label: 'Choropleth (shaded areas)', icon: 'fa-map', w: 6, h: 'lg',
      data: [
        { k: 'geo', type: 'geo', label: 'Boundaries', rebuild: true },
        { k: 'geoKey', type: 'geokey', label: 'Area names are in property', when: function (w) { return /^(layer|custom):/.test(w.geo); } },
        { k: 'field', type: 'field', label: 'Area field', kinds: CT, hint: 'Its labels (or codes) must match the area names in the boundaries.' },
        { k: 'geoMatch', type: 'select', label: 'Match areas by', options: [['label', 'Choice label'], ['code', 'Choice code'], ['iso3', 'ISO-3 country code (world maps)']] },
        { k: 'measure', type: 'select', label: 'Colour shows', options: [['count', 'Number of records'], ['mean', 'Average of a number'], ['median', 'Median of a number']], rebuild: true },
        { k: 'valueField', type: 'field', label: 'Number field', kinds: N, when: isStatMeasure },
        { k: 'overlays', type: 'overlays', label: 'Map layers on top (boundaries, facilities\u2026)' }
      ],
      style: ['decimals'] },

    { id: 'status', family: 'REDCap', label: 'Form completion', icon: 'fa-list-check', w: 6, h: 'md', data: [], style: [] },
    { id: 'text', family: 'REDCap', label: 'Text / heading', icon: 'fa-font', w: 12, h: 'xs',
      data: [{ k: 'text', type: 'prose', label: 'Text', hint: 'Use # for a heading, - for bullets and **double asterisks** for bold.' }], style: [] }
  ];
  var TYPE = {};
  TYPES.forEach(function (t) { TYPE[t.id] = t; });

  /* ================================================================== */
  /* State                                                               */
  /* ================================================================== */

  var state = {
    boot: null, fieldMap: {}, current: null, mode: 'view', draft: null, dirty: false,
    filters: { dag: '', event: '', from: '', to: '', dateField: '', cross: [] },
    results: {}, meta: null, tableView: {}, seq: 0, timer: null, loading: false, geoCache: {}
  };

  /* ================================================================== */
  /* Helpers                                                             */
  /* ================================================================== */

  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') el.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'disabled' || k === 'selected') el[k] = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, child) {
    if (child === null || child === undefined || child === false) return;
    if (Array.isArray(child)) { child.forEach(function (c) { append(el, c); }); return; }
    el.appendChild(typeof child === 'string' || typeof child === 'number' ? document.createTextNode(String(child)) : child);
  }
  function fa(name, extra) { return h('i', { class: 'fas ' + name + (extra ? ' ' + extra : ''), 'aria-hidden': 'true' }); }
  /** REDCap-style button: kind = defaultrc | rcgreen | primaryrc | rcred | link */
  function btn(label, opts) {
    opts = opts || {};
    return h('button', { type: 'button', class: 'btn btn-xs btn-' + (opts.kind || 'defaultrc') + ' ds-btn' + (opts.cls ? ' ' + opts.cls : ''),
      onclick: opts.onclick, disabled: opts.disabled, title: opts.title, 'aria-label': opts.aria },
      opts.icon ? fa(opts.icon) : null, label ? ' ' + label : null);
  }
  function iconBtn(icon, label, onclick, on) {
    return h('button', { type: 'button', class: 'ds-icon-btn' + (on ? ' is-on' : ''), title: label, 'aria-label': label, onclick: onclick }, fa(icon));
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function newId() {
    var a = new Uint8Array(6);
    window.crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function debounce(fn, ms) { var t; return function () { var a = arguments; clearTimeout(t); t = setTimeout(function () { fn.apply(null, a); }, ms); }; }
  function truncate(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function escapeHover(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }

  var nf0 = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  function fmt(v, decimals) {
    if (v === null || v === undefined || isNaN(v)) return '–';
    if (decimals === undefined) decimals = Math.abs(v) < 10 && v % 1 !== 0 ? 2 : (v % 1 !== 0 ? 1 : 0);
    return new Intl.NumberFormat(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
  }
  function compact(v) {
    if (v === null || v === undefined) return '–';
    if (Math.abs(v) < 100000) return nf0.format(v);
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v);
  }
  /** Units read better with a space ("33 days", "37 \u00b0C"); percentages don't ("95%"). */
  function unit(s) { s = s || ''; return s && !/^[%\s]/.test(s) ? ' ' + s : s; }
  function suppressedLabel() { return '<' + (state.boot ? state.boot.minCell : ''); }
  function slug(s) { return String(s || 'chart').replace(/[^a-z0-9]+/gi, '_').slice(0, 60); }

  function toast(msg, isError) {
    var t = h('div', { class: 'ds-toast' + (isError ? ' is-error' : ''), role: 'status' }, fa(isError ? 'fa-circle-exclamation' : 'fa-circle-check'), ' ', msg);
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, isError ? 7000 : 3500);
  }

  function api(action, payload) {
    return Promise.resolve(module.ajax(action, payload || {})).then(function (res) {
      if (!res || res.ok !== true) {
        var err = new Error((res && res.error) || 'The request failed.');
        err.conflict = !!(res && res.conflict);
        throw err;
      }
      return res.data;
    });
  }

  function activeDashboard() { return state.mode === 'edit' ? state.draft : state.current; }
  function field(name) { return state.fieldMap[name] || null; }
  function fieldLabel(name) { var f = field(name); return f ? f.label : name; }
  function fieldKind(name) { var f = field(name); return f ? f.kind : null; }

  /** Project fields plus the active dashboard's calculated fields, for pickers and labels. */
  function rebuildFieldMap() {
    state.fieldMap = {};
    state.boot.fields.forEach(function (f) { state.fieldMap[f.name] = f; });
    var d = activeDashboard();
    ((d && d.calcs) || []).forEach(function (c) {
      var entry = { name: c.name, label: c.label || c.name, form: '__calc', kind: c.type === 'formula' ? 'num' : 'cat', type: 'calc', identifier: false, allowed: true, choices: {} };
      if (c.type === 'bins') entry.choices = binLabels(c.cuts, c.labels);
      if (c.type === 'recode') {
        (c.groups || []).forEach(function (g, i) { entry.choices[String(i + 1)] = g.label; });
        if (c.otherLabel) entry.choices['99'] = c.otherLabel;
      }
      state.fieldMap[c.name] = entry;
    });
  }
  function binLabels(cutsStr, custom) {
    var cuts = String(cutsStr || '').split(/[\s;,]+/).filter(function (x) { return x !== '' && !isNaN(x); }).map(Number)
      .filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    var out = {};
    if (!cuts.length) return out;
    out['1'] = '<' + cuts[0];
    for (var i = 0; i < cuts.length - 1; i++) out[String(i + 2)] = cuts[i] + ' to <' + cuts[i + 1];
    out[String(cuts.length + 1)] = '≥' + cuts[cuts.length - 1];
    var list = String(custom || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    if (list.length === Object.keys(out).length) Object.keys(out).forEach(function (k, i) { out[k] = list[i]; });
    return out;
  }

  /* ================================================================== */
  /* Start                                                               */
  /* ================================================================== */

  api('bootstrap').then(function (data) {
    state.boot = data;
    var wanted = (location.hash.match(/dashboard=([a-z0-9]+)/) || [])[1];
    state.current = data.dashboards.filter(function (d) { return d.id === wanted; })[0] || data.dashboards[0] || null;
    renderApp();
  }).catch(function (err) {
    root.replaceChildren(h('div', { class: 'red', style: 'max-width:720px' }, fa('fa-circle-exclamation'), ' ChArt Studio could not load: ', err.message));
  });

  window.addEventListener('beforeunload', function (e) {
    if (state.mode === 'edit' && state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', function () {
    var d = activeDashboard();
    if (!document.hidden && state.mode === 'view' && d && d.refresh) fetchResults();
  });
  document.addEventListener('click', function () {
    document.querySelectorAll('.ds-menu.is-open').forEach(function (m) { m.classList.remove('is-open'); });
  });
  // Links such as ...#dashboard=abc123 switch dashboards without a page reload
  window.addEventListener('hashchange', function () {
    if (!state.boot || state.mode !== 'view') return;
    var id = (location.hash.match(/dashboard=([a-z0-9]+)/) || [])[1];
    var d = state.boot.dashboards.filter(function (x) { return x.id === id; })[0];
    if (d && (!state.current || d.id !== state.current.id)) {
      state.current = d; state.results = {}; state.tableView = {}; state.filters.cross = [];
      renderApp();
    }
  });

  /* ================================================================== */
  /* Layout                                                              */
  /* ================================================================== */

  function renderApp() {
    clearTimeout(state.timer);
    rebuildFieldMap();
    root.replaceChildren();
    var dash = activeDashboard();
    applyTheme(dash);
    root.appendChild(h('div', { class: 'projhdr ds-projhdr' },
      CFG.logoUrl ? h('img', { src: CFG.logoUrl, alt: '', class: 'ds-logo', width: '22', height: '22' }) : fa('fa-chart-pie'),
      h('span', { class: 'ds-brand' }, 'Ch', h('span', { class: 'ds-brand-art', text: 'Art' }), ' Studio'),
      h('span', { class: 'ds-tagline', text: 'Dashboard & Data Visualisation Builder' }),
      state.boot.inGroup ? h('span', { class: 'ds-dag-note' }, fa('fa-users'), ' ' + state.boot.inGroup) : null));
    if (!dash) { root.appendChild(renderEmpty()); return; }
    if (dash.id && window.history && history.replaceState) history.replaceState(null, '', '#dashboard=' + dash.id);
    root.classList.toggle('ds-editing', state.mode === 'edit');

    root.appendChild(renderToolbar(dash));
    var panel = h('div', { class: 'ds-panel', id: 'ds-panel' });
    panel.appendChild(h('div', { class: 'ds-panel-head' },
      h('h2', { class: 'ds-title', text: dash.title || 'Untitled dashboard' }),
      dash.description ? h('p', { class: 'ds-desc', text: dash.description }) : null));
    panel.appendChild(renderFilterBar(dash));
    panel.appendChild(h('div', { class: 'ds-grid', id: 'ds-grid' }));
    root.appendChild(panel);
    buildGrid();
    fetchResults();
  }

  function renderEmpty() {
    var canDesign = state.boot.canDesign;
    return h('div', { class: 'ds-empty' },
      h('div', { class: 'ds-empty-icon' }, fa('fa-chart-pie')),
      h('div', { class: 'ds-empty-tag', text: 'Build. Visualise. Discover.' }),
      h('h3', { text: 'No dashboards yet' }),
      h('p', { text: canDesign
        ? 'Start from an automatic overview of this project, or build one chart at a time. Charts always show the latest data.'
        : 'Nobody has made a dashboard for this project yet. Ask a user with Project Design rights to create one.' }),
      canDesign ? h('div', { class: 'ds-actions' },
        btn('Create from my project', { kind: 'rcgreen', icon: 'fa-wand-magic-sparkles', onclick: autogenerate }),
        btn('Start blank', { icon: 'fa-plus', onclick: newDashboard }),
        btn('Import', { icon: 'fa-file-import', onclick: importDashboard })) : null,
      h('p', { class: 'ds-empty-manual' }, fa('fa-book-open'), ' New to ChArt Studio? ', h('a', { href: CFG.manualUrl, target: '_blank', rel: 'noopener', text: 'Read the step-by-step user manual' })));
  }

  function renderToolbar(dash) {
    var list = state.boot.dashboards;
    var bar = h('div', { class: 'ds-toolbar' });
    if (state.mode === 'edit') {
      append(bar, [
        h('span', { class: 'ds-edit-label' }, fa('fa-pen-to-square'), state.draft.id ? ' Editing - drag charts to reorder' : ' New dashboard - not saved yet'),
        btn('Add chart', { kind: 'primaryrc', icon: 'fa-plus', onclick: function () { openWidgetEditor(null); } }),
        btn('Theme', { icon: 'fa-palette', onclick: function () { openDashboardSettings('appearance'); } }),
        btn('Settings', { icon: 'fa-sliders', onclick: function () { openDashboardSettings('general'); } }),
        btn('Calculated fields', { icon: 'fa-calculator', onclick: function () { openDashboardSettings('calcs'); } }),
        state.draft.id ? btn('History', { icon: 'fa-clock-rotate-left', onclick: openHistory }) : null,
        btn('', { icon: 'fa-circle-question', title: 'User manual', aria: 'Open the user manual', onclick: openManual }),
        h('span', { class: 'ds-spacer' }),
        btn('Cancel', { onclick: cancelEdit }),
        btn('Save', { kind: 'rcgreen', icon: 'fa-floppy-disk', onclick: function () { saveDraft(false); } })
      ]);
      return bar;
    }
    if (list.length > 1) {
      var sel = h('select', { class: 'form-select form-select-sm ds-switcher', 'aria-label': 'Choose a dashboard', onchange: function () {
        state.current = list.filter(function (d) { return d.id === sel.value; })[0];
        state.results = {}; state.tableView = {}; state.filters.cross = [];
        renderApp();
      } });
      list.forEach(function (d) { sel.appendChild(h('option', { value: d.id, selected: d.id === dash.id, text: d.title })); });
      append(bar, [h('label', { class: 'ds-switch-label', text: 'Dashboard:' }), sel]);
    }
    append(bar, h('span', { class: 'ds-spacer' }));
    append(bar, btn('User manual', { icon: 'fa-book-open', title: 'Open the ChArt Studio user manual', onclick: openManual }));
    append(bar, btn('Present', { icon: 'fa-expand', title: 'Full-screen presentation mode', onclick: presentMode }));
    append(bar, btn('Print / PDF', { icon: 'fa-print', onclick: function () { window.print(); } }));
    if (state.boot.canDesign) {
      append(bar, btn('Edit', { kind: 'primaryrc', icon: 'fa-pencil', onclick: startEdit }));
      append(bar, moreMenu());
    }
    return bar;
  }

  function moreMenu() {
    var menu = h('div', { class: 'ds-menu' });
    var list = h('div', { class: 'dropdown-menu ds-menu-list', role: 'menu' });
    function item(label, icon, fn, danger) {
      return h('button', { type: 'button', class: 'dropdown-item' + (danger ? ' text-danger' : ''), role: 'menuitem', onclick: function () { menu.classList.remove('is-open'); fn(); } }, fa(icon, 'fa-fw'), ' ' + label);
    }
    append(list, [
      item('New blank dashboard', 'fa-plus', newDashboard),
      item('New from my project', 'fa-wand-magic-sparkles', autogenerate),
      item('Duplicate this dashboard', 'fa-copy', duplicateDashboard),
      h('div', { class: 'dropdown-divider' }),
      item('Export definition (JSON)', 'fa-file-export', exportDashboard),
      item('Import definition', 'fa-file-import', importDashboard),
      h('div', { class: 'dropdown-divider' }),
      item('Delete this dashboard', 'fa-trash-can', deleteDashboard, true)
    ]);
    var toggle = h('button', { type: 'button', class: 'btn btn-xs btn-defaultrc ds-btn', 'aria-haspopup': 'menu', 'aria-label': 'More actions', onclick: function (e) {
      e.stopPropagation();
      menu.classList.toggle('is-open');
    } }, fa('fa-ellipsis'));
    append(menu, [toggle, list]);
    return menu;
  }

  function renderFilterBar(dash) {
    var bar = h('div', { class: 'ds-filterbar' });
    var b = state.boot;
    var changed = function () { fetchResults(); };
    if (dash.dagFilter && b.groups.length) {
      var dag = h('select', { id: 'ds-f-dag', class: 'form-select form-select-sm', onchange: function () { state.filters.dag = dag.value; changed(); } },
        h('option', { value: '', text: 'All groups' }));
      b.groups.forEach(function (g) { dag.appendChild(h('option', { value: String(g.id), selected: state.filters.dag === String(g.id), text: g.label })); });
      bar.appendChild(h('div', { class: 'ds-filter' }, h('label', { for: 'ds-f-dag', text: 'Data access group' }), dag));
    }
    if (dash.eventFilter && b.longitudinal && b.events.length) {
      var ev = h('select', { id: 'ds-f-event', class: 'form-select form-select-sm', onchange: function () { state.filters.event = ev.value; changed(); } },
        h('option', { value: '', text: 'All events' }));
      b.events.forEach(function (e) { ev.appendChild(h('option', { value: String(e.id), selected: state.filters.event === String(e.id), text: e.label })); });
      bar.appendChild(h('div', { class: 'ds-filter' }, h('label', { for: 'ds-f-event', text: 'Event' }), ev));
    }
    var dates = [dash.dateFilterField].concat(dash.dateFilterFields || []).filter(function (n, i, a) { return n && a.indexOf(n) === i && field(n); });
    if (dates.length) {
      if (dates.indexOf(state.filters.dateField) < 0) state.filters.dateField = dates[0];
      if (dates.length > 1) {
        var ds = h('select', { id: 'ds-f-datefield', class: 'form-select form-select-sm', onchange: function () { state.filters.dateField = ds.value; if (state.filters.from || state.filters.to) changed(); } });
        dates.forEach(function (n) { ds.appendChild(h('option', { value: n, selected: n === state.filters.dateField, text: truncate(fieldLabel(n), 40) })); });
        bar.appendChild(h('div', { class: 'ds-filter' }, h('label', { for: 'ds-f-datefield', text: 'Date' }), ds));
      }
      var from = h('input', { type: 'date', id: 'ds-f-from', class: 'form-control form-control-sm', value: state.filters.from, onchange: function () { state.filters.from = from.value; changed(); } });
      var to = h('input', { type: 'date', id: 'ds-f-to', class: 'form-control form-control-sm', value: state.filters.to, onchange: function () { state.filters.to = to.value; changed(); } });
      bar.appendChild(h('div', { class: 'ds-filter' }, h('label', { for: 'ds-f-from', text: dates.length > 1 ? 'From' : truncate(fieldLabel(dates[0]), 30) + ' from' }), from));
      bar.appendChild(h('div', { class: 'ds-filter' }, h('label', { for: 'ds-f-to', text: 'to' }), to));
    }
    var chips = h('div', { class: 'ds-chips', id: 'ds-chips' });
    bar.appendChild(chips);
    bar.appendChild(h('span', { class: 'ds-spacer' }));
    bar.appendChild(h('div', { class: 'ds-status', id: 'ds-status' }));
    bar.appendChild(btn('Refresh', { icon: 'fa-rotate', title: 'Reload every chart with the latest data now', onclick: function () { fetchResults(true); } }));
    renderChips(chips);
    return bar;
  }

  function renderChips(el) {
    el = el || document.getElementById('ds-chips');
    if (!el) return;
    el.replaceChildren();
    if (!state.filters.cross.length) {
      if (activeDashboard().crossFilter) el.appendChild(h('span', { class: 'ds-hint-inline' }, fa('fa-hand-pointer'), ' Click a bar or slice to filter every chart'));
      return;
    }
    state.filters.cross.forEach(function (x, i) {
      el.appendChild(h('span', { class: 'ds-chip' }, fa('fa-filter'), ' ' + truncate(fieldLabel(x.field), 28) + ': ', h('b', { text: truncate(x.label, 30) }),
        h('button', { type: 'button', class: 'ds-chip-x', 'aria-label': 'Remove filter', onclick: function () { state.filters.cross.splice(i, 1); renderChips(); fetchResults(); } }, fa('fa-xmark'))));
    });
    if (state.filters.cross.length > 1) {
      el.appendChild(h('button', { type: 'button', class: 'btn btn-link btn-xs', onclick: function () { state.filters.cross = []; renderChips(); fetchResults(); } }, 'Clear all'));
    }
  }

  function toggleCross(fieldName, code, label) {
    var d = activeDashboard();
    if (!d.crossFilter || !fieldName || code === undefined || code === null || code === OTHER || code === '__all') return;
    var f = field(fieldName);
    if (!f || ['cat', 'multi', 'text'].indexOf(f.kind) < 0) return;
    var list = state.filters.cross;
    var i = list.findIndex(function (x) { return x.field === fieldName && x.code === String(code); });
    if (i >= 0) list.splice(i, 1);
    else {
      list = list.filter(function (x) { return x.field !== fieldName; });
      list.push({ field: fieldName, code: String(code), label: label || String(code) });
      state.filters.cross = list.slice(-6);
    }
    renderChips();
    fetchResults();
  }

  function updateStatus() {
    var el = document.getElementById('ds-status');
    if (!el) return;
    var dash = activeDashboard();
    var live = state.mode === 'view' && dash && dash.refresh > 0;
    var parts = [];
    if (state.meta) {
      parts.push((state.meta.total === null ? suppressedLabel() : nf0.format(state.meta.total)) + ' records in view');
      parts.push('updated ' + new Date(state.meta.generatedAt).toLocaleTimeString());
    }
    if (live) parts.push('auto-refresh ' + (dash.refresh >= 60 ? dash.refresh / 60 + ' min' : dash.refresh + ' s'));
    el.replaceChildren(h('span', { class: 'ds-live-dot' + (live ? '' : ' is-paused'), 'aria-hidden': 'true' }),
      h('span', { text: state.loading ? 'Updating…' : parts.join(' · ') }));
  }

  function openManual() { if (CFG.manualUrl) window.open(CFG.manualUrl, '_blank', 'noopener'); }

  function presentMode() {
    var el = root;
    if (document.fullscreenElement) { document.exitFullscreen(); return; }
    if (el.requestFullscreen) el.requestFullscreen().then(function () { setTimeout(resizeAll, 300); });
  }
  document.addEventListener('fullscreenchange', function () { setTimeout(resizeAll, 300); });
  function resizeAll() { document.querySelectorAll('.js-plotly-plot').forEach(function (p) { try { Plotly.Plots.resize(p); } catch (e) { /* ignore */ } }); }

  /* ================================================================== */
  /* Grid & data                                                         */
  /* ================================================================== */

  function buildGrid() {
    var grid = document.getElementById('ds-grid');
    if (!grid) return;
    grid.querySelectorAll('.js-plotly-plot').forEach(function (el) { try { Plotly.purge(el); } catch (e) { /* ignore */ } });
    grid.replaceChildren();
    var dash = activeDashboard();
    dash.widgets.forEach(function (w) { grid.appendChild(buildCard(w, false)); });
    if (state.mode === 'edit') {
      grid.appendChild(h('button', { type: 'button', class: 'ds-add-tile', onclick: function () { openWidgetEditor(null); } }, fa('fa-plus'), ' Add chart'));
    }
    if (!dash.widgets.length && state.mode === 'view') {
      grid.appendChild(h('div', { class: 'ds-card ds-w-12' }, h('div', { class: 'ds-message', text: 'This dashboard has no charts yet.' })));
    }
    Object.keys(state.results).forEach(function (id) { paintCard(id); });
  }

  function buildCard(w, isPreview) {
    var card = h('div', { class: 'ds-card ds-w-' + w.width + ' ds-h-' + w.height + ' ds-cs-' + w.cardStyle + (w.titleAlign === 'center' ? ' ds-center' : ''), 'data-id': w.id });
    if (w.theme || w.palette) {
      var ct = themeFor(w);
      var vars = themeVars(ct);
      Object.keys(vars).forEach(function (k) { card.style.setProperty(k, vars[k]); });
      card.dataset.headerStyle = ct.headerStyle;
      card.classList.toggle('ds-dark', ct.dark);
    }
    if (w.bg) card.style.setProperty('--ds-card-bg', w.bg);
    var tools = h('div', { class: 'ds-card-tools' });
    if (!isPreview && w.type !== 'text') {
      append(tools, [
        iconBtn('fa-expand', 'Full screen', function () { openExpanded(w); }),
        iconBtn('fa-table', 'Show as table', function () { state.tableView[w.id] = !state.tableView[w.id]; paintCard(w.id); }, state.tableView[w.id]),
        iconBtn('fa-download', 'Download data (CSV)', function () { downloadCsv(w); })
      ]);
    }
    if (!isPreview && state.mode === 'edit') {
      append(tools, [
        iconBtn('fa-pencil', 'Edit chart', function () { openWidgetEditor(w.id); }),
        iconBtn('fa-copy', 'Duplicate chart', function () { duplicateWidget(w.id); }),
        iconBtn('fa-trash-can', 'Remove chart', function () { removeWidget(w.id); })
      ]);
      card.setAttribute('draggable', 'true');
      wireDrag(card, w.id);
      wireResize(card, w);
    }
    var title = w.title || autoTitle(w);
    var showHead = title || w.subtitle || tools.childNodes.length;
    append(card, [
      showHead ? h('div', { class: 'ds-card-head' },
        state.mode === 'edit' && !isPreview ? h('span', { class: 'ds-grip', title: 'Drag to move' }, fa('fa-grip-vertical')) : null,
        h('div', { class: 'ds-card-titles' },
          title ? h('h3', { class: 'ds-card-title', text: title }) : null,
          w.subtitle ? h('p', { class: 'ds-card-sub', text: w.subtitle }) : null),
        tools) : null,
      h('div', { class: 'ds-card-body' }),
      h('div', { class: 'ds-card-foot' })
    ]);
    return card;
  }

  function fetchResults(fresh) {
    var dash = activeDashboard();
    if (!dash) return;
    clearTimeout(state.timer);
    var seq = ++state.seq;
    state.loading = true;
    updateStatus();
    document.querySelectorAll('#ds-grid .ds-card').forEach(function (c) { c.classList.add('is-loading'); });
    var filters = { dag: state.filters.dag, event: state.filters.event, from: state.filters.from, to: state.filters.to, dateField: state.filters.dateField || '',
      cross: state.filters.cross.map(function (x) { return { field: x.field, code: x.code }; }) };
    var req = state.mode === 'edit'
      ? api('render-draft', { dashboard: dash, filters: filters })
      : api('render', { id: dash.id, filters: filters, fresh: !!fresh });
    req.then(function (data) {
      if (seq !== state.seq) return;
      state.results = data.widgets || {};
      state.meta = data;
      state.boot.minCell = data.minCell;
      Object.keys(state.results).forEach(function (id) { paintCard(id); });
    }).catch(function (err) {
      if (seq !== state.seq) return;
      toast(err.message, true);
    }).then(function () {
      if (seq !== state.seq) return;
      state.loading = false;
      document.querySelectorAll('#ds-grid .ds-card').forEach(function (c) { c.classList.remove('is-loading'); });
      updateStatus();
      var d = activeDashboard();
      if (state.mode === 'view' && d && d.refresh > 0) {
        state.timer = setTimeout(function () { if (!document.hidden) fetchResults(); }, d.refresh * 1000);
      }
    });
  }

  function paintCard(id) {
    var card = document.querySelector('#ds-grid .ds-card[data-id="' + id + '"]');
    var w = (activeDashboard().widgets || []).filter(function (x) { return x.id === id; })[0];
    if (!card || !w) return;
    paintInto(card, w, state.results[id]);
  }

  function paintInto(card, w, r, opts) {
    return withTheme(themeFor(w), function () { paintIntoThemed(card, w, r, opts); });
  }
  function paintIntoThemed(card, w, r, opts) {
    opts = opts || {};
    var body = card.querySelector('.ds-card-body');
    var foot = card.querySelector('.ds-card-foot');
    var tableBtn = card.querySelector('.ds-icon-btn[title="Show as table"]');
    if (tableBtn) tableBtn.classList.toggle('is-on', !!state.tableView[w.id]);
    body.querySelectorAll('.js-plotly-plot').forEach(function (el) { try { Plotly.purge(el); } catch (e) { /* ignore */ } });
    body.replaceChildren();
    if (foot) foot.replaceChildren();

    body.style.minHeight = w.heightPx && !opts.height ? w.heightPx + 'px' : '';
    if (w.type === 'text') { body.appendChild(renderText(w.text)); return; }
    if (!r) { body.appendChild(h('div', { class: 'ds-message' }, fa('fa-spinner', 'fa-spin'), ' Loading…')); return; }
    if (r.kind === 'error' || r.kind === 'denied') {
      body.appendChild(h('div', { class: 'ds-message' + (r.kind === 'error' ? ' is-error' : '') }, fa(r.kind === 'error' ? 'fa-triangle-exclamation' : 'fa-lock'), ' ', r.message));
      return;
    }
    if (foot) footnotes(w, r).forEach(function (n) { foot.appendChild(h('span', null, fa(n[0]), ' ' + n[1])); });

    if (state.tableView[w.id] && !opts.noTable && r.kind !== 'table' && r.kind !== 'text') {
      body.appendChild(htmlTable(toTable(w, r)));
      return;
    }
    if (r.kind === 'kpi' && (w.style || 'number') === 'number') { body.appendChild(renderKpi(w, r)); return; }
    if (r.kind === 'table') { body.appendChild(renderCrossTab(w, r)); return; }
    drawChart(body, w, r, opts);
  }

  function footnotes(w, r) {
    var out = [];
    if (r.n !== undefined && r.n !== null && ['kpi', 'status'].indexOf(r.kind) < 0) out.push(['fa-users', 'n = ' + nf0.format(r.n) + (w.unit === 'rows' ? ' entries' : (r.kind === 'points' || r.kind === 'grid' || r.kind === 'histogram' ? ' values' : ' records'))]);
    if (r.sampled) out.push(['fa-shuffle', 'random sample of ' + nf0.format(w.maxPoints) + ' shown']);
    if (r.suppressed) out.push(['fa-eye-slash', 'counts under ' + state.boot.minCell + ' hidden']);
    if (w.filter) out.push(['fa-filter', 'filtered']);
    if (r.fit) out.push(['fa-chart-line', 'r = ' + fmt(r.fit.r, 2) + ', R² = ' + fmt(r.fit.r2, 2)]);
    return out;
  }

  /* ================================================================== */
  /* HTML renderers                                                      */
  /* ================================================================== */

  function kpiValueText(w, r) {
    if (r.stat === 'count') return r.value === null ? suppressedLabel() : w.prefix + compact(r.value) + unit(w.suffix);
    if (r.stat === 'pct') return r.value === null ? '–' : w.prefix + fmt(r.value, w.decimals) + (w.suffix || '%');
    return r.value === null ? (r.n === null ? 'Hidden' : '–') : w.prefix + fmt(r.value, w.decimals) + unit(w.suffix);
  }

  function renderKpi(w, r) {
    var meta = null, meter = null, delta = null, spark = null;
    var target = w.target !== '' ? Number(w.target) : null;
    if (r.stat === 'pct') {
      meta = (r.numerator === null ? suppressedLabel() : nf0.format(r.numerator)) + ' of ' + (r.denominator === null ? suppressedLabel() : nf0.format(r.denominator)) + ' records';
    } else if (r.stat !== 'count') {
      meta = r.n === null ? 'Too few values to show' : (r.n ? 'from ' + nf0.format(r.n) + ' values' : 'No values yet');
    }
    var pctOfTarget = null;
    if (r.value !== null && (target || r.stat === 'pct')) {
      pctOfTarget = Math.max(0, Math.min(100, 100 * r.value / (target || 100)));
      meter = h('div', { class: 'ds-meter', role: 'img', 'aria-label': fmt(pctOfTarget, 0) + ' percent of target' }, h('span', { style: 'width:' + pctOfTarget + '%' }));
    }
    if (target && r.value !== null) {
      var met = r.value >= target;
      meta = (meta ? meta + ' · ' : '') + 'target ' + fmt(target, w.decimals) + (r.stat === 'pct' ? '%' : '');
      delta = h('div', { class: 'ds-kpi-status ' + (met ? 'is-good' : 'is-warn') }, fa(met ? 'fa-circle-check' : 'fa-circle-exclamation'), met ? ' Target met' : ' ' + fmt(pctOfTarget, 0) + '% of target');
    }
    if (r.delta && r.delta.last !== null && r.delta.prev !== null) {
      var diff = r.delta.last - r.delta.prev;
      var up = diff >= 0;
      delta = h('div', { class: 'ds-kpi-delta' }, h('span', { class: up ? 'is-up' : 'is-down' }, fa(up ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'), ' ' + (up ? '+' : '') + fmt(diff, r.stat === 'count' ? 0 : w.decimals)),
        ' ' + periodLabel(r.delta.to, r.trend.interval) + ' vs ' + periodLabel(r.delta.from, r.trend.interval));
    }
    if (r.trend && r.trend.y.some(function (v) { return v !== null; })) spark = sparkline(r.trend.y, T.series[w.color || 0] || T.accent);
    return h('div', { class: 'ds-kpi' },
      h('div', { class: 'ds-kpi-row' }, h('div', { class: 'ds-kpi-value', text: kpiValueText(w, r) }), spark),
      meter, delta, meta ? h('div', { class: 'ds-kpi-meta', text: meta }) : null);
  }

  function periodLabel(iso, interval) {
    var d = new Date(iso + 'T00:00:00');
    if (interval === 'year') return String(d.getFullYear());
    if (interval === 'month') return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
    if (interval === 'quarter') return 'Q' + (Math.floor(d.getMonth() / 3) + 1) + ' ' + d.getFullYear();
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  function sparkline(values, color) {
    var ns = 'http://www.w3.org/2000/svg';
    var W = 120, H = 36, pad = 3;
    var nums = values.filter(function (v) { return v !== null; });
    var max = Math.max.apply(null, nums), min = Math.min.apply(null, nums);
    var span = max - min || 1;
    var pts = [];
    values.forEach(function (v, i) {
      if (v === null) return;
      pts.push([pad + i * (W - 2 * pad) / Math.max(1, values.length - 1), H - pad - (v - min) / span * (H - 2 * pad)]);
    });
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.setAttribute('class', 'ds-spark');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Trend over the last ' + values.length + ' periods');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('d', pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' '));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', color);
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);
    if (pts.length) {
      var dot = document.createElementNS(ns, 'circle');
      var last = pts[pts.length - 1];
      dot.setAttribute('cx', last[0]); dot.setAttribute('cy', last[1]); dot.setAttribute('r', '3.5');
      dot.setAttribute('fill', color);
      svg.appendChild(dot);
    }
    return svg;
  }

  function renderText(text) {
    var wrap = h('div', { class: 'ds-text' });
    var list = null, para = null;
    function inline(s) {
      var frag = document.createDocumentFragment();
      String(s).split(/(\*\*[^*]+\*\*)/).forEach(function (part) {
        if (/^\*\*[^*]+\*\*$/.test(part)) frag.appendChild(h('strong', { text: part.slice(2, -2) }));
        else if (part) frag.appendChild(document.createTextNode(part));
      });
      return frag;
    }
    String(text || '').split('\n').forEach(function (line) {
      var t = line.trim();
      if (!t) { list = null; para = null; return; }
      var m = t.match(/^(#{1,3})\s+(.*)$/);
      if (m) { list = null; para = null; wrap.appendChild(h(m[1].length === 1 ? 'h3' : 'h4', null, inline(m[2]))); return; }
      if (/^[-*]\s/.test(t)) {
        para = null;
        if (!list) { list = h('ul'); wrap.appendChild(list); }
        list.appendChild(h('li', null, inline(t.slice(2))));
        return;
      }
      list = null;
      if (!para) { para = h('p'); wrap.appendChild(para); } else { para.appendChild(document.createElement('br')); }
      para.appendChild(inline(t));
    });
    if (!wrap.childNodes.length) wrap.appendChild(h('p', { class: 'ds-card-sub', text: 'Add text in the chart settings.' }));
    return wrap;
  }

  function renderCrossTab(w, r) {
    if (!r.rows.length) return h('div', { class: 'ds-message', text: 'No data yet.' });
    var shade = w.showValues !== 'off' && r.columns.length;
    var max = 0;
    r.rows.forEach(function (row) { row.cells.forEach(function (c) { if (c !== null && c > max) max = c; }); });
    var headers = [r.rowHeader].concat(r.columns).concat(['Total', '%']);
    var t = h('table', { class: 'ds-table' });
    var thead = h('thead', null, h('tr', null, headers.map(function (x) { return h('th', { scope: 'col', text: x }); })));
    var tbody = h('tbody');
    var f = field(w.field);
    r.rows.forEach(function (row, i) {
      var tr = h('tr', { class: f && f.kind !== 'num' ? 'is-clickable' : null, onclick: function () {
        if (f && f.kind !== 'num') {
          var code = Object.keys(f.choices || {}).filter(function (k) { return f.choices[k] === row.label; })[0];
          toggleCross(w.field, f.kind === 'text' ? row.label : code, row.label);
        }
      } }, h('th', { scope: 'row', text: row.label }));
      row.cells.forEach(function (c) {
        var td = h('td', { text: c === null ? suppressedLabel() : nf0.format(c) });
        if (shade && c) td.style.background = hexToRgba(T.accent, 0.08 + 0.42 * c / max);
        tr.appendChild(td);
      });
      tr.appendChild(h('td', { class: 'ds-strong', text: row.total === null ? suppressedLabel() : nf0.format(row.total) }));
      tr.appendChild(h('td', { class: 'ds-pct', text: row.percent === null ? '–' : fmt(row.percent, 1) + '%' }));
      tbody.appendChild(tr);
    });
    var footRow = h('tr', null, h('td', { text: 'Total' }));
    r.columnTotals.forEach(function (c) { footRow.appendChild(h('td', { text: c === null ? suppressedLabel() : nf0.format(c) })); });
    footRow.appendChild(h('td', { text: r.total === null ? suppressedLabel() : nf0.format(r.total) }));
    footRow.appendChild(h('td', { text: '' }));
    append(t, [thead, tbody, h('tfoot', null, footRow)]);
    return h('div', { class: 'ds-table-wrap' }, t);
  }

  function htmlTable(tbl) {
    if (!tbl.rows.length) return h('div', { class: 'ds-message', text: 'No data yet.' });
    return h('div', { class: 'ds-table-wrap' }, h('table', { class: 'ds-table' },
      h('thead', null, h('tr', null, tbl.headers.map(function (x) { return h('th', { scope: 'col', text: x }); }))),
      h('tbody', null, tbl.rows.map(function (row) {
        return h('tr', null, row.map(function (c, i) { return i === 0 ? h('th', { scope: 'row', text: c }) : h('td', { text: c }); }));
      }))));
  }

  /* ================================================================== */
  /* Plotly charts                                                       */
  /* ================================================================== */

  function axis(extra) {
    return Object.assign({
      automargin: true, gridcolor: T.grid, linecolor: T.axis, zeroline: false, fixedrange: true,
      tickfont: { color: T.ink2, size: (T.fontSize || 12) - 1 }, title: { font: { color: T.ink2, size: T.fontSize || 12 } }
    }, extra || {});
  }
  function axisTitle(text) { return { text: text || '', font: { color: T.ink2, size: 12 } }; }
  function valueAxis(w, extra) {
    var a = axis(extra);
    if (w.logY) a.type = 'log';
    if (w.yMin !== '' || w.yMax !== '') {
      a.autorange = false;
      a.range = [w.yMin !== '' ? Number(w.yMin) : 0, w.yMax !== '' ? Number(w.yMax) : null];
      if (a.range[1] === null) { a.autorange = 'max'; a.range = undefined; a.autorangeoptions = { minallowed: Number(w.yMin) }; }
    }
    return a;
  }
  function legendFor(w, multi) {
    var pos = w.legend || 'auto';
    if (pos === 'none' || (!multi && pos === 'auto')) return { showlegend: false };
    if (pos === 'right') return { showlegend: true, legend: { orientation: 'v', x: 1.02, xanchor: 'left', y: 1, yanchor: 'top', font: { color: T.ink2, size: 12 } } };
    if (pos === 'bottom') return { showlegend: true, legend: { orientation: 'h', x: 0, y: -0.18, yanchor: 'top', font: { color: T.ink2, size: 12 } } };
    return { showlegend: true, legend: { orientation: 'h', x: 0, xanchor: 'left', y: 1.02, yanchor: 'bottom', traceorder: 'normal', font: { color: T.ink2, size: 12 } } };
  }
  function baseLayout(extra) {
    return Object.assign({
      font: { family: plotFont(), size: T.fontSize || 12, color: T.ink },
      paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: T.plotBg || 'rgba(0,0,0,0)',
      margin: { l: 4, r: 12, t: 10, b: 4, pad: 4 },
      showlegend: false,
      hoverlabel: { bgcolor: T.cardBg, bordercolor: T.line, font: { family: plotFont(), size: 12, color: T.ink } },
      legend: { orientation: 'h', x: 0, xanchor: 'left', y: 1.02, yanchor: 'bottom', traceorder: 'normal', font: { color: T.ink2, size: T.fontSize || 12 } },
      colorway: T.series,
      barcornerradius: 3
    }, extra || {});
  }
  function plotFont() { return T.font && T.font !== 'inherit' ? FONTS[T.font] : PLOT_FONT; }
  function plotConfig(w) {
    return {
      displaylogo: false, responsive: true, displayModeBar: 'hover',
      modeBarButtons: [['toImage']],
      toImageButtonOptions: { format: 'png', scale: 2, filename: slug(w.title || autoTitle(w)) },
      topojsonURL: topojsonBase()
    };
  }
  function topojsonBase() {
    var u = CFG.topojsonUrl || '';
    var i = u.indexOf('world_110m.json');
    return i > 0 ? u.slice(0, i) : undefined;
  }
  function seriesColor(code, i, multi, w) {
    if (code === OTHER) return T.other;
    if (!multi) return T.series[w.color || 0] || T.series[0];
    // Past the palette's length, use the default palette rather than cycling colours
    return T.series[i] || PALETTES['default'].colors[i] || T.other;
  }
  /** Heat maps over street maps: the low end fades out so the base map shows through. */
  function heatScale() { var c = T.series[0]; return [[0, hexToRgba(c, 0)], [0.03, hexToRgba(c, 0.3)], [0.2, hexToRgba(c, 0.6)], [0.5, T.seq[5]], [0.8, T.seq[6]], [1, T.seq[7]]]; }
  function seqScale() { return T.seq.map(function (c, i) { return [i / (T.seq.length - 1), c]; }); }
  function targetShape(w, horizontal) {
    if (w.target === '' || w.target === undefined) return { shapes: [], annotations: [] };
    var v = Number(w.target);
    var line = horizontal
      ? { type: 'line', x0: v, x1: v, yref: 'paper', y0: 0, y1: 1, line: { color: T.ink, width: 1.5, dash: 'dash' } }
      : { type: 'line', y0: v, y1: v, xref: 'paper', x0: 0, x1: 1, line: { color: T.ink, width: 1.5, dash: 'dash' } };
    var ann = horizontal
      ? { x: v, yref: 'paper', y: 1, text: w.targetLabel || 'Target ' + fmt(v), showarrow: false, xanchor: 'left', yanchor: 'top', xshift: 4, font: { size: 11, color: T.ink2 } }
      : { y: v, xref: 'paper', x: 1, text: w.targetLabel || 'Target ' + fmt(v), showarrow: false, xanchor: 'right', yanchor: 'bottom', font: { size: 11, color: T.ink2 } };
    return { shapes: [line], annotations: [ann] };
  }
  function chartHeight(w, opts) {
    if (opts && opts.height) return opts.height;
    if (w.heightPx) return w.heightPx;
    return { xs: 150, sm: 210, md: 310, lg: 440, xl: 600 }[w.height] || 310;
  }

  function drawChart(body, w, r, opts) {
    var theme = T;
    var el = h('div', { class: 'ds-chart', style: 'height:' + chartHeight(w, opts) + 'px' });
    body.appendChild(el);
    var spec;
    try {
      switch (r.kind) {
        case 'kpi': spec = gaugeSpec(w, r); break;
        case 'categorical':
          spec = ({ pie: donutSpec, heatmap: catHeatmapSpec, pyramid: pyramidSpec, polarbar: polarBarSpec, choropleth: null })[w.type];
          if (w.type === 'choropleth') { drawChoropleth(el, w, r); return; }
          spec = spec ? spec(w, r) : barSpec(w, r, el);
          break;
        case 'time': spec = lineSpec(w, r); break;
        case 'histogram': spec = histSpec(w, r); break;
        case 'box': spec = boxSpec(w, r); break;
        case 'points': spec = ({ scatter: scatterSpec, scatter3d: scatter3dSpec, splom: splomSpec, parcoords: parcoordsSpec, violin: violinSpec })[w.type](w, r); break;
        case 'grid': spec = gridSpec(w, r); break;
        case 'hierarchy': spec = hierarchySpec(w, r); break;
        case 'sankey': spec = sankeySpec(w, r); break;
        case 'steps': spec = w.type === 'waterfall' ? waterfallSpec(w, r) : funnelSpec(w, r); break;
        case 'gantt': spec = ganttSpec(w, r); break;
        case 'radar': spec = radarSpec(w, r); break;
        case 'map': spec = mapSpec(w, r, el); break;
        case 'status': spec = statusSpec(w, r); break;
      }
    } catch (e) {
      spec = { empty: 'This chart could not be drawn: ' + e.message };
    }
    if (!spec || spec.empty) {
      el.remove();
      body.appendChild(h('div', { class: 'ds-message', text: (spec && spec.empty) || 'No data yet.' }));
      return;
    }
    function plot() {
      Plotly.newPlot(el, spec.data, spec.layout, plotConfig(w)).then(function () {
        if (spec.onClick) el.on('plotly_click', spec.onClick);
      });
    }
    if (spec.mapKind && w.overlays && w.overlays.length) {
      overlayTraces(w, spec.mapKind).then(function (extra) { withTheme(theme, function () {
        spec.data = spec.data.concat(extra);
        if (extra.length) Object.assign(spec.layout, legendFor(Object.assign({}, w, { legend: w.legend === 'auto' ? 'top' : w.legend }), true));
        if (spec.mapKind === 'map') spec.layout.map = tileLayout(allCoords(spec.data, 'lat'), allCoords(spec.data, 'lon'), el).map;
        plot();
      }); }).catch(function (e) { el.replaceWith(h('div', { class: 'ds-message is-error', text: e.message })); });
      return;
    }
    plot();
  }

  function allCoords(traces, key) {
    var out = [];
    traces.forEach(function (t) { (t[key] || []).forEach(function (v) { if (v !== null && v !== undefined) out.push(v); }); });
    return out.length ? out : [0];
  }
  function layerInfo(id) { return (state.boot.layers || []).filter(function (l) { return l.id === id; })[0] || null; }
  function layerSummary(l) {
    return [l.areas ? l.areas + ' areas' : '', l.lines ? l.lines + ' lines' : '', l.points ? l.points + ' points' : ''].filter(Boolean).join(', ');
  }
  /** Loads boundaries/points (uploaded layer or module-settings boundary file) once per page. */
  function loadGeo(ref) {
    if (state.geoCache[ref]) return Promise.resolve(state.geoCache[ref]);
    var m = /^custom:(\d+)$/.exec(ref);
    var payload = m ? { index: Number(m[1]) } : { layer: ref.replace(/^layer:/, '') };
    return api('geojson', payload).then(function (g) { rewindGeo(g.geojson); state.geoCache[ref] = g; return g; });
  }
  /** Traces that draw uploaded layers over a map: outlines for areas and lines, markers for points. */
  function overlayTraces(w, kind) {
    var list = (w.overlays || []).filter(function (o) { return layerInfo(o.layer); });
    var fallback = T.dark ? ['#e2e8f0', '#f0abfc', '#5eead4', '#fde68a'] : ['#1f2937', '#7c3aed', '#0f766e', '#b45309'];
    var theme = T;
    return Promise.all(list.map(function (o, i) {
      return loadGeo('layer:' + o.layer).then(function (g) { return withTheme(theme, function () {
        var info = layerInfo(o.layer);
        var color = o.color || fallback[i % fallback.length];
        var key = info.nameKey;
        var line = { lat: [], lon: [] }, poly = { lat: [], lon: [] }, pts = { lat: [], lon: [], text: [], hover: [] };
        function addLine(coords) { coords.forEach(function (c) { line.lon.push(c[0]); line.lat.push(c[1]); }); line.lon.push(null); line.lat.push(null); }
        function addRing(coords) {
          addLine(coords);
          // Outline maps (d3) fill the OUTSIDE of an anticlockwise ring, so make every ring clockwise
          var area = 0;
          for (var k = 0; k < coords.length - 1; k++) area += coords[k][0] * coords[k + 1][1] - coords[k + 1][0] * coords[k][1];
          var ring = area > 0 ? coords.slice().reverse() : coords;
          ring.forEach(function (c) { poly.lon.push(c[0]); poly.lat.push(c[1]); }); poly.lon.push(null); poly.lat.push(null);
        }
        function addPoint(c, props) {
          pts.lon.push(c[0]); pts.lat.push(c[1]);
          var name = props && key ? props[key] : '';
          pts.text.push(name === undefined || name === null ? '' : String(name));
          var extra = Object.keys(props || {}).filter(function (k) { return k !== key && props[k] !== '' && props[k] !== null; }).slice(0, 4)
            .map(function (k) { return escapeHover(k) + ': ' + escapeHover(truncate(props[k], 60)); });
          pts.hover.push('<b>' + escapeHover(name || info.name) + '</b>' + (extra.length ? '<br>' + extra.join('<br>') : ''));
        }
        (g.geojson.features || []).forEach(function (f) {
          var geom = f && f.geometry;
          if (!geom) return;
          var c = geom.coordinates;
          if (geom.type === 'Point') addPoint(c, f.properties);
          else if (geom.type === 'MultiPoint') c.forEach(function (p) { addPoint(p, f.properties); });
          else if (geom.type === 'LineString') addLine(c);
          else if (geom.type === 'MultiLineString') c.forEach(addLine);
          else if (geom.type === 'Polygon') { addRing(c[0]); c.slice(1).forEach(addLine); }
          else if (geom.type === 'MultiPolygon') c.forEach(function (p) { addRing(p[0]); p.slice(1).forEach(addLine); });
        });
        var type = kind === 'map' ? 'scattermap' : 'scattergeo';
        var out = [];
        var pointOpacity = o.opacity === undefined ? 1 : Number(o.opacity);
        var lineOpacity = o.lineOpacity !== undefined && o.lineOpacity !== null ? Number(o.lineOpacity) : pointOpacity;
        var lineColor = o.lineColor || color;
        var width = o.width === undefined ? 1.8 : Number(o.width);
        if (o.fill && poly.lat.length) {
          out.push({ type: type, mode: 'lines', name: info.name + ' (area)', showlegend: false, lat: poly.lat, lon: poly.lon, fill: 'toself',
            fillcolor: hexToRgba(o.fill, o.fillOpacity === undefined ? 0.3 : Number(o.fillOpacity)), line: { color: 'rgba(0,0,0,0)', width: 0 }, hoverinfo: 'skip' });
        }
        if (line.lat.length && width > 0) {
          var ln = { color: hexToRgba(lineColor, lineOpacity), width: width };
          if (kind !== 'map' && o.dash && o.dash !== 'solid') ln.dash = o.dash;
          out.push({ type: type, mode: 'lines', name: info.name, lat: line.lat, lon: line.lon, line: ln, hoverinfo: 'skip' });
        }
        if (pts.lat.length) {
          var size = Number(o.size) || 9;
          var symbol = o.symbol || 'diamond';
          var hollow = /-open$/.test(symbol);
          var bw = o.markerLineWidth === undefined ? 1 : Number(o.markerLineWidth);
          var bc = o.markerLine || T.cardBg;
          var marker;
          if (kind === 'map') {
            // Street maps can't outline markers, so a slightly larger circle underneath acts as the border
            if (bw > 0) out.push({ type: type, mode: 'markers', name: info.name + ' (border)', showlegend: false, hoverinfo: 'skip', lat: pts.lat, lon: pts.lon,
              marker: { size: size + 1 + 2 * bw, color: bc, opacity: pointOpacity } });
            marker = { size: size + 1, color: color, opacity: pointOpacity };
          } else {
            marker = { size: size, color: color, opacity: pointOpacity, symbol: symbol,
              line: hollow ? { color: o.markerLine || color, width: Math.max(1.5, bw || 2) } : { color: bc, width: bw } };
          }
          out.push({ type: type, mode: o.labels ? 'markers+text' : 'markers', name: info.name, lat: pts.lat, lon: pts.lon,
            text: o.labels ? pts.text : undefined, textposition: 'top center', textfont: { size: 10, color: T.ink },
            hovertext: pts.hover, hovertemplate: '%{hovertext}<extra></extra>', marker: marker });
        }
        return out;
      }); });
    })).then(function (arrs) { return [].concat.apply([], arrs); });
  }

  /* ---------- Number gauge / bullet ---------- */
  function gaugeSpec(w, r) {
    if (r.value === null) return { empty: r.n === null || r.value === null ? 'Too few values to show.' : 'No values yet.' };
    var target = w.target !== '' ? Number(w.target) : null;
    var max = r.stat === 'pct' ? 100 : Math.max(target || 0, r.value) * 1.2 || 1;
    var bullet = w.style === 'bullet';
    return {
      data: [{
        type: 'indicator', mode: 'gauge+number' + (r.delta && r.delta.prev !== null ? '+delta' : ''), value: r.value,
        number: { prefix: w.prefix, suffix: r.stat === 'pct' ? (w.suffix || '%') : unit(w.suffix), valueformat: ',.' + (r.stat === 'count' ? 0 : w.decimals) + 'f', font: { color: T.ink, size: bullet ? 26 : 34 } },
        delta: r.delta && r.delta.prev !== null ? { reference: r.delta.prev, increasing: { color: '#2e7d32' }, decreasing: { color: '#c43233' } } : undefined,
        gauge: {
          shape: bullet ? 'bullet' : 'angular',
          axis: { range: [0, max], tickfont: { color: T.ink2, size: 10 }, tickcolor: T.axis },
          bar: { color: T.series[w.color || 0], thickness: bullet ? 0.45 : 0.6 },
          bgcolor: hexToRgba(T.series[w.color || 0], 0.12), borderwidth: 0,
          threshold: target ? { line: { color: T.ink, width: 3 }, thickness: 0.85, value: target } : undefined
        },
        domain: bullet ? { x: [0.12, 1], y: [0.15, 0.85] } : { x: [0, 1], y: [0, 1] }
      }],
      layout: baseLayout({ margin: { l: bullet ? 8 : 24, r: 24, t: bullet ? 8 : 24, b: 8 } })
    };
  }

  /* ---------- Bar ---------- */
  function barSpec(w, r, el) {
    if (!r.categories.length || !r.series.length) return { empty: 'No data yet.' };
    var multi = r.series.length > 1 || !!r.series[0].label;
    var horiz = w.orientation === 'h';
    var pct = r.measure === 'percent' || (multi && w.barmode === 'percent');
    var isCount = r.measure === 'count';
    var cats = uniqueLabels(r.categories.map(function (c) { return truncate(c.label, horiz ? 34 : 22); }));
    var valueName = r.measure === 'percent' ? '% of records' : (isCount ? 'Records' : cap(r.measure) + ' of ' + fieldLabel(w.valueField));
    var stacked = multi && w.barmode !== 'group';
    var vfmt = pct ? ':.1f' : (isCount ? ':,' : ':,.' + w.decimals + 'f');
    var plotPx = Math.max(160, horiz ? chartHeight(w) - 40 : (el.parentNode.clientWidth || 400) - 60);
    var slot = plotPx / cats.length;
    var barPx = Math.min(slot * 0.72, multi && !stacked ? 18 * r.series.length : 32);
    var gap = Math.max(0.12, Math.min(0.85, 1 - barPx / slot));
    var hasErr = r.series.some(function (s) { return !!s.errors; });
    var showVals = w.showValues === 'on' || (w.showValues === 'auto' && !stacked && !multi && !hasErr && cats.length <= 16);
    var data = r.series.map(function (s, i) {
      var t = {
        type: 'bar', name: s.label || valueName,
        marker: { color: seriesColor(s.code, i, multi, w), line: { color: T.cardBg, width: stacked ? 1 : 0 } },
        customdata: r.categories.map(function (c) { return [c.label, c.code, s.code]; }),
        hovertemplate: '%{customdata[0]}<br>' + (multi ? '<b>' + escapeHover(s.label) + '</b>: ' : '') + '%{' + (horiz ? 'x' : 'y') + vfmt + '}' + (pct ? '%' : escapeHover(unit(w.suffix))) + '<extra></extra>'
      };
      if (horiz) { t.y = cats; t.x = s.values; t.orientation = 'h'; } else { t.x = cats; t.y = s.values; }
      if (s.errors) {
        var e = { type: 'data', array: s.errors, visible: true, color: T.ink2, thickness: 1.2, width: 4 };
        if (horiz) t.error_x = e; else t.error_y = e;
      }
      if (showVals) {
        t.text = s.values.map(function (v) { return v === null ? (isCount ? suppressedLabel() : '') : (pct ? fmt(v, 0) + '%' : fmt(v, isCount ? 0 : w.decimals) + unit(w.suffix)); });
        t.textposition = stacked ? 'inside' : 'outside';
        t.cliponaxis = false;
        t.textfont = { color: stacked ? '#ffffff' : T.ink2, size: 11 };
      }
      return t;
    });
    var ref = targetShape(w, horiz);
    var vAxis = valueAxis(w, { ticksuffix: pct ? '%' : '', rangemode: 'tozero', tickformat: isCount && !pct ? ',d' : '', title: axisTitle(w.yTitle) });
    var cAxis = axis({ type: 'category', showgrid: false, showline: true, ticks: '', title: axisTitle(w.xTitle) });
    if (horiz) cAxis.autorange = 'reversed';
    return {
      data: data,
      layout: baseLayout(Object.assign({
        barmode: multi ? (stacked ? 'stack' : 'group') : 'group', barnorm: multi && w.barmode === 'percent' ? 'percent' : '',
        bargap: gap, bargroupgap: 0.08, xaxis: horiz ? vAxis : cAxis, yaxis: horiz ? cAxis : vAxis,
        shapes: ref.shapes, annotations: ref.annotations,
        margin: { l: 4, r: horiz ? 30 : 12, t: multi ? 8 : 18, b: 4, pad: 4 }
      }, legendFor(w, multi))),
      onClick: function (ev) {
        var p = ev.points[0];
        if (!p || !p.customdata) return;
        toggleCross(w.field, p.customdata[1], p.customdata[0]);
      }
    };
  }
  function uniqueLabels(list) {
    var seen = {};
    return list.map(function (c) { seen[c] = (seen[c] || 0) + 1; return seen[c] > 1 ? c + ' (' + seen[c] + ')' : c; });
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ---------- Pie / donut ---------- */
  function donutSpec(w, r) {
    var s = r.series[0];
    if (!s) return { empty: 'No data yet.' };
    var labels = [], values = [], colors = [], codes = [];
    r.categories.forEach(function (c, i) {
      var v = s.values[i];
      if (v === null || v === 0) return;
      colors.push(c.code === OTHER ? T.other : (T.series[labels.length] || PALETTES['default'].colors[labels.length]));
      labels.push(c.label); values.push(v); codes.push(c.code);
    });
    if (!values.length) return { empty: r.suppressed ? 'All counts are below the minimum shown.' : 'No data yet.' };
    var total = values.reduce(function (a, b) { return a + b; }, 0);
    var donut = w.style !== 'pie';
    var showVals = w.showValues !== 'off';
    return {
      data: [{
        type: 'pie', labels: labels, values: values, hole: donut ? 0.6 : 0, sort: w.sort === 'desc', direction: 'clockwise',
        marker: { colors: colors, line: { color: T.cardBg, width: 2 } }, customdata: codes,
        texttemplate: values.map(function (v) { return showVals && v / total >= 0.04 ? '%{percent:.0%}' : ''; }),
        textposition: 'inside', insidetextorientation: 'horizontal',
        textfont: { color: colors.map(function (c) { return luminance(c) > 0.45 ? '#0b0b0b' : '#ffffff'; }), size: 11 },
        hovertemplate: '%{label}<br>%{value:,} records (%{percent})<extra></extra>'
      }],
      layout: baseLayout(Object.assign({
        margin: { l: 8, r: 8, t: 8, b: 8 },
        annotations: donut ? [{ text: '<b>' + compact(total) + '</b><br><span style="font-size:11px;color:' + T.ink2 + '">records</span>', showarrow: false, font: { size: 18, color: T.ink }, x: 0.5, y: 0.5, xref: 'paper', yref: 'paper' }] : []
      }, w.legend === 'none' ? { showlegend: false } : { showlegend: true, legend: w.legend === 'bottom' ? { orientation: 'h', y: -0.05, yanchor: 'top', font: { color: T.ink2 } } : { orientation: 'v', x: 1.02, xanchor: 'left', y: 0.5, yanchor: 'middle', font: { color: T.ink2, size: 12 } } })),
      onClick: function (ev) { var p = ev.points[0]; if (p) toggleCross(w.field, p.customdata, p.label); }
    };
  }

  /* ---------- Heatmap of two categories ---------- */
  function catHeatmapSpec(w, r) {
    if (!r.categories.length || !r.series.length) return { empty: 'No data yet.' };
    var z = r.categories.map(function (c, i) { return r.series.map(function (s) { return s.values[i]; }); });
    var isCount = r.measure === 'count';
    var showVals = w.showValues !== 'off' && r.categories.length * r.series.length <= 300;
    return {
      data: [{
        type: 'heatmap', x: uniqueLabels(r.series.map(function (s) { return truncate(s.label, 20); })), y: uniqueLabels(r.categories.map(function (c) { return truncate(c.label, 28); })), z: z,
        colorscale: seqScale(), hoverongaps: false, xgap: 2, ygap: 2,
        texttemplate: showVals ? (r.measure === 'percent' ? '%{z:.0f}%' : (isCount ? '%{z:,}' : '%{z:.' + w.decimals + 'f}')) : '',
        textfont: { size: 11 },
        colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: T.ink2, size: 10 } },
        customdata: r.categories.map(function (c) { return r.series.map(function (s) { return [c.label, s.label, c.code]; }); }),
        hovertemplate: '%{customdata[0]} × %{customdata[1]}<br>%{z:,.' + (isCount ? 0 : w.decimals) + 'f}' + (r.measure === 'percent' ? '%' : '') + '<extra></extra>'
      }],
      layout: baseLayout({
        xaxis: axis({ type: 'category', showgrid: false, title: axisTitle(w.xTitle || fieldLabel(w.groupBy)), side: 'bottom' }),
        yaxis: axis({ type: 'category', showgrid: false, autorange: 'reversed', title: axisTitle(w.yTitle) })
      }),
      onClick: function (ev) { var p = ev.points[0]; if (p && p.customdata) toggleCross(w.field, p.customdata[2], p.customdata[0]); }
    };
  }

  /* ---------- Population pyramid ---------- */
  function pyramidSpec(w, r) {
    if (r.series.length < 2) return { empty: 'The split field needs at least two categories with data.' };
    var cats = r.categories.map(function (c) { return c.label; });
    var maxV = 0;
    r.series.forEach(function (s) { s.values.forEach(function (v) { if (v > maxV) maxV = v; }); });
    var step = niceTick(maxV / 3);
    var ticks = [];
    for (var v = step; v <= maxV * 1.05; v += step) ticks.push(v);
    var tickvals = ticks.map(function (t) { return -t; }).reverse().concat([0]).concat(ticks);
    var data = r.series.slice(0, 2).map(function (s, i) {
      return {
        type: 'bar', orientation: 'h', name: s.label, y: cats,
        x: s.values.map(function (v) { return v === null ? null : (i === 0 ? -v : v); }),
        customdata: s.values, marker: { color: T.series[i] },
        hovertemplate: '%{y}<br><b>' + escapeHover(s.label) + '</b>: %{customdata:,}<extra></extra>'
      };
    });
    return {
      data: data,
      layout: baseLayout(Object.assign({
        barmode: 'relative', bargap: 0.12,
        xaxis: axis({ tickvals: tickvals, ticktext: tickvals.map(function (t) { return nf0.format(Math.abs(t)); }), title: axisTitle(w.xTitle || 'Records'), zeroline: true, zerolinecolor: T.axis }),
        yaxis: axis({ type: 'category', showgrid: false, title: axisTitle(fieldLabel(w.field)) })
      }, legendFor(w, true)))
    };
  }
  function niceTick(raw) {
    if (raw <= 0) return 1;
    var e = Math.pow(10, Math.floor(Math.log10(raw)));
    var f = raw / e;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
  }

  /* ---------- Polar bar (rose) ---------- */
  function polarBarSpec(w, r) {
    if (!r.categories.length) return { empty: 'No data yet.' };
    var multi = r.series.length > 1 || !!r.series[0].label;
    return {
      data: r.series.map(function (s, i) {
        return { type: 'barpolar', name: s.label || 'Records', r: s.values, theta: r.categories.map(function (c) { return c.label; }),
          marker: { color: seriesColor(s.code, i, multi, w), line: { color: T.cardBg, width: 1 } },
          hovertemplate: '%{theta}<br>' + (multi ? escapeHover(s.label) + ': ' : '') + '%{r:,}<extra></extra>' };
      }),
      layout: baseLayout(Object.assign({
        polar: { bgcolor: 'rgba(0,0,0,0)', radialaxis: { gridcolor: T.grid, linecolor: T.axis, tickfont: { color: T.ink2, size: 10 } },
          angularaxis: { gridcolor: T.grid, linecolor: T.axis, tickfont: { color: T.ink2, size: 11 }, direction: 'clockwise' } },
        margin: { l: 30, r: 30, t: 30, b: 30 }
      }, legendFor(w, multi)))
    };
  }

  /* ---------- Line / area over time ---------- */
  var DATE_FORMATS = {
    day: { tick: '%d %b', hover: '%d %b %Y' }, week: { tick: '%d %b', hover: 'Week of %d %b %Y' },
    month: { tick: '%b %Y', hover: '%B %Y' }, quarter: { tick: '%b %Y', hover: 'Quarter from %b %Y' }, year: { tick: '%Y', hover: '%Y' }
  };
  function lineSpec(w, r) {
    if (!r.x.length) return { empty: 'No dates recorded yet.' };
    var multi = r.series.length > 1 || (r.series[0] && !!r.series[0].label);
    var df = DATE_FORMATS[r.interval] || DATE_FORMATS.month;
    var style = w.style || 'line';
    var markers = r.x.length <= 40 && ['line', 'spline', 'step'].indexOf(style) >= 0;
    var isCount = r.measure === 'count';
    var name = isCount ? (w.cumulative ? 'Total records' : 'Records') : cap(r.measure) + ' ' + fieldLabel(w.valueField);
    var data = r.series.map(function (s, i) {
      var color = seriesColor(s.code, i, multi, w);
      if (style === 'columns') {
        return { type: 'bar', x: r.x, y: s.values, name: s.label || name, marker: { color: color },
          hovertemplate: '%{y:,.' + (isCount ? 0 : w.decimals) + 'f}<extra>' + escapeHover(s.label || name) + '</extra>' };
      }
      var t = {
        type: 'scatter', mode: markers ? 'lines+markers' : 'lines', x: r.x, y: s.values, name: s.label || name,
        line: { color: color, width: 2, shape: style === 'spline' ? 'spline' : style === 'step' ? 'hv' : 'linear' },
        marker: { size: 7, color: color, line: { color: T.cardBg, width: 2 } },
        connectgaps: false,
        hovertemplate: '%{y:,.' + (isCount ? 0 : w.decimals) + 'f}' + escapeHover(unit(w.suffix)) + '<extra>' + escapeHover(s.label || name) + '</extra>'
      };
      if (style === 'stacked' || style === 'stacked100') {
        t.stackgroup = 'one'; t.fillcolor = hexToRgba(color, 0.55); t.mode = 'lines'; t.line.width = 1;
        if (style === 'stacked100' && i === 0) t.groupnorm = 'percent';
      } else if (style === 'area' || (!multi && style === 'line')) {
        t.fill = 'tozeroy'; t.fillcolor = hexToRgba(color, multi ? 0.08 : 0.12);
      }
      if (w.showValues === 'on') { t.mode += '+text'; t.text = s.values.map(function (v) { return v === null ? '' : fmt(v, isCount ? 0 : w.decimals); }); t.textposition = 'top center'; t.textfont = { size: 10, color: T.ink2 }; }
      return t;
    });
    var ref = targetShape(w, false);
    return {
      data: data,
      layout: baseLayout(Object.assign({
        hovermode: 'x unified', barmode: 'stack',
        xaxis: axis({ type: 'date', tickformat: df.tick, hoverformat: df.hover, showgrid: false, showline: true, fixedrange: false, ticks: '',
          title: axisTitle(w.xTitle), rangeslider: w.rangeslider ? { visible: true, thickness: 0.08, bgcolor: hexToRgba(T.accent, 0.06) } : undefined }),
        yaxis: valueAxis(w, { rangemode: isCount ? 'tozero' : 'normal', tickformat: isCount ? ',d' : '', ticksuffix: style === 'stacked100' ? '%' : unit(w.suffix), title: axisTitle(w.yTitle) }),
        shapes: ref.shapes, annotations: ref.annotations
      }, legendFor(w, multi)))
    };
  }

  /* ---------- Histogram ---------- */
  function histSpec(w, r) {
    if (r.n === null) return { empty: 'Too few values to show.' };
    if (!r.series.length || !r.edges.length) return { empty: 'No values recorded yet.' };
    var multi = r.series.length > 1 || !!r.series[0].label;
    var centers = [], widths = [], ranges = [];
    for (var i = 0; i < r.edges.length - 1; i++) {
      var a = r.edges[i], b = r.edges[i + 1];
      centers.push((a + b) / 2);
      widths.push((b - a) * (multi ? 1 : 0.94));
      ranges.push(r.integer ? (b - 1 > a ? fmt(a, 0) + '–' + fmt(b - 1, 0) : fmt(a, 0)) : fmt(a) + ' to <' + fmt(b));
    }
    var data = r.series.map(function (s, i) {
      return { type: 'bar', name: s.label || 'Values', x: centers, y: s.counts, width: widths, customdata: ranges,
        marker: { color: seriesColor(s.code, i, multi, w), opacity: multi ? 0.55 : 1, line: { color: T.cardBg, width: multi ? 0 : 0 } },
        hovertemplate: '%{customdata}<br>' + (multi ? escapeHover(s.label) + ': ' : '') + '%{y:,} values<extra></extra>' };
    });
    var shapes = [], anns = [];
    function mark(v, label, dash, shift) {
      shapes.push({ type: 'line', x0: v, x1: v, yref: 'paper', y0: 0, y1: 1, line: { color: T.ink, width: 1.2, dash: dash } });
      anns.push({ x: v, yref: 'paper', y: 1, text: label + ' ' + fmt(v), showarrow: false, xanchor: 'left', yanchor: 'top', xshift: 4, yshift: shift || 0, font: { size: 11, color: T.ink2 } });
    }
    if (r.median !== undefined) mark(r.median, 'Median', 'solid');
    if (w.showMean && r.mean !== undefined) mark(r.mean, 'Mean', 'dot', -16);
    return {
      data: data,
      layout: baseLayout(Object.assign({
        bargap: 0, barmode: multi ? 'overlay' : 'group', shapes: shapes, annotations: anns,
        xaxis: axis({ title: axisTitle(w.xTitle || truncate(fieldLabel(w.field), 60)), showgrid: false, showline: true, ticks: '' }),
        yaxis: axis({ rangemode: 'tozero', tickformat: ',d', title: axisTitle(w.yTitle || 'Count') })
      }, legendFor(w, multi)))
    };
  }

  /* ---------- Box plot ---------- */
  function boxSpec(w, r) {
    var groups = r.groups.filter(function (g) { return g.n !== null && g.n !== undefined; });
    if (!groups.length) return { empty: r.groups.length ? 'Too few values to show.' : 'No values recorded yet.' };
    var color = T.series[w.color || 0];
    var horiz = w.orientation === 'h';
    var labels = uniqueLabels(groups.map(function (g) { return truncate(g.label, 24); }));
    var trace = {
      type: 'box', q1: groups.map(function (g) { return g.q1; }), median: groups.map(function (g) { return g.median; }),
      q3: groups.map(function (g) { return g.q3; }), lowerfence: groups.map(function (g) { return g.lowerfence; }),
      upperfence: groups.map(function (g) { return g.upperfence; }), mean: groups.map(function (g) { return g.mean; }),
      boxmean: w.showMean ? true : false, boxpoints: false, marker: { color: color }, line: { color: color, width: 1.5 },
      fillcolor: hexToRgba(color, 0.18), whiskerwidth: 0.4, name: fieldLabel(w.field), orientation: horiz ? 'h' : 'v'
    };
    if (horiz) trace.y = labels; else trace.x = labels;
    var ref = targetShape(w, horiz);
    var cat = axis({ type: 'category', showgrid: false, showline: true, ticks: '', title: axisTitle(w.xTitle) });
    var val = valueAxis(w, { title: axisTitle(w.yTitle || truncate(fieldLabel(w.field), 50)) });
    return { data: [trace], layout: baseLayout({ xaxis: horiz ? val : cat, yaxis: horiz ? cat : val, shapes: ref.shapes, annotations: ref.annotations }) };
  }

  /* ---------- Point charts ---------- */
  function pointsEmpty(r) { return r.n === null ? 'Too few values to show.' : (!r.n ? 'No records have values in all of these fields yet.' : null); }
  function groupTraces(r, build) {
    if (!r.groups.length) return [build(null, -1, r.columns.map(function (c) { return c; }))];
    return r.groups.map(function (g, gi) {
      var cols = r.columns.map(function (col) { return col.filter(function (_, j) { return r.group[j] === gi; }); });
      return build(g, gi, cols);
    });
  }
  function scatterSpec(w, r) {
    var e = pointsEmpty(r); if (e) return { empty: e };
    var hasSize = r.dims.length >= 3;
    var maxSize = hasSize ? Math.max.apply(null, r.columns[2].map(Math.abs)) || 1 : 1;
    var multi = r.groups.length > 0;
    var data = groupTraces(r, function (g, gi, cols) {
      var color = multi ? seriesColor(g.code, gi, true, w) : T.series[w.color || 0];
      return {
        type: r.columns[0].length > 1500 ? 'scattergl' : 'scatter', mode: 'markers', name: g ? g.label : 'Records',
        x: cols[0], y: cols[1],
        marker: hasSize
          ? { size: cols[2].map(Math.abs), sizemode: 'area', sizeref: 2 * maxSize / (22 * 22), sizemin: 2, color: hexToRgba(color, 0.4), line: { color: color, width: 1 } }
          : { size: 7, color: hexToRgba(color, 0.7), line: { color: T.cardBg, width: 1 } },
        customdata: hasSize ? cols[2] : undefined,
        hovertemplate: escapeHover(r.dims[0].label) + ': %{x}<br>' + escapeHover(r.dims[1].label) + ': %{y}' + (hasSize ? '<br>' + escapeHover(r.dims[2].label) + ': %{customdata}' : '') + '<extra>' + (g ? escapeHover(g.label) : '') + '</extra>'
      };
    });
    if (r.fit) {
      var xs = [r.fit.xMin, r.fit.xMax];
      var ys = xs.map(function (x) { return r.fit.slope * x + r.fit.intercept; });
      if (r.fit.dateX) xs = xs.map(function (d) { return new Date(d * 86400000).toISOString().slice(0, 10); });
      data.push({ type: 'scatter', mode: 'lines', x: xs, y: ys, name: 'Trend (R² ' + fmt(r.fit.r2, 2) + ')', line: { color: T.ink, width: 1.5, dash: 'dash' }, hoverinfo: 'skip' });
    }
    return {
      data: data,
      layout: baseLayout(Object.assign({
        xaxis: axis({ type: r.dateX ? 'date' : undefined, title: axisTitle(w.xTitle || r.dims[0].label), fixedrange: false, showline: true }),
        yaxis: valueAxis(w, { title: axisTitle(w.yTitle || r.dims[1].label), fixedrange: false })
      }, legendFor(w, multi || !!r.fit)))
    };
  }
  function scatter3dSpec(w, r) {
    var e = pointsEmpty(r); if (e) return { empty: e };
    var multi = r.groups.length > 0;
    var ax = function (t) { return { title: { text: t, font: { color: T.ink2, size: 11 } }, gridcolor: T.grid, color: T.ink2, backgroundcolor: 'rgba(0,0,0,0)', showbackground: false }; };
    return {
      data: groupTraces(r, function (g, gi, cols) {
        var color = multi ? seriesColor(g.code, gi, true, w) : T.series[w.color || 0];
        return { type: 'scatter3d', mode: 'markers', name: g ? g.label : 'Records', x: cols[0], y: cols[1], z: cols[2],
          marker: { size: 3.5, color: color, opacity: 0.8 } };
      }),
      layout: baseLayout(Object.assign({ margin: { l: 0, r: 0, t: 0, b: 0 },
        scene: { xaxis: ax(r.dims[0].label), yaxis: ax(r.dims[1].label), zaxis: ax(r.dims[2].label), bgcolor: 'rgba(0,0,0,0)' } }, legendFor(w, multi)))
    };
  }
  function splomSpec(w, r) {
    var e = pointsEmpty(r); if (e) return { empty: e };
    var multi = r.groups.length > 0;
    var layout = baseLayout(Object.assign({ dragmode: 'select', hovermode: 'closest', margin: { l: 4, r: 8, t: multi ? 8 : 10, b: 4 } }, legendFor(w, multi)));
    r.dims.forEach(function (d, i) {
      var k = i === 0 ? '' : String(i + 1);
      layout['xaxis' + k] = axis({ showline: false, title: axisTitle(truncate(d.label, 22)), fixedrange: false });
      layout['yaxis' + k] = axis({ showline: false, title: axisTitle(truncate(d.label, 22)), fixedrange: false });
    });
    var traces = groupTraces(r, function (g, gi, cols) {
      var color = multi ? seriesColor(g.code, gi, true, w) : T.series[w.color || 0];
      return { type: 'splom', name: g ? g.label : 'Records', dimensions: r.dims.map(function (d, i) { return { label: truncate(d.label, 22), values: cols[i] }; }),
        showupperhalf: false, diagonal: { visible: false }, marker: { size: 4, color: hexToRgba(color, 0.65), line: { width: 0 } } };
    });
    return { data: traces, layout: layout };
  }
  function parcoordsSpec(w, r) {
    var e = pointsEmpty(r); if (e) return { empty: e };
    var line;
    if (r.groups.length) {
      var k = r.groups.length;
      var scale = [];
      r.groups.forEach(function (g, i) { var c = seriesColor(g.code, i, true, w); scale.push([i / k, c], [(i + 1) / k, c]); });
      line = { color: r.group.map(function (gi) { return gi + 0.5; }), colorscale: scale, cmin: 0, cmax: k };
    } else {
      line = { color: r.columns[0], colorscale: seqScale(), showscale: false };
    }
    return {
      data: [{ type: 'parcoords', line: line,
        labelfont: { color: T.ink, size: 11 }, tickfont: { color: T.ink2, size: 10 }, rangefont: { color: T.ink2, size: 9 },
        dimensions: r.dims.map(function (d, i) { return { label: truncate(d.label, 24), values: r.columns[i] }; }) }],
      layout: baseLayout({ margin: { l: 50, r: 50, t: r.groups.length ? 62 : 40, b: 20 },
        annotations: r.groups.length ? r.groups.map(function (g, i) { return { text: '■ ' + escapeHover(g.label), font: { color: seriesColor(g.code, i, true, w), size: 11 }, showarrow: false, xref: 'paper', yref: 'paper', x: i / Math.max(1, r.groups.length), xanchor: 'left', y: 1.2, yanchor: 'bottom' }; }) : [] })
    };
  }
  function violinSpec(w, r) {
    var e = pointsEmpty(r); if (e) return { empty: e };
    var multi = r.groups.length > 0;
    return {
      data: groupTraces(r, function (g, gi, cols) {
        var color = multi ? seriesColor(g.code, gi, true, w) : T.series[w.color || 0];
        return { type: 'violin', name: g ? truncate(g.label, 24) : fieldLabel(w.field), y: cols[0], x0: g ? truncate(g.label, 24) : '',
          box: { visible: true, width: 0.12, fillcolor: T.cardBg, line: { color: color } }, meanline: { visible: !!w.showMean, color: T.ink },
          points: false, line: { color: color, width: 1.5 }, fillcolor: hexToRgba(color, 0.35), spanmode: 'hard', hoveron: 'violins+kde' };
      }),
      layout: baseLayout({ violingap: 0.25, xaxis: axis({ showgrid: false, title: axisTitle(w.xTitle) }), yaxis: valueAxis(w, { title: axisTitle(w.yTitle || fieldLabel(w.field)) }) })
    };
  }

  /* ---------- 2D histogram / contour / surface ---------- */
  function gridSpec(w, r) {
    if (r.n === null) return { empty: 'Too few values to show.' };
    if (!r.n) return { empty: 'No records have both values yet.' };
    var style = w.style || 'heatmap';
    var label = r.measure === 'mean' ? 'Mean ' + fieldLabel(w.valueField) : 'Records';
    var xt = w.xTitle || fieldLabel(w.field), yt = w.yTitle || fieldLabel(w.yField);
    var base = { x: r.x, y: r.y, z: r.z, colorscale: seqScale(), hovertemplate: escapeHover(xt) + ' ≈ %{x}<br>' + escapeHover(yt) + ' ≈ %{y}<br>' + escapeHover(label) + ': %{z:,.1f}<extra></extra>',
      colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: T.ink2, size: 10 }, title: { text: label, font: { color: T.ink2, size: 11 }, side: 'right' } } };
    if (style === 'surface') {
      var ax = function (t) { return { title: { text: t, font: { color: T.ink2, size: 11 } }, gridcolor: T.grid, color: T.ink2, showbackground: false }; };
      return { data: [Object.assign({ type: 'surface', hovertemplate: undefined }, base)],
        layout: baseLayout({ margin: { l: 0, r: 0, t: 0, b: 0 }, scene: { xaxis: ax(xt), yaxis: ax(yt), zaxis: ax(label), bgcolor: 'rgba(0,0,0,0)' } }) };
    }
    var t = Object.assign({ type: style === 'contour' ? 'contour' : 'heatmap', hoverongaps: false }, base);
    if (style === 'contour') { t.contours = { coloring: 'fill', showlines: true }; t.line = { color: T.cardBg, width: 0.5, smoothing: 0.85 }; t.connectgaps = true; }
    else { t.xgap = 1; t.ygap = 1; }
    return { data: [t], layout: baseLayout({ xaxis: axis({ title: axisTitle(xt), showgrid: false }), yaxis: axis({ title: axisTitle(yt), showgrid: false }) }) };
  }

  /* ---------- Treemap / sunburst / icicle ---------- */
  function hierarchySpec(w, r) {
    if (!r.nodes.length) return { empty: 'No data yet.' };
    var type = ['sunburst', 'icicle'].indexOf(w.style) >= 0 ? w.style : 'treemap';
    var levelFields = [w.field, w.groupBy, w.field3].filter(Boolean);
    return {
      data: [{
        type: type, ids: r.nodes.map(function (n) { return n.id; }), parents: r.nodes.map(function (n) { return n.parent; }),
        labels: r.nodes.map(function (n) { return n.label; }), values: r.nodes.map(function (n) { return n.value; }),
        branchvalues: r.branchvalues, customdata: r.nodes.map(function (n) { return [n.depth, n.id.split('\u001f').pop()]; }),
        textinfo: type === 'sunburst' ? 'label+percent parent' : 'label+value+percent parent',
        hovertemplate: '<b>%{label}</b><br>%{value:,} records<br>%{percentParent:.0%} of %{parent}<extra></extra>',
        marker: { line: { color: T.cardBg, width: 2 } }, outsidetextfont: { color: T.ink }, insidetextfont: { color: '#ffffff' },
        tiling: type === 'treemap' ? { pad: 2 } : undefined, pathbar: { visible: type !== 'sunburst', textfont: { color: T.ink } }
      }],
      layout: baseLayout({ margin: { l: 2, r: 2, t: type === 'sunburst' ? 4 : 24, b: 2 }, treemapcolorway: T.series, sunburstcolorway: T.series, iciclecolorway: T.series, extendtreemapcolors: true, extendsunburstcolors: true }),
      onClick: function (ev) {
        var p = ev.points[0];
        if (p && p.customdata && p.customdata[0] === 0) toggleCross(levelFields[0], p.customdata[1], p.label);
      }
    };
  }

  /* ---------- Sankey ---------- */
  function sankeySpec(w, r) {
    if (!r.links.length) return { empty: 'No records flow between these fields yet.' };
    var nodeColors = r.nodes.map(function (n, i) {
      var stageNodes = r.nodes.filter(function (m) { return m.stage === n.stage; });
      return T.series[stageNodes.indexOf(n) % T.series.length];
    });
    return {
      data: [{
        type: 'sankey', arrangement: 'snap', valueformat: ',d', valuesuffix: ' records',
        node: { label: r.nodes.map(function (n) { return n.label; }), color: nodeColors, pad: 14, thickness: 14, line: { color: T.cardBg, width: 1 },
          hovertemplate: '%{label}<br>%{value:,} records<extra></extra>' },
        link: { source: r.links.map(function (l) { return l.source; }), target: r.links.map(function (l) { return l.target; }),
          value: r.links.map(function (l) { return l.value; }), color: r.links.map(function (l) { return hexToRgba(nodeColors[l.source], 0.35); }),
          hovertemplate: '%{source.label} → %{target.label}<br>%{value:,} records<extra></extra>' },
        textfont: { color: T.ink, size: 11 }
      }],
      layout: baseLayout({ margin: { l: 8, r: 8, t: 26, b: 8 },
        annotations: r.stages.map(function (s, i) { return { text: '<b>' + escapeHover(truncate(s, 30)) + '</b>', x: r.stages.length > 1 ? i / (r.stages.length - 1) : 0.5, xanchor: i === 0 ? 'left' : i === r.stages.length - 1 ? 'right' : 'center', y: 1.06, xref: 'paper', yref: 'paper', showarrow: false, font: { size: 11, color: T.ink2 } }; }) })
    };
  }

  /* ---------- Funnel and waterfall ---------- */
  function funnelSpec(w, r) {
    var steps = r.steps;
    if (!steps.length) return { empty: 'Add steps in the chart settings.' };
    if (w.style === 'funnelarea') {
      return { data: [{ type: 'funnelarea', labels: steps.map(function (s) { return s.label; }), values: steps.map(function (s) { return s.value || 0; }),
        marker: { colors: steps.map(function (s, i) { return T.series[i] || T.other; }), line: { color: T.cardBg, width: 2 } }, textinfo: 'label+value', textfont: { color: '#ffffff' },
        hovertemplate: '%{label}<br>%{value:,} records (%{percent})<extra></extra>' }], layout: baseLayout({ margin: { l: 8, r: 8, t: 8, b: 8 } }) };
    }
    return {
      data: [{ type: 'funnel', y: steps.map(function (s) { return s.label; }), x: steps.map(function (s) { return s.value; }),
        textinfo: 'value+percent initial', textposition: 'inside', textfont: { color: '#ffffff' },
        marker: { color: T.series[w.color || 0], line: { color: T.cardBg, width: 1 } }, connector: { fillcolor: hexToRgba(T.series[w.color || 0], 0.15), line: { color: T.line, width: 1 } },
        hovertemplate: '%{y}<br>%{x:,} records<br>%{percentInitial:.0%} of first step, %{percentPrevious:.0%} of previous<extra></extra>' }],
      layout: baseLayout({ yaxis: axis({ showgrid: false }), xaxis: axis({ showgrid: false, showticklabels: false }), margin: { l: 4, r: 12, t: 8, b: 4 } })
    };
  }
  function waterfallSpec(w, r) {
    var steps = r.steps;
    if (!steps.length) return { empty: 'Add steps in the chart settings.' };
    var labels = steps.map(function (s) { return s.label; }).concat(['Result']);
    var y = steps.map(function (s) { return s.value === null ? 0 : (s.sign === '-' ? -s.value : s.value); }).concat([0]);
    var measure = steps.map(function (s) { return s.sign === '=' ? 'absolute' : 'relative'; }).concat(['total']);
    return {
      data: [{ type: 'waterfall', x: labels, y: y, measure: measure,
        text: y.map(function (v, i) { return i === y.length - 1 ? '' : (v > 0 && measure[i] === 'relative' ? '+' : '') + nf0.format(v); }), textposition: 'outside', cliponaxis: false,
        textfont: { color: T.ink2, size: 11 },
        increasing: { marker: { color: '#2e7d32' } }, decreasing: { marker: { color: '#c43233' } }, totals: { marker: { color: T.series[0] } },
        connector: { line: { color: T.axis, width: 1, dash: 'dot' } }, hovertemplate: '%{x}<br>%{y:,}<extra></extra>' }],
      layout: baseLayout({ xaxis: axis({ type: 'category', showgrid: false, showline: true }), yaxis: axis({ tickformat: ',d', title: axisTitle(w.yTitle || 'Records') }), margin: { l: 4, r: 12, t: 20, b: 4 } })
    };
  }

  /* ---------- Gantt ---------- */
  function ganttSpec(w, r) {
    if (!r.items.length) return { empty: 'No dates recorded yet.' };
    var color = T.series[w.color || 0];
    var dayMs = 86400000;
    return {
      data: [{ type: 'bar', orientation: 'h', y: uniqueLabels(r.items.map(function (it) { return truncate(it.label, 28); })),
        base: r.items.map(function (it) { return it.start; }),
        x: r.items.map(function (it) { return (new Date(it.end) - new Date(it.start)) + dayMs; }),
        marker: { color: color }, customdata: r.items.map(function (it) { return [it.start, it.end, it.n, fmt(it.medianDays, 0)]; }),
        hovertemplate: '<b>%{y}</b><br>%{customdata[0]} to %{customdata[1]}<br>%{customdata[2]:,} records · median %{customdata[3]} days<extra></extra>' }],
      layout: baseLayout({ bargap: 0.35, margin: { l: 4, r: 12, t: 22, b: 4, pad: 4 }, xaxis: axis({ type: 'date', showline: true, fixedrange: false }), yaxis: axis({ type: 'category', autorange: 'reversed', showgrid: false }),
        shapes: [{ type: 'line', x0: new Date().toISOString().slice(0, 10), x1: new Date().toISOString().slice(0, 10), yref: 'paper', y0: 0, y1: 1, line: { color: T.ink2, width: 1, dash: 'dot' } }],
        annotations: [{ x: new Date().toISOString().slice(0, 10), yref: 'paper', y: 1, text: 'Today', showarrow: false, yanchor: 'bottom', font: { size: 10, color: T.ink2 } }] })
    };
  }

  /* ---------- Radar ---------- */
  function radarSpec(w, r) {
    if (!r.series.length) return { empty: 'No data yet.' };
    var multi = r.series.length > 1 || !!r.series[0].label;
    var maxPer = r.axes.map(function (_, i) { return Math.max.apply(null, r.series.map(function (s) { return s.values[i] || 0; })) || 1; });
    var data = r.series.map(function (s, i) {
      var color = seriesColor(s.code, i, multi, w);
      var vals = s.values.map(function (v, j) { return v === null ? null : (w.normalize ? 100 * v / maxPer[j] : v); });
      var axes = r.axes.map(function (a) { return truncate(a, 18); });
      return { type: 'scatterpolar', name: s.label || cap(r.stat), r: vals.concat([vals[0]]), theta: axes.concat([axes[0]]),
        customdata: s.values.concat([s.values[0]]), fill: 'toself', fillcolor: hexToRgba(color, 0.15), line: { color: color, width: 2 }, marker: { size: 6, color: color },
        hovertemplate: '%{theta}<br>' + cap(r.stat) + ': %{customdata:,.2f}<extra>' + escapeHover(s.label) + '</extra>' };
    });
    return {
      data: data,
      layout: baseLayout(Object.assign({ margin: { l: 70, r: 70, t: 40, b: 40 },
        polar: { bgcolor: 'rgba(0,0,0,0)', radialaxis: { gridcolor: T.grid, linecolor: T.axis, tickfont: { color: T.ink2, size: 9 }, ticksuffix: w.normalize ? '%' : '', range: w.normalize ? [0, 100] : undefined },
          angularaxis: { gridcolor: T.grid, linecolor: T.axis, tickfont: { color: T.ink, size: 11 } } } }, legendFor(w, multi)))
    };
  }

  /* ---------- Point / density map ---------- */
  function mapSpec(w, r, el) {
    var hasOverlays = !!(w.overlays && w.overlays.length);
    if (!r.points.length && !hasOverlays) return { empty: r.suppressed ? 'All locations have too few records to show.' : 'No locations recorded yet.' };
    var style = w.style || 'bubbles';
    if (style !== 'bubbles' && !state.boot.onlineMaps) style = 'bubbles';
    var kind = style === 'bubbles' ? 'geo' : 'map';
    var multi = r.groups.length > 0;
    var geoBase = function (data) {
      return { data: data, mapKind: 'geo', layout: baseLayout(Object.assign({ margin: { l: 0, r: 0, t: 0, b: 0 },
        geo: geoLayout({ fitbounds: 'locations', projection: { type: 'mercator' } }) }, legendFor(w, multi))) };
    };
    if (!r.points.length) { // only uploaded layers on this map
      return kind === 'geo' ? geoBase([]) : { data: [], mapKind: 'map', layout: tileLayout([0], [0], el) };
    }
    var max = Math.max.apply(null, r.points.map(function (p) { return p.count; }));
    var groups = multi ? r.groups : [{ code: '', label: 'Records' }];
    var lats = r.points.map(function (p) { return p.lat; }), lons = r.points.map(function (p) { return p.lon; });
    if (style === 'density') {
      return { mapKind: 'map', data: [{ type: 'densitymap', name: 'Records', lat: lats, lon: lons, z: r.points.map(function (p) { return p.count; }), radius: 20, colorscale: heatScale(), showscale: false, opacity: 0.9,
        // Weights scale from zmin, so zmin must be 0 or single-record locations get no weight at all
        zmin: 0, zmax: Math.max(3, 2 * max),
        hovertemplate: '%{z:,} records<extra></extra>' }], layout: tileLayout(lats, lons, el) };
    }
    var data = groups.map(function (g, gi) {
      var pts = r.points.filter(function (p) { return !multi || p.g === g.code; });
      var color = multi ? seriesColor(g.code, gi, true, w) : T.series[w.color || 0];
      return {
        type: kind === 'map' ? 'scattermap' : 'scattergeo', name: g.label,
        lat: pts.map(function (p) { return p.lat; }), lon: pts.map(function (p) { return p.lon; }), customdata: pts.map(function (p) { return p.count; }),
        marker: { size: pts.map(function (p) { return 6 + 26 * Math.sqrt(p.count / max); }), color: color, opacity: 0.75, line: kind === 'map' ? undefined : { color: T.cardBg, width: 1 } },
        hovertemplate: '%{customdata:,} records<br>near %{lat:.' + r.precision + 'f}, %{lon:.' + r.precision + 'f}<extra>' + (multi ? escapeHover(g.label) : '') + '</extra>'
      };
    });
    if (kind === 'map') return { data: data, mapKind: 'map', layout: Object.assign(tileLayout(lats, lons, el), legendFor(w, multi)) };
    return geoBase(data);
  }
  function geoLayout(extra) {
    return Object.assign({
      resolution: 50, projection: { type: 'natural earth' }, showland: true, landcolor: T.dark ? '#2a2f38' : '#eef0f2',
      showocean: true, oceancolor: T.dark ? '#141821' : '#ffffff', showlakes: true, lakecolor: T.dark ? '#141821' : '#ffffff',
      showcountries: true, countrycolor: T.axis, coastlinecolor: T.axis, showframe: false, bgcolor: 'rgba(0,0,0,0)'
    }, extra || {});
  }
  function tileLayout(lats, lons, el) {
    var minLat = Math.min.apply(null, lats), maxLat = Math.max.apply(null, lats), minLon = Math.min.apply(null, lons), maxLon = Math.max.apply(null, lons);
    // Fit the points: web-map zoom z shows 360 / 2^z degrees of longitude per 256 px of map width
    var W = (el && el.clientWidth) || 500, H = (el && el.clientHeight) || 400;
    var latSpan = Math.max(maxLat - minLat, 0.02) * 1.25, lonSpan = Math.max(maxLon - minLon, 0.02) * 1.25;
    var zoom = Math.max(1, Math.min(14, Math.min(Math.log2(360 * W / 256 / lonSpan), Math.log2(170 * H / 256 / latSpan)) - 0.3));
    return baseLayout({ margin: { l: 0, r: 0, t: 0, b: 0 },
      map: { style: T.dark ? 'carto-darkmatter' : 'carto-positron', center: { lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2 }, zoom: zoom } });
  }

  /* ---------- Choropleth ---------- */
  function drawChoropleth(el, w, r) {
    var theme = T;
    var s = r.series[0];
    var items = r.categories.map(function (c, i) { return { code: c.code, label: c.label, value: s ? s.values[i] : null }; }).filter(function (x) { return x.value !== null && x.code !== OTHER; });
    if (!items.length) { el.replaceWith(h('div', { class: 'ds-message', text: 'No data yet.' })); return; }
    var locs = items.map(function (x) { return w.geoMatch === 'label' ? x.label : x.code; });
    var isCount = r.measure === 'count';
    var trace = { type: 'choropleth', locations: locs, z: items.map(function (x) { return x.value; }), text: items.map(function (x) { return x.label; }),
      colorscale: seqScale(), marker: { line: { color: T.cardBg, width: 0.8 } },
      colorbar: { thickness: 10, outlinewidth: 0, tickfont: { color: T.ink2, size: 10 } },
      hovertemplate: '%{text}<br>%{z:,.' + (isCount ? 0 : w.decimals) + 'f}' + (isCount ? ' records' : '') + '<extra></extra>' };
    function draw(geojson, key) {
      var layout;
      if (geojson) {
        trace.geojson = geojson;
        trace.featureidkey = 'properties.' + (w.geoKey || key);
        layout = baseLayout({ margin: { l: 0, r: 0, t: 0, b: 0 }, geo: geoLayout({ fitbounds: 'geojson', visible: false, projection: { type: 'mercator' } }) });
      } else {
        trace.locationmode = w.geoMatch === 'iso3' ? 'ISO-3' : 'country names';
        var scope = ['africa', 'europe', 'asia', 'usa'].indexOf(w.geo) >= 0 ? w.geo : 'world';
        if (scope === 'usa') trace.locationmode = 'USA-states';
        layout = baseLayout({ margin: { l: 0, r: 0, t: 0, b: 0 }, geo: geoLayout({ scope: scope, fitbounds: scope === 'world' ? 'locations' : false }) });
      }
      var extra = w.overlays && w.overlays.length ? overlayTraces(w, 'geo') : Promise.resolve([]);
      extra.then(function (tr) { return withTheme(theme, function () {
        if (tr.length) Object.assign(layout, { showlegend: true, legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom', font: { color: T.ink2, size: 12 } } });
        return Plotly.newPlot(el, [trace].concat(tr), layout, plotConfig(w));
      }); }).then(function () {
        el.on('plotly_click', function (ev) {
          var p = ev.points[0];
          if (!p || p.curveNumber !== 0) return;
          var item = items[p.pointIndex !== undefined ? p.pointIndex : p.pointNumber];
          if (item) toggleCross(w.field, fieldKind(w.field) === 'text' ? item.label : item.code, item.label);
        });
      }).catch(function (e) { el.replaceWith(h('div', { class: 'ds-message is-error', text: e.message })); });
    }
    if (!/^(custom|layer):/.test(w.geo || '')) { draw(null); return; }
    loadGeo(w.geo)
      .then(function (g) { withTheme(theme, function () { draw(g.geojson, g.key); }); })
      .catch(function (e) { el.replaceWith(h('div', { class: 'ds-message is-error', text: e.message })); });
  }

  /**
   * GeoJSON files (RFC 7946) wind outer rings anticlockwise; Plotly's offline geo engine (d3-geo)
   * expects clockwise and would otherwise fill the whole globe except the area. Re-orient in place.
   */
  function rewindGeo(gj) {
    function clockwise(ring) {
      var s = 0;
      for (var i = 0; i < ring.length - 1; i++) s += (ring[i + 1][0] - ring[i][0]) * (ring[i + 1][1] + ring[i][1]);
      return s > 0;
    }
    function fix(rings) { return rings.map(function (ring, i) { var cw = clockwise(ring); return (i === 0 ? !cw : cw) ? ring.slice().reverse() : ring; }); }
    (gj.features || []).forEach(function (f) {
      var g = f && f.geometry;
      if (!g) return;
      if (g.type === 'Polygon') g.coordinates = fix(g.coordinates);
      else if (g.type === 'MultiPolygon') g.coordinates = g.coordinates.map(fix);
    });
  }

  /* ---------- Form completion ---------- */
  function statusSpec(w, r) {
    if (!r.forms.length) return { empty: 'No forms you can view.' };
    var forms = r.forms.map(function (f) { return truncate(f.form, 30); });
    var parts = [['complete', 'Complete'], ['unverified', 'Unverified'], ['incomplete', 'Incomplete'], ['notStarted', 'No data']];
    return {
      data: parts.map(function (p) {
        return { type: 'bar', orientation: 'h', name: p[1], y: forms, x: r.forms.map(function (f) { return f[p[0]]; }),
          marker: { color: STATUS[p[0]], line: { color: T.cardBg, width: 1 } },
          hovertemplate: '%{y}<br><b>' + p[1] + '</b>: %{x:,} records<extra></extra>' };
      }),
      layout: baseLayout({ barmode: 'stack', barnorm: 'percent', bargap: 0.3, showlegend: true,
        legend: { orientation: 'h', x: 0, y: 1.02, yanchor: 'bottom', traceorder: 'normal', font: { color: T.ink2, size: 12 } },
        xaxis: axis({ ticksuffix: '%', range: [0, 100] }), yaxis: axis({ type: 'category', autorange: 'reversed', showgrid: false }) })
    };
  }

  /* ================================================================== */
  /* Table view, CSV, full screen                                        */
  /* ================================================================== */

  function cell(v, isCount, decimals) {
    if (v === null || v === undefined) return isCount ? suppressedLabel() : '–';
    return isCount ? nf0.format(v) : fmt(v, decimals);
  }
  function toTable(w, r) {
    switch (r.kind) {
      case 'categorical': {
        var isCount = r.measure === 'count';
        var multi = r.series.length > 1 || !!(r.series[0] && r.series[0].label);
        var heads = [fieldLabel(w.field)].concat(multi ? r.series.map(function (s) { return s.label; }) : [r.measure === 'percent' ? '% of records' : (isCount ? 'Records' : r.measure)]);
        return { headers: heads, rows: r.categories.map(function (c, i) {
          return [c.label].concat(r.series.map(function (s) { return r.measure === 'percent' && s.values[i] !== null ? fmt(s.values[i], 1) + '%' : cell(s.values[i], isCount, w.decimals); }));
        }) };
      }
      case 'time':
        return { headers: ['Period starting'].concat(r.series.map(function (s) { return s.label || 'Value'; })),
          rows: r.x.map(function (x, i) { return [x].concat(r.series.map(function (s) { return cell(s.values[i], r.measure === 'count', w.decimals); })); }) };
      case 'histogram':
        return { headers: ['From', 'To (exclusive)'].concat(r.series.map(function (s) { return s.label || 'Count'; })),
          rows: r.edges.slice(0, -1).map(function (e, i) { return [fmt(e), fmt(r.edges[i + 1])].concat(r.series.map(function (s) { return cell(s.counts[i], true); })); }) };
      case 'box':
        return { headers: ['Group', 'n', 'Lower whisker', 'Q1', 'Median', 'Q3', 'Upper whisker', 'Mean', 'SD'],
          rows: r.groups.map(function (g) { return g.n === null ? [g.label, suppressedLabel(), '', '', '', '', '', '', ''] : [g.label, nf0.format(g.n), fmt(g.lowerfence), fmt(g.q1), fmt(g.median), fmt(g.q3), fmt(g.upperfence), fmt(g.mean), fmt(g.sd)]; }) };
      case 'points': {
        var gl = r.groups.length ? ['Group'] : [];
        return { headers: r.dims.map(function (d) { return d.label; }).concat(gl),
          rows: (r.columns[0] || []).slice(0, 500).map(function (_, j) { return r.columns.map(function (c) { return String(c[j]); }).concat(r.groups.length ? [r.groups[r.group[j]] ? r.groups[r.group[j]].label : ''] : []); }) };
      }
      case 'grid':
        return { headers: ['Y \\ X'].concat(r.x.map(function (x) { return fmt(x); })), rows: r.y.map(function (y, i) { return [fmt(y)].concat(r.z[i].map(function (v) { return v === null ? '' : fmt(v); })); }) };
      case 'hierarchy':
        return { headers: ['Path', 'Records'], rows: r.nodes.map(function (n) { return [n.id.split('\u001f').map(function (_, i, a) { return i === a.length - 1 ? n.label : '…'; }).join(' / '), nf0.format(n.value)]; }) };
      case 'sankey':
        return { headers: ['From', 'To', 'Records'], rows: r.links.map(function (l) { return [r.nodes[l.source].label, r.nodes[l.target].label, nf0.format(l.value)]; }) };
      case 'steps':
        return { headers: ['Step', 'Records'], rows: r.steps.map(function (s) { return [(s.sign === '=' ? '' : s.sign + ' ') + s.label, cell(s.value, true)]; }) };
      case 'gantt':
        return { headers: ['Group', 'Start', 'End', 'Records', 'Median days'], rows: r.items.map(function (it) { return [it.label, it.start, it.end, nf0.format(it.n), fmt(it.medianDays, 0)]; }) };
      case 'radar':
        return { headers: ['Field'].concat(r.series.map(function (s) { return s.label || cap(r.stat); })), rows: r.axes.map(function (a, i) { return [a].concat(r.series.map(function (s) { return fmt(s.values[i]); })); }) };
      case 'map':
        return { headers: ['Latitude', 'Longitude', 'Records'].concat(r.groups.length ? ['Group'] : []), rows: r.points.map(function (p) { return [String(p.lat), String(p.lon), nf0.format(p.count)].concat(r.groups.length ? [(r.groups.filter(function (g) { return g.code === p.g; })[0] || {}).label || ''] : []); }) };
      case 'status':
        return { headers: ['Form', 'Complete', 'Unverified', 'Incomplete', 'No data'], rows: r.forms.map(function (f) { return [f.form, cell(f.complete, true), cell(f.unverified, true), cell(f.incomplete, true), cell(f.notStarted, true)]; }) };
      case 'kpi':
        return { headers: ['Statistic', 'Value'], rows: [[r.stat, kpiValueText(w, r)]].concat(r.trend ? r.trend.x.map(function (x, i) { return [x, cell(r.trend.y[i], r.stat === 'count', w.decimals)]; }) : []) };
      case 'table': {
        var hh = [r.rowHeader].concat(r.columns).concat(['Total']);
        return { headers: hh, rows: r.rows.map(function (row) { return [row.label].concat(row.cells.map(function (c) { return cell(c, true); })).concat([cell(row.total, true)]); }) };
      }
    }
    return { headers: [], rows: [] };
  }

  function downloadCsv(w) {
    var r = state.results[w.id];
    if (!r || r.kind === 'error' || r.kind === 'denied') { toast('Nothing to download yet.'); return; }
    var t = toTable(w, r);
    var esc = function (v) { v = String(v === null || v === undefined ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var csv = [t.headers].concat(t.rows).map(function (row) { return row.map(esc).join(','); }).join('\r\n');
    saveBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), slug(w.title || autoTitle(w)) + '.csv');
  }
  function saveBlob(blob, name) {
    var a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function openExpanded(w) {
    var r = state.results[w.id];
    var card = buildCard(w, true);
    card.classList.add('ds-expanded');
    var m = openModal({ title: w.title || autoTitle(w) || 'Chart', body: card, size: 'xl', foot: [btn('Close', { onclick: function () { m.close(); } })] });
    paintInto(card, w, r, { height: Math.max(360, Math.round(window.innerHeight * 0.68)) });
  }

  /* ================================================================== */
  /* Editing - dashboard level                                           */
  /* ================================================================== */

  function blankDashboard() {
    return { id: '', title: 'New dashboard', description: '', refresh: 60, dateFilterField: '', dagFilter: true, eventFilter: true, crossFilter: true,
      theme: { preset: 'clean', palette: 'default' }, calcs: [], widgets: [] };
  }
  function enterEdit(draft, dirty) {
    state.draft = draft;
    state.draft.theme = state.draft.theme || { preset: 'clean', palette: 'default' };
    state.draft.calcs = state.draft.calcs || [];
    if (!draft.id) { // new dashboard: include the calculated fields shared with all dashboards
      var own = draft.calcs.filter(function (c) { return !c.shared; });
      var ownNames = own.map(function (c) { return c.name; });
      var add = (state.boot.sharedCalcs || []).filter(function (c) { return !(c.dashboards || []).length && ownNames.indexOf(c.name) < 0; });
      draft.calcs = clone(add).concat(own);
    }
    state.sharedSeen = draft.calcs.filter(function (c) { return c.shared; }).map(function (c) { return c.name; });
    state.mode = 'edit'; state.dirty = !!dirty; state.results = {};
    renderApp();
  }
  function startEdit() { enterEdit(clone(state.current), false); }
  function newDashboard() { enterEdit(blankDashboard(), true); openDashboardSettings('general'); }
  function duplicateDashboard() { var d = clone(state.current); d.id = ''; d.updatedAt = ''; d.title += ' (copy)'; enterEdit(d, true); }
  function autogenerate() {
    api('autogenerate').then(function (data) {
      enterEdit(data.dashboard, true);
      toast('Here is a starter dashboard. Change anything, then click Save.');
    }).catch(function (e) { toast(e.message, true); });
  }
  function cancelEdit() {
    if (state.dirty) {
      confirmDialog({ title: 'Discard changes?', message: 'You have unsaved changes to this dashboard. Discard them?', ok: 'Discard changes', danger: true })
        .then(function (yes) { if (yes) { state.dirty = false; cancelEdit(); } });
      return;
    }
    state.mode = 'view'; state.draft = null; state.dirty = false; state.results = {};
    state.current = state.current || state.boot.dashboards[0] || null;
    renderApp();
  }
  function saveDraft(force) {
    api('save', { dashboard: state.draft, baseUpdatedAt: state.draft.updatedAt || '', force: !!force, sharedSeen: state.sharedSeen || [] }).then(function (data) {
      var saved = data.dashboard;
      state.current = saved; state.mode = 'view'; state.draft = null; state.dirty = false;
      // Reload the list: shared calculated fields may have changed in other dashboards too
      return api('bootstrap').then(function (boot) {
        state.boot.dashboards = boot.dashboards; state.boot.sharedCalcs = boot.sharedCalcs;
        state.current = boot.dashboards.filter(function (d) { return d.id === saved.id; })[0] || saved;
      }, function () {
        var list = state.boot.dashboards;
        var i = list.findIndex(function (d) { return d.id === saved.id; });
        if (i >= 0) list[i] = saved; else list.push(saved);
      }).then(function () { toast('Dashboard saved.'); renderApp(); });
    }).catch(function (e) {
      if (e.conflict) {
        confirmDialog({ title: 'Someone else saved this dashboard', message: e.message, ok: 'Save anyway (replace their changes)', danger: true })
          .then(function (yes) { if (yes) saveDraft(true); });
        return;
      }
      toast(e.message, true);
    });
  }
  function deleteDashboard() {
    confirmDialog({ title: 'Delete dashboard?', message: 'Delete the dashboard "' + state.current.title + '" and its version history? Everyone who uses it will lose it. This cannot be undone.',
      ok: 'Delete dashboard', danger: true, typeToConfirm: 'DELETE' }).then(function (yes) { if (yes) doDeleteDashboard(); });
  }
  function doDeleteDashboard() {
    api('delete', { id: state.current.id }).then(function () {
      state.boot.dashboards = state.boot.dashboards.filter(function (d) { return d.id !== state.current.id; });
      state.current = state.boot.dashboards[0] || null;
      state.results = {};
      toast('Dashboard deleted.');
      renderApp();
    }).catch(function (e) { toast(e.message, true); });
  }
  function exportDashboard() {
    var d = clone(state.current);
    delete d.id; delete d.updatedAt; delete d.updatedBy;
    saveBlob(new Blob([JSON.stringify({ chartStudio: 2, dashboard: d }, null, 2)], { type: 'application/json' }), slug(d.title) + '.json');
  }
  function importDashboard() {
    var input = h('input', { type: 'file', accept: 'application/json,.json', style: 'display:none' });
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) return;
      file.text().then(function (txt) {
        var obj = JSON.parse(txt);
        var d = obj && obj.dashboard ? obj.dashboard : obj;
        if (!d || !Array.isArray(d.widgets)) throw new Error('That file is not a ChArt Studio export.');
        d.id = ''; d.updatedAt = '';
        d.widgets.forEach(function (w) { w.id = newId(); });
        enterEdit(Object.assign(blankDashboard(), d), true);
        toast('Imported. Charts that use fields missing from this project will say so. Click Save to keep it.');
      }).catch(function (e) { toast(e.message || 'Could not read that file.', true); });
    });
    document.body.appendChild(input);
    input.click();
    setTimeout(function () { input.remove(); }, 60000);
  }

  function openHistory() {
    var body = h('div', null, h('div', { class: 'ds-message' }, fa('fa-spinner', 'fa-spin'), ' Loading…'));
    var m = openModal({ title: 'Earlier versions', body: body, size: 'md', foot: [btn('Close', { onclick: function () { m.close(); } })] });
    api('history', { id: state.draft.id }).then(function (data) {
      body.replaceChildren();
      if (!data.versions.length) { body.appendChild(h('p', { text: 'No earlier versions yet. Each time you save, the previous version is kept here (up to 10).' })); return; }
      var t = h('table', { class: 'table table-sm ds-history' }, h('thead', null, h('tr', null, ['Saved', 'By', 'Title', 'Charts', ''].map(function (x) { return h('th', { text: x }); }))));
      var tb = h('tbody');
      data.versions.forEach(function (v) {
        tb.appendChild(h('tr', null, h('td', { text: v.updatedAt || '' }), h('td', { text: v.updatedBy || '' }), h('td', { text: v.title }), h('td', { text: String((v.widgets || []).length) }),
          h('td', null, btn('Open in editor', { icon: 'fa-rotate-left', onclick: function () {
            var keep = { id: state.draft.id, updatedAt: state.draft.updatedAt };
            m.close();
            enterEdit(Object.assign(clone(v), keep), true);
            toast('Earlier version loaded. Click Save to make it the current version.');
          } }))));
      });
      t.appendChild(tb);
      body.appendChild(t);
    }).catch(function (e) { body.replaceChildren(h('div', { class: 'red', text: e.message })); });
  }

  /* ---------- Dashboard settings: general, appearance, calculated fields ---------- */
  function openDashboardSettings(tab) {
    var d = state.draft;
    var work = clone(d);
    work.theme = work.theme || {};
    var panes = {};
    var tabs = [['general', 'General', 'fa-gear'], ['appearance', 'Appearance', 'fa-palette'], ['calcs', 'Calculated fields', 'fa-calculator'], ['layers', 'Map layers', 'fa-layer-group']];
    var nav = h('ul', { class: 'nav nav-tabs ds-tabs', role: 'tablist' });
    var content = h('div', { class: 'ds-tab-content' });
    function show(id) {
      nav.querySelectorAll('.nav-link').forEach(function (a) { a.classList.toggle('active', a.dataset.tab === id); });
      Object.keys(panes).forEach(function (k) { panes[k].style.display = k === id ? '' : 'none'; });
    }
    tabs.forEach(function (t) {
      nav.appendChild(h('li', { class: 'nav-item' }, h('button', { type: 'button', class: 'nav-link', 'data-tab': t[0], onclick: function () { show(t[0]); } }, fa(t[2]), ' ' + t[1])));
    });

    // General
    var g = h('div', { class: 'ds-form' });
    g.appendChild(formRow('Title', textInput(work, 'title', 'Dashboard title')));
    var desc = h('textarea', { class: 'form-control form-control-sm', rows: '2', maxlength: '500' });
    desc.value = work.description || '';
    desc.addEventListener('input', function () { work.description = desc.value; });
    g.appendChild(formRow('Description', desc, 'Shown under the title. Optional.'));
    g.appendChild(formRow('Refreshing the data', selectInput(work, 'refresh', [[0, 'Refresh button only (viewers refresh when they want)'], [30, 'Refresh button + automatically every 30 seconds'], [60, 'Refresh button + automatically every minute'], [300, 'Refresh button + automatically every 5 minutes'], [900, 'Refresh button + automatically every 15 minutes']]),
      'The Refresh button above the charts is always shown. Automatic refresh also reloads the charts on a timer while someone has the dashboard open.'));
    // Date range filter: tick any of the project's date fields; viewers choose between them
    var dateFields = Object.keys(state.fieldMap).map(function (k) { return state.fieldMap[k]; }).filter(function (f) { return f.kind === 'date' && f.type !== 'calc' && f.allowed; });
    var chosen = [work.dateFilterField].concat(work.dateFilterFields || []).filter(function (n, i, a) { return n && a.indexOf(n) === i; });
    var dateBox = h('div', { class: 'ds-code-checks ds-date-checks' });
    if (!dateFields.length) dateBox.appendChild(h('span', { class: 'ds-muted', text: 'This project has no date fields (text fields with date validation).' }));
    dateFields.forEach(function (f) {
      var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: chosen.indexOf(f.name) >= 0 });
      cb.addEventListener('change', function () {
        chosen = chosen.filter(function (x) { return x !== f.name; });
        if (cb.checked) chosen.push(f.name);
        work.dateFilterField = chosen[0] || ''; work.dateFilterFields = chosen.slice(1);
      });
      dateBox.appendChild(h('label', { class: 'form-check-label', title: f.name }, cb, ' ' + truncate(f.label, 50) + ' ', h('span', { class: 'ds-muted', text: '(' + f.name + ' \u00b7 ' + (state.boot.forms[f.form] || f.form) + ')' })));
    });
    g.appendChild(formRow('Date range filter', dateBox, 'These are the date fields in this project. Tick the ones viewers may filter by; with more than one ticked, viewers choose which date to use (the first ticked is the default). Untick all for no date filter.'));
    g.appendChild(checkInput(work, 'crossFilter', 'Clicking a bar, slice or table row filters every chart'));
    if (state.boot.groups.length) g.appendChild(checkInput(work, 'dagFilter', 'Let viewers filter by data access group'));
    if (state.boot.longitudinal) g.appendChild(checkInput(work, 'eventFilter', 'Let viewers filter by event'));
    panes.general = g;

    // Appearance
    var a = h('div', { class: 'ds-form' });
    var th = work.theme;
    var gallery = h('div', { class: 'ds-theme-gallery', role: 'radiogroup', 'aria-label': 'Dashboard theme' });
    function buildGallery() {
      gallery.replaceChildren();
      Object.keys(PRESETS).forEach(function (k) {
        gallery.appendChild(themeTile(k, th.palette, (th.preset || 'clean') === k, function () {
          th.preset = k; th.palette = ''; ['pageBg', 'pageBg2', 'cardBg', 'headerBg', 'accent'].forEach(function (x) { th[x] = ''; });
          buildGallery(); buildColors(); preview();
        }));
      });
    }
    buildGallery();
    a.appendChild(formRow('Dashboard theme', gallery, 'Every chart uses this theme unless you give a chart its own theme (chart settings \u203a Appearance). Fine-tune colours below.'));
    var palBox = h('div');
    function buildPalettes() {
      palBox.replaceChildren(palettePicker(th.palette || '', th.customColors || [], {
        inheritLabel: 'Theme colours (' + (PALETTES[(PRESETS[th.preset] || PRESETS.clean).palette] || PALETTES['default']).name + ')',
        inheritColors: resolveTheme({ preset: th.preset }).series,
        onPick: function (k) { th.palette = k; buildPalettes(); buildGallery(); preview(); },
        onCustom: function (cols) { th.customColors = cols; buildGallery(); preview(); }
      }));
    }
    buildPalettes();
    a.appendChild(formRow('Chart colours', palBox, 'Used by every chart that doesn\u2019t have its own colours. Palettes marked \u2713 are checked for colour-blind readers.'));
    var colorsBox = h('div', { class: 'ds-colors' });
    a.appendChild(h('div', { class: 'ds-section-label', text: 'Colours' }));
    a.appendChild(colorsBox);
    function buildColors() {
      colorsBox.replaceChildren();
      var base = resolveTheme({ preset: th.preset || 'clean' });
      [['pageBg', 'Page background'], ['pageBg2', 'Gradient to (optional)'], ['cardBg', 'Chart background'], ['headerBg', 'Chart header'], ['accent', 'Accent']].forEach(function (c) {
        var val = th[c[0]] || base[c[0]] || '#ffffff';
        var inp = h('input', { type: 'color', class: 'form-control form-control-color', value: val, title: c[1] });
        var reset = h('button', { type: 'button', class: 'btn btn-link btn-xs', text: 'reset', onclick: function () { th[c[0]] = ''; buildColors(); preview(); } });
        inp.addEventListener('input', function () { th[c[0]] = inp.value; preview(); });
        colorsBox.appendChild(h('label', { class: 'ds-color' }, inp, h('span', { text: c[1] }), th[c[0]] ? reset : null));
      });
    }
    buildColors();
    a.appendChild(h('div', { class: 'ds-section-label', text: 'Cards' }));
    a.appendChild(h('div', { class: 'ds-row3' },
      formRow('Corners', selectInput(th, 'radius', [[-1, 'Theme default'], [0, 'Square'], [4, 'Slight'], [8, 'Rounded'], [12, 'More rounded'], [18, 'Very rounded']], preview)),
      formRow('Shadow', selectInput(th, 'shadow', [['', 'Theme default'], ['none', 'None'], ['soft', 'Soft'], ['lifted', 'Lifted']], preview)),
      formRow('Border', selectInput(th, 'border', [['', 'Theme default'], ['on', 'Show'], ['off', 'Hide']], preview))));
    a.appendChild(h('div', { class: 'ds-row3' },
      formRow('Chart header', selectInput(th, 'headerStyle', [['', 'Theme default'], ['plain', 'Plain'], ['band', 'Shaded band'], ['accent', 'Accent line']], preview)),
      formRow('Space between charts', selectInput(th, 'gap', [[0, 'Theme default'], [8, 'Tight'], [12, 'Normal'], [16, 'Roomy'], [24, 'Spacious']], preview)),
      formRow('Title size', selectInput(th, 'titleSize', [['sm', 'Small'], ['md', 'Medium'], ['lg', 'Large']], preview))));
    a.appendChild(h('div', { class: 'ds-row3' },
      formRow('Font', selectInput(th, 'font', [['', 'Theme default'], ['opensans', 'REDCap (Open Sans)'], ['system', 'System'], ['humanist', 'Humanist'], ['geometric', 'Geometric'], ['serif', 'Serif'], ['mono', 'Monospace']], preview)),
      formRow('Density', selectInput(th, 'density', [['comfortable', 'Comfortable'], ['compact', 'Compact']], preview)),
      h('div', { class: 'ds-field ds-check-cell' }, checkInput(th, 'gridlines', 'Gridlines', preview))));
    var swatch = h('div', { class: 'ds-theme-preview' });
    a.appendChild(h('div', { class: 'ds-section-label', text: 'Preview' }));
    a.appendChild(swatch);
    function preview() {
      var t = resolveTheme(th);
      swatch.replaceChildren();
      swatch.style.background = t.pageBg2 ? 'linear-gradient(135deg,' + t.pageBg + ',' + t.pageBg2 + ')' : t.pageBg;
      [0, 1, 2].forEach(function (i) {
        var bars = h('div', { class: 'ds-tp-bars' });
        [0.9, 0.6, 0.75, 0.4].forEach(function (v, j) { bars.appendChild(h('span', { style: 'height:' + (v * 100) + '%;background:' + t.series[(i + j) % 3] })); });
        swatch.appendChild(h('div', { class: 'ds-tp-card', style: 'background:' + t.cardBg + ';border-radius:' + t.radius + 'px;border:' + (t.border === 'off' ? '0' : '1px solid ' + t.line) + ';color:' + t.ink + ';font-family:' + (FONTS[t.font] || 'inherit') },
          h('div', { class: 'ds-tp-head', style: 'background:' + (t.headerStyle === 'band' ? t.headerBg : 'transparent') + ';border-bottom:' + (t.headerStyle === 'band' ? '1px solid ' + t.line : '0') + ';' + (t.headerStyle === 'accent' ? 'border-top:3px solid ' + t.accent : '') }, 'Chart ' + (i + 1)), bars));
      });
    }
    preview();
    panes.appearance = a;

    // Calculated fields
    panes.calcs = calcEditor(work);
    panes.layers = layersPane();

    Object.keys(panes).forEach(function (k) { content.appendChild(panes[k]); });
    var m = openModal({
      title: 'Dashboard settings', body: h('div', null, nav, content), size: 'lg',
      foot: [btn('Cancel', { onclick: function () { m.close(); } }), btn('Apply', { kind: 'rcgreen', icon: 'fa-check', onclick: function () {
        work.title = (work.title || '').trim() || 'Untitled dashboard';
        work.refresh = Number(work.refresh) || 0;
        state.draft = Object.assign(state.draft, { title: work.title, description: work.description, refresh: work.refresh, dateFilterField: work.dateFilterField,
          crossFilter: work.crossFilter, dagFilter: work.dagFilter, eventFilter: work.eventFilter, theme: work.theme, calcs: work.calcs, dateFilterFields: work.dateFilterFields || [] });
        state.dirty = true;
        m.close();
        renderApp();
      } })]
    });
    show(tab || 'general');
  }

  /** Upload / delete reference map layers. Saved to the project immediately (not part of the draft). */
  function layersPane() {
    var pane = h('div', { class: 'ds-form' });
    pane.appendChild(h('div', { class: 'ds-help' }, fa('fa-circle-info'),
      ' Upload boundaries (e.g. a district or catchment areas) and points (e.g. health facilities). Accepted: ',
      h('b', { text: 'KML, KMZ, GeoJSON' }), ', or ', h('b', { text: 'CSV' }), ' with latitude and longitude columns. ',
      'Use them as areas on choropleth maps, or draw them on top of any map. Layers are saved to the project straight away and are visible to everyone who can view dashboards, so don\u2019t upload confidential locations.'));
    var list = h('div');
    pane.appendChild(list);
    function render() {
      list.replaceChildren();
      var layers = state.boot.layers || [];
      if (!layers.length) { list.appendChild(h('p', { class: 'ds-muted', text: 'No map layers yet.' })); return; }
      var t = h('table', { class: 'table table-sm ds-history' }, h('thead', null, h('tr', null, ['Name', 'Contents', 'File', 'Uploaded', ''].map(function (x) { return h('th', { text: x }); }))));
      var tb = h('tbody');
      layers.forEach(function (l) {
        tb.appendChild(h('tr', null, h('td', null, h('b', { text: l.name })), h('td', { text: layerSummary(l) }), h('td', { class: 'ds-muted', text: l.file }),
          h('td', { class: 'ds-muted', text: l.uploadedAt + ' \u00b7 ' + l.uploadedBy }),
          h('td', null, btn('', { icon: 'fa-trash-can', kind: 'defaultrc', title: 'Delete layer', aria: 'Delete layer', onclick: function () {
            var inUse = (state.boot.dashboards || []).concat(state.draft ? [state.draft] : []).reduce(function (n, d) {
              return n + (d.widgets || []).filter(function (w) { return (w.overlays || []).some(function (o) { return o.layer === l.id; }) || w.geo === 'layer:' + l.id; }).length;
            }, 0);
            confirmDialog({ title: 'Delete map layer?', message: 'Delete the map layer "' + l.name + '" from this project?' + (inUse ? ' It is used by ' + inUse + ' chart(s), which will stop showing it.' : '') + ' This cannot be undone.', ok: 'Delete layer', danger: true }).then(function (yes) {
            if (!yes) return;
            api('layer-delete', { id: l.id }).then(function () {
              state.boot.layers = state.boot.layers.filter(function (x) { return x.id !== l.id; });
              delete state.geoCache['layer:' + l.id];
              render();
              toast('Layer deleted.');
            }).catch(function (e) { toast(e.message, true); });
            });
          } }))));
      });
      t.appendChild(tb);
      list.appendChild(t);
    }
    render();
    var name = h('input', { type: 'text', class: 'form-control form-control-sm', placeholder: 'e.g. Blantyre boundary, Health facilities' });
    var file = h('input', { type: 'file', class: 'form-control form-control-sm', accept: '.kml,.kmz,.geojson,.json,.csv,.txt' });
    var status = h('div', { class: 'ds-hint' });
    var upload = btn('Upload layer', { kind: 'primaryrc', icon: 'fa-upload', onclick: function () {
      var f = file.files && file.files[0];
      if (!f) { toast('Choose a file first.', true); return; }
      if (f.size > 20 * 1024 * 1024) { toast('The file is larger than 20 MB.', true); return; }
      upload.disabled = true;
      status.replaceChildren(fa('fa-spinner', 'fa-spin'), ' Uploading and converting\u2026');
      var reader = new FileReader();
      reader.onload = function () {
        api('layer-upload', { name: name.value, filename: f.name, data: String(reader.result).split(',')[1] || '' }).then(function (res) {
          state.boot.layers = (state.boot.layers || []).concat([res.layer]);
          name.value = ''; file.value = '';
          status.replaceChildren(fa('fa-circle-check', 'ds-ok'), ' Added "' + res.layer.name + '": ' + layerSummary(res.layer) + '.' + (res.skipped ? ' ' + res.skipped + ' rows without valid coordinates were skipped.' : ''));
          render();
        }).catch(function (e) { status.replaceChildren(h('span', { class: 'red' }, fa('fa-triangle-exclamation'), ' ' + e.message)); })
          .then(function () { upload.disabled = false; });
      };
      reader.onerror = function () { upload.disabled = false; toast('The file could not be read.', true); };
      reader.readAsDataURL(f);
    } });
    pane.appendChild(h('div', { class: 'ds-section-label', text: 'Add a layer' }));
    pane.appendChild(h('div', { class: 'ds-row' }, formRow('Name', name), formRow('File (KML, KMZ, GeoJSON or CSV)', file)));
    pane.appendChild(h('div', { class: 'ds-inline' }, upload, status));
    return pane;
  }

  /** A clickable miniature of a theme: page, card, header and a few bars in the theme's colours. */
  function themeTile(key, palette, on, onclick) {
    var t = resolveTheme({ preset: key, palette: palette });
    var bars = h('div', { class: 'ds-tt-bars', style: 'background:' + (t.plotBg === 'rgba(0,0,0,0)' ? 'transparent' : t.plotBg) });
    [0.9, 0.55, 0.75, 0.4].forEach(function (v, j) { bars.appendChild(h('span', { style: 'height:' + (v * 100) + '%;background:' + t.series[j % t.series.length] })); });
    var card = h('div', { class: 'ds-tt-card', style: 'background:' + t.cardBg + ';border-radius:' + Math.min(t.radius, 10) + 'px;' +
      (t.border === 'off' ? 'box-shadow:0 1px 3px rgba(0,0,0,.15);' : 'border:1px solid ' + t.line + ';') + (t.headerStyle === 'accent' ? 'border-top:3px solid ' + t.accent + ';' : '') },
      h('div', { class: 'ds-tt-head', style: 'color:' + t.ink + ';font-family:' + (FONTS[t.font] || 'inherit') + ';' + (t.headerStyle === 'band' ? 'background:' + t.headerBg + ';border-bottom:1px solid ' + t.line : '') }, 'Chart'), bars);
    return h('button', { type: 'button', class: 'ds-theme-tile' + (on ? ' is-on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false', onclick: onclick, title: PRESETS[key].name },
      h('div', { class: 'ds-tt-page', style: 'background:' + (t.pageBg2 ? 'linear-gradient(135deg,' + t.pageBg + ',' + t.pageBg2 + ')' : t.pageBg) }, card),
      h('span', { class: 'ds-tt-name', text: PRESETS[key].name }), on ? h('span', { class: 'ds-tt-check' }, fa('fa-check')) : null);
  }

  /**
   * Visual palette chooser: colour strips grouped by kind, a "theme / dashboard colours" choice,
   * and a custom palette of up to 8 colours.
   */
  function palettePicker(current, custom, opts) {
    var wrap = h('div', { class: 'ds-palettes' + (opts.compact ? ' is-compact' : '') });
    function strip(colors) {
      var s = h('span', { class: 'ds-pal-strip' });
      colors.slice(0, 8).forEach(function (c) { s.appendChild(h('span', { style: 'background:' + c })); });
      return s;
    }
    function tile(key, name, colors, badge) {
      var on = current === key;
      return h('button', { type: 'button', class: 'ds-pal' + (on ? ' is-on' : ''), role: 'radio', 'aria-checked': on ? 'true' : 'false', title: name,
        onclick: function () { opts.onPick(key); } },
        strip(colors), h('span', { class: 'ds-pal-name' }, name, badge || null));
    }
    var grid = h('div', { class: 'ds-pal-grid' });
    grid.appendChild(tile('', opts.inheritLabel, opts.inheritColors || []));
    wrap.appendChild(grid);
    PALETTE_GROUPS.forEach(function (g) {
      wrap.appendChild(h('div', { class: 'ds-pal-group', text: g[1] }));
      var gg = h('div', { class: 'ds-pal-grid' });
      Object.keys(PALETTES).filter(function (k) { return PALETTES[k].group === g[0]; }).forEach(function (k) {
        var p = PALETTES[k];
        gg.appendChild(tile(k, p.name, p.colors, p.safe
          ? h('span', { class: 'ds-pal-safe', title: 'Checked for colour-blind readers' }, ' ✓')
          : h('span', { class: 'ds-pal-warn', title: 'Not colour-blind checked: some neighbouring colours may be hard to tell apart. Legends and the table view still help.' }, ' ', fa('fa-triangle-exclamation'))));
      });
      wrap.appendChild(gg);
    });
    wrap.appendChild(h('div', { class: 'ds-pal-group', text: 'Your own colours' }));
    var cg = h('div', { class: 'ds-pal-grid' });
    cg.appendChild(tile('custom', 'Custom', custom.length ? custom : ['#cccccc', '#999999', '#666666']));
    wrap.appendChild(cg);
    if (current === 'custom') {
      var cols = (custom.length ? custom : (opts.inheritColors || []).slice(0, 6)).slice();
      var editor = h('div', { class: 'ds-pal-custom' });
      function render() {
        editor.replaceChildren();
        cols.forEach(function (c, i) {
          var inp = h('input', { type: 'color', class: 'form-control form-control-color', value: c, title: 'Colour ' + (i + 1) });
          inp.addEventListener('input', function () { cols[i] = inp.value; opts.onCustom(cols.slice()); });
          editor.appendChild(h('span', { class: 'ds-pal-cell' }, inp,
            cols.length > 1 ? h('button', { type: 'button', class: 'ds-pal-x', 'aria-label': 'Remove colour', onclick: function () { cols.splice(i, 1); opts.onCustom(cols.slice()); render(); } }, fa('fa-xmark')) : null));
        });
        if (cols.length < 8) editor.appendChild(btn('', { icon: 'fa-plus', title: 'Add a colour', aria: 'Add a colour', onclick: function () { cols.push('#888888'); opts.onCustom(cols.slice()); render(); } }));
      }
      render();
      opts.onCustom(cols.slice());
      wrap.appendChild(editor);
      wrap.appendChild(h('div', { class: 'ds-hint', text: 'Colours are used in this order. Pick colours that differ in lightness as well as hue so everyone can tell them apart.' }));
    }
    return wrap;
  }

  function calcEditor(work) {
    var pane = h('div', { class: 'ds-form' });
    pane.appendChild(h('div', { class: 'ds-help' }, fa('fa-circle-info'), ' Calculated fields are new values worked out from your project fields. They appear in every chart’s field lists under ',
      h('b', { text: 'Calculated' }), '. They are calculated for each record (and event) when the dashboard loads - nothing is saved to your project. ',
      'Formulas use ', h('b', { text: 'REDCap calculated-field syntax' }), ' ([field], if(), datediff(), round() - as in the Online Designer; not XPath/ODK), worked out by ChArt Studio itself, not by REDCap. ',
      'Use ', h('b', { text: 'Available in' }), ' to share a field with other dashboards.'));
    var list = h('div', { class: 'ds-calcs' });
    pane.appendChild(list);
    pane.appendChild(h('div', { class: 'ds-actions' },
      btn('Formula', { icon: 'fa-square-root-variable', onclick: function () { add('formula'); } }),
      btn('Group a number into ranges', { icon: 'fa-layer-group', onclick: function () { add('bins'); } }),
      btn('Regroup categories', { icon: 'fa-object-group', onclick: function () { add('recode'); } })));
    function add(type) {
      var n = 1;
      var taken = work.calcs.map(function (c) { return c.name; }).concat((state.boot.sharedCalcs || []).map(function (c) { return c.name; }));
      while (taken.indexOf('calc_' + type + n) >= 0) n++;
      work.calcs.push({ name: 'calc_' + type + n, label: '', type: type, expr: '', source: '', cuts: '', labels: '', groups: [], otherLabel: type === 'recode' ? 'Other' : '', shared: false, dashboards: [] });
      render();
    }
    /** Charts (in this and other dashboards) that use a calculated field. */
    function calcUsers(name) {
      var out = [];
      [work].concat((state.boot.dashboards || []).filter(function (d) { return d.id !== work.id; })).forEach(function (d) {
        (d.widgets || []).forEach(function (w) {
          if (Object.keys(w).some(function (k) { return w[k] === name || (Array.isArray(w[k]) && w[k].indexOf(name) >= 0); }))
            out.push('"' + (w.title || autoTitle(w) || w.type) + '"' + (d === work ? '' : ' (' + d.title + ')'));
        });
      });
      return out.slice(0, 8);
    }
    /** Where a calculated field is available: this dashboard, every dashboard, or chosen dashboards. */
    function sharedRow(c) {
      var others = (state.boot.dashboards || []).filter(function (d) { return d.id && d.id !== work.id; });
      var scope = !c.shared ? 'local' : (c.dashboards && c.dashboards.length ? 'some' : 'all');
      var wrap = h('div', { class: 'ds-calc-scope' });
      var sel = h('select', { class: 'form-select form-select-sm' },
        h('option', { value: 'local', selected: scope === 'local', text: 'Only this dashboard' }),
        h('option', { value: 'all', selected: scope === 'all', text: 'All dashboards in this project (shared)' }),
        h('option', { value: 'some', selected: scope === 'some', text: 'This and chosen dashboards (shared)\u2026', disabled: !others.length }));
      var picks = h('div', { class: 'ds-code-checks' });
      function drawPicks() {
        picks.replaceChildren();
        picks.style.display = sel.value === 'some' ? '' : 'none';
        if (sel.value !== 'some') return;
        others.forEach(function (d) {
          var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: (c.dashboards || []).indexOf(d.id) >= 0 });
          cb.addEventListener('change', function () {
            c.dashboards = (c.dashboards || []).filter(function (x) { return x !== d.id; });
            if (cb.checked) c.dashboards.push(d.id);
            if (work.id && c.dashboards.indexOf(work.id) < 0) c.dashboards.push(work.id);
          });
          picks.appendChild(h('label', { class: 'form-check-label' }, cb, ' ' + d.title));
        });
      }
      sel.addEventListener('change', function () {
        c.shared = sel.value !== 'local';
        c.dashboards = sel.value === 'some' ? (c.dashboards && c.dashboards.length ? c.dashboards : (work.id ? [work.id] : [])) : [];
        if (sel.value === 'some' && !work.id) toast('Save this new dashboard first, then choose other dashboards. Until then the field is shared with all dashboards.');
        sortShared(); render();
      });
      drawPicks();
      append(wrap, [formRow('Available in', sel, c.shared ? 'Shared fields are listed first and can only use project fields and other shared fields. Changes reach the other dashboards when you save.' : null), picks]);
      return wrap;
    }
    function sortShared() { // shared calcs are always worked out first
      var shared = work.calcs.filter(function (c) { return c.shared; });
      work.calcs = shared.concat(work.calcs.filter(function (c) { return !c.shared; }));
    }
    function render() {
      list.replaceChildren();
      if (!work.calcs.length) list.appendChild(h('p', { class: 'ds-muted', text: 'No calculated fields yet. Add one with the buttons below.' }));
      work.calcs.forEach(function (c, idx) { list.appendChild(calcCard(c, idx)); });
    }
    function calcCard(c, idx) {
      var card = h('div', { class: 'ds-calc' });
      var result = h('div', { class: 'ds-calc-result' });
      var typeLabel = { formula: 'Formula', bins: 'Number ranges', recode: 'Regrouped categories' }[c.type];
      var name = h('input', { type: 'text', class: 'form-control form-control-sm', value: c.name, pattern: 'calc_[a-z0-9_]+' });
      name.addEventListener('input', function () { c.name = name.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'); });
      name.addEventListener('blur', function () { if (c.name.indexOf('calc_') !== 0) c.name = 'calc_' + c.name; name.value = c.name; });
      card.appendChild(h('div', { class: 'ds-calc-head' }, h('span', { class: 'badge bg-secondary', text: typeLabel }),
        c.shared ? h('span', { class: 'badge ds-badge-shared', title: 'Shared with other dashboards' }, fa('fa-share-nodes'), ' Shared') : null,
        h('span', { class: 'ds-spacer' }),
        btn('Test', { icon: 'fa-vial', onclick: test }),
        iconBtn('fa-arrow-up', 'Move up', function () { if (idx > 0) { work.calcs.splice(idx - 1, 0, work.calcs.splice(idx, 1)[0]); render(); } }),
        iconBtn('fa-trash-can', 'Remove', function () {
          var users = calcUsers(c.name);
          confirmDialog({ title: 'Remove calculated field?', danger: true, ok: 'Remove field',
            message: 'Remove "' + (c.label || c.name) + '"?' + (c.shared ? ' It is shared, so when you save it is removed from every dashboard that uses it.' : '') +
              (users.length ? ' It is used by: ' + users.join(', ') + '. Those charts will show "field not available".' : '') })
            .then(function (yes) { if (yes) { work.calcs.splice(work.calcs.indexOf(c), 1); render(); } });
        })));
      card.appendChild(h('div', { class: 'ds-row' }, formRow('Label', textInput(c, 'label', 'e.g. BMI')), formRow('Variable name', name)));
      var earlier = work.calcs.slice(0, idx);
      if (c.type === 'formula') {
        var ta = h('textarea', { class: 'form-control form-control-sm ds-code', rows: '2', spellcheck: 'false', placeholder: 'e.g. round([weight] / ([height]/100)^2, 1)' });
        ta.value = c.expr;
        ta.addEventListener('input', function () { c.expr = ta.value; });
        card.appendChild(formRow('Formula', ta));
        var ins = fieldSelect('', N.concat(D, C), { optional: 'Insert a field…', extra: earlier });
        ins.addEventListener('change', function () { if (ins.value) { ta.value += '[' + ins.value + ']'; c.expr = ta.value; ins.value = ''; ta.focus(); } });
        card.appendChild(h('div', { class: 'ds-row' }, ins, h('div', { class: 'ds-hint' },
          'Use [field], + − * / ^, and functions: round, if, datediff([a],[b],"y"|"M"|"d"), mean, sum, min, max, abs, sqrt, year, month. Comparisons: = <> < > and/or.')));
      } else if (c.type === 'bins') {
        var src = fieldSelect(c.source, N, { extra: earlier });
        src.addEventListener('change', function () { c.source = src.value; });
        card.appendChild(h('div', { class: 'ds-row' }, formRow('Number field', src), formRow('Cut points', textInput(c, 'cuts', 'e.g. 18, 30, 45, 60'))));
        card.appendChild(formRow('Labels (optional)', textInput(c, 'labels', 'e.g. Under 18, 18-29, 30-44, 45-59, 60+'), 'One more label than cut points, separated by commas.'));
      } else {
        var src2 = fieldSelect(c.source, CT, { extra: earlier });
        var groupsBox = h('div', { class: 'ds-groups' });
        src2.addEventListener('change', function () { c.source = src2.value; c.groups = []; buildGroups(); });
        card.appendChild(formRow('Category or text field', src2));
        card.appendChild(groupsBox);
        card.appendChild(formRow('Anything else becomes', textInput(c, 'otherLabel', 'Leave blank to leave it out')));
        var buildGroups = function () {
          groupsBox.replaceChildren();
          var f = field(c.source);
          if (!f) { groupsBox.appendChild(h('p', { class: 'ds-muted', text: 'Choose a field first.' })); return; }
          c.groups.forEach(function (g, gi) {
            var row = h('div', { class: 'ds-group-row' });
            row.appendChild(textInput(g, 'label', 'New group name'));
            if (f.kind === 'text') {
              var vals = h('input', { type: 'text', class: 'form-control form-control-sm', value: (g.codes || []).join(', '), placeholder: 'Values, separated by commas (not case-sensitive)' });
              vals.addEventListener('input', function () { g.codes = vals.value.split(',').map(function (s) { return s.trim(); }).filter(Boolean); });
              row.appendChild(vals);
            } else {
              var box = h('div', { class: 'ds-code-checks' });
              Object.keys(f.choices || {}).forEach(function (code) {
                var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: (g.codes || []).indexOf(code) >= 0 });
                cb.addEventListener('change', function () {
                  g.codes = (g.codes || []).filter(function (x) { return x !== code; });
                  if (cb.checked) g.codes.push(code);
                });
                box.appendChild(h('label', { class: 'form-check-label' }, cb, ' ' + f.choices[code]));
              });
              row.appendChild(box);
            }
            row.appendChild(iconBtn('fa-xmark', 'Remove group', function () { c.groups.splice(gi, 1); buildGroups(); }));
            groupsBox.appendChild(row);
          });
          groupsBox.appendChild(btn('Add group', { icon: 'fa-plus', onclick: function () { c.groups.push({ label: '', codes: [] }); buildGroups(); } }));
        };
        buildGroups();
      }
      card.appendChild(sharedRow(c));
      card.appendChild(result);
      function test() {
        result.replaceChildren(h('span', null, fa('fa-spinner', 'fa-spin'), ' Testing…'));
        api('test-calc', { calcs: work.calcs, name: c.name }).then(function (res) {
          result.replaceChildren();
          if (res.error) { result.appendChild(h('div', { class: 'red' }, fa('fa-triangle-exclamation'), ' ' + res.error)); return; }
          var lines = [h('div', null, fa('fa-circle-check', 'ds-ok'), ' Calculated for ' + nf0.format(res.filled) + ' of ' + nf0.format(res.rows) + ' rows.')];
          if (res.kind === 'num' && res.filled) lines.push(h('div', { text: 'Lowest ' + fmt(res.min) + ' · average ' + fmt(res.mean) + ' · highest ' + fmt(res.max) + ' · e.g. ' + (res.examples || []).map(function (v) { return fmt(v); }).join(', ') }));
          if (res.categories) lines.push(h('div', { text: res.categories.map(function (x) { return x.label + ': ' + nf0.format(x.count); }).join(' · ') }));
          append(result, h('div', { class: 'darkgreen ds-calc-ok' }, lines));
        }).catch(function (e) { result.replaceChildren(h('div', { class: 'red', text: e.message })); });
      }
      return card;
    }
    render();
    return pane;
  }

  /* ================================================================== */
  /* Editing - widgets                                                   */
  /* ================================================================== */

  function defaultWidget(type) {
    var t = TYPE[type] || TYPE.bar;
    return {
      id: newId(), type: type, title: '', subtitle: '', width: t.w, height: t.h,
      field: '', groupBy: '', valueField: '', dateField: '', endField: '', latField: '', lonField: '', yField: '', zField: '', sizeField: '', field3: '',
      fields: [], steps: type === 'funnel' || type === 'waterfall' ? [{ label: 'All records', filter: '', sign: '=' }, { label: 'Step 2', filter: '', sign: type === 'waterfall' ? '-' : '+' }] : [],
      style: ({ kpi: 'number', pie: 'donut', line: 'line', hierarchy: 'treemap', funnel: 'funnel', density2d: 'heatmap', map: 'bubbles' })[type] || '',
      stat: 'count', measure: type === 'radar' ? 'mean' : 'count', unit: 'records', interval: 'month', cumulative: false, rolling: 0,
      barmode: 'stack', orientation: 'v', sort: 'choice', topN: 15, bins: 0, binWidth: 0, decimals: 1, prefix: '', suffix: '', precision: 1, color: 0,
      hideEmpty: false, errorBars: 'none', trendline: false, showMean: false, maxPoints: 2000, normalize: type === 'radar', target: '', targetLabel: '',
      showValues: 'auto', legend: 'auto', xTitle: '', yTitle: '', yMin: '', yMax: '', logY: false, rangeslider: false,
      cardStyle: type === 'text' ? 'plain' : 'card', bg: '', titleAlign: 'left', geo: 'world', geoMatch: 'label', geoKey: '', overlays: [], filter: '', text: ''
    };
  }

  function autoTitle(w) {
    var f = fieldLabel(w.field);
    switch (w.type) {
      case 'kpi': return w.stat === 'count' ? 'Records' : w.stat === 'pct' ? '% of records' : (w.field ? cap(w.stat) + ' ' + f : '');
      case 'bar': case 'pie': case 'table': case 'polarbar': case 'choropleth': return w.field ? f + (w.groupBy ? ' by ' + fieldLabel(w.groupBy) : '') : '';
      case 'heatmap': return w.field && w.groupBy ? f + ' × ' + fieldLabel(w.groupBy) : '';
      case 'line': return w.dateField ? (w.measure !== 'count' && w.valueField ? cap(w.measure) + ' ' + fieldLabel(w.valueField) + ' over time' : (w.cumulative ? 'Total records over time' : 'Records per ' + w.interval)) : '';
      case 'histogram': return w.field ? 'Distribution of ' + f : '';
      case 'box': case 'violin': return w.field ? f + (w.groupBy ? ' by ' + fieldLabel(w.groupBy) : '') : '';
      case 'scatter': return w.field && w.yField ? fieldLabel(w.yField) + ' vs ' + f : '';
      case 'scatter3d': return '3D: ' + [w.field, w.yField, w.zField].filter(Boolean).map(fieldLabel).join(', ');
      case 'density2d': return w.field && w.yField ? fieldLabel(w.yField) + ' vs ' + f + ' (density)' : '';
      case 'splom': return 'Scatter matrix';
      case 'parcoords': return 'Parallel coordinates';
      case 'hierarchy': return [w.field, w.groupBy, w.field3].filter(Boolean).map(fieldLabel).join(' › ');
      case 'sankey': return w.fields.map(fieldLabel).join(' → ');
      case 'funnel': return 'Funnel';
      case 'waterfall': return 'Waterfall';
      case 'pyramid': return w.field ? f + ' pyramid' : '';
      case 'gantt': return w.groupBy ? 'Timeline by ' + fieldLabel(w.groupBy) : '';
      case 'radar': return 'Profile comparison';
      case 'map': return 'Locations';
      case 'status': return 'Form completion';
    }
    return '';
  }

  function updateWidgetList(fn) { fn(state.draft.widgets); state.dirty = true; buildGrid(); }
  function duplicateWidget(id) {
    updateWidgetList(function (list) { var i = list.findIndex(function (w) { return w.id === id; }); var c = clone(list[i]); c.id = newId(); list.splice(i + 1, 0, c); });
    fetchResults();
  }
  function removeWidget(id) {
    var w = state.draft.widgets.filter(function (x) { return x.id === id; })[0];
    if (!w) return;
    confirmDialog({ title: 'Remove chart?', message: 'Remove "' + (w.title || autoTitle(w) || 'this chart') + '" from the dashboard? (Until you click Save, Cancel still brings it back.)', ok: 'Remove chart', danger: true })
      .then(function (yes) {
        if (yes) updateWidgetList(function (list) { var i = list.findIndex(function (x) { return x.id === id; }); if (i >= 0) list.splice(i, 1); });
      });
  }

  /** Drag the right edge (width, snaps to the 12-column grid), bottom edge (height) or corner (both). */
  function wireResize(card, w) {
    var handles = { x: h('div', { class: 'ds-resize ds-resize-x', title: 'Drag to change the width' }),
      y: h('div', { class: 'ds-resize ds-resize-y', title: 'Drag to change the height' }),
      xy: h('div', { class: 'ds-resize ds-resize-xy', title: 'Drag to resize' }, fa('fa-up-right-and-down-left-from-center')) };
    Object.keys(handles).forEach(function (axisKey) {
      var handle = handles[axisKey];
      card.appendChild(handle);
      handle.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault(); e.stopPropagation();
        card.setAttribute('draggable', 'false');
        var grid = card.parentNode;
        var gap = parseFloat(getComputedStyle(grid).columnGap) || 12;
        var colW = (grid.clientWidth - 11 * gap) / 12;
        var startX = e.clientX, startY = e.clientY, startSpan = w.width, startH = chartHeight(w);
        var doX = axisKey !== 'y', doY = axisKey !== 'x';
        var badge = h('div', { class: 'ds-size-badge' });
        card.appendChild(badge);
        card.classList.add('is-resizing');
        handle.setPointerCapture(e.pointerId);
        var frame = null;
        function redraw() {
          frame = null;
          var chart = card.querySelector('.ds-chart');
          if (chart) { chart.style.height = chartHeight(w) + 'px'; try { Plotly.Plots.resize(chart); } catch (err) { /* ignore */ } }
          var body = card.querySelector('.ds-card-body');
          if (body && !chart) body.style.minHeight = chartHeight(w) + 'px';
        }
        function move(ev) {
          if (doX) {
            var px = startSpan * (colW + gap) - gap + (ev.clientX - startX);
            var span = Math.max(2, Math.min(12, Math.round((px + gap) / (colW + gap))));
            if (span !== w.width) { card.classList.remove('ds-w-' + w.width); w.width = span; card.classList.add('ds-w-' + span); }
          }
          if (doY) w.heightPx = Math.max(100, Math.min(1400, Math.round((startH + ev.clientY - startY) / 10) * 10));
          badge.textContent = w.width + ' of 12 columns' + (doY ? ' · ' + chartHeight(w) + ' px high' : '');
          if (!frame) frame = requestAnimationFrame(redraw);
        }
        function end() {
          handle.removeEventListener('pointermove', move);
          handle.removeEventListener('pointerup', end);
          handle.removeEventListener('pointercancel', end);
          badge.remove();
          card.classList.remove('is-resizing');
          card.setAttribute('draggable', 'true');
          if (w.width !== startSpan || chartHeight(w) !== startH) { state.dirty = true; paintCard(w.id); }
        }
        handle.addEventListener('pointermove', move);
        handle.addEventListener('pointerup', end);
        handle.addEventListener('pointercancel', end);
      });
    });
  }

  var dragId = null;
  function wireDrag(card, id) {
    card.addEventListener('dragstart', function (e) { dragId = id; card.classList.add('is-dragging'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', id); } catch (err) { /* ignore */ } });
    card.addEventListener('dragend', function () { dragId = null; card.classList.remove('is-dragging'); document.querySelectorAll('.ds-card.is-drop-target').forEach(function (c) { c.classList.remove('is-drop-target'); }); });
    card.addEventListener('dragover', function (e) { if (dragId && dragId !== id) { e.preventDefault(); card.classList.add('is-drop-target'); } });
    card.addEventListener('dragleave', function () { card.classList.remove('is-drop-target'); });
    card.addEventListener('drop', function (e) {
      e.preventDefault();
      card.classList.remove('is-drop-target');
      if (!dragId || dragId === id) return;
      var after = e.clientX > card.getBoundingClientRect().left + card.offsetWidth / 2;
      var moving = dragId;
      updateWidgetList(function (list) {
        var item = list.splice(list.findIndex(function (w) { return w.id === moving; }), 1)[0];
        var to = list.findIndex(function (w) { return w.id === id; });
        list.splice(after ? to + 1 : to, 0, item);
      });
    });
  }

  function openWidgetEditor(id) {
    var existing = id ? state.draft.widgets.filter(function (w) { return w.id === id; })[0] : null;
    var w = existing ? Object.assign(defaultWidget(existing.type), clone(existing)) : null;
    var left = h('div', { class: 'ds-editor-left' });
    var previewHost = h('div');
    var previewSeq = 0;
    var activeTab = 'data';

    function refreshPreview() {
      previewHost.replaceChildren();
      if (!w) { previewHost.appendChild(h('div', { class: 'ds-message', text: 'Choose a chart type to see a preview.' })); return; }
      var card = buildCard(w, true);
      previewHost.appendChild(card);
      if (w.type === 'text') { paintInto(card, w, { kind: 'text' }); return; }
      paintInto(card, w, null, { noTable: true });
      var seq = ++previewSeq;
      api('render-draft', { dashboard: Object.assign({}, state.draft, { widgets: [w] }), filters: { cross: [] } }).then(function (data) {
        if (seq !== previewSeq) return;
        state.boot.minCell = data.minCell;
        paintInto(card, w, data.widgets[w.id], { noTable: true });
      }).catch(function (e) {
        if (seq !== previewSeq) return;
        card.querySelector('.ds-card-body').replaceChildren(h('div', { class: 'ds-message is-error', text: e.message }));
      });
    }
    var refreshSoon = debounce(refreshPreview, 400);
    function set(key, value, rebuild) { w[key] = value; if (key === 'height') w.heightPx = 0; if (rebuild) build(); refreshSoon(); }

    function build() {
      left.replaceChildren();
      if (!w) { left.appendChild(typePicker()); return; }
      var t = TYPE[w.type];
      left.appendChild(h('div', { class: 'ds-type-current' }, fa(t.icon), ' ', h('b', { text: t.label }),
        h('button', { type: 'button', class: 'btn btn-link btn-xs', onclick: function () { var keep = w; w = null; build(); left.querySelector('.ds-types').dataset.keep = '1'; left._keep = keep; } }, 'Change type')));
      var tabs = [['data', 'Data', 'fa-database'], ['style', 'Appearance', 'fa-palette'], ['filter', 'Filter & counting', 'fa-filter']];
      if (w.type === 'text') tabs = [['data', 'Text', 'fa-font'], ['style', 'Appearance', 'fa-palette']];
      var nav = h('ul', { class: 'nav nav-tabs ds-tabs' });
      tabs.forEach(function (tb) {
        nav.appendChild(h('li', { class: 'nav-item' }, h('button', { type: 'button', class: 'nav-link' + (activeTab === tb[0] ? ' active' : ''), onclick: function () { activeTab = tb[0]; build(); } }, fa(tb[2]), ' ' + tb[1])));
      });
      left.appendChild(nav);
      var form = h('div', { class: 'ds-form' });
      if (activeTab === 'data') {
        form.appendChild(formRow('Title', textInputW('title', autoTitle(w) || 'Chart title')));
        form.appendChild(formRow('Subtitle', textInputW('subtitle', 'Optional note under the title')));
        t.data.forEach(function (c) { if (!c.when || c.when(w)) form.appendChild(control(c)); });
        if (w.type === 'status') form.appendChild(h('p', { class: 'ds-muted', text: 'Shows how many records have each form marked Complete, Unverified, Incomplete, or no data, for every form the viewer can see.' }));
      } else if (activeTab === 'style') {
        styleControls(t).forEach(function (c) { if (c) form.appendChild(c); });
      } else {
        filterControls(t).forEach(function (c) { if (c) form.appendChild(c); });
      }
      left.appendChild(form);
    }

    function typePicker() {
      var wrap = h('div', { class: 'ds-types' });
      var families = [];
      TYPES.forEach(function (t) { if (families.indexOf(t.family) < 0) families.push(t.family); });
      families.forEach(function (fam) {
        wrap.appendChild(h('div', { class: 'ds-section-label', text: fam }));
        var grid = h('div', { class: 'ds-type-grid' });
        TYPES.filter(function (t) { return t.family === fam; }).forEach(function (t) {
          grid.appendChild(h('button', { type: 'button', class: 'ds-type', onclick: function () {
            var prev = left._keep;
            w = defaultWidget(t.id);
            if (prev) { adaptType(prev, w); w.id = prev.id; }
            activeTab = 'data';
            build(); refreshSoon();
          } }, fa(t.icon), h('span', { text: t.label })));
        });
        wrap.appendChild(grid);
      });
      return wrap;
    }

    function control(c) {
      switch (c.type) {
        case 'field': {
          var el = fieldSelect(w[c.k], c.kinds, { optional: c.optional });
          el.addEventListener('change', function () { set(c.k, el.value, c.rebuild); });
          return formRow(c.label, el, c.hint);
        }
        case 'select': {
          var s = h('select', { class: 'form-select form-select-sm' });
          c.options.forEach(function (o) { s.appendChild(h('option', { value: String(o[0]), selected: String(w[c.k]) === String(o[0]), text: o[1] })); });
          s.addEventListener('change', function () { set(c.k, typeof c.options[0][0] === 'number' ? Number(s.value) : s.value, c.rebuild); });
          return formRow(c.label, s, c.hint);
        }
        case 'seg': return formRow(c.label, seg(c.k, c.options, true), c.hint);
        case 'check': {
          var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: !!w[c.k] });
          cb.addEventListener('change', function () { set(c.k, cb.checked, c.rebuild); });
          return h('label', { class: 'form-check ds-check' }, cb, ' ', h('span', { class: 'form-check-label', text: c.label }));
        }
        case 'text': {
          var inp = h('input', { type: 'text', class: 'form-control form-control-sm', value: w[c.k] === 0 ? '' : String(w[c.k] || '') });
          inp.addEventListener('input', function () { w[c.k] = c.k === 'binWidth' ? (Number(inp.value) || 0) : inp.value; refreshSoon(); });
          return formRow(c.label, inp, c.hint);
        }
        case 'prose': {
          var ta = h('textarea', { class: 'form-control form-control-sm', rows: '7', placeholder: '# Heading\nA paragraph with **bold** text.\n- A bullet point' });
          ta.value = w.text;
          ta.addEventListener('input', function () { w.text = ta.value; refreshSoon(); });
          return formRow(c.label, ta, c.hint);
        }
        case 'fields': return fieldListControl(c);
        case 'steps': return stepsControl(c);
        case 'geo': {
          var g = h('select', { class: 'form-select form-select-sm' });
          var opts = [['world', 'World countries'], ['africa', 'Africa'], ['europe', 'Europe'], ['asia', 'Asia'], ['usa', 'USA states (2-letter codes)']];
          state.boot.geoMaps.forEach(function (m) { opts.push(['custom:' + m.index, m.name + ' (module settings)']); });
          (state.boot.layers || []).filter(function (l) { return l.areas > 0; }).forEach(function (l) { opts.push(['layer:' + l.id, l.name + ' (map layer, ' + l.areas + ' areas)']); });
          opts.forEach(function (o) { g.appendChild(h('option', { value: o[0], selected: w.geo === o[0], text: o[1] })); });
          g.addEventListener('change', function () { w.geoKey = ''; set('geo', g.value, true); });
          return formRow(c.label, g, 'Add your own boundaries (KML, KMZ, GeoJSON) under Settings & appearance \u203a Map layers.');
        }
        case 'geokey': {
          var info = /^layer:/.test(w.geo) ? layerInfo(w.geo.slice(6)) : null;
          if (info && info.keys.length) {
            var ks = h('select', { class: 'form-select form-select-sm' });
            info.keys.forEach(function (k) { ks.appendChild(h('option', { value: k, selected: (w.geoKey || info.nameKey) === k, text: k })); });
            ks.addEventListener('change', function () { set('geoKey', ks.value, false); });
            return formRow(c.label, ks, 'The values in this property must match the area field\u2019s labels (or codes).');
          }
          var kt = h('input', { type: 'text', class: 'form-control form-control-sm', value: w.geoKey, placeholder: 'Detect automatically' });
          kt.addEventListener('input', function () { w.geoKey = kt.value; refreshSoon(); });
          return formRow(c.label, kt);
        }
        case 'overlays': return overlaysControl(c);
      }
      return null;
    }

    function seg(key, options, rebuild) {
      var wrap = h('div', { class: 'btn-group btn-group-sm ds-seg', role: 'group' });
      options.forEach(function (o) {
        var on = String(w[key]) === String(o[0]) || (!w[key] && o === options[0] && !options.some(function (x) { return String(x[0]) === String(w[key]); }));
        wrap.appendChild(h('button', { type: 'button', class: 'btn btn-xs ' + (on ? 'btn-primaryrc' : 'btn-defaultrc'), 'aria-pressed': on ? 'true' : 'false', onclick: function () { set(key, o[0], rebuild); } }, o[1]));
      });
      return wrap;
    }

    function overlaysControl(c) {
      var layers = state.boot.layers || [];
      if (!layers.length) return formRow(c.label, h('div', { class: 'ds-muted', text: 'No map layers yet. Upload KML, KMZ, GeoJSON or CSV files under Settings & appearance \u203a Map layers.' }));
      var box = h('div', { class: 'ds-overlays' });
      w.overlays = w.overlays || [];
      var defaults = T.dark ? ['#e2e8f0', '#f0abfc', '#5eead4', '#fde68a'] : ['#1f2937', '#7c3aed', '#0f766e', '#b45309'];
      layers.forEach(function (l, li) {
        var cur = w.overlays.filter(function (o) { return o.layer === l.id; })[0];
        var base = defaults[li % defaults.length];
        // Everything about how this layer is drawn; '' colours mean "use the default"
        var st = Object.assign({ labels: false, color: '', symbol: 'diamond', size: 9, opacity: 1, markerLine: '', markerLineWidth: 1,
          lineColor: '', width: 1.8, dash: 'solid', lineOpacity: null, fill: '', fillOpacity: 0.3 }, cur || {});
        if (st.lineOpacity === null || st.lineOpacity === undefined) st.lineOpacity = cur && cur.opacity !== undefined ? cur.opacity : 1;
        var on = h('input', { type: 'checkbox', class: 'form-check-input', checked: !!cur });
        var labels = h('input', { type: 'checkbox', class: 'form-check-input', checked: !!st.labels });
        var styleBox = h('div', { class: 'ds-ov-style' });
        styleBox.hidden = true;
        var styleBtn = h('button', { type: 'button', class: 'btn btn-link btn-xs', disabled: !cur, 'aria-expanded': 'false', onclick: function () { showStyle(styleBox.hidden); } }, fa('fa-sliders'), ' Style');
        function showStyle(open) { styleBox.hidden = !open; styleBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); }

        function colour(key, fallback, title, after) {
          var i = h('input', { type: 'color', class: 'form-control form-control-color', value: st[key] || fallback, title: title, 'aria-label': title });
          function set() { st[key] = i.value; if (after) after(); sync(); }
          i.addEventListener('input', set); i.addEventListener('change', set);
          return i;
        }
        function num(key, min, max, step, after) {
          var i = h('input', { type: 'number', class: 'form-control form-control-sm', min: String(min), max: String(max), step: String(step), value: String(st[key]) });
          function set() { var v = parseFloat(i.value); if (!isNaN(v)) { st[key] = Math.max(min, Math.min(max, v)); if (after) after(); sync(); } }
          i.addEventListener('input', set);
          i.addEventListener('change', function () { set(); i.value = String(st[key]); });
          return i;
        }
        function slider(key, min, after) { // opacity as a 0-100 % slider
          var out = h('span', { class: 'ds-range-val', text: Math.round(st[key] * 100) + '%' });
          var i = h('input', { type: 'range', class: 'form-range', min: String(min), max: '100', step: '5', value: String(Math.round(st[key] * 100)) });
          i.addEventListener('input', function () { st[key] = Number(i.value) / 100; out.textContent = i.value + '%'; if (after) after(); sync(); });
          return h('div', { class: 'ds-range' }, i, out);
        }
        function pick(key, options) {
          var sel = h('select', { class: 'form-select form-select-sm' });
          options.forEach(function (o) { sel.appendChild(h('option', { value: o[0], selected: String(st[key]) === String(o[0]), text: o[1] })); });
          sel.addEventListener('change', function () { st[key] = sel.value; sync(); });
          return sel;
        }

        if (l.points) {
          styleBox.appendChild(h('div', { class: 'ds-ov-section', text: 'Points (' + l.points + ')' }));
          styleBox.appendChild(h('div', { class: 'ds-row3' },
            formRow('Icon', pick('symbol', [['diamond', '◆ Diamond'], ['circle', '● Circle'], ['square', '■ Square'], ['triangle-up', '▲ Triangle'], ['triangle-down', '▼ Triangle (down)'], ['star', '★ Star'], ['cross', '✚ Cross (health facility)'], ['x', '✖ X'], ['hexagon', '⬢ Hexagon'], ['pentagon', '⬟ Pentagon'], ['circle-open', '○ Ring'], ['square-open', '□ Open square'], ['diamond-open', '◇ Open diamond'], ['star-open', '☆ Open star']])),
            formRow('Size', num('size', 4, 30, 1)),
            formRow('Opacity', slider('opacity', 10))));
          styleBox.appendChild(h('div', { class: 'ds-row3' },
            formRow('Fill colour', colour('color', base, 'Icon fill colour')),
            formRow('Border colour', colour('markerLine', T.cardBg || '#ffffff', 'Icon border colour')),
            formRow('Border thickness', num('markerLineWidth', 0, 6, 0.5))));
          styleBox.appendChild(h('label', { class: 'form-check ds-check' }, labels, ' ', h('span', { text: 'Show names next to points' })));
        }
        if (l.areas || l.lines) {
          styleBox.appendChild(h('div', { class: 'ds-ov-section', text: l.areas ? 'Boundary line' : 'Lines' }));
          styleBox.appendChild(h('div', { class: 'ds-row3' },
            formRow('Line colour', colour('lineColor', st.color || base, 'Line colour')),
            formRow('Line thickness', num('width', 0, 8, 0.5)),
            formRow('Line style', pick('dash', [['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']]))));
          styleBox.appendChild(h('div', { class: 'ds-row3' }, formRow('Line opacity', slider('lineOpacity', 10)), h('span'), h('span')));
        }
        if (l.areas) {
          var fillOn = h('input', { type: 'checkbox', class: 'form-check-input', checked: !!st.fill });
          var fillInput;
          var fillChosen = !!st.fill;
          // Until a fill colour is picked, the fill follows the boundary line colour
          var autoFill = function () { if (!fillChosen) fillInput.value = st.lineColor || st.color || base; return fillInput.value; };
          var tickFill = function () { fillOn.checked = true; st.fill = autoFill(); };
          fillInput = colour('fill', st.lineColor || st.color || base, 'Area fill colour', function () { fillChosen = true; fillOn.checked = true; });
          fillOn.addEventListener('change', function () { st.fill = fillOn.checked ? autoFill() : ''; sync(); });
          styleBox.appendChild(h('div', { class: 'ds-ov-section', text: 'Area fill (' + l.areas + (l.areas === 1 ? ' area)' : ' areas)') }));
          styleBox.appendChild(h('div', { class: 'ds-row3' },
            h('div', { class: 'ds-field' }, h('label', { class: 'ds-label', text: 'Fill the areas' }), h('label', { class: 'form-check ds-check' }, fillOn, ' ', h('span', { text: 'Fill' }))),
            formRow('Fill colour', fillInput),
            formRow('Fill opacity', slider('fillOpacity', 0, tickFill))));
        }
        styleBox.appendChild(h('div', { class: 'ds-hint', text: 'Choosing a fill colour or opacity turns the fill on. Icons, icon borders and dashed lines show exactly on the outline map; on street and heat maps points are circles (with your fill, border, size and opacity) and lines are solid.' }));

        var swatch = h('span', { class: 'ds-ov-swatch', title: 'Fill / border colours' });
        function paintSwatch() { swatch.style.background = st.fill || st.color || base; swatch.style.borderColor = st.lineColor || st.markerLine || st.color || base; }
        paintSwatch();
        function sync() {
          paintSwatch();
          w.overlays = w.overlays.filter(function (o) { return o.layer !== l.id; });
          if (on.checked) w.overlays.push({ layer: l.id, labels: !!(l.points && labels.checked), color: st.color, symbol: st.symbol, size: st.size, opacity: st.opacity,
            markerLine: st.markerLine, markerLineWidth: st.markerLineWidth, lineColor: st.lineColor, width: st.width, dash: st.dash,
            lineOpacity: st.lineOpacity, fill: st.fill, fillOpacity: st.fillOpacity });
          styleBtn.disabled = !on.checked;
          if (!on.checked) showStyle(false);
          refreshSoon();
        }
        on.addEventListener('change', function () { sync(); if (on.checked) showStyle(true); });
        labels.addEventListener('change', sync);
        box.appendChild(h('div', { class: 'ds-overlay-item' },
          h('div', { class: 'ds-overlay-row' },
            h('label', { class: 'form-check ds-check ds-ov-name' }, on, ' ', h('span', { text: l.name }), h('span', { class: 'ds-muted', text: ' ' + layerSummary(l) })),
            swatch,
            styleBtn),
          styleBox));
      });
      return formRow(c.label, box, 'Tick a layer to draw it on top of the data, then use Style for icon, border, line and fill colours, thickness and opacity. Remember to click Apply and then Save. Hover a point to see its details.');
    }

    function fieldListControl(c) {
      var box = h('div', { class: 'ds-fieldlist' });
      (w.fields || []).forEach(function (name, i) {
        box.appendChild(h('div', { class: 'ds-fieldlist-row' }, h('span', { class: 'ds-num', text: String(i + 1) }), h('span', { class: 'ds-fl-name', text: fieldLabel(name) }),
          iconBtn('fa-arrow-up', 'Move up', function () { if (i > 0) { w.fields.splice(i - 1, 0, w.fields.splice(i, 1)[0]); build(); refreshSoon(); } }),
          iconBtn('fa-xmark', 'Remove', function () { w.fields.splice(i, 1); build(); refreshSoon(); })));
      });
      if ((w.fields || []).length < c.max) {
        var add = fieldSelect('', c.kinds, { optional: 'Add a field…', exclude: w.fields });
        add.addEventListener('change', function () { if (add.value) { w.fields.push(add.value); build(); refreshSoon(); } });
        box.appendChild(add);
      }
      return formRow(c.label, box, c.hint);
    }

    function stepsControl(c) {
      var box = h('div', { class: 'ds-steps' });
      w.steps.forEach(function (s, i) {
        var row = h('div', { class: 'ds-step' });
        if (c.signs) {
          var sg = h('select', { class: 'form-select form-select-sm ds-sign' });
          [['=', '='], ['+', '+'], ['-', '−']].forEach(function (o) { sg.appendChild(h('option', { value: o[0], selected: s.sign === o[0], text: o[1] })); });
          sg.addEventListener('change', function () { s.sign = sg.value; refreshSoon(); });
          row.appendChild(sg);
        }
        var lab = h('input', { type: 'text', class: 'form-control form-control-sm', value: s.label, placeholder: 'Step name' });
        lab.addEventListener('input', function () { s.label = lab.value; refreshSoon(); });
        var lg = h('input', { type: 'text', class: 'form-control form-control-sm ds-code', value: s.filter, placeholder: 'REDCap logic, e.g. [consent] = "1" (blank = all records)' });
        lg.addEventListener('input', function () { s.filter = lg.value; refreshSoon(); });
        append(row, [lab, lg, iconBtn('fa-xmark', 'Remove step', function () { w.steps.splice(i, 1); build(); refreshSoon(); })]);
        box.appendChild(row);
      });
      if (w.steps.length < 12) box.appendChild(btn('Add step', { icon: 'fa-plus', onclick: function () { w.steps.push({ label: 'Step ' + (w.steps.length + 1), filter: '', sign: c.signs ? '-' : '+' }); build(); refreshSoon(); } }));
      return formRow(c.label, box);
    }

    function styleControls(t) {
      var out = [];
      var dTheme = (state.draft && state.draft.theme) || {};
      var dName = (PRESETS[dTheme.preset] || PRESETS.clean).name;
      var themeOpts = [['', 'Same as dashboard (' + dName + ')']].concat(Object.keys(PRESETS).map(function (k) { return [k, PRESETS[k].name]; }));
      out.push(formRow('Chart theme', selectW('theme', themeOpts)));
      var dashSeries = resolveTheme(w.theme ? { preset: w.theme } : dTheme).series;
      out.push(formRow('Chart colours', palettePicker(w.palette || '', w.customColors || [], {
        compact: true,
        inheritLabel: w.theme ? 'Chart theme\u2019s colours' : 'Same as dashboard',
        inheritColors: dashSeries,
        onPick: function (k) { w.palette = k; if (k === 'custom' && !(w.customColors || []).length) w.customColors = dashSeries.slice(0, 6); build(); refreshSoon(); },
        onCustom: function (cols) { w.customColors = cols; refreshSoon(); }
      })));
      out.push(h('div', { class: 'ds-hint' }, fa('fa-palette'), ' A chart theme changes this chart\u2019s card and plot (background, grid, text). Leave it on \u201cSame as dashboard\u201d to follow the dashboard theme.'));
      out.push(h('div', { class: 'ds-row' }, formRow('Width', seg('width', [[3, '¼'], [4, '⅓'], [6, '½'], [8, '⅔'], [9, '¾'], [12, 'Full']], false)),
        formRow('Height', seg('height', [['xs', 'XS'], ['sm', 'S'], ['md', 'M'], ['lg', 'L'], ['xl', 'XL']], false))));
      out.push(h('div', { class: 'ds-hint' }, fa('fa-up-right-and-down-left-from-center'), ' Tip: on the dashboard in edit mode, drag a chart\u2019s right edge, bottom edge or corner to resize it.'));
      out.push(h('div', { class: 'ds-row' }, formRow('Card', selectW('cardStyle', [['card', 'Card'], ['tinted', 'Tinted'], ['accent', 'Accent top line'], ['plain', 'No card (transparent)']])),
        formRow('Title alignment', seg('titleAlign', [['left', 'Left'], ['center', 'Centre']], false))));
      var bgInput = h('input', { type: 'color', class: 'form-control form-control-color', value: w.bg || T.cardBg });
      bgInput.addEventListener('input', function () { w.bg = bgInput.value; refreshSoon(); });
      out.push(formRow('Chart background', h('div', { class: 'ds-inline' }, bgInput, w.bg ? h('button', { type: 'button', class: 'btn btn-link btn-xs', text: 'use theme colour', onclick: function () { w.bg = ''; build(); refreshSoon(); } }) : h('span', { class: 'ds-muted', text: 'Theme colour' }))));
      var keys = t.style;
      if (keys.indexOf('color') >= 0 && !(w.groupBy && ['bar', 'line', 'histogram', 'scatter', 'scatter3d', 'map', 'violin'].indexOf(w.type) >= 0)) {
        var sw = h('div', { class: 'ds-swatches', role: 'radiogroup', 'aria-label': 'Colour' });
        themeFor(w).series.slice(0, 8).forEach(function (col, i) {
          sw.appendChild(h('button', { type: 'button', class: 'ds-swatch' + (w.color === i ? ' is-on' : ''), style: 'background:' + col, 'aria-label': 'Colour ' + (i + 1), onclick: function () { w.color = i; build(); refreshSoon(); } }));
        });
        out.push(formRow('Colour', sw));
      }
      if (keys.indexOf('showValues') >= 0) out.push(formRow('Value labels', seg('showValues', [['auto', 'Automatic'], ['on', 'Always'], ['off', 'Never']], false)));
      if (keys.indexOf('legend') >= 0) out.push(formRow('Legend', seg('legend', [['auto', 'Auto'], ['top', 'Top'], ['right', 'Right'], ['bottom', 'Bottom'], ['none', 'Hide']], false)));
      if (keys.indexOf('xTitle') >= 0 || keys.indexOf('yTitle') >= 0) out.push(h('div', { class: 'ds-row' }, keys.indexOf('xTitle') >= 0 ? formRow('X-axis title', textInputW('xTitle', 'Automatic')) : null, keys.indexOf('yTitle') >= 0 ? formRow('Y-axis title', textInputW('yTitle', 'Automatic')) : null));
      if (keys.indexOf('yMin') >= 0) out.push(h('div', { class: 'ds-row' }, formRow('Value axis from', textInputW('yMin', 'auto')), formRow('to', textInputW('yMax', 'auto'))));
      if (keys.indexOf('logY') >= 0) out.push(checkW('logY', 'Logarithmic value axis'));
      if (keys.indexOf('rangeslider') >= 0) out.push(checkW('rangeslider', 'Show a range slider for zooming into dates'));
      if (keys.indexOf('target') >= 0) out.push(h('div', { class: 'ds-row' }, formRow('Target / reference line', textInputW('target', 'e.g. 100')), formRow('Line label', textInputW('targetLabel', 'Target'))));
      if (keys.indexOf('decimals') >= 0 || keys.indexOf('suffix') >= 0) out.push(h('div', { class: 'ds-row3' },
        keys.indexOf('decimals') >= 0 ? formRow('Decimals', selectW('decimals', [[0, '0'], [1, '1'], [2, '2'], [3, '3']])) : null,
        keys.indexOf('prefix') >= 0 ? formRow('Prefix', textInputW('prefix', 'e.g. $')) : null,
        keys.indexOf('suffix') >= 0 ? formRow('Unit / suffix', textInputW('suffix', 'e.g. kg')) : null));
      return out;
    }

    function filterControls(t) {
      var out = [];
      var ta = h('textarea', { class: 'form-control form-control-sm ds-code', rows: '3', spellcheck: 'false', placeholder: 'e.g. [consent] = "1" and [age] >= 18' });
      ta.value = w.filter;
      ta.addEventListener('input', function () { w.filter = ta.value; refreshSoon(); });
      out.push(formRow(w.type === 'kpi' && w.stat === 'pct' ? 'Count records where (needed for a percentage)' : 'Only include records where', ta,
        'REDCap logic, like report filters and branching logic. Leave blank for all records. Calculated fields can’t be used here.'));
      if (['kpi', 'bar', 'pie', 'line', 'table', 'map', 'heatmap', 'hierarchy', 'sankey', 'funnel', 'waterfall', 'pyramid', 'polarbar', 'choropleth', 'gantt', 'status'].indexOf(w.type) >= 0) {
        out.push(formRow('Count', selectW('unit', [['records', 'Records (each record once)'], ['rows', 'Entries (every event and repeat instance)']]),
          'Records: each participant counts once, however many events or repeat instances they have. Entries: every event row and every repeat instance counts - e.g. 420 mothers with 967 clinic visits are 420 records but 967 entries.'));
      }
      if (['bar', 'table'].indexOf(w.type) >= 0 && ['cat', 'multi'].indexOf(fieldKind(w.field)) >= 0) out.push(checkW('hideEmpty', 'Hide categories with no records'));
      if (['bar', 'pie', 'table'].indexOf(w.type) >= 0 && fieldKind(w.field) === 'text') out.push(formRow('Show the most common', selectW('topN', [[5, '5 values'], [10, '10 values'], [15, '15 values'], [25, '25 values'], [50, '50 values']])));
      if (['scatter', 'scatter3d', 'splom', 'parcoords', 'violin'].indexOf(w.type) >= 0) {
        out.push(formRow('Most points to draw', selectW('maxPoints', [[500, '500'], [1000, '1,000'], [2000, '2,000'], [5000, '5,000']]), 'Bigger projects show a random sample. No record IDs are ever sent to the browser.'));
      }
      return out;
    }

    // small bound-control builders
    function textInputW(key, placeholder) {
      var el = h('input', { type: 'text', class: 'form-control form-control-sm', value: w[key] || '', placeholder: placeholder || '' });
      el.addEventListener('input', function () { w[key] = el.value; refreshSoon(); });
      return el;
    }
    function selectW(key, options) {
      var s = h('select', { class: 'form-select form-select-sm' });
      options.forEach(function (o) { s.appendChild(h('option', { value: String(o[0]), selected: String(w[key]) === String(o[0]), text: o[1] })); });
      s.addEventListener('change', function () { set(key, typeof options[0][0] === 'number' ? Number(s.value) : s.value, false); });
      return s;
    }
    function checkW(key, label) {
      var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: !!w[key] });
      cb.addEventListener('change', function () { set(key, cb.checked, false); });
      return h('label', { class: 'form-check ds-check' }, cb, ' ', h('span', { class: 'form-check-label', text: label }));
    }

    build();
    var layout = h('div', { class: 'ds-editor' }, left, h('div', { class: 'ds-editor-preview' }, h('div', { class: 'ds-section-label' }, fa('fa-eye'), ' Live preview'), previewHost));
    var m = openModal({
      title: existing ? 'Edit chart' : 'Add a chart', body: layout, size: 'xl',
      foot: [btn('Cancel', { onclick: function () { m.close(); } }), btn(existing ? 'Apply' : 'Add to dashboard', { kind: 'rcgreen', icon: 'fa-check', onclick: function () {
        if (!w) { toast('Choose a chart type first.', true); return; }
        if (!w.title) w.title = autoTitle(w);
        updateWidgetList(function (list) { var i = list.findIndex(function (x) { return x.id === w.id; }); if (i >= 0) list[i] = w; else list.push(w); });
        m.close();
        fetchResults();
      } })]
    });
    refreshPreview();
  }

  /** When switching chart type, keep compatible field choices. */
  function adaptType(prev, w) {
    var kind = fieldKind(prev.field);
    var need = { kpi: ANY, bar: CX, pie: CMT, table: CX, heatmap: CX, pyramid: CX, polarbar: CX, choropleth: CT, histogram: N, box: N, violin: N, scatter: ND, scatter3d: N, density2d: N, hierarchy: CMT }[w.type];
    if (need && kind && need.indexOf(kind) >= 0) w.field = prev.field;
    ['groupBy', 'dateField', 'valueField', 'yField', 'filter', 'title', 'subtitle'].forEach(function (k) { if (prev[k]) w[k] = prev[k]; });
    if (w.type === 'kpi' && kind === 'num') w.stat = 'mean';
    if (prev.fields && prev.fields.length) w.fields = prev.fields.slice();
    w.title = '';
  }

  /** A <select> of fields, grouped by form, limited to kinds; calculated fields listed first. */
  function fieldSelect(value, kinds, opts) {
    opts = opts || {};
    var el = h('select', { class: 'form-select form-select-sm' });
    el.appendChild(h('option', { value: '', text: opts.optional || 'Choose a field…', selected: !value }));
    var byForm = {};
    var all = Object.keys(state.fieldMap).map(function (k) { return state.fieldMap[k]; });
    if (opts.extra) { // calcs defined above the one being edited (settings dialog)
      all = all.filter(function (f) { return f.type !== 'calc'; });
      opts.extra.forEach(function (c) { all.push({ name: c.name, label: c.label || c.name, form: '__calc', kind: c.type === 'formula' ? 'num' : 'cat', type: 'calc', allowed: true }); });
    }
    all.forEach(function (f) {
      if (kinds.indexOf(f.kind) < 0) return;
      if (f.kind === 'text' && f.identifier) return;
      if (opts.exclude && opts.exclude.indexOf(f.name) >= 0) return;
      (byForm[f.form] = byForm[f.form] || []).push(f);
    });
    var found = !value;
    function add(group, list) {
      if (!list || !list.length) return;
      var og = h('optgroup', { label: group });
      list.forEach(function (f) {
        if (f.name === value) found = true;
        og.appendChild(h('option', { value: f.name, selected: f.name === value, disabled: !f.allowed,
          text: truncate(f.label, 60) + ' (' + f.name + ')' + (f.identifier ? ' – identifier' : '') + (f.allowed ? '' : ' – no access') }));
      });
      el.appendChild(og);
    }
    add('Calculated', byForm.__calc);
    add('Project', byForm['']);
    Object.keys(state.boot.forms).forEach(function (form) { add(state.boot.forms[form], byForm[form]); });
    if (!found) el.appendChild(h('option', { value: value, selected: true, text: value + ' (not available)' }));
    return comboFromSelect(el, 'Search by label or variable name\u2026');
  }

  /**
   * Turns a <select> into a searchable drop-down. The select stays (hidden) as the source of truth,
   * so callers keep using .value and 'change' events on the returned element.
   */
  function comboFromSelect(sel, placeholder) {
    var wrap = h('div', { class: 'ds-combo' });
    var display = h('button', { type: 'button', class: 'form-select form-select-sm ds-combo-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
    var search = h('input', { type: 'search', class: 'form-control form-control-sm', placeholder: placeholder || 'Search\u2026', 'aria-label': 'Search', autocomplete: 'off' });
    var list = h('div', { class: 'ds-combo-list', role: 'listbox' });
    var panel = h('div', { class: 'ds-combo-panel' }, search, list);
    panel.hidden = true;
    sel.hidden = true; sel.tabIndex = -1;
    append(wrap, [sel, display]);
    var items = [], active = -1;
    function label() {
      var o = sel.options[sel.selectedIndex];
      display.textContent = o ? o.text : '';
      display.title = o ? o.text : '';
      display.classList.toggle('is-placeholder', !sel.value);
    }
    function renderList() {
      var q = search.value.trim().toLowerCase();
      list.replaceChildren(); items = [];
      Array.prototype.forEach.call(sel.children, function (node) {
        var isGroup = node.tagName === 'OPTGROUP';
        var opts = isGroup ? Array.prototype.slice.call(node.children) : [node];
        var hit = opts.filter(function (o) { return !q || o.text.toLowerCase().indexOf(q) >= 0 || o.value.toLowerCase().indexOf(q) >= 0 || (isGroup && node.label.toLowerCase().indexOf(q) >= 0); });
        if (!hit.length) return;
        if (isGroup) list.appendChild(h('div', { class: 'ds-combo-group', text: node.label }));
        hit.forEach(function (o) {
          var it = h('div', { class: 'ds-combo-item' + (o.value === sel.value ? ' is-selected' : '') + (o.disabled ? ' is-disabled' : ''), role: 'option', 'aria-selected': o.value === sel.value ? 'true' : 'false', text: o.text });
          it.addEventListener('mousedown', function (e) { e.preventDefault(); if (!o.disabled) choose(o.value); });
          items.push({ el: it, opt: o });
          list.appendChild(it);
        });
      });
      if (!items.length) list.appendChild(h('div', { class: 'ds-combo-empty', text: 'Nothing matches \u201c' + search.value + '\u201d' }));
      active = q ? -1 : items.findIndex(function (x) { return x.opt.value === sel.value; });
      if (active < 0) active = items.findIndex(function (x) { return !x.opt.disabled; });
      highlight();
    }
    function highlight() {
      items.forEach(function (x, i) { x.el.classList.toggle('is-active', i === active); });
      if (items[active]) items[active].el.scrollIntoView({ block: 'nearest' });
    }
    function place() {
      var r = display.getBoundingClientRect();
      var below = window.innerHeight - r.bottom;
      panel.style.left = Math.max(4, Math.min(r.left, window.innerWidth - Math.max(r.width, 300) - 4)) + 'px';
      panel.style.width = Math.max(r.width, 300) + 'px';
      if (below < 300 && r.top > below) { panel.style.top = ''; panel.style.bottom = (window.innerHeight - r.top + 2) + 'px'; }
      else { panel.style.bottom = ''; panel.style.top = (r.bottom + 2) + 'px'; }
    }
    function onScroll(e) { if (!panel.contains(e.target)) close(false); }
    function outside(e) { if (!panel.contains(e.target) && !display.contains(e.target)) close(false); }
    function open(seed) {
      (display.closest('.ds-modal-backdrop') || document.fullscreenElement || document.body).appendChild(panel);
      panel.hidden = false; display.setAttribute('aria-expanded', 'true');
      search.value = seed || '';
      place(); renderList(); search.focus();
      document.addEventListener('mousedown', outside, true);
      document.addEventListener('scroll', onScroll, true);
      window.addEventListener('resize', onScroll);
    }
    function close(refocus) {
      if (panel.hidden) return;
      panel.hidden = true; display.setAttribute('aria-expanded', 'false');
      panel.remove();
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      if (refocus) display.focus();
    }
    function choose(v) {
      close(true);
      if (v === sel.value) return;
      sel.value = v; label();
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function move(d) {
      if (!items.length) return;
      var i = active < 0 ? (d > 0 ? -1 : 0) : active;
      for (var n = 0; n < items.length; n++) { i = (i + d + items.length) % items.length; if (!items[i].opt.disabled) break; }
      active = i; highlight();
    }
    display.addEventListener('click', function () { if (panel.hidden) open(); else close(true); });
    display.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(e.key); }
    });
    search.addEventListener('input', renderList);
    search.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[active] && !items[active].opt.disabled) choose(items[active].opt.value); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === 'Tab') close(false);
    });
    Object.defineProperty(wrap, 'value', { get: function () { return sel.value; }, set: function (v) { sel.value = v; label(); } });
    label();
    return wrap;
  }

  function formRow(label, control, hint) {
    return h('div', { class: 'ds-field' }, h('label', { class: 'ds-label', text: label }), control, hint ? h('div', { class: 'ds-hint', text: hint }) : null);
  }
  function textInput(obj, key, placeholder) {
    var el = h('input', { type: 'text', class: 'form-control form-control-sm', value: obj[key] || '', placeholder: placeholder || '' });
    el.addEventListener('input', function () { obj[key] = el.value; });
    return el;
  }
  function selectInput(obj, key, options, onchange) {
    var s = h('select', { class: 'form-select form-select-sm' });
    var cur = obj[key] === undefined ? options[0][0] : obj[key];
    options.forEach(function (o) { s.appendChild(h('option', { value: String(o[0]), selected: String(cur) === String(o[0]), text: o[1] })); });
    s.addEventListener('change', function () { obj[key] = typeof options[0][0] === 'number' ? Number(s.value) : s.value; if (onchange) onchange(); });
    return s;
  }
  function checkInput(obj, key, label, onchange) {
    var cb = h('input', { type: 'checkbox', class: 'form-check-input', checked: obj[key] !== false });
    cb.addEventListener('change', function () { obj[key] = cb.checked; if (onchange) onchange(); });
    return h('label', { class: 'form-check ds-check' }, cb, ' ', h('span', { class: 'form-check-label', text: label }));
  }

  /* ================================================================== */
  /* Modal (Bootstrap markup, so it looks like REDCap's dialogs)          */
  /* ================================================================== */

  /** A REDCap-style confirmation dialog. Resolves true when confirmed. opts.typeToConfirm asks the user to type a word first. */
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      var done = false;
      var typed = opts.typeToConfirm ? h('input', { type: 'text', class: 'form-control form-control-sm', autocomplete: 'off', 'aria-label': 'Type ' + opts.typeToConfirm + ' to confirm' }) : null;
      var okBtn = btn(opts.ok || 'OK', { kind: opts.danger ? 'danger' : 'rcgreen', icon: opts.danger ? 'fa-trash-can' : 'fa-check', onclick: function () {
        if (typed && typed.value.trim().toUpperCase() !== opts.typeToConfirm) { typed.focus(); return; }
        done = true; m.close(); resolve(true);
      } });
      if (typed) {
        okBtn.disabled = true;
        typed.addEventListener('input', function () { okBtn.disabled = typed.value.trim().toUpperCase() !== opts.typeToConfirm; });
        typed.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !okBtn.disabled) okBtn.click(); });
      }
      var body = h('div', { class: 'ds-confirm' },
        h('div', { class: 'ds-confirm-icon' + (opts.danger ? ' is-danger' : '') }, fa(opts.danger ? 'fa-triangle-exclamation' : 'fa-circle-question')),
        h('div', null, h('p', { text: opts.message }),
          typed ? h('label', { class: 'ds-confirm-type' }, h('span', null, 'Type ', h('b', { text: opts.typeToConfirm }), ' to confirm:'), typed) : null));
      var m = openModal({ title: opts.title || 'Please confirm', body: body, size: 'md',
        onClose: function () { if (!done) resolve(false); },
        foot: [btn(opts.cancel || 'Cancel', { onclick: function () { m.close(); } }), okBtn] });
      setTimeout(function () { (typed || okBtn).focus(); }, 0);
    });
  }

  function openModal(opts) {
    var prevFocus = document.activeElement;
    var dialog = h('div', { class: 'modal-dialog modal-dialog-scrollable modal-' + (opts.size || 'lg'), role: 'document' },
      h('div', { class: 'modal-content' },
        h('div', { class: 'modal-header' }, h('h5', { class: 'modal-title', id: 'ds-modal-title' }, opts.title),
          h('button', { type: 'button', class: 'btn-close', 'aria-label': 'Close', onclick: function () { close(); } })),
        h('div', { class: 'modal-body' }, opts.body),
        h('div', { class: 'modal-footer' }, opts.foot)));
    var backdrop = h('div', { class: 'ds-modal-backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ds-modal-title' }, dialog);
    // Theme variables travel with the modal so previews match the dashboard
    ['--ds-card', '--ds-head', '--ds-ink', '--ds-ink-2', '--ds-line', '--ds-accent', '--ds-accent-wash', '--ds-radius', '--ds-font', '--ds-shadow', '--ds-border'].forEach(function (v) {
      backdrop.style.setProperty(v, root.style.getPropertyValue(v));
    });
    backdrop.dataset.headerStyle = root.dataset.headerStyle;
    backdrop.dataset.titleSize = root.dataset.titleSize;
    if (T && T.dark) backdrop.classList.add('ds-dark');
    function onKey(e) {
      if (e.key !== 'Escape') return;
      var all = document.querySelectorAll('.ds-modal-backdrop');
      if (all[all.length - 1] === backdrop) { e.stopImmediatePropagation(); close(); }
    }
    function close() {
      document.removeEventListener('keydown', onKey);
      backdrop.querySelectorAll('.js-plotly-plot').forEach(function (el) { try { Plotly.purge(el); } catch (e) { /* ignore */ } });
      backdrop.remove();
      if (!document.querySelector('.ds-modal-backdrop')) document.body.classList.remove('ds-modal-open');
      if (opts.onClose) opts.onClose();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    }
    document.addEventListener('keydown', onKey);
    (document.fullscreenElement || document.body).appendChild(backdrop);
    document.body.classList.add('ds-modal-open');
    var first = dialog.querySelector('.modal-body input, .modal-body select, .modal-body textarea, .modal-body button');
    if (first) first.focus();
    return { close: close };
  }
})();
