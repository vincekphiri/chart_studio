<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Turns rows from REDCap::getData('json-array') into small chart payloads.
 *
 * Privacy rules applied here:
 *  - no record IDs ever leave the server;
 *  - counts under the project's minimum cell size are replaced with null;
 *  - point charts (scatter, violin, ...) send anonymous values only, are sampled,
 *    and are hidden completely when fewer values than the minimum exist.
 */
class Aggregator
{
    public const OTHER = '__other__';
    private const MAX_SERIES = 8;
    private const MAX_CATEGORIES = 60;
    private const MAX_PERIODS = 800;

    private Catalog $c;
    private int $minCell;
    private string $rid;
    private bool $suppressed = false;
    /** @var callable(string): bool decides whether the viewer may see a field's data */
    private $allowed;

    public function __construct(Catalog $catalog, int $minCell, ?callable $allowed = null)
    {
        $this->allowed = $allowed ?? fn ($name) => true;
        $this->c = $catalog;
        $this->minCell = max(0, $minCell);
        $this->rid = $catalog->recordIdField;
    }

    /* ================================================================== */
    /* Validation                                                          */
    /* ================================================================== */

    /** Checks that a widget's fields exist and suit the chart. Returns an error message or null. */
    public function validate(array $w): ?string
    {
        $C = Catalog::KIND_CATEGORY; $M = Catalog::KIND_MULTI; $T = Catalog::KIND_TEXT; $N = Catalog::KIND_NUMBER; $D = Catalog::KIND_DATE;
        $catX = [$C, $M, $T, $N];   // categories, or numbers grouped into ranges
        $cat = [$C, $M, $T];
        $group = [$C, $M];
        $single = [$C, $T];
        $any = [$C, $M, $T, $N, $D];

        $rules = [];  // [key, label, kinds, required]
        switch ($w['type']) {
            case 'kpi':
                $numeric = !in_array($w['stat'], ['count', 'pct'], true);
                $rules[] = ['field', $numeric ? 'number field' : 'field', $numeric ? [$N] : $any, $numeric];
                $rules[] = ['dateField', 'trend date field', [$D], false];
                break;
            case 'bar':
            case 'polarbar':
                $rules[] = ['field', 'category field', $catX, true];
                $rules[] = ['groupBy', 'colour-by field', $group, false];
                break;
            case 'heatmap':
                $rules[] = ['field', 'row field', $catX, true];
                $rules[] = ['groupBy', 'column field', $catX, true];
                break;
            case 'pyramid':
                $rules[] = ['field', 'band field', $catX, true];
                $rules[] = ['groupBy', 'left/right split field', [$C], true];
                break;
            case 'pie':
                $rules[] = ['field', 'category field', $cat, true];
                break;
            case 'choropleth':
                $rules[] = ['field', 'area field', $single, true];
                break;
            case 'line':
                $rules[] = ['dateField', 'date field', [$D], true];
                $rules[] = ['groupBy', 'colour-by field', $group, false];
                break;
            case 'scatter':
                $rules[] = ['field', 'x-axis field', [$N, $D], true];
                $rules[] = ['yField', 'y-axis field', [$N], true];
                $rules[] = ['sizeField', 'bubble size field', [$N], false];
                $rules[] = ['groupBy', 'colour-by field', [$C], false];
                break;
            case 'scatter3d':
                $rules[] = ['field', 'x-axis field', [$N], true];
                $rules[] = ['yField', 'y-axis field', [$N], true];
                $rules[] = ['zField', 'z-axis field', [$N], true];
                $rules[] = ['groupBy', 'colour-by field', [$C], false];
                break;
            case 'density2d':
                $rules[] = ['field', 'x-axis field', [$N], true];
                $rules[] = ['yField', 'y-axis field', [$N], true];
                break;
            case 'histogram':
            case 'box':
            case 'violin':
                $rules[] = ['field', 'number field', [$N], true];
                $rules[] = ['groupBy', 'group-by field', $group, false];
                break;
            case 'table':
                $rules[] = ['field', 'row field', $catX, true];
                $rules[] = ['groupBy', 'column field', $group, false];
                break;
            case 'hierarchy':
                $rules[] = ['field', 'first level', $cat, true];
                $rules[] = ['groupBy', 'second level', $cat, false];
                $rules[] = ['field3', 'third level', $cat, false];
                break;
            case 'gantt':
                $rules[] = ['groupBy', 'row field', $cat, true];
                $rules[] = ['dateField', 'start date field', [$D], true];
                $rules[] = ['endField', 'end date field', [$D], false];
                break;
            case 'map':
                // A map may show only uploaded layers (e.g. health facilities), without project data
                $needsData = empty($w['overlays']) || $w['latField'] !== '' || $w['lonField'] !== '';
                $rules[] = ['latField', 'latitude field', [$N], $needsData];
                $rules[] = ['lonField', 'longitude field', [$N], $needsData];
                $rules[] = ['groupBy', 'colour-by field', [$C], false];
                break;
            case 'radar':
                $rules[] = ['groupBy', 'compare-by field', [$C], false];
                break;
        }
        if (in_array($w['type'], ['bar', 'line', 'heatmap', 'choropleth', 'polarbar'], true) && in_array($w['measure'], ['mean', 'median', 'sum'], true)) {
            $rules[] = ['valueField', 'number field to summarise', [$N], true];
        }
        foreach ($rules as [$key, $label, $kinds, $required]) {
            $err = $this->checkField((string)($w[$key] ?? ''), $label, $kinds, $required);
            if ($err !== null) {
                return $err;
            }
        }

        // Charts built from a list of fields
        $listRules = ['splom' => [2, 6, [$N]], 'parcoords' => [2, 8, [$N]], 'radar' => [3, 8, [$N]], 'sankey' => [2, 5, $cat]];
        if (isset($listRules[$w['type']])) {
            [$min, $max, $kinds] = $listRules[$w['type']];
            $list = $w['fields'] ?? [];
            if (count($list) < $min) {
                return "Choose at least $min fields.";
            }
            if (count($list) > $max) {
                return "Choose at most $max fields.";
            }
            foreach ($list as $f) {
                $err = $this->checkField($f, 'field', $kinds, true);
                if ($err !== null) {
                    return $err;
                }
            }
            if (in_array($w['type'], ['splom', 'parcoords'], true) && $w['groupBy'] !== '') {
                $err = $this->checkField($w['groupBy'], 'colour-by field', [$C], false);
                if ($err !== null) {
                    return $err;
                }
            }
        }
        if (in_array($w['type'], ['funnel', 'waterfall'], true) && count($w['steps']) < 2) {
            return 'Add at least two steps.';
        }
        return null;
    }

    private function checkField(string $name, string $what, array $kinds, bool $required): ?string
    {
        if ($name === '') {
            return $required ? "Choose a $what." : null;
        }
        $f = $this->c->get($name);
        if ($f === null) {
            return "The field \"$name\" no longer exists in this project.";
        }
        if (!empty($f['error'])) {
            return "The calculated field \"{$f['label']}\" has a problem: {$f['error']}";
        }
        if (!empty($f['isRecordId'])) {
            return "The record ID field can't be charted.";
        }
        if (!in_array($f['kind'], $kinds, true)) {
            return "\"{$f['label']}\" can't be used as the $what for this chart.";
        }
        if ($f['kind'] === Catalog::KIND_TEXT && !empty($f['identifier'])) {
            return "\"{$f['label']}\" is marked as an identifier, so its values can't be listed on a dashboard.";
        }
        return null;
    }

