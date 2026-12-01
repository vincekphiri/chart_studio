<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Calculated fields defined on a dashboard (not in the project):
 *  - formula: a REDCap-style expression, e.g. round([weight] / ([height]/100)^2, 1)
 *  - bins:    a number cut into groups, e.g. age 18-29, 30-44, ...
 *  - recode:  categories merged into new groups, e.g. Recovered + Improving = "Good outcome"
 *
 * Expressions are parsed into a tree and evaluated here - nothing is ever passed to eval().
 */
class Calcs
{
    public const MAX_CALCS = 40;

    /**
     * Builds a catalog entry for a calculated field. Errors are stored on the entry
     * (key "error") so one broken calculation only affects the charts that use it.
     */
    public static function describe(array $def, Catalog $c): array
    {
        $entry = [
            'name' => $def['name'],
            'label' => $def['label'] !== '' ? $def['label'] : $def['name'],
            'form' => '',
            'type' => 'calc',
            'kind' => Catalog::KIND_NUMBER,
            'choices' => [],
            'validation' => '',
            'identifier' => false,
            'virtual' => true,
            'isRecordId' => false,
            'calc' => $def,
            'deps' => [],
            'error' => null,
        ];
        try {
            switch ($def['type']) {
                case 'formula':
                    $ast = Expr::parse($def['expr']);
                    $entry['ast'] = $ast;
                    $entry['deps'] = Expr::fields($ast);
                    if (!$entry['deps']) {
                        throw new UserFacingException('The formula does not use any field.');
                    }
                    break;
                case 'bins':
                    $src = $c->get($def['source']);
                    if ($src === null || $src['kind'] !== Catalog::KIND_NUMBER) {
                        throw new UserFacingException('Choose a number field to group.');
                    }
                    $cuts = self::parseCuts($def['cuts']);
                    if (!$cuts) {
                        throw new UserFacingException('Enter at least one cut point, e.g. 18, 30, 45, 60.');
                    }
                    $entry['kind'] = Catalog::KIND_CATEGORY;
                    $entry['cuts'] = $cuts;
                    $entry['choices'] = self::binLabels($cuts, $def['labels'], self::isIntegerField($src));
                    $entry['deps'] = [$def['source']];
                    break;
                case 'recode':
                    $src = $c->get($def['source']);
                    if ($src === null || !in_array($src['kind'], [Catalog::KIND_CATEGORY, Catalog::KIND_TEXT], true)) {
                        throw new UserFacingException('Choose a single-choice or text field to regroup.');
                    }
                    $map = [];
                    $choices = [];
                    foreach ($def['groups'] as $i => $g) {
                        $code = (string)($i + 1);
                        $choices[$code] = $g['label'];
                        foreach ($g['codes'] as $raw) {
                            $map[mb_strtolower(trim((string)$raw))] = $code;
                        }
                    }
                    if (!$choices) {
                        throw new UserFacingException('Add at least one group.');
                    }
                    if ($def['otherLabel'] !== '') {
                        $choices['99'] = $def['otherLabel'];
                    }
                    $entry['kind'] = Catalog::KIND_CATEGORY;
                    $entry['choices'] = $choices;
                    $entry['map'] = $map;
                    $entry['deps'] = [$def['source']];
                    break;
                default:
                    throw new UserFacingException('Unknown calculation type.');
            }
            foreach ($entry['deps'] as $dep) {
                $f = $c->get($dep);
                if ($f === null && !preg_match('/^calc_/', $dep)) {
                    throw new UserFacingException("[$dep] is not a field in this project.");
                }
                if ($f === null) {
                    throw new UserFacingException("[$dep] must be defined above this calculation.");
                }
                if (!empty($f['error'])) {
                    throw new UserFacingException("It uses [$dep], which has an error.");
                }
            }
        } catch (UserFacingException $e) {
            $entry['error'] = $e->getMessage();
        }
        return $entry;
    }

