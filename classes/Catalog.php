<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Describes the fields of a project in the terms the dashboard needs:
 * what kind of value each field holds (category, multi-select, number, date, text),
 * its choices, the form it belongs to, plus data access groups and events.
 */
class Catalog
{
    public const KIND_CATEGORY = 'cat';
    public const KIND_MULTI = 'multi';
    public const KIND_NUMBER = 'num';
    public const KIND_DATE = 'date';
    public const KIND_TEXT = 'text';

    public const DAG_FIELD = 'redcap_data_access_group';
    public const EVENT_FIELD = 'redcap_event_name';

    private const STATUS_CHOICES = ['0' => 'Incomplete', '1' => 'Unverified', '2' => 'Complete'];

    /** @var array<string, array<string, mixed>> field name => field description */
    public array $fields = [];
    /** @var array<string, string> form name => form label */
    public array $forms = [];
    /** @var array<int, array{id:int, unique:string, label:string}> */
    public array $groups = [];
    /** @var array<int, array{id:int, unique:string, label:string}> */
    public array $events = [];
    public bool $longitudinal = false;
    /** Whether the project has repeating instruments or events. */
    public bool $repeating = false;
    public string $recordIdField = '';

    public static function load(int $pid): self
    {
        $c = new self();
        $proj = new \Project($pid);
        $c->recordIdField = (string)$proj->table_pk;
        $c->longitudinal = (bool)$proj->longitudinal;
        $c->repeating = method_exists($proj, 'hasRepeatingFormsEvents') ? (bool)$proj->hasRepeatingFormsEvents() : true;

        foreach (($proj->forms ?? []) as $formName => $form) {
            $c->forms[(string)$formName] = self::cleanLabel((string)($form['menu'] ?? $formName));
        }

        $dictionary = \REDCap::getDataDictionary($pid, 'array');
        if (!is_array($dictionary)) {
            $dictionary = [];
        }
        $fieldsByForm = [];
        foreach ($dictionary as $f) {
            if (!is_array($f) || empty($f['field_name'])) {
                continue;
            }
            $desc = self::describe($f);
            if ($desc === null) {
                continue;
            }
            $desc['isRecordId'] = ($desc['name'] === $c->recordIdField);
            $fieldsByForm[$desc['form']][] = $desc;
        }

        // Keep fields in form order, then add each form's completion status field at the end of the form.
        foreach (array_keys($c->forms) as $formName) {
            foreach ($fieldsByForm[$formName] ?? [] as $desc) {
                $c->fields[$desc['name']] = $desc;
            }
            $statusName = $formName . '_complete';
            $c->fields[$statusName] = [
                'name' => $statusName,
                'label' => $c->forms[$formName] . ' - form status',
                'form' => $formName,
                'type' => 'status',
                'kind' => self::KIND_CATEGORY,
                'choices' => self::STATUS_CHOICES,
                'validation' => '',
                'identifier' => false,
                'virtual' => false,
                'isRecordId' => false,
            ];
        }

        $groupLabels = $proj->getGroups();
        $groupUnique = $proj->getUniqueGroupNames();
        if (is_array($groupLabels) && count($groupLabels) > 0) {
            $choices = [];
            foreach ($groupLabels as $gid => $label) {
                $unique = is_array($groupUnique) ? (string)($groupUnique[$gid] ?? '') : '';
                $c->groups[(int)$gid] = ['id' => (int)$gid, 'unique' => $unique, 'label' => self::cleanLabel((string)$label)];
                if ($unique !== '') {
                    $choices[$unique] = self::cleanLabel((string)$label);
                }
            }
            $c->fields[self::DAG_FIELD] = self::virtualField(self::DAG_FIELD, 'Data access group', $choices);
        }

        if ($c->longitudinal && is_array($proj->eventInfo)) {
            $unique = $proj->getUniqueEventNames();
            $choices = [];
            foreach ($proj->eventInfo as $eventId => $info) {
                $label = self::cleanLabel((string)($info['name'] ?? ''));
                if ($proj->multiple_arms) {
                    $label .= ' (Arm ' . ($info['arm_num'] ?? '') . ')';
                }
                $u = is_array($unique) ? (string)($unique[$eventId] ?? '') : '';
                $c->events[(int)$eventId] = ['id' => (int)$eventId, 'unique' => $u, 'label' => $label];
                if ($u !== '') {
                    $choices[$u] = $label;
                }
            }
            $c->fields[self::EVENT_FIELD] = self::virtualField(self::EVENT_FIELD, 'Event', $choices);
        }

        return $c;
    }

