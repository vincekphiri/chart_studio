<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Whitelists and normalises dashboard definitions that come from the browser.
 * Nothing from the client is stored or used unless it passes through here.
 */
class Schema
{
    public const VERSION = 2;

    public const WIDGET_TYPES = [
        'kpi', 'bar', 'line', 'pie', 'scatter', 'table',
        'histogram', 'box', 'violin', 'density2d', 'splom', 'parcoords',
        'heatmap', 'hierarchy', 'sankey', 'funnel', 'waterfall', 'pyramid',
        'gantt', 'radar', 'polarbar', 'scatter3d',
        'map', 'choropleth', 'status', 'text',
    ];
    public const MAX_WIDGETS = 60;

    /** Field-reference keys on a widget, used for access checks and data fetching. */
    public const FIELD_KEYS = ['field', 'groupBy', 'valueField', 'dateField', 'endField', 'latField', 'lonField',
        'yField', 'zField', 'sizeField', 'field3'];

    private const STYLES = ['', 'number', 'gauge', 'bullet', 'donut', 'pie', 'line', 'area', 'stacked', 'stacked100', 'step',
        'columns', 'spline', 'treemap', 'sunburst', 'icicle', 'funnel', 'funnelarea', 'heatmap', 'contour', 'surface',
        'bubbles', 'street', 'density', 'filled', 'lines'];

    private const THEME_PRESETS = ['redcap', 'clean', 'slate', 'paper', 'midnight', 'dark', 'ocean', 'ggplot', 'seaborn', 'minimal', 'presentation', 'contrast',
        'sunset', 'forest', 'pastel', 'navy', 'custom'];
    private const PALETTES = ['default', 'okabe', 'redcap', 'ggplot', 'dark2', 'bold', 'tableau', 'seaborn', 'set2', 'pastel',
        'ocean', 'sunset', 'earth', 'forest', 'neon', 'viridis', 'cividis', 'blues', 'custom'];
    public const OVERLAY_SYMBOLS = ['diamond', 'circle', 'square', 'triangle-up', 'triangle-down', 'star', 'cross', 'x', 'hexagon', 'pentagon',
        'circle-open', 'square-open', 'diamond-open', 'star-open'];
    private const FONTS = ['', 'inherit', 'opensans', 'system', 'humanist', 'geometric', 'serif', 'mono'];

    public static function dashboard($in): array
    {
        if (!is_array($in)) {
            throw new UserFacingException('The dashboard definition is not valid.');
        }
        $widgetsIn = is_array($in['widgets'] ?? null) ? $in['widgets'] : [];
        if (count($widgetsIn) > self::MAX_WIDGETS) {
            throw new UserFacingException('A dashboard can hold at most ' . self::MAX_WIDGETS . ' charts.');
        }
        $widgets = [];
        $seen = [];
        foreach (array_values($widgetsIn) as $w) {
            $clean = self::widget($w);
            while (isset($seen[$clean['id']])) {
                $clean['id'] = self::newId();
            }
            $seen[$clean['id']] = true;
            $widgets[] = $clean;
        }

        return [
            'id' => self::id($in['id'] ?? ''),
            'version' => self::VERSION,
            'title' => self::str($in['title'] ?? '', 120) ?: 'Untitled dashboard',
            'description' => self::str($in['description'] ?? '', 500),
            'refresh' => self::oneOf((int)($in['refresh'] ?? 0), [0, 30, 60, 300, 900], 0),
            'dateFilterField' => self::fieldName($in['dateFilterField'] ?? ''),
            // Extra date fields the viewer may choose between for the date range filter
            'dateFilterFields' => self::fieldList($in['dateFilterFields'] ?? [], 12),
            'dagFilter' => self::bool($in['dagFilter'] ?? true),
            'eventFilter' => self::bool($in['eventFilter'] ?? true),
            'crossFilter' => self::bool($in['crossFilter'] ?? true),
            'theme' => self::theme($in['theme'] ?? []),
            'calcs' => self::calcs($in['calcs'] ?? []),
            'widgets' => $widgets,
            'updatedAt' => self::str($in['updatedAt'] ?? '', 20),
        ];
    }