    /* ================================================================== */
    /* Dispatch                                                            */
    /* ================================================================== */

    public function compute(array $w, array $rows, int $total): array
    {
        $this->suppressed = false;
        switch ($w['type']) {
            case 'kpi': $out = $this->kpi($w, $rows, $total); break;
            case 'bar':
            case 'polarbar': $out = $this->categorical($w, $rows, ['series' => self::MAX_SERIES]); break;
            case 'pie': $out = $this->categorical($w, $rows, ['series' => 1, 'slices' => true]); break;
            case 'heatmap': $out = $this->categorical($w, $rows, ['series' => 30, 'groupBins' => true]); break;
            case 'pyramid': $out = $this->categorical($w, $rows, ['series' => 2, 'firstTwo' => true]); break;
            case 'choropleth': $out = $this->categorical($w, $rows, ['series' => 1, 'all' => true]); break;
            case 'line': $out = $this->timeSeries($w, $rows); break;
            case 'histogram': $out = $this->histogram($w, $rows); break;
            case 'box': $out = $this->box($w, $rows); break;
            case 'violin': $out = $this->points($w, $rows, [$w['field']]); break;
            case 'scatter': $out = $this->points($w, $rows, array_values(array_filter([$w['field'], $w['yField'], $w['sizeField']]))); break;
            case 'scatter3d': $out = $this->points($w, $rows, [$w['field'], $w['yField'], $w['zField']]); break;
            case 'splom':
            case 'parcoords': $out = $this->points($w, $rows, $w['fields']); break;
            case 'density2d': $out = $this->grid2d($w, $rows); break;
            case 'table': $out = $this->crossTab($w, $rows); break;
            case 'hierarchy': $out = $this->hierarchy($w, $rows); break;
            case 'sankey': $out = $this->sankey($w, $rows); break;
            case 'gantt': $out = $this->gantt($w, $rows); break;
            case 'radar': $out = $this->radar($w, $rows); break;
            case 'map': $out = $this->map($w, $rows); break;
            case 'status': $out = $this->status($w, $rows); break;
            default: $out = ['kind' => 'text'];
        }
        $out['suppressed'] = $this->suppressed || !empty($out['suppressed']);
        return $out;
    }

    /** Funnel and waterfall: counts per step were computed with separate queries. */
    public function steps(array $w, array $counts): array
    {
        $this->suppressed = false;
        $steps = [];
        foreach ($w['steps'] as $i => $s) {
            $steps[] = ['label' => $s['label'], 'sign' => $s['sign'], 'value' => $this->sup($counts[$i] ?? 0)];
        }
        return ['kind' => 'steps', 'steps' => $steps, 'suppressed' => $this->suppressed];
    }

    /* ================================================================== */
    /* Number tiles                                                        */
    /* ================================================================== */

    private function kpi(array $w, array $rows, int $total): array
    {
        $field = $w['field'] !== '' ? $this->c->get($w['field']) : null;
        $stat = $w['stat'];
        $out = ['kind' => 'kpi', 'stat' => $stat];

        if ($stat === 'count' || $stat === 'pct') {
            $keys = [];
            foreach ($rows as $i => $r) {
                if ($field !== null && !$this->hasValue($r, $field)) {
                    continue;
                }
                $keys[$this->unitKey($w, $r, $i)] = true;
            }
            $n = count($keys);
            if ($stat === 'count') {
                $out['value'] = $this->sup($n);
            } else {
                $shown = $this->sup($n);
                $out['value'] = ($shown === null || $total === 0) ? null : 100 * $n / $total;
                $out['numerator'] = $shown;
                $out['denominator'] = $this->sup($total);
            }
        } else {
            $values = $this->numbers($rows, $field);
            $n = count($values);
            $out['n'] = $n === 0 ? 0 : $this->sup($n);
            $out['value'] = ($n === 0 || $out['n'] === null) ? null : self::stat($values, $stat);
        }

        // Optional trend: the same statistic per period, plus change between the last two complete periods
        if ($w['dateField'] !== '' && $stat !== 'pct') {
            $df = $this->c->get($w['dateField']);
            $per = [];
            foreach ($rows as $i => $r) {
                $d = self::toDate($r[$df['name']] ?? '');
                if ($d === null) {
                    continue;
                }
                $p = self::period($d, $w['interval']);
                if ($stat === 'count') {
                    if ($field !== null && !$this->hasValue($r, $field)) {
                        continue;
                    }
                    $per[$p][$this->unitKey($w, $r, $i)] = true;
                } else {
                    $v = $this->num($r, $field['name']);
                    if ($v !== null) {
                        $per[$p][] = $v;
                    }
                }
            }
            if ($per) {
                $current = self::period(date('Y-m-d'), $w['interval']);
                $periods = self::periodRange(min(array_keys($per)), max(max(array_keys($per)), $current), $w['interval']);
                $periods = array_slice($periods, -12);
                $vals = [];
                foreach ($periods as $p) {
                    $list = $per[$p] ?? [];
                    if ($stat === 'count') {
                        $vals[] = $this->sup(count($list));
                    } else {
                        $vals[] = (count($list) === 0 || $this->sup(count($list)) === null) ? null : self::stat($list, $stat);
                    }
                }
                $complete = array_values(array_filter(array_keys($periods), fn ($i) => $periods[$i] < $current));
                $out['trend'] = ['x' => $periods, 'y' => $vals, 'interval' => $w['interval']];
                if (count($complete) >= 2) {
                    $a = $complete[count($complete) - 2];
                    $b = $complete[count($complete) - 1];
                    $out['delta'] = ['from' => $periods[$a], 'to' => $periods[$b], 'prev' => $vals[$a], 'last' => $vals[$b]];
                }
            }
        }
        return $out;
    }

    /* ================================================================== */
    /* Category charts: bar, donut, heatmap, pyramid, polar bar, choropleth */
    /* ================================================================== */