    /** Adds the value of each calculated field (in definition order) to every row. */
    public static function apply(array &$rows, Catalog $c, array $names): void
    {
        if (!$names) {
            return;
        }
        $calcs = [];
        foreach ($c->fields as $f) { // definition order matters: later calcs can use earlier ones
            if (($f['type'] ?? '') === 'calc' && in_array($f['name'], $names, true) && empty($f['error'])) {
                $calcs[] = $f;
            }
        }
        foreach ($rows as &$row) {
            foreach ($calcs as $f) {
                $row[$f['name']] = self::valueFor($f, $row, $c);
            }
        }
        unset($row);
    }

    /** @return string value as stored in a row ('' when missing) */
    private static function valueFor(array $f, array $row, Catalog $c): string
    {
        switch ($f['calc']['type']) {
            case 'formula':
                try {
                    $v = Expr::evaluate($f['ast'], function (string $name, ?string $code) use ($row, $c) {
                        return self::fieldValue($row, $c, $name, $code);
                    });
                } catch (\Throwable $e) {
                    return '';
                }
                if ($v === null || $v === '' || (is_float($v) && (is_nan($v) || is_infinite($v)))) {
                    return '';
                }
                return is_bool($v) ? ($v ? '1' : '0') : (string)(is_numeric($v) ? round((float)$v, 10) : $v);
            case 'bins':
                $raw = $row[$f['calc']['source']] ?? '';
                if ($raw === '' || !is_numeric(str_replace(',', '.', (string)$raw))) {
                    return '';
                }
                $v = (float)str_replace(',', '.', (string)$raw);
                $code = 1;
                foreach ($f['cuts'] as $cut) {
                    if ($v >= $cut) {
                        $code++;
                    }
                }
                return (string)$code;
            case 'recode':
                $raw = mb_strtolower(trim((string)($row[$f['calc']['source']] ?? '')));
                if ($raw === '') {
                    return '';
                }
                if (isset($f['map'][$raw])) {
                    return $f['map'][$raw];
                }
                return isset($f['choices']['99']) ? '99' : '';
        }
        return '';
    }

    /** A field's value for formulas: numbers as float, dates/text as string, blanks as null. */
    private static function fieldValue(array $row, Catalog $c, string $name, ?string $code)
    {
        $f = $c->get($name);
        if ($f !== null && $f['kind'] === Catalog::KIND_MULTI) {
            if ($code !== null) {
                return (float)(($row[Catalog::checkboxColumn($name, $code)] ?? '0') === '1');
            }
            $n = 0;
            foreach (array_keys($f['choices']) as $k) {
                $n += (($row[Catalog::checkboxColumn($name, (string)$k)] ?? '0') === '1') ? 1 : 0;
            }
            return (float)$n;
        }
        $v = $row[$name] ?? '';
        if ($v === '' || $v === null) {
            return null;
        }
        $v = (string)$v;
        $n = str_replace(',', '.', $v);
        return is_numeric($n) ? (float)$n : $v;
    }

    /** @return float[] */
    public static function parseCuts(string $s): array
    {
        $out = [];
        foreach (preg_split('/[\s;,]+/', trim($s)) ?: [] as $p) {
            if ($p !== '' && is_numeric($p)) {
                $out[] = (float)$p;
            }
        }
        $out = array_values(array_unique($out, SORT_NUMERIC));
        sort($out);
        return array_slice($out, 0, 20);
    }