    public static function theme($t): array
    {
        $t = is_array($t) ? $t : [];
        return [
            'preset' => self::oneOf((string)($t['preset'] ?? 'clean'), self::THEME_PRESETS, 'clean'),
            'pageBg' => self::color($t['pageBg'] ?? ''),
            'pageBg2' => self::color($t['pageBg2'] ?? ''),
            'cardBg' => self::color($t['cardBg'] ?? ''),
            'accent' => self::color($t['accent'] ?? ''),
            'headerBg' => self::color($t['headerBg'] ?? ''),
            // '' = the theme's own colours
            'palette' => self::oneOf((string)($t['palette'] ?? ''), array_merge([''], self::PALETTES), ''),
            'customColors' => self::colorList($t['customColors'] ?? []),
            'font' => self::oneOf((string)($t['font'] ?? ''), self::FONTS, ''),
            'radius' => self::oneOf((int)($t['radius'] ?? -1), [-1, 0, 4, 8, 12, 18], -1),
            'shadow' => self::oneOf((string)($t['shadow'] ?? ''), ['', 'none', 'soft', 'lifted'], ''),
            'border' => self::oneOf((string)($t['border'] ?? ''), ['', 'on', 'off'], ''),
            'gap' => self::oneOf((int)($t['gap'] ?? 0), [0, 8, 12, 16, 24], 0),
            'titleSize' => self::oneOf((string)($t['titleSize'] ?? 'md'), ['sm', 'md', 'lg'], 'md'),
            'headerStyle' => self::oneOf((string)($t['headerStyle'] ?? ''), ['', 'plain', 'band', 'accent'], ''),
            'gridlines' => self::bool($t['gridlines'] ?? true),
            'density' => self::oneOf((string)($t['density'] ?? 'comfortable'), ['compact', 'comfortable'], 'comfortable'),
        ];
    }

    public static function calcs($list): array
    {
        if (!is_array($list)) {
            return [];
        }
        $out = [];
        $names = [];
        foreach (array_slice(array_values($list), 0, Calcs::MAX_CALCS) as $c) {
            if (!is_array($c)) {
                continue;
            }
            $name = strtolower(trim((string)($c['name'] ?? '')));
            if (!preg_match('/^calc_[a-z0-9_]{1,40}$/', $name) || isset($names[$name])) {
                throw new UserFacingException('Calculated field names must start with calc_ and use only letters, numbers and underscores (e.g. calc_bmi). Each name must be unique.');
            }
            $names[$name] = true;
            $groups = [];
            foreach (array_slice(is_array($c['groups'] ?? null) ? $c['groups'] : [], 0, 20) as $g) {
                if (!is_array($g)) {
                    continue;
                }
                $codes = is_array($g['codes'] ?? null) ? $g['codes'] : preg_split('/\s*,\s*/', (string)($g['codes'] ?? ''));
                $codes = array_values(array_filter(array_map(fn ($x) => self::str($x, 100), $codes ?: []), fn ($x) => $x !== ''));
                $label = self::str($g['label'] ?? '', 60);
                if ($label !== '' && $codes) {
                    $groups[] = ['label' => $label, 'codes' => array_slice($codes, 0, 100)];
                }
            }
            $out[] = [
                'name' => $name,
                'label' => self::str($c['label'] ?? '', 100),
                'type' => self::oneOf((string)($c['type'] ?? 'formula'), ['formula', 'bins', 'recode'], 'formula'),
                'expr' => self::str($c['expr'] ?? '', 2000, true),
                'source' => self::fieldName($c['source'] ?? ''),
                'cuts' => self::str($c['cuts'] ?? '', 300),
                'labels' => self::str($c['labels'] ?? '', 600),
                'groups' => $groups,
                'otherLabel' => self::str($c['otherLabel'] ?? '', 60),
                'decimals' => max(0, min(4, (int)($c['decimals'] ?? 1))),
                // Project-wide calculated field: shared with every dashboard ([]) or the listed dashboards
                'shared' => self::bool($c['shared'] ?? false),
                'dashboards' => array_values(array_filter(array_map(fn ($x) => self::id($x), array_slice(is_array($c['dashboards'] ?? null) ? $c['dashboards'] : [], 0, 50)))),
            ];
        }
        return $out;
    }