    private function categorical(array $w, array $rows, array $opt): array
    {
        $xf = $this->c->get($w['field']);
        $gf = ($opt['series'] > 1 && $w['groupBy'] !== '') ? $this->c->get($w['groupBy']) : null;
        $measure = $w['type'] === 'pie' || $w['type'] === 'pyramid' ? 'count' : $w['measure'];
        $numeric = in_array($measure, ['mean', 'median', 'sum'], true);
        $vName = $numeric ? $w['valueField'] : null;

        $x = $this->accessor($xf, $rows, (float)$w['binWidth']);
        $g = $gf ? $this->accessor($gf, $rows, !empty($opt['groupBins']) ? 0 : 0) : null;

        $sets = []; $vals = []; $xTotals = []; $gTotals = []; $allKeys = [];
        foreach ($rows as $i => $r) {
            $xs = ($x['codes'])($r);
            if (!$xs) {
                continue;
            }
            $gs = $g ? ($g['codes'])($r) : ['__all'];
            if (!$gs) {
                continue;
            }
            $key = $this->unitKey($w, $r, $i);
            $v = $vName ? $this->num($r, $vName) : null;
            if ($numeric && $v === null) {
                continue;
            }
            foreach ($xs as $xc) {
                $xTotals[$xc][$key] = true;
                foreach ($gs as $gc) {
                    if ($numeric) {
                        $vals[$xc][$gc][] = $v;
                    } else {
                        $sets[$xc][$gc][$key] = true;
                    }
                    $gTotals[$gc] = ($gTotals[$gc] ?? 0) + 1;
                }
            }
            $allKeys[$key] = true;
        }

        // Category order and folding
        $xCodes = ($x['order'])(array_keys($xTotals));
        if ($xf['kind'] === Catalog::KIND_TEXT) {
            [$xCodes, $sets, $vals, $xTotals] = $this->foldText($xCodes, $sets, $vals, $xTotals, (int)$w['topN']);
        }
        if ($w['hideEmpty'] || $xf['kind'] === Catalog::KIND_TEXT || !empty($opt['all']) || $xf['kind'] === Catalog::KIND_NUMBER) {
            $xCodes = array_values(array_filter($xCodes, fn ($c) => isset($xTotals[$c])));
        }
        $this->sortCodes($xCodes, $w['sort'], $xTotals, fn ($c) => $this->labelOf($x, $c));
        $xCodes = array_slice($xCodes, 0, empty($opt['all']) ? self::MAX_CATEGORIES : 500);

        if ($g) {
            $gCodes = array_values(array_filter(($g['order'])(array_keys($gTotals)), fn ($c) => isset($gTotals[$c])));
            if (!empty($opt['firstTwo'])) {
                $gCodes = array_slice($gCodes, 0, 2);
            } else {
                [$gCodes, $sets, $vals] = $this->foldSeries($gCodes, $gTotals, $sets, $vals, (int)$opt['series']);
            }
        } else {
            $gCodes = ['__all'];
        }

        if (!empty($opt['slices']) && count($xCodes) > self::MAX_SERIES) {
            usort($xCodes, fn ($a, $b) => count($xTotals[$b] ?? []) <=> count($xTotals[$a] ?? []));
            $keep = array_slice($xCodes, 0, self::MAX_SERIES - 1);
            foreach (array_slice($xCodes, self::MAX_SERIES - 1) as $xc) {
                foreach ($sets[$xc] ?? [] as $gc => $set) {
                    $sets[self::OTHER][$gc] = ($sets[self::OTHER][$gc] ?? []) + $set;
                }
            }
            $keep[] = self::OTHER;
            $xCodes = $keep;
        }

        $denominator = count($allKeys);
        $series = [];
        foreach ($gCodes as $gc) {
            $values = []; $errs = []; $ns = [];
            foreach ($xCodes as $xc) {
                if ($numeric) {
                    $list = $vals[$xc][$gc] ?? [];
                    $n = count($list);
                    $ok = $n > 0 && $this->sup($n) !== null;
                    $values[] = $ok ? self::stat($list, $measure) : null;
                    $errs[] = $ok ? self::errorOf($list, $w['errorBars']) : null;
                    $ns[] = $ok ? $n : null;
                    continue;
                }
                $count = count($sets[$xc][$gc] ?? []);
                $shown = $this->sup($count);
                if ($measure === 'percent') {
                    $base = $g ? $this->unionCount($sets[$xc] ?? []) : $denominator;
                    $values[] = ($shown === null || $base === 0) ? null : round(100 * $count / $base, 2);
                } else {
                    $values[] = $shown;
                }
            }
            $s = ['code' => (string)$gc, 'label' => $g ? $this->labelOf($g, (string)$gc) : '', 'values' => $values];
            if ($numeric && $w['errorBars'] !== 'none') {
                $s['errors'] = $errs;
            }
            if ($numeric) {
                $s['n'] = $ns;
            }
            $series[] = $s;
        }

        return [
            'kind' => 'categorical',
            'measure' => $measure,
            'categories' => array_map(fn ($c) => ['code' => (string)$c, 'label' => $this->labelOf($x, (string)$c)], $xCodes),
            'series' => $series,
            'n' => $this->sup($denominator),
        ];
    }

    /**
     * How to read categories from a field: its codes (choices, checkbox options, text values)
     * or, for numbers, equal-width ranges.
     * @return array{codes: callable, order: callable, labels: array}
     */
    private function accessor(array $f, array $rows, float $binWidth = 0): array
    {
        if ($f['kind'] !== Catalog::KIND_NUMBER) {
            return [
                'codes' => fn ($r) => $this->cats($r, $f),
                'order' => fn ($observed) => $this->categoryOrder($f, $observed),
                'labels' => $f['choices'],
            ];
        }
        $values = $this->numbers($rows, $f);
        if (!$values) {
            return ['codes' => fn ($r) => [], 'order' => fn ($o) => $o, 'labels' => []];
        }
        $min = min($values);
        $max = max($values);
        $integer = array_reduce($values, fn ($c, $v) => $c && floor($v) == $v, true);
        $width = $binWidth > 0 ? $binWidth : ($max > $min ? self::niceStep(($max - $min) / 8) : 1.0);
        if ($integer) {
            $width = max(1.0, round($width));
        }
        $start = floor($min / $width) * $width;
        $count = min(200, (int)floor(($max - $start) / $width) + 1);
        $labels = [];
        for ($i = 0; $i < $count; $i++) {
            $lo = round($start + $i * $width, 10);
            $hi = round($lo + $width, 10);
            $labels[self::numKey($lo)] = $integer
                ? ($width == 1 ? self::fmtNum($lo) : self::fmtNum($lo) . "\u{2013}" . self::fmtNum($hi - 1))
                : self::fmtNum($lo) . ' to <' . self::fmtNum($hi);
        }
        $name = $f['name'];
        return [
            'codes' => function ($r) use ($name, $start, $width, $count) {
                $v = $this->num($r, $name);
                if ($v === null) {
                    return [];
                }
                $i = min($count - 1, max(0, (int)floor(($v - $start) / $width)));
                return [self::numKey(round($start + $i * $width, 10))];
            },
            'order' => fn ($observed) => array_keys($labels),
            'labels' => $labels,
        ];
    }

    private function labelOf(array $accessor, string $code): string
    {
        if ($code === self::OTHER) {
            return 'Other';
        }
        return isset($accessor['labels'][$code]) ? (string)$accessor['labels'][$code] : $code;
    }

    private function sortCodes(array &$codes, string $sort, array $totals, callable $label): void
    {
        if ($sort === 'desc') {
            usort($codes, fn ($a, $b) => count($totals[$b] ?? []) <=> count($totals[$a] ?? []));
        } elseif ($sort === 'asc') {
            usort($codes, fn ($a, $b) => count($totals[$a] ?? []) <=> count($totals[$b] ?? []));
        } elseif ($sort === 'label') {
            usort($codes, fn ($a, $b) => strnatcasecmp($label($a), $label($b)));
        }
    }

    /* ================================================================== */
    /* Time series                                                         */
    /* ================================================================== */

