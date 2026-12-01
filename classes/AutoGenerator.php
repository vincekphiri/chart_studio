<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Builds a sensible starter dashboard from a project's data dictionary, so a new user
 * gets something useful in one click and can then edit it.
 */
class AutoGenerator
{
    public static function build(Catalog $c, ?array $allowedForms = null): array
    {
        $usable = array_filter($c->fields, function ($f) use ($allowedForms) {
            if (!empty($f['isRecordId']) || !empty($f['virtual'])) {
                return false;
            }
            return $allowedForms === null || isset($allowedForms[$f['form']]);
        });

        $widgets = [];
        $widgets[] = self::w('kpi', 'Records', ['stat' => 'count', 'width' => 3, 'height' => 'sm', 'subtitle' => 'All records in view']);

        // Completion of the first form
        $firstForm = array_key_first($c->forms);
        if ($firstForm !== null && isset($usable[$firstForm . '_complete'])) {
            $widgets[] = self::w('kpi', $c->forms[$firstForm] . ' complete', [
                'stat' => 'pct', 'width' => 3, 'height' => 'sm', 'decimals' => 0, 'suffix' => '%',
                'filter' => '[' . $firstForm . '_complete] = "2"',
                'subtitle' => 'Share of records with this form marked Complete',
            ]);
        }

        // One or two numeric headline figures
        $numeric = self::pick($usable, Catalog::KIND_NUMBER, 3, '/(age|weight|height|bmi|score|count|total|days|duration)/i');
        foreach (array_slice($numeric, 0, 2) as $f) {
            $widgets[] = self::w('kpi', 'Median ' . self::short($f['label']), [
                'stat' => 'median', 'field' => $f['name'], 'width' => 3, 'height' => 'sm', 'decimals' => 1,
            ]);
        }

        // Records over time from the most "enrolment-like" date field
        $dates = self::pick($usable, Catalog::KIND_DATE, 5, '/(enrol|enroll|consent|screen|regist|recruit|admi|visit|interview|date)/i', '/(dob|birth)/i');
        if ($dates) {
            $d = $dates[0];
            $widgets[] = self::w('line', 'Records over time', [
                'dateField' => $d['name'], 'interval' => 'month', 'cumulative' => true, 'width' => 8,
                'subtitle' => 'Cumulative, by ' . self::short($d['label']),
            ]);
            $widgets[] = self::w('line', 'New records per month', [
                'dateField' => $d['name'], 'interval' => 'month', 'cumulative' => false, 'width' => 4,
            ]);
        }

        if (isset($c->fields[Catalog::DAG_FIELD])) {
            $widgets[] = self::w('bar', 'Records by site', [
                'field' => Catalog::DAG_FIELD, 'orientation' => 'h', 'sort' => 'desc', 'width' => 6,
            ]);
        }
        if (isset($c->fields[Catalog::EVENT_FIELD])) {
            $widgets[] = self::w('bar', 'Records with data at each event', [
                'field' => Catalog::EVENT_FIELD, 'width' => 6,
            ]);
        }

        // Categorical fields: donut for 2-3 choices, bar for more
        $cats = array_values(array_filter($usable, fn ($f) => in_array($f['kind'], [Catalog::KIND_CATEGORY, Catalog::KIND_MULTI], true)
            && $f['type'] !== 'status' && count($f['choices']) >= 2 && count($f['choices']) <= 25));
        $added = 0;
        foreach ($cats as $f) {
            if ($added >= 6) {
                break;
            }
            $n = count($f['choices']);
            if ($f['kind'] === Catalog::KIND_CATEGORY && $n <= 4) {
                $widgets[] = self::w('pie', self::short($f['label']), ['field' => $f['name'], 'width' => 4]);
            } else {
                $widgets[] = self::w('bar', self::short($f['label']), [
                    'field' => $f['name'], 'orientation' => $n > 6 ? 'h' : 'v', 'width' => $n > 6 ? 8 : 4,
                    'measure' => $f['kind'] === Catalog::KIND_MULTI ? 'percent' : 'count',
                    'subtitle' => $f['kind'] === Catalog::KIND_MULTI ? 'Select all that apply - % of records choosing each option' : '',
                ]);
            }
            $added++;
        }

        // Distribution of numeric fields
        foreach (array_slice($numeric, 0, 2) as $f) {
            $widgets[] = self::w('histogram', 'Distribution of ' . self::short($f['label']), ['field' => $f['name'], 'width' => 6]);
        }

        // Form completion overview
        $statusTable = null;
        foreach (array_slice(array_keys($c->forms), 0, 1) as $form) {
            if (isset($usable[$form . '_complete'])) {
                $statusTable = self::w('bar', 'Form status: ' . $c->forms[$form], [
                    'field' => $form . '_complete', 'width' => 6, 'hideEmpty' => false,
                ]);
            }
        }
        if ($statusTable) {
            $widgets[] = $statusTable;
        }

        $widgets = self::packRows(array_slice($widgets, 0, Schema::MAX_WIDGETS));

        return [
            'title' => 'Project overview',
            'description' => 'Generated from the data dictionary. Click Edit to change any chart.',
            'refresh' => 60,
            'dateFilterField' => $dates[0]['name'] ?? '',
            // Viewers can switch the date filter between the project's main date fields
            'dateFilterFields' => array_map(fn ($f) => $f['name'], array_slice($dates, 1, 4)),
            'theme' => ['preset' => 'clean', 'palette' => 'default'],
            'dagFilter' => true,
            'eventFilter' => true,
            'widgets' => $widgets,
        ];
    }