    public static function widget($w): array
    {
        if (!is_array($w)) {
            throw new UserFacingException('A chart definition is not valid.');
        }
        $type = self::oneOf((string)($w['type'] ?? ''), self::WIDGET_TYPES, '');
        if ($type === '') {
            throw new UserFacingException('Unknown chart type.');
        }
        $fields = [];
        foreach (array_slice(is_array($w['fields'] ?? null) ? $w['fields'] : [], 0, 8) as $f) {
            $f = self::fieldName($f);
            if ($f !== '' && !in_array($f, $fields, true)) {
                $fields[] = $f;
            }
        }
        $steps = [];
        foreach (array_slice(is_array($w['steps'] ?? null) ? $w['steps'] : [], 0, 12) as $s) {
            if (!is_array($s)) {
                continue;
            }
            $steps[] = [
                'label' => self::str($s['label'] ?? '', 60) ?: 'Step ' . (count($steps) + 1),
                'filter' => self::str($s['filter'] ?? '', 1000, true),
                'sign' => self::oneOf((string)($s['sign'] ?? '+'), ['+', '-', '='], '+'),
            ];
        }

        // Uploaded map layers drawn on top of a map: [{layer, labels, color}]
        $overlays = [];
        foreach (array_slice(is_array($w['overlays'] ?? null) ? $w['overlays'] : [], 0, 6) as $o) {
            $lid = is_array($o) ? self::id($o['layer'] ?? '') : '';
            if ($lid !== '') {
                $overlays[] = [
                    'layer' => $lid,
                    'labels' => self::bool($o['labels'] ?? false),
                    'color' => self::color($o['color'] ?? ''),
                    // Point marker look
                    'symbol' => self::oneOf((string)($o['symbol'] ?? 'diamond'), self::OVERLAY_SYMBOLS, 'diamond'),
                    'size' => max(4, min(30, (int)($o['size'] ?? 9))),
                    // Boundary / line look
                    'width' => max(0, min(8, (float)($o['width'] ?? 1.8))),
                    'dash' => self::oneOf((string)($o['dash'] ?? 'solid'), ['solid', 'dash', 'dot'], 'solid'),
                    'fill' => self::color($o['fill'] ?? ''),
                    'fillOpacity' => max(0, min(1, round((float)($o['fillOpacity'] ?? 0.25), 2))),
                    'opacity' => max(0.1, min(1, round((float)($o['opacity'] ?? 1), 2))),
                    // Icon border, and separate line colour / opacity for boundaries ('' = same as the main colour)
                    'markerLine' => self::color($o['markerLine'] ?? ''),
                    'markerLineWidth' => max(0, min(6, (float)($o['markerLineWidth'] ?? 1))),
                    'lineColor' => self::color($o['lineColor'] ?? ''),
                    'lineOpacity' => max(0.1, min(1, round((float)($o['lineOpacity'] ?? ($o['opacity'] ?? 1)), 2))),
                ];
            }
        }

        $out = [
            'id' => self::id($w['id'] ?? '') ?: self::newId(),
            'overlays' => $overlays,
            // Per-chart look: '' = same as the dashboard
            'theme' => self::oneOf((string)($w['theme'] ?? ''), array_merge([''], array_diff(self::THEME_PRESETS, ['custom'])), ''),
            'palette' => self::oneOf((string)($w['palette'] ?? ''), array_merge([''], self::PALETTES), ''),
            'customColors' => self::colorList($w['customColors'] ?? []),
            'geoKey' => preg_match('/^[A-Za-z0-9_ .:\-]{1,60}$/', (string)($w['geoKey'] ?? '')) ? (string)$w['geoKey'] : '',
            'type' => $type,
            'title' => self::str($w['title'] ?? '', 120),
            'subtitle' => self::str($w['subtitle'] ?? '', 200),
            'width' => max(2, min(12, (int)($w['width'] ?? 6))),
            // Height set by dragging the card edge (chart area in px); 0 = use the size preset
            'heightPx' => (int)($w['heightPx'] ?? 0) >= 100 ? min(1400, (int)$w['heightPx']) : 0,
            'height' => self::oneOf((string)($w['height'] ?? 'md'), ['xs', 'sm', 'md', 'lg', 'xl'], 'md'),
            'fields' => $fields,
            'steps' => $steps,
            'style' => self::oneOf((string)($w['style'] ?? ''), self::STYLES, ''),
            'stat' => self::oneOf((string)($w['stat'] ?? 'count'), ['count', 'pct', 'mean', 'median', 'sum', 'min', 'max'], 'count'),
            'measure' => self::oneOf((string)($w['measure'] ?? 'count'), ['count', 'percent', 'mean', 'median', 'sum'], 'count'),
            'unit' => self::oneOf((string)($w['unit'] ?? 'records'), ['records', 'rows'], 'records'),
            'interval' => self::oneOf((string)($w['interval'] ?? 'month'), ['day', 'week', 'month', 'quarter', 'year'], 'month'),
            'cumulative' => self::bool($w['cumulative'] ?? false),
            'rolling' => self::oneOf((int)($w['rolling'] ?? 0), [0, 3, 6, 12], 0),
            'barmode' => self::oneOf((string)($w['barmode'] ?? 'stack'), ['stack', 'group', 'percent'], 'stack'),
            'orientation' => self::oneOf((string)($w['orientation'] ?? 'v'), ['v', 'h'], 'v'),
            'sort' => self::oneOf((string)($w['sort'] ?? 'choice'), ['choice', 'desc', 'asc', 'label'], 'choice'),
            'topN' => max(3, min(50, (int)($w['topN'] ?? 15))),
            'bins' => max(0, min(100, (int)($w['bins'] ?? 0))),
            'binWidth' => max(0, min(1e9, (float)($w['binWidth'] ?? 0))),
            'decimals' => max(0, min(4, (int)($w['decimals'] ?? 1))),
            'prefix' => self::str($w['prefix'] ?? '', 10),
            'suffix' => self::str($w['suffix'] ?? '', 12),
            'precision' => self::oneOf((int)($w['precision'] ?? 1), [0, 1, 2], 1),
            'color' => max(0, min(7, (int)($w['color'] ?? 0))),
            'hideEmpty' => self::bool($w['hideEmpty'] ?? false),
            'errorBars' => self::oneOf((string)($w['errorBars'] ?? 'none'), ['none', 'sd', 'se', 'ci95'], 'none'),
            'trendline' => self::bool($w['trendline'] ?? false),
            'showMean' => self::bool($w['showMean'] ?? false),
            'maxPoints' => max(100, min(5000, (int)($w['maxPoints'] ?? 2000))),
            'normalize' => self::bool($w['normalize'] ?? false),
            'target' => self::numStr($w['target'] ?? ''),
            'targetLabel' => self::str($w['targetLabel'] ?? '', 40),
            'showValues' => self::oneOf((string)($w['showValues'] ?? 'auto'), ['auto', 'on', 'off'], 'auto'),
            'legend' => self::oneOf((string)($w['legend'] ?? 'auto'), ['auto', 'top', 'bottom', 'right', 'none'], 'auto'),
            'xTitle' => self::str($w['xTitle'] ?? '', 80),
            'yTitle' => self::str($w['yTitle'] ?? '', 80),
            'yMin' => self::numStr($w['yMin'] ?? ''),
            'yMax' => self::numStr($w['yMax'] ?? ''),
            'logY' => self::bool($w['logY'] ?? false),
            'rangeslider' => self::bool($w['rangeslider'] ?? false),
            'cardStyle' => self::oneOf((string)($w['cardStyle'] ?? 'card'), ['card', 'plain', 'tinted', 'accent'], 'card'),
            'bg' => self::color($w['bg'] ?? ''),
            'titleAlign' => self::oneOf((string)($w['titleAlign'] ?? 'left'), ['left', 'center'], 'left'),
            'geo' => preg_match('/^(world|usa|africa|europe|asia|custom:\d{1,2}|layer:[a-z0-9]{6,32})$/', (string)($w['geo'] ?? '')) ? (string)$w['geo'] : 'world',
            'geoMatch' => self::oneOf((string)($w['geoMatch'] ?? 'label'), ['label', 'code', 'iso3'], 'label'),
            'filter' => self::str($w['filter'] ?? '', 2000, true),
            'text' => self::str($w['text'] ?? '', 5000, true),
        ];
        foreach (self::FIELD_KEYS as $k) {
            $out[$k] = self::fieldName($w[$k] ?? '');
        }
        return $out;
    }