    private static function binLabels(array $cuts, string $custom, bool $integer): array
    {
        $fmt = fn ($v) => rtrim(rtrim(number_format($v, 4, '.', ''), '0'), '.');
        $labels = [];
        $labels['1'] = '<' . $fmt($cuts[0]);
        for ($i = 0; $i < count($cuts) - 1; $i++) {
            $lo = $cuts[$i];
            $hi = $cuts[$i + 1];
            $labels[(string)($i + 2)] = ($integer && floor($lo) == $lo && floor($hi) == $hi)
                ? $fmt($lo) . "\u{2013}" . $fmt($hi - 1)
                : $fmt($lo) . ' to <' . $fmt($hi);
        }
        $labels[(string)(count($cuts) + 1)] = "\u{2265}" . $fmt(end($cuts));
        $customList = array_values(array_filter(array_map('trim', explode(',', $custom)), fn ($x) => $x !== ''));
        if (count($customList) === count($labels)) {
            $labels = array_combine(array_keys($labels), array_map(fn ($x) => mb_substr($x, 0, 60), $customList));
        }
        return $labels;
    }

    private static function isIntegerField(array $f): bool
    {
        return in_array($f['validation'] ?? '', ['int', 'integer'], true) || ($f['type'] ?? '') === 'slider';
    }
}

/**
 * A small expression language compatible with common REDCap calculation syntax:
 * numbers, "strings", [field], [checkbox(code)], + - * / ^ %, = <> != < <= > >=, and/or/not,
 * and functions: if, round, roundup, rounddown, abs, sqrt, exp, ln, log, log10, floor, ceil,
 * min, max, sum, mean, datediff, year, month, day, weekday, isblank, isnumber.
 */
class Expr
{
    private const MAX_TOKENS = 500;
    private const MAX_DEPTH = 40;
    private const FUNCTIONS = ['if', 'round', 'roundup', 'rounddown', 'abs', 'sqrt', 'exp', 'ln', 'log', 'log10', 'floor', 'ceil',
        'min', 'max', 'sum', 'mean', 'datediff', 'year', 'month', 'day', 'weekday', 'isblank', 'isnumber'];
    private const PREC = ['or' => 1, 'and' => 2, '=' => 4, '==' => 4, '!=' => 4, '<>' => 4, '<' => 4, '<=' => 4, '>' => 4, '>=' => 4,
        '+' => 5, '-' => 5, '*' => 6, '/' => 6, '%' => 6, '^' => 8];

    private array $tokens;
    private int $pos = 0;
    private int $depth = 0;

    public static function parse(string $src): array
    {
        if (trim($src) === '') {
            throw new UserFacingException('Enter a formula.');
        }
        if (mb_strlen($src) > 2000) {
            throw new UserFacingException('The formula is too long.');
        }
        $p = new self();
        $p->tokens = self::tokenize($src);
        $ast = $p->expr(0);
        if ($p->pos < count($p->tokens)) {
            throw new UserFacingException('Unexpected "' . $p->tokens[$p->pos][1] . '" in the formula.');
        }
        return $ast;
    }

    /** @return string[] field names used (without checkbox codes) */
    public static function fields(array $ast): array
    {
        $out = [];
        $walk = function ($n) use (&$walk, &$out) {
            if (!is_array($n)) {
                return;
            }
            if (($n[0] ?? null) === 'field') {
                $out[$n[1]] = true;
                return;
            }
            foreach ($n as $child) {
                if (is_array($child)) {
                    $walk($child);
                }
            }
        };
        $walk($ast);
        return array_keys($out);
    }