    /** @return array<string, mixed>|null */
    private static function describe(array $f): ?array
    {
        $type = (string)($f['field_type'] ?? '');
        $validation = (string)($f['text_validation_type_or_show_slider_number'] ?? '');
        $choices = [];

        switch ($type) {
            case 'dropdown':
            case 'select':
            case 'radio':
                $kind = self::KIND_CATEGORY;
                $choices = self::parseChoices((string)($f['select_choices_or_calculations'] ?? ''));
                break;
            case 'checkbox':
                $kind = self::KIND_MULTI;
                $choices = self::parseChoices((string)($f['select_choices_or_calculations'] ?? ''));
                break;
            case 'yesno':
                $kind = self::KIND_CATEGORY;
                $choices = ['1' => 'Yes', '0' => 'No'];
                break;
            case 'truefalse':
                $kind = self::KIND_CATEGORY;
                $choices = ['1' => 'True', '0' => 'False'];
                break;
            case 'calc':
            case 'slider':
                $kind = self::KIND_NUMBER;
                break;
            case 'text':
                if (preg_match('/^(int|integer|float|number)/', $validation)) {
                    $kind = self::KIND_NUMBER;
                } elseif (preg_match('/^(date|datetime)_/', $validation)) {
                    $kind = self::KIND_DATE;
                } else {
                    $kind = self::KIND_TEXT;
                }
                break;
            default:
                // descriptive, file, notes, sql and anything new: not chartable
                return null;
        }

        return [
            'name' => (string)$f['field_name'],
            'label' => self::cleanLabel((string)($f['field_label'] ?? $f['field_name'])),
            'form' => (string)($f['form_name'] ?? ''),
            'type' => $type,
            'kind' => $kind,
            'choices' => $choices,
            'validation' => $validation,
            'identifier' => strtolower((string)($f['identifier'] ?? '')) === 'y',
            'virtual' => false,
        ];
    }

    /** @return array<string, mixed> */
    private static function virtualField(string $name, string $label, array $choices): array
    {
        return [
            'name' => $name,
            'label' => $label,
            'form' => '',
            'type' => 'virtual',
            'kind' => self::KIND_CATEGORY,
            'choices' => $choices,
            'validation' => '',
            'identifier' => false,
            'virtual' => true,
            'isRecordId' => false,
        ];
    }

    /** Parses "1, Male | 2, Female" into ['1' => 'Male', '2' => 'Female'], keeping order. */
    public static function parseChoices(string $raw): array
    {
        $out = [];
        $raw = str_replace(['\\n', "\r\n", "\n"], '|', $raw);
        foreach (explode('|', $raw) as $item) {
            $item = trim($item);
            if ($item === '') {
                continue;
            }
            $pos = strpos($item, ',');
            if ($pos === false) {
                $code = $item;
                $label = $item;
            } else {
                $code = trim(substr($item, 0, $pos));
                $label = trim(substr($item, $pos + 1));
            }
            if ($code === '') {
                continue;
            }
            $out[$code] = self::cleanLabel($label === '' ? $code : $label);
        }
        return $out;
    }

    /** Same rule REDCap uses for checkbox export column suffixes (Project::getExtendedCheckboxCodeFormatted). */
    public static function checkboxColumn(string $field, string $code): string
    {
        $code = str_replace(['-', '.'], '_', $code);
        return $field . '___' . preg_replace('/[^a-z_0-9]/', '', strtolower($code));
    }

    public static function cleanLabel(string $label): string
    {
        $label = html_entity_decode(strip_tags($label), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $label = trim(preg_replace('/\s+/u', ' ', $label) ?? '');
        if (mb_strlen($label) > 200) {
            $label = mb_substr($label, 0, 197) . '...';
        }
        return $label;
    }

    public function get(string $name): ?array
    {
        return $this->fields[$name] ?? null;
    }

    /** A copy of this catalog with the dashboard's calculated fields added (in order). */
    public function withCalcs(array $calcs): self
    {
        $c = clone $this;
        foreach (array_slice($calcs, 0, Calcs::MAX_CALCS) as $def) {
            if (!is_array($def) || empty($def['name']) || isset($this->fields[$def['name']])) {
                continue;
            }
            $c->fields[$def['name']] = Calcs::describe($def, $c);
        }
        return $c;
    }

    public function isCalc(string $name): bool
    {
        return (($this->fields[$name]['type'] ?? '') === 'calc');
    }

    /**
     * Expands field names into the project fields getData() must return
     * (calculated fields are replaced by the fields they use, recursively).
     * @return array{0: string[], 1: string[]} [project fields, calculated fields needed]
     */
    public function expand(array $names): array
    {
        $real = [];
        $calcs = [];
        $visit = function (string $name, int $depth) use (&$visit, &$real, &$calcs) {
            if ($depth > 25) {
                return;
            }
            $f = $this->fields[$name] ?? null;
            if ($f === null) {
                return;
            }
            if (($f['type'] ?? '') === 'calc') {
                if (!isset($calcs[$name])) {
                    $calcs[$name] = true;
                    foreach ($f['deps'] ?? [] as $d) {
                        $visit($d, $depth + 1);
                    }
                }
                return;
            }
            if (empty($f['virtual'])) {
                $real[$name] = true;
            } elseif ($name === self::DAG_FIELD) {
                $real[$name] = true; // marker: request the DAG column
            }
        };
        foreach ($names as $n) {
            $visit((string)$n, 0);
        }
        return [array_keys($real), array_keys($calcs)];
    }

    /** Project fields (not calculations) that a field depends on, for access checks. */
    public function sourceFields(string $name): array
    {
        [$real] = $this->expand([$name]);
        return $real;
    }

    /** Whether a field must be requested from getData by name (virtual columns come along automatically). */
    public function isRequestable(string $name): bool
    {
        $f = $this->fields[$name] ?? null;
        return $f !== null && empty($f['virtual']);
    }
}