    /**
     * Lays widgets out in rows of 12 columns and widens the charts in a row that
     * isn't full, so the grid has no holes.
     */
    private static function packRows(array $widgets): array
    {
        $allowed = [3, 4, 6, 8, 12];
        $rows = [];
        $row = [];
        $used = 0;
        foreach ($widgets as $w) {
            $width = (int)($w['width'] ?? 6);
            if ($used + $width > 12 && $row) {
                $rows[] = $row;
                $row = [];
                $used = 0;
            }
            $row[] = $w;
            $used += $width;
        }
        if ($row) {
            $rows[] = $row;
        }
        $out = [];
        foreach ($rows as $row) {
            $n = count($row);
            $even = intdiv(12, $n);
            if (in_array($even, $allowed, true) && 12 % $n === 0) {
                $sum = array_sum(array_map(fn ($w) => (int)$w['width'], $row));
                if ($sum < 12) {
                    // Give every chart in an under-filled row the same share of the width
                    foreach ($row as $i => $w) {
                        $row[$i]['width'] = $even;
                    }
                }
            } else {
                // e.g. 8 + 4 or 4 + 8 rows: stretch the last chart to fill
                $sum = array_sum(array_map(fn ($w) => (int)$w['width'], $row));
                $last = $n - 1;
                $target = (int)$row[$last]['width'] + (12 - $sum);
                if (in_array($target, $allowed, true)) {
                    $row[$last]['width'] = $target;
                }
            }
            foreach ($row as $w) {
                $out[] = $w;
            }
        }
        return $out;
    }

    private static function w(string $type, string $title, array $opts): array
    {
        return array_merge(['id' => Schema::newId(), 'type' => $type, 'title' => $title], $opts);
    }

    /** Fields of one kind, the ones whose name or label matches $prefer first. */
    private static function pick(array $fields, string $kind, int $max, string $prefer, string $exclude = ''): array
    {
        $list = array_values(array_filter($fields, fn ($f) => $f['kind'] === $kind
            && ($exclude === '' || !preg_match($exclude, $f['name'] . ' ' . $f['label']))));
        usort($list, function ($a, $b) use ($prefer) {
            $pa = preg_match($prefer, $a['name'] . ' ' . $a['label']) ? 0 : 1;
            $pb = preg_match($prefer, $b['name'] . ' ' . $b['label']) ? 0 : 1;
            return $pa <=> $pb;
        });
        return array_slice($list, 0, $max);
    }

    private static function short(string $label): string
    {
        $label = rtrim($label, " :?");
        return mb_strlen($label) > 60 ? mb_substr($label, 0, 57) . '...' : $label;
    }
}