    private static function tokenize(string $s): array
    {
        $re = '/\s+|(?<num>\d+(?:\.\d+)?|\.\d+)|(?<str>"(?:[^"\\\\]|\\\\.)*"|\'(?:[^\'\\\\]|\\\\.)*\')'
            . '|(?<field>\[([a-z][a-z0-9_]*)(?:\(([a-z0-9_\-\.]+)\))?\])|(?<id>[a-z_][a-z0-9_]*)'
            . '|(?<op><=|>=|<>|!=|==|&&|\|\||[=<>+\-*\/^%(),])/iA';
        $tokens = [];
        $i = 0;
        $len = strlen($s);
        while ($i < $len) {
            if (!preg_match($re, $s, $m, 0, $i)) {
                throw new UserFacingException('The formula has an unexpected character near "' . substr($s, $i, 10) . '".');
            }
            $i += strlen($m[0]);
            if (isset($m['num']) && $m['num'] !== '') {
                $tokens[] = ['num', (float)$m['num']];
            } elseif (isset($m['str']) && $m['str'] !== '') {
                $tokens[] = ['str', stripcslashes(substr($m['str'], 1, -1))];
            } elseif (isset($m['field']) && $m['field'] !== '') {
                // Groups: 1 num, 2 str, 3 field, 4 field name, 5 checkbox code, 6 id, 7 op
                $tokens[] = ['field', strtolower($m[4]), isset($m[5]) && $m[5] !== '' ? $m[5] : null];
            } elseif (isset($m['id']) && $m['id'] !== '') {
                $tokens[] = ['id', strtolower($m['id'])];
            } elseif (isset($m['op']) && $m['op'] !== '') {
                $op = ['&&' => 'and', '||' => 'or'][$m['op']] ?? $m['op'];
                $tokens[] = ['op', $op];
            }
            if (count($tokens) > self::MAX_TOKENS) {
                throw new UserFacingException('The formula is too long.');
            }
        }
        return $tokens;
    }

    private function peek(): ?array
    {
        return $this->tokens[$this->pos] ?? null;
    }

    private function expect(string $op): void
    {
        $t = $this->peek();
        if (!$t || $t[0] !== 'op' || $t[1] !== $op) {
            throw new UserFacingException('Expected "' . $op . '" in the formula.');
        }
        $this->pos++;
    }

    private function binaryOp(): ?string
    {
        $t = $this->peek();
        if (!$t) {
            return null;
        }
        if ($t[0] === 'op' && isset(self::PREC[$t[1]])) {
            return $t[1];
        }
        if ($t[0] === 'id' && in_array($t[1], ['and', 'or'], true)) {
            return $t[1];
        }
        return null;
    }

    private function expr(int $minPrec): array
    {
        if (++$this->depth > self::MAX_DEPTH) {
            throw new UserFacingException('The formula is nested too deeply.');
        }
        $left = $this->prefix();
        while (($op = $this->binaryOp()) !== null) {
            $prec = self::PREC[$op];
            if ($prec < $minPrec) {
                break;
            }
            $this->pos++;
            $right = $this->expr($op === '^' ? $prec : $prec + 1);
            $left = ['bin', $op, $left, $right];
        }
        $this->depth--;
        return $left;
    }

    private function prefix(): array
    {
        $t = $this->peek();
        if (!$t) {
            throw new UserFacingException('The formula ends too early.');
        }
        $this->pos++;
        switch ($t[0]) {
            case 'num':
                return ['num', $t[1]];
            case 'str':
                return ['str', $t[1]];
            case 'field':
                return ['field', $t[1], $t[2]];
            case 'op':
                if ($t[1] === '(') {
                    $e = $this->expr(0);
                    $this->expect(')');
                    return $e;
                }
                if ($t[1] === '-') {
                    return ['neg', $this->expr(7)];
                }
                if ($t[1] === '+') {
                    return $this->expr(7);
                }
                throw new UserFacingException('Unexpected "' . $t[1] . '" in the formula.');
            case 'id':
                $name = $t[1];
                if ($name === 'not') {
                    return ['not', $this->expr(3)];
                }
                if ($name === 'true') {
                    return ['num', 1.0];
                }
                if ($name === 'false') {
                    return ['num', 0.0];
                }
                $next = $this->peek();
                if ($next && $next[0] === 'op' && $next[1] === '(') {
                    if (!in_array($name, self::FUNCTIONS, true)) {
                        throw new UserFacingException("Unknown function $name().");
                    }
                    $this->pos++;
                    $args = [];
                    $close = $this->peek();
                    if (!($close && $close[0] === 'op' && $close[1] === ')')) {
                        do {
                            $args[] = $this->expr(0);
                            $comma = $this->peek();
                            $more = $comma && $comma[0] === 'op' && $comma[1] === ',';
                            if ($more) {
                                $this->pos++;
                            }
                        } while ($more);
                    }
                    $this->expect(')');
                    return ['call', $name, $args];
                }
                throw new UserFacingException("Unknown word \"$name\" in the formula. Put field names in [square brackets].");
        }
        throw new UserFacingException('The formula could not be read.');
    }