    /** @return string[] every field name a widget's settings reference (not its filter logic) */
    public static function widgetFields(array $w): array
    {
        $out = [];
        foreach (self::FIELD_KEYS as $k) {
            if (!empty($w[$k])) {
                $out[] = (string)$w[$k];
            }
        }
        foreach ($w['fields'] ?? [] as $f) {
            $out[] = (string)$f;
        }
        return array_values(array_unique($out));
    }

    /** @return string[] names in square brackets in a REDCap logic string, e.g. [age] or [event_1_arm_1][age] */
    public static function logicFields(string $logic): array
    {
        if ($logic === '') {
            return [];
        }
        preg_match_all('/\[([a-z][a-z0-9_]*)(?:\([^\]]*\))?(?::[a-z0-9_\-]+)*\]/i', $logic, $m);
        return array_values(array_unique(array_map('strtolower', $m[1] ?? [])));
    }

    public static function fieldList($list, int $max): array
    {
        $out = [];
        foreach (array_slice(is_array($list) ? array_values($list) : [], 0, $max) as $v) {
            $n = self::fieldName($v);
            if ($n !== '' && !in_array($n, $out, true)) {
                $out[] = $n;
            }
        }
        return $out;
    }

    public static function newId(): string
    {
        return bin2hex(random_bytes(6));
    }