    private function timeSeries(array $w, array $rows): array
    {
        $df = $this->c->get($w['dateField']);
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $interval = $w['interval'];
        $measure = in_array($w['measure'], ['mean', 'median', 'sum'], true) ? $w['measure'] : 'count';
        $vName = $measure !== 'count' ? $w['valueField'] : null;

        $sets = []; $vals = []; $first = []; $gTotals = [];
        foreach ($rows as $i => $r) {
            $d = self::toDate($r[$df['name']] ?? '');
            if ($d === null) {
                continue;
            }
            $gs = $gf ? $this->cats($r, $gf) : ['__all'];
            if (!$gs) {
                continue;
            }
            $v = $vName ? $this->num($r, $vName) : null;
            if ($vName && $v === null) {
                continue;
            }
            $p = self::period($d, $interval);
            $key = $this->unitKey($w, $r, $i);
            foreach ($gs as $g) {
                if ($vName) {
                    $vals[$p][$g][] = $v;
                } else {
                    $sets[$p][$g][$key] = true;
                    if (!isset($first[$g][$key]) || $p < $first[$g][$key]) {
                        $first[$g][$key] = $p;
                    }
                }
                $gTotals[$g] = ($gTotals[$g] ?? 0) + 1;
            }
        }
        $byPeriod = $vName ? $vals : $sets;
        if (!$byPeriod) {
            return ['kind' => 'time', 'interval' => $interval, 'x' => [], 'series' => [], 'measure' => $measure];
        }
        ksort($byPeriod);
        $periods = self::periodRange((string)array_key_first($byPeriod), (string)array_key_last($byPeriod), $interval);
        if (count($periods) > self::MAX_PERIODS) {
            throw new UserFacingException('This date range has too many ' . $interval . 's to draw. Choose a longer interval.');
        }

        $gCodes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($gTotals)), fn ($g) => isset($gTotals[$g]))) : ['__all'];
        if ($gf && count($gCodes) > self::MAX_SERIES) {
            usort($gCodes, fn ($a, $b) => ($gTotals[$b] ?? 0) <=> ($gTotals[$a] ?? 0));
            $gCodes = $this->categoryOrder($gf, array_slice($gCodes, 0, self::MAX_SERIES));
            $gCodes = array_values(array_filter($gCodes, fn ($g) => isset($gTotals[$g])));
        }

        $series = [];
        foreach ($gCodes as $g) {
            $values = [];
            if ($vName) {
                foreach ($periods as $p) {
                    $list = $vals[$p][$g] ?? [];
                    $values[] = (count($list) === 0 || $this->sup(count($list)) === null) ? null : self::stat($list, $measure);
                }
            } elseif ($w['cumulative']) {
                $newPer = [];
                if ($w['unit'] === 'records') {
                    foreach ($first[$g] ?? [] as $p) {
                        $newPer[$p] = ($newPer[$p] ?? 0) + 1;
                    }
                } else {
                    foreach ($periods as $p) {
                        $newPer[$p] = count($sets[$p][$g] ?? []);
                    }
                }
                $running = 0;
                foreach ($periods as $p) {
                    $running += $newPer[$p] ?? 0;
                    $values[] = $this->sup($running);
                }
            } else {
                foreach ($periods as $p) {
                    $values[] = $this->sup(count($sets[$p][$g] ?? []));
                }
            }
            if ($w['rolling'] > 1) {
                $values = self::rolling($values, (int)$w['rolling']);
            }
            $series[] = ['code' => (string)$g, 'label' => $gf ? $this->label($gf, (string)$g) : '', 'values' => $values];
        }
        return ['kind' => 'time', 'interval' => $interval, 'x' => $periods, 'series' => $series, 'measure' => $measure];
    }

    private static function rolling(array $values, int $k): array
    {
        $out = [];
        foreach ($values as $i => $v) {
            $win = array_filter(array_slice($values, max(0, $i - $k + 1), min($k, $i + 1)), fn ($x) => $x !== null);
            $out[] = ($v === null || count($win) < min($k, $i + 1)) ? null : round(array_sum($win) / count($win), 4);
        }
        return $out;
    }

    /* ================================================================== */
    /* Distributions                                                       */
    /* ================================================================== */

    private function histogram(array $w, array $rows): array
    {
        $f = $this->c->get($w['field']);
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $byGroup = [];
        $all = [];
        foreach ($rows as $r) {
            $v = $this->num($r, $f['name']);
            if ($v === null) {
                continue;
            }
            $all[] = $v;
            foreach ($gf ? $this->cats($r, $gf) : ['__all'] as $g) {
                $byGroup[$g][] = $v;
            }
        }
        $n = count($all);
        if ($n === 0 || $this->sup($n) === null) {
            return ['kind' => 'histogram', 'edges' => [], 'series' => [], 'n' => $n === 0 ? 0 : null];
        }
        sort($all);
        $min = $all[0];
        $max = $all[$n - 1];
        $k = $w['bins'] > 0 ? $w['bins'] : (int)max(5, min(40, ceil(log($n, 2)) + 1));
        $integer = array_reduce($all, fn ($c, $v) => $c && floor($v) == $v, true);
        $width = $w['binWidth'] > 0 ? (float)$w['binWidth'] : ($max > $min ? self::niceStep(($max - $min) / $k) : 1.0);
        if ($integer) {
            $width = max(1.0, round($width));
        }
        $start = floor($min / $width) * $width;
        $count = min(400, max(1, (int)floor(($max - $start) / $width) + 1));
        $edges = [];
        for ($i = 0; $i <= $count; $i++) {
            $edges[] = round($start + $i * $width, 10);
        }
        $codes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($byGroup)), fn ($g) => isset($byGroup[$g]))) : ['__all'];
        $codes = array_slice($codes, 0, self::MAX_SERIES);
        $series = [];
        foreach ($codes as $g) {
            $bins = array_fill(0, $count, 0);
            foreach ($byGroup[$g] as $v) {
                $bins[min($count - 1, max(0, (int)floor(($v - $start) / $width)))]++;
            }
            $series[] = [
                'code' => (string)$g,
                'label' => $gf ? $this->label($gf, (string)$g) : '',
                'counts' => array_map(fn ($c) => $this->sup($c), $bins),
                'n' => $this->sup(count($byGroup[$g])),
            ];
        }
        return [
            'kind' => 'histogram', 'edges' => $edges, 'series' => $series, 'n' => $n, 'integer' => $integer,
            'mean' => array_sum($all) / $n, 'median' => self::quantile($all, 0.5),
        ];
    }

    private function box(array $w, array $rows): array
    {
        $f = $this->c->get($w['field']);
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $byGroup = [];
        foreach ($rows as $r) {
            $v = $this->num($r, $f['name']);
            if ($v === null) {
                continue;
            }
            foreach ($gf ? $this->cats($r, $gf) : ['__all'] as $g) {
                $byGroup[$g][] = $v;
            }
        }
        $codes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($byGroup)), fn ($g) => isset($byGroup[$g]))) : ['__all'];
        $groups = [];
        foreach (array_slice($codes, 0, 20) as $g) {
            $vals = $byGroup[$g] ?? [];
            $n = count($vals);
            $label = $gf ? $this->label($gf, (string)$g) : $f['label'];
            if ($n === 0 || $this->sup($n) === null) {
                $groups[] = ['label' => $label, 'n' => null];
                continue;
            }
            sort($vals);
            $q1 = self::quantile($vals, 0.25);
            $q3 = self::quantile($vals, 0.75);
            $iqr = $q3 - $q1;
            $lo = $vals[0];
            $hi = $vals[$n - 1];
            foreach ($vals as $v) {
                if ($v >= $q1 - 1.5 * $iqr) { $lo = $v; break; }
            }
            for ($i = $n - 1; $i >= 0; $i--) {
                if ($vals[$i] <= $q3 + 1.5 * $iqr) { $hi = $vals[$i]; break; }
            }
            $mean = array_sum($vals) / $n;
            $sd = $n > 1 ? sqrt(array_sum(array_map(fn ($v) => ($v - $mean) ** 2, $vals)) / ($n - 1)) : 0;
            $groups[] = ['label' => $label, 'n' => $n, 'q1' => $q1, 'median' => self::quantile($vals, 0.5), 'q3' => $q3,
                'lowerfence' => $lo, 'upperfence' => $hi, 'mean' => $mean, 'sd' => $sd];
        }
        return ['kind' => 'box', 'groups' => $groups];
    }

    /**
     * Anonymous points for scatter, bubble, 3D scatter, scatter matrix, parallel coordinates and violin.
     * Rows missing any dimension are skipped. Large sets are sampled (deterministically).
     */
    private function points(array $w, array $rows, array $dims): array
    {
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $dateX = $w['type'] === 'scatter' && ($this->c->get($dims[0])['kind'] ?? '') === Catalog::KIND_DATE;
        $pts = [];
        foreach ($rows as $r) {
            $p = [];
            foreach ($dims as $i => $d) {
                if ($i === 0 && $dateX) {
                    $v = self::toDate($r[$d] ?? '');
                } else {
                    $v = $this->num($r, $d);
                }
                if ($v === null) {
                    continue 2;
                }
                $p[] = $v;
            }
            $g = '';
            if ($gf) {
                $gs = $this->cats($r, $gf);
                if (!$gs) {
                    continue;
                }
                $g = $gs[0];
            }
            $p[] = $g;
            $pts[] = $p;
        }
        $n = count($pts);
        $groupCodes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_unique(array_column($pts, count($dims)))), fn ($c) => $c !== '')) : [];
        $groupCodes = array_slice($groupCodes, 0, self::MAX_SERIES);
        $base = [
            'kind' => 'points', 'dims' => array_map(fn ($d) => ['name' => $d, 'label' => $this->c->get($d)['label'] ?? $d], $dims),
            'n' => $n, 'groups' => array_map(fn ($g) => ['code' => (string)$g, 'label' => $this->label($gf, (string)$g)], $groupCodes),
            'dateX' => $dateX,
        ];
        if ($n === 0) {
            return $base + ['columns' => [], 'group' => [], 'sampled' => false];
        }
        if ($this->sup($n) === null) {
            return $base + ['columns' => [], 'group' => [], 'sampled' => false, 'n' => null];
        }

        // Trend line (least squares) on all points, before sampling
        $fit = null;
        if ($w['type'] === 'scatter' && $w['trendline'] && $n >= 3) {
            $xs = array_map(fn ($p) => $dateX ? strtotime($p[0]) / 86400 : $p[0], $pts);
            $ys = array_column($pts, 1);
            $fit = self::linearFit($xs, $ys);
            if ($fit && $dateX) {
                $fit['dateX'] = true;
            }
        }

        $sampled = false;
        if ($n > $w['maxPoints']) {
            mt_srand(crc32($w['id']));
            shuffle($pts);
            mt_srand();
            $pts = array_slice($pts, 0, $w['maxPoints']);
            $sampled = true;
        }
        $columns = [];
        foreach ($dims as $i => $d) {
            $columns[] = array_column($pts, $i);
        }
        $groupIndex = array_flip($groupCodes);
        $group = $gf ? array_map(fn ($p) => $groupIndex[$p[count($dims)]] ?? -1, $pts) : [];
        return $base + ['columns' => $columns, 'group' => $group, 'sampled' => $sampled, 'fit' => $fit];
    }

    /** 2D histogram: counts (or the mean of a third field) on a grid of x and y ranges. */
    private function grid2d(array $w, array $rows): array
    {
        $xs = []; $ys = []; $zs = [];
        $vName = $w['valueField'] !== '' ? $w['valueField'] : null;
        foreach ($rows as $r) {
            $x = $this->num($r, $w['field']);
            $y = $this->num($r, $w['yField']);
            if ($x === null || $y === null) {
                continue;
            }
            $z = $vName ? $this->num($r, $vName) : null;
            if ($vName && $z === null) {
                continue;
            }
            $xs[] = $x; $ys[] = $y; $zs[] = $z;
        }
        $n = count($xs);
        if ($n === 0 || $this->sup($n) === null) {
            return ['kind' => 'grid', 'x' => [], 'y' => [], 'z' => [], 'n' => $n === 0 ? 0 : null];
        }
        $k = $w['bins'] > 0 ? min(60, $w['bins']) : 20;
        [$xStart, $xW, $xN] = self::gridAxis($xs, $k);
        [$yStart, $yW, $yN] = self::gridAxis($ys, $k);
        $cells = [];
        foreach ($xs as $i => $x) {
            $a = min($xN - 1, (int)floor(($x - $xStart) / $xW));
            $b = min($yN - 1, (int)floor(($ys[$i] - $yStart) / $yW));
            $cells[$b][$a][] = $vName ? $zs[$i] : 1;
        }
        $z = [];
        for ($b = 0; $b < $yN; $b++) {
            $row = [];
            for ($a = 0; $a < $xN; $a++) {
                $list = $cells[$b][$a] ?? [];
                $c = count($list);
                if ($c === 0) {
                    $row[] = $vName ? null : 0;
                } elseif ($this->sup($c) === null) {
                    $row[] = null;
                } else {
                    $row[] = $vName ? array_sum($list) / $c : $c;
                }
            }
            $z[] = $row;
        }
        $centers = fn ($s, $wd, $cnt) => array_map(fn ($i) => round($s + ($i + 0.5) * $wd, 10), range(0, $cnt - 1));
        return ['kind' => 'grid', 'x' => $centers($xStart, $xW, $xN), 'y' => $centers($yStart, $yW, $yN), 'z' => $z,
            'n' => $n, 'measure' => $vName ? 'mean' : 'count', 'xWidth' => $xW, 'yWidth' => $yW];
    }

    private static function gridAxis(array $vals, int $k): array
    {
        $min = min($vals);
        $max = max($vals);
        $w = $max > $min ? self::niceStep(($max - $min) / $k) : 1.0;
        $start = floor($min / $w) * $w;
        return [$start, $w, min(100, max(1, (int)floor(($max - $start) / $w) + 1))];
    }

    /* ================================================================== */
    /* Tables, hierarchies, flows                                          */
    /* ================================================================== */

    private function crossTab(array $w, array $rows): array
    {
        $xf = $this->c->get($w['field']);
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $x = $this->accessor($xf, $rows, (float)$w['binWidth']);
        $sets = []; $xTotals = []; $gTotals = []; $all = [];
        foreach ($rows as $i => $r) {
            $xs = ($x['codes'])($r);
            if (!$xs) {
                continue;
            }
            $gs = $gf ? $this->cats($r, $gf) : [];
            if ($gf && !$gs) {
                continue;
            }
            $key = $this->unitKey($w, $r, $i);
            foreach ($xs as $xc) {
                $xTotals[$xc][$key] = true;
                foreach ($gs as $gc) {
                    $sets[$xc][$gc][$key] = true;
                    $gTotals[$gc][$key] = true;
                }
            }
            $all[$key] = true;
        }
        $xCodes = ($x['order'])(array_keys($xTotals));
        if ($xf['kind'] === Catalog::KIND_TEXT) {
            [$xCodes, $sets, , $xTotals] = $this->foldText($xCodes, $sets, [], $xTotals, (int)$w['topN']);
        }
        if ($w['hideEmpty'] || $xf['kind'] === Catalog::KIND_TEXT || $xf['kind'] === Catalog::KIND_NUMBER) {
            $xCodes = array_values(array_filter($xCodes, fn ($c) => isset($xTotals[$c])));
        }
        $this->sortCodes($xCodes, $w['sort'], $xTotals, fn ($c) => $this->labelOf($x, $c));
        $xCodes = array_slice($xCodes, 0, self::MAX_CATEGORIES);
        $gCodes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($gTotals)), fn ($g) => isset($gTotals[$g]))) : [];
        $gCodes = array_slice($gCodes, 0, 15);

        $grand = count($all);
        $rowsOut = [];
        foreach ($xCodes as $xc) {
            $cells = [];
            foreach ($gCodes as $gc) {
                $cells[] = $this->sup(count($sets[$xc][$gc] ?? []));
            }
            $t = count($xTotals[$xc] ?? []);
            $shown = $this->sup($t);
            $rowsOut[] = ['label' => $this->labelOf($x, (string)$xc), 'cells' => $cells, 'total' => $shown,
                'percent' => ($shown === null || $grand === 0) ? null : round(100 * $t / $grand, 1)];
        }
        return [
            'kind' => 'table',
            'rowHeader' => $xf['label'],
            'columns' => array_map(fn ($g) => $this->label($gf, (string)$g), $gCodes),
            'rows' => $rowsOut,
            'columnTotals' => array_map(fn ($g) => $this->sup(count($gTotals[$g] ?? [])), $gCodes),
            'total' => $this->sup($grand),
        ];
    }

    /** Treemap / sunburst / icicle: record counts for each path through up to three category fields. */
    private function hierarchy(array $w, array $rows): array
    {
        $levels = array_values(array_filter([$w['field'], $w['groupBy'], $w['field3']]));
        $fs = array_map(fn ($n) => $this->c->get($n), $levels);
        $counts = []; // path => keys
        foreach ($rows as $i => $r) {
            $key = $this->unitKey($w, $r, $i);
            $paths = [''];
            foreach ($fs as $f) {
                $codes = $this->cats($r, $f);
                if (!$codes) {
                    break;
                }
                $next = [];
                foreach ($paths as $p) {
                    foreach ($codes as $code) {
                        $np = ($p === '' ? '' : $p . "\x1F") . $code;
                        $counts[$np][$key] = true;
                        $next[] = $np;
                    }
                }
                $paths = $next;
            }
        }
        $nodes = [];
        $multi = false;
        foreach ($counts as $path => $keys) {
            $parts = explode("\x1F", (string)$path);
            $depth = count($parts) - 1;
            $value = count($keys);
            if ($this->sup($value) === null) {
                continue;
            }
            $multi = $multi || $fs[$depth]['kind'] === Catalog::KIND_MULTI;
            $nodes[] = [
                // PHP turns numeric codes like "1" into integer array keys; keep ids as strings
                'id' => (string)$path, 'parent' => $depth === 0 ? '' : implode("\x1F", array_slice($parts, 0, -1)),
                'label' => $this->label($fs[$depth], end($parts)), 'value' => $value, 'depth' => $depth,
            ];
        }
        // Drop nodes whose parent was suppressed
        $ids = array_flip(array_column($nodes, 'id'));
        $nodes = array_values(array_filter($nodes, fn ($n) => $n['parent'] === '' || isset($ids[$n['parent']])));
        usort($nodes, fn ($a, $b) => [$a['depth'], -$a['value']] <=> [$b['depth'], -$b['value']]);
        return ['kind' => 'hierarchy', 'nodes' => array_slice($nodes, 0, 1500), 'levels' => array_map(fn ($f) => $f['label'], $fs),
            'branchvalues' => $multi ? 'remainder' : 'total'];
    }

    /** Sankey: how records move between the categories of 2-5 fields (e.g. diagnosis -> severity -> outcome). */
    private function sankey(array $w, array $rows): array
    {
        $fs = array_map(fn ($n) => $this->c->get($n), $w['fields']);
        $links = [];
        foreach ($rows as $i => $r) {
            $key = $this->unitKey($w, $r, $i);
            $codes = array_map(fn ($f) => $this->cats($r, $f), $fs);
            for ($s = 0; $s < count($fs) - 1; $s++) {
                foreach ($codes[$s] as $a) {
                    foreach ($codes[$s + 1] as $b) {
                        $links[$s . "\x1F" . $a . "\x1F" . $b][$key] = true;
                    }
                }
            }
        }
        $nodes = [];
        $nodeIndex = [];
        $out = [];
        $nodeId = function (int $stage, string $code) use (&$nodes, &$nodeIndex, $fs) {
            $k = $stage . "\x1F" . $code;
            if (!isset($nodeIndex[$k])) {
                $nodeIndex[$k] = count($nodes);
                $nodes[] = ['label' => $this->label($fs[$stage], $code), 'stage' => $stage];
            }
            return $nodeIndex[$k];
        };
        // Order nodes by stage then choice order so the diagram reads top-to-bottom consistently
        $ordered = [];
        foreach ($links as $k => $keys) {
            [$s, $a, $b] = explode("\x1F", $k);
            $ordered[] = [(int)$s, $a, $b, count($keys)];
        }
        usort($ordered, function ($p, $q) use ($fs) {
            $oa = array_flip(array_map('strval', array_keys($fs[$p[0]]['choices'] ?? [])));
            return [$p[0], $oa[$p[1]] ?? 999] <=> [$q[0], $oa[$q[1]] ?? 999];
        });
        foreach ($ordered as [$s, $a, $b, $v]) {
            if ($this->sup($v) === null) {
                continue;
            }
            $out[] = ['source' => $nodeId($s, $a), 'target' => $nodeId($s + 1, $b), 'value' => $v];
        }
        return ['kind' => 'sankey', 'nodes' => $nodes, 'links' => $out, 'stages' => array_map(fn ($f) => $f['label'], $fs)];
    }

    /** Timeline: for each category, the span from the earliest start date to the latest end date. */
    private function gantt(array $w, array $rows): array
    {
        $gf = $this->c->get($w['groupBy']);
        $endName = $w['endField'] !== '' ? $w['endField'] : $w['dateField'];
        $spans = [];
        foreach ($rows as $i => $r) {
            $s = self::toDate($r[$w['dateField']] ?? '');
            if ($s === null) {
                continue;
            }
            $e = self::toDate($r[$endName] ?? '') ?? $s;
            if ($e < $s) {
                [$s, $e] = [$e, $s];
            }
            foreach ($this->cats($r, $gf) as $g) {
                $spans[$g]['start'] = min($spans[$g]['start'] ?? $s, $s);
                $spans[$g]['end'] = max($spans[$g]['end'] ?? $e, $e);
                $spans[$g]['keys'][$this->unitKey($w, $r, $i)] = true;
                $spans[$g]['days'][] = (strtotime($e) - strtotime($s)) / 86400;
            }
        }
        $codes = array_values(array_filter($this->categoryOrder($gf, array_keys($spans)), fn ($g) => isset($spans[$g])));
        $items = [];
        foreach (array_slice($codes, 0, 40) as $g) {
            $n = count($spans[$g]['keys']);
            if ($this->sup($n) === null) {
                continue;
            }
            $days = $spans[$g]['days'];
            sort($days);
            $items[] = ['label' => $this->label($gf, (string)$g), 'start' => $spans[$g]['start'], 'end' => $spans[$g]['end'],
                'n' => $n, 'medianDays' => self::quantile($days, 0.5)];
        }
        if ($w['sort'] !== 'choice') {
            usort($items, fn ($a, $b) => $a['start'] <=> $b['start']);
        }
        return ['kind' => 'gantt', 'items' => $items];
    }

    /** Radar: the mean (or median) of several number fields, optionally one shape per group. */
    private function radar(array $w, array $rows): array
    {
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $stat = in_array($w['measure'], ['median', 'sum'], true) ? $w['measure'] : 'mean';
        $vals = [];
        foreach ($rows as $r) {
            foreach ($gf ? $this->cats($r, $gf) : ['__all'] as $g) {
                foreach ($w['fields'] as $f) {
                    $v = $this->num($r, $f);
                    if ($v !== null) {
                        $vals[$g][$f][] = $v;
                    }
                }
            }
        }
        $codes = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($vals)), fn ($g) => isset($vals[$g]))) : ['__all'];
        $codes = array_slice($codes, 0, 6);
        $series = [];
        foreach ($codes as $g) {
            $values = [];
            foreach ($w['fields'] as $f) {
                $list = $vals[$g][$f] ?? [];
                $values[] = (count($list) === 0 || $this->sup(count($list)) === null) ? null : self::stat($list, $stat);
            }
            $series[] = ['code' => (string)$g, 'label' => $gf ? $this->label($gf, (string)$g) : '', 'values' => $values];
        }
        return ['kind' => 'radar', 'axes' => array_map(fn ($f) => $this->c->get($f)['label'] ?? $f, $w['fields']), 'series' => $series, 'stat' => $stat];
    }

    /* ================================================================== */
    /* Maps                                                                */
    /* ================================================================== */

    private function map(array $w, array $rows): array
    {
        if ($w['latField'] === '' || $w['lonField'] === '') {
            return ['kind' => 'map', 'points' => [], 'precision' => (int)$w['precision'], 'n' => null, 'groups' => [], 'layersOnly' => true];
        }
        $p = (int)$w['precision'];
        $gf = $w['groupBy'] !== '' ? $this->c->get($w['groupBy']) : null;
        $cells = [];
        $n = 0;
        foreach ($rows as $i => $r) {
            $a = $this->num($r, $w['latField']);
            $o = $this->num($r, $w['lonField']);
            if ($a === null || $o === null || abs($a) > 90 || abs($o) > 180 || ($a == 0 && $o == 0)) {
                continue;
            }
            $g = '';
            if ($gf) {
                $gs = $this->cats($r, $gf);
                if (!$gs) {
                    continue;
                }
                $g = $gs[0];
            }
            $cells[round($a, $p) . ',' . round($o, $p) . ',' . $g][$this->unitKey($w, $r, $i)] = true;
        }
        $points = [];
        $groupCodes = [];
        foreach ($cells as $k => $set) {
            $count = count($set);
            $n += $count;
            if ($this->sup($count) === null) {
                continue; // a location plus a tiny count is too revealing: drop the point
            }
            [$a, $o, $g] = explode(',', $k, 3);
            $points[] = ['lat' => (float)$a, 'lon' => (float)$o, 'count' => $count, 'g' => $g];
            $groupCodes[$g] = true;
        }
        $groups = $gf ? array_values(array_filter($this->categoryOrder($gf, array_keys($groupCodes)), fn ($g) => isset($groupCodes[$g]))) : [];
        return ['kind' => 'map', 'points' => $points, 'precision' => $p, 'n' => $this->sup($n),
            'groups' => array_map(fn ($g) => ['code' => (string)$g, 'label' => $this->label($gf, (string)$g)], array_slice($groups, 0, self::MAX_SERIES))];
    }

    /* ================================================================== */
    /* REDCap form completion                                              */
    /* ================================================================== */

    private function status(array $w, array $rows): array
    {
        $forms = [];
        foreach ($this->c->fields as $f) {
            if (($f['type'] ?? '') === 'status' && ($this->allowed)($f['name'])) {
                $forms[$f['form']] = $f['name'];
            }
        }
        $best = []; // form => record => best status (2 > 1 > 0)
        $records = [];
        foreach ($rows as $i => $r) {
            $key = $this->unitKey($w, $r, $i);
            $records[$key] = true;
            foreach ($forms as $form => $fieldName) {
                $v = (string)($r[$fieldName] ?? '');
                if ($v === '') {
                    continue;
                }
                $best[$form][$key] = max((int)($best[$form][$key] ?? -1), (int)$v);
            }
        }
        $total = count($records);
        $out = [];
        foreach ($forms as $form => $fieldName) {
            $c = [0 => 0, 1 => 0, 2 => 0];
            foreach ($best[$form] ?? [] as $s) {
                $c[$s] = ($c[$s] ?? 0) + 1;
            }
            $started = array_sum($c);
            $out[] = ['form' => $this->c->forms[$form] ?? $form, 'complete' => $this->sup($c[2]), 'unverified' => $this->sup($c[1]),
                'incomplete' => $this->sup($c[0]), 'notStarted' => $this->sup(max(0, $total - $started))];
        }
        return ['kind' => 'status', 'forms' => $out, 'n' => $this->sup($total)];
    }

    /* ================================================================== */
    /* Helpers                                                             */
    /* ================================================================== */

    private function sup(int $n): ?int
    {
        if ($this->minCell > 1 && $n > 0 && $n < $this->minCell) {
            $this->suppressed = true;
            return null;
        }
        return $n;
    }

    private function unitKey(array $w, array $r, int $i): string
    {
        return ($w['unit'] ?? 'records') === 'rows' ? 'r' . $i : 'k' . (string)($r[$this->rid] ?? $i);
    }

    private function hasValue(array $r, array $f): bool
    {
        if ($f['kind'] === Catalog::KIND_MULTI) {
            return count($this->cats($r, $f)) > 0;
        }
        $v = $r[$f['name']] ?? '';
        return $v !== '' && $v !== null;
    }

    /** @return string[] category codes present on a row for a field */
    private function cats(array $r, array $f): array
    {
        if ($f['kind'] === Catalog::KIND_MULTI) {
            $out = [];
            foreach ($f['choices'] as $code => $label) {
                if ((string)($r[Catalog::checkboxColumn($f['name'], (string)$code)] ?? '') === '1') {
                    $out[] = (string)$code;
                }
            }
            return $out;
        }
        $v = $r[$f['name']] ?? '';
        if ($v === null || $v === '') {
            return [];
        }
        $v = trim((string)$v);
        if ($f['kind'] === Catalog::KIND_TEXT) {
            $v = mb_substr($v, 0, 100);
        }
        return $v === '' ? [] : [$v];
    }

    private function num(array $r, string $name): ?float
    {
        $v = $r[$name] ?? '';
        if ($v === '' || $v === null) {
            return null;
        }
        $v = str_replace(',', '.', trim((string)$v));
        return is_numeric($v) ? (float)$v : null;
    }

    private function categoryOrder(array $f, array $observed): array
    {
        if (!empty($f['choices'])) {
            $codes = array_map('strval', array_keys($f['choices']));
            foreach ($observed as $o) {
                if (!in_array((string)$o, $codes, true) && $o !== self::OTHER) {
                    $codes[] = (string)$o;
                }
            }
            return $codes;
        }
        return array_map('strval', $observed);
    }

    private function label(?array $f, string $code): string
    {
        if ($code === self::OTHER) {
            return 'Other';
        }
        if ($f === null) {
            return $code;
        }
        return isset($f['choices'][$code]) ? (string)$f['choices'][$code] : $code;
    }

    private function foldText(array $codes, array $sets, array $vals, array $xTotals, int $topN): array
    {
        usort($codes, fn ($a, $b) => count($xTotals[$b] ?? []) <=> count($xTotals[$a] ?? []));
        if (count($codes) <= $topN) {
            return [$codes, $sets, $vals, $xTotals];
        }
        $keep = array_slice($codes, 0, $topN);
        foreach (array_slice($codes, $topN) as $x) {
            foreach ($sets[$x] ?? [] as $g => $set) {
                $sets[self::OTHER][$g] = ($sets[self::OTHER][$g] ?? []) + $set;
            }
            foreach ($vals[$x] ?? [] as $g => $list) {
                $vals[self::OTHER][$g] = array_merge($vals[self::OTHER][$g] ?? [], $list);
            }
            $xTotals[self::OTHER] = ($xTotals[self::OTHER] ?? []) + ($xTotals[$x] ?? []);
            unset($sets[$x], $vals[$x], $xTotals[$x]);
        }
        $keep[] = self::OTHER;
        return [$keep, $sets, $vals, $xTotals];
    }

    private function foldSeries(array $gCodes, array $gTotals, array $sets, array $vals, int $max): array
    {
        if (count($gCodes) <= $max) {
            return [$gCodes, $sets, $vals];
        }
        $byTotal = $gCodes;
        usort($byTotal, fn ($a, $b) => ($gTotals[$b] ?? 0) <=> ($gTotals[$a] ?? 0));
        $keepSet = array_flip(array_slice($byTotal, 0, $max - 1));
        $keep = array_values(array_filter($gCodes, fn ($g) => isset($keepSet[$g])));
        foreach ($sets as $x => $byG) {
            foreach ($byG as $g => $set) {
                if (!isset($keepSet[$g])) {
                    $sets[$x][self::OTHER] = ($sets[$x][self::OTHER] ?? []) + $set;
                    unset($sets[$x][$g]);
                }
            }
        }
        foreach ($vals as $x => $byG) {
            foreach ($byG as $g => $list) {
                if (!isset($keepSet[$g])) {
                    $vals[$x][self::OTHER] = array_merge($vals[$x][self::OTHER] ?? [], $list);
                    unset($vals[$x][$g]);
                }
            }
        }
        $keep[] = self::OTHER;
        return [$keep, $sets, $vals];
    }

    private function unionCount(array $byG): int
    {
        $u = [];
        foreach ($byG as $set) {
            $u += $set;
        }
        return count($u);
    }

    /** @return float[] */
    private function numbers(array $rows, ?array $f): array
    {
        if ($f === null) {
            return [];
        }
        $out = [];
        foreach ($rows as $r) {
            $v = $this->num($r, $f['name']);
            if ($v !== null) {
                $out[] = $v;
            }
        }
        return $out;
    }

    private static function toDate($v): ?string
    {
        $v = substr(trim((string)$v), 0, 10);
        if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) {
            return null;
        }
        return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) ? $v : null;
    }

    private static function period(string $d, string $interval): string
    {
        $y = (int)substr($d, 0, 4);
        $m = (int)substr($d, 5, 2);
        switch ($interval) {
            case 'day': return $d;
            case 'week':
                $dt = new \DateTimeImmutable($d);
                return $dt->modify('-' . ((int)$dt->format('N') - 1) . ' days')->format('Y-m-d');
            case 'quarter': return sprintf('%04d-%02d-01', $y, (int)(floor(($m - 1) / 3) * 3 + 1));
            case 'year': return sprintf('%04d-01-01', $y);
            default: return sprintf('%04d-%02d-01', $y, $m);
        }
    }

    private static function periodRange(string $from, string $to, string $interval): array
    {
        $step = ['day' => '+1 day', 'week' => '+1 week', 'month' => '+1 month', 'quarter' => '+3 months', 'year' => '+1 year'][$interval] ?? '+1 month';
        $out = [];
        $cur = new \DateTimeImmutable($from);
        $end = new \DateTimeImmutable($to);
        while ($cur <= $end) {
            $out[] = $cur->format('Y-m-d');
            if (count($out) > self::MAX_PERIODS) {
                break;
            }
            $cur = $cur->modify($step);
        }
        return $out;
    }

    private static function stat(array $values, string $stat): ?float
    {
        $n = count($values);
        if ($n === 0) {
            return null;
        }
        switch ($stat) {
            case 'sum': return array_sum($values);
            case 'min': return min($values);
            case 'max': return max($values);
            case 'median':
                sort($values);
                return self::quantile($values, 0.5);
            default: return array_sum($values) / $n;
        }
    }

    /** Half-width of the error bar for a list of values. */
    private static function errorOf(array $list, string $type): ?float
    {
        $n = count($list);
        if ($type === 'none' || $n < 2) {
            return null;
        }
        $mean = array_sum($list) / $n;
        $sd = sqrt(array_sum(array_map(fn ($v) => ($v - $mean) ** 2, $list)) / ($n - 1));
        if ($type === 'sd') {
            return $sd;
        }
        $se = $sd / sqrt($n);
        return $type === 'se' ? $se : 1.96 * $se;
    }

    private static function linearFit(array $xs, array $ys): ?array
    {
        $n = count($xs);
        $mx = array_sum($xs) / $n;
        $my = array_sum($ys) / $n;
        $sxx = 0; $sxy = 0; $syy = 0;
        foreach ($xs as $i => $x) {
            $sxx += ($x - $mx) ** 2;
            $sxy += ($x - $mx) * ($ys[$i] - $my);
            $syy += ($ys[$i] - $my) ** 2;
        }
        if ($sxx == 0) {
            return null;
        }
        $slope = $sxy / $sxx;
        $r = $syy > 0 ? $sxy / sqrt($sxx * $syy) : 0;
        return ['slope' => $slope, 'intercept' => $my - $slope * $mx, 'r' => $r, 'r2' => $r * $r, 'xMin' => min($xs), 'xMax' => max($xs)];
    }

    private static function quantile(array $sorted, float $q): float
    {
        $n = count($sorted);
        if ($n === 1) {
            return (float)$sorted[0];
        }
        $pos = ($n - 1) * $q;
        $lo = (int)floor($pos);
        $hi = (int)ceil($pos);
        return $sorted[$lo] + ($sorted[$hi] - $sorted[$lo]) * ($pos - $lo);
    }

    private static function niceStep(float $raw): float
    {
        if ($raw <= 0) {
            return 1.0;
        }
        $exp = floor(log10($raw));
        $f = $raw / (10 ** $exp);
        $nice = $f <= 1 ? 1 : ($f <= 2 ? 2 : ($f <= 2.5 ? 2.5 : ($f <= 5 ? 5 : 10)));
        return $nice * (10 ** $exp);
    }

    private static function numKey(float $v): string
    {
        return rtrim(rtrim(number_format($v, 6, '.', ''), '0'), '.');
    }

    private static function fmtNum(float $v): string
    {
        return rtrim(rtrim(number_format($v, 4, '.', ''), '0'), '.');
    }
}