    /**
     * @param callable(string, ?string): mixed $get returns a field value (float, string or null)
     * @return mixed float|string|null
     */
    public static function evaluate(array $n, callable $get)
    {
        switch ($n[0]) {
            case 'num':
            case 'str':
                return $n[1];
            case 'field':
                return $get($n[1], $n[2]);
            case 'neg':
                $v = self::num(self::evaluate($n[1], $get));
                return $v === null ? null : -$v;
            case 'not':
                return self::truthy(self::evaluate($n[1], $get)) ? 0.0 : 1.0;
            case 'bin':
                return self::binary($n[1], $n[2], $n[3], $get);
            case 'call':
                return self::call($n[1], $n[2], $get);
        }
        return null;
    }

    private static function binary(string $op, array $l, array $r, callable $get)
    {
        if ($op === 'and') {
            return self::truthy(self::evaluate($l, $get)) && self::truthy(self::evaluate($r, $get)) ? 1.0 : 0.0;
        }
        if ($op === 'or') {
            return self::truthy(self::evaluate($l, $get)) || self::truthy(self::evaluate($r, $get)) ? 1.0 : 0.0;
        }
        $a = self::evaluate($l, $get);
        $b = self::evaluate($r, $get);
        if (in_array($op, ['=', '==', '!=', '<>'], true)) {
            $eq = self::equals($a, $b);
            return ($op === '=' || $op === '==') === $eq ? 1.0 : 0.0;
        }
        if (in_array($op, ['<', '<=', '>', '>='], true)) {
            if ($a === null || $b === null || $a === '' || $b === '') {
                return 0.0;
            }
            $x = self::num($a);
            $y = self::num($b);
            if ($x === null || $y === null) { // dates and text compare as strings
                $x = (string)$a;
                $y = (string)$b;
            }
            switch ($op) {
                case '<': return $x < $y ? 1.0 : 0.0;
                case '<=': return $x <= $y ? 1.0 : 0.0;
                case '>': return $x > $y ? 1.0 : 0.0;
                default: return $x >= $y ? 1.0 : 0.0;
            }
        }
        $x = self::num($a);
        $y = self::num($b);
        if ($x === null || $y === null) {
            return null;
        }
        switch ($op) {
            case '+': return $x + $y;
            case '-': return $x - $y;
            case '*': return $x * $y;
            case '/': return $y == 0 ? null : $x / $y;
            case '%': return $y == 0 ? null : fmod($x, $y);
            case '^': return $x ** $y;
        }
        return null;
    }