    private static function id($v): string
    {
        $v = is_string($v) ? $v : '';
        return preg_match('/^[a-z0-9]{6,32}$/', $v) ? $v : '';
    }

    public static function fieldName($v): string
    {
        $v = is_string($v) ? strtolower(trim($v)) : '';
        return preg_match('/^[a-z][a-z0-9_]{0,99}$/', $v) ? $v : '';
    }

    private static function color($v): string
    {
        $v = is_string($v) ? trim($v) : '';
        return preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : '';
    }

    /** Up to 10 #rrggbb colours (custom chart palettes). */
    private static function colorList($list): array
    {
        $out = [];
        foreach (is_array($list) ? array_slice($list, 0, 10) : [] as $c) {
            $c = self::color($c);
            if ($c !== '') {
                $out[] = $c;
            }
        }
        return $out;
    }

    private static function numStr($v): string
    {
        if (is_int($v) || is_float($v)) {
            return (string)$v;
        }
        $v = is_string($v) ? trim($v) : '';
        return ($v !== '' && is_numeric($v) && strlen($v) < 30) ? $v : '';
    }

    private static function str($v, int $max, bool $multiline = false): string
    {
        if (!is_string($v) && !is_numeric($v)) {
            return '';
        }
        $v = (string)$v;
        $v = preg_replace($multiline ? '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u' : '/[\x00-\x1F\x7F]/u', '', $v) ?? '';
        return mb_substr(trim($v), 0, $max);
    }

    private static function bool($v): bool
    {
        return $v === true || $v === 1 || $v === '1' || $v === 'true';
    }

    /**
     * @template T
     * @param T $v
     * @param array<T> $allowed
     * @param T $default
     * @return T
     */
    private static function oneOf($v, array $allowed, $default)
    {
        return in_array($v, $allowed, true) ? $v : $default;
    }
}