    private static function call(string $fn, array $args, callable $get)
    {
        if ($fn === 'if') {
            if (count($args) < 2) {
                throw new UserFacingException('if() needs a condition and a value.');
            }
            return self::truthy(self::evaluate($args[0], $get))
                ? self::evaluate($args[1], $get)
                : (isset($args[2]) ? self::evaluate($args[2], $get) : null);
        }
        $vals = array_map(fn ($a) => self::evaluate($a, $get), $args);
        $n0 = isset($vals[0]) ? self::num($vals[0]) : null;
        switch ($fn) {
            case 'isblank':
                return ($vals[0] ?? null) === null || $vals[0] === '' ? 1.0 : 0.0;
            case 'isnumber':
                return $n0 !== null ? 1.0 : 0.0;
            case 'round':
            case 'roundup':
            case 'rounddown':
                if ($n0 === null) {
                    return null;
                }
                $d = isset($vals[1]) ? (int)self::num($vals[1]) : 0;
                $m = 10 ** $d;
                if ($fn === 'roundup') {
                    return ceil($n0 * $m) / $m;
                }
                if ($fn === 'rounddown') {
                    return floor($n0 * $m) / $m;
                }
                return round($n0, $d);
            case 'abs': return $n0 === null ? null : abs($n0);
            case 'sqrt': return ($n0 === null || $n0 < 0) ? null : sqrt($n0);
            case 'exp': return $n0 === null ? null : exp($n0);
            case 'ln': return ($n0 === null || $n0 <= 0) ? null : log($n0);
            case 'log10': return ($n0 === null || $n0 <= 0) ? null : log10($n0);
            case 'log':
                $base = isset($vals[1]) ? self::num($vals[1]) : 10.0;
                return ($n0 === null || $n0 <= 0 || !$base || $base <= 0 || $base == 1) ? null : log($n0, $base);
            case 'floor': return $n0 === null ? null : floor($n0);
            case 'ceil': return $n0 === null ? null : ceil($n0);
            case 'min':
            case 'max':
            case 'sum':
            case 'mean':
                $nums = array_values(array_filter(array_map([self::class, 'num'], $vals), fn ($v) => $v !== null));
                if (!$nums) {
                    return null;
                }
                if ($fn === 'min') return min($nums);
                if ($fn === 'max') return max($nums);
                if ($fn === 'sum') return array_sum($nums);
                return array_sum($nums) / count($nums);
            case 'year':
            case 'month':
            case 'day':
            case 'weekday':
                $d = self::date($vals[0] ?? null);
                if ($d === null) {
                    return null;
                }
                return (float)$d->format(['year' => 'Y', 'month' => 'n', 'day' => 'j', 'weekday' => 'w'][$fn]);
            case 'datediff':
                if (count($vals) < 3) {
                    throw new UserFacingException('datediff() needs two dates and a unit, e.g. datediff([dob], "today", "y").');
                }
                $a = self::date($vals[0]);
                $b = self::date($vals[1]);
                if ($a === null || $b === null) {
                    return null;
                }
                $seconds = $b->getTimestamp() - $a->getTimestamp();
                $div = ['y' => 31556952, 'M' => 2629746, 'd' => 86400, 'h' => 3600, 'm' => 60, 's' => 1][(string)$vals[2]] ?? null;
                if ($div === null) {
                    throw new UserFacingException('datediff() unit must be "y", "M", "d", "h", "m" or "s".');
                }
                $v = $seconds / $div;
                $signed = isset($vals[3]) && self::truthy($vals[3]);
                return $signed ? $v : abs($v);
        }
        return null;
    }

    private static function date($v): ?\DateTimeImmutable
    {
        if ($v === null || $v === '') {
            return null;
        }
        $s = strtolower(trim((string)$v));
        if ($s === 'today') {
            return new \DateTimeImmutable('today');
        }
        if ($s === 'now') {
            return new \DateTimeImmutable('now');
        }
        if (!preg_match('/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2}(:\d{2})?)?$/', $s)) {
            return null;
        }
        try {
            return new \DateTimeImmutable($s);
        } catch (\Throwable $e) {
            return null;
        }
    }

    public static function num($v): ?float
    {
        if ($v === null || $v === '' || is_bool($v)) {
            return is_bool($v) ? ($v ? 1.0 : 0.0) : null;
        }
        if (is_float($v) || is_int($v)) {
            return (float)$v;
        }
        $s = str_replace(',', '.', trim((string)$v));
        return is_numeric($s) ? (float)$s : null;
    }

    private static function truthy($v): bool
    {
        if ($v === null || $v === '') {
            return false;
        }
        $n = self::num($v);
        return $n !== null ? $n != 0 : true;
    }

    private static function equals($a, $b): bool
    {
        $a = $a ?? '';
        $b = $b ?? '';
        $x = self::num($a);
        $y = self::num($b);
        if ($x !== null && $y !== null) {
            return abs($x - $y) < 1e-9;
        }
        return (string)$a === (string)$b;
    }
}
