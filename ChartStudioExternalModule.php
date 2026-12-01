<?php
namespace ChartStudio\ChartStudioExternalModule;

use ExternalModules\AbstractExternalModule;

require_once __DIR__ . '/classes/UserFacingException.php';
require_once __DIR__ . '/classes/Catalog.php';
require_once __DIR__ . '/classes/Calcs.php';
require_once __DIR__ . '/classes/Schema.php';
require_once __DIR__ . '/classes/Aggregator.php';
require_once __DIR__ . '/classes/AutoGenerator.php';
require_once __DIR__ . '/classes/Layers.php';

class ChartStudioExternalModule extends AbstractExternalModule
{
    /** Project setting that stores all dashboards for a project as one JSON document. */
    private const STORE_KEY = 'dashboards-store';
    /** Project setting with up to 10 earlier versions of each dashboard. */
    private const HISTORY_KEY = 'dashboards-history';
    /** Project setting listing uploaded map layers (the GeoJSON itself is stored as a REDCap file). */
    private const LAYERS_KEY = 'map-layers';
    /** Project setting with calculated fields shared between dashboards. */
    private const SHARED_CALCS_KEY = 'shared-calcs';
    private const MAX_LAYERS = 30;
    private const MAX_DASHBOARDS = 50;
    private const MAX_HISTORY = 10;
    private const MAX_CROSS_FILTERS = 6;

    /** [project id, an existing record] used to check filter logic with REDCap::evaluateLogic(). */
    private ?array $logicProbe = null;
    private const PLOTLY_FILE = 'js/lib/plotly-2.35.2.min.js';

    /* ------------------------------------------------------------------ */
    /* Hooks                                                               */
    /* ------------------------------------------------------------------ */

    /** Show the project menu link to everyone allowed to view dashboards (not only designers). */
    public function redcap_module_link_check_display($project_id, $link)
    {
        if (empty($project_id)) {
            return null;
        }
        try {
            return $this->getAccess((int)$project_id)['canView'] ? $link : null;
        } catch (\Throwable $e) {
            return null;
        }
    }

    public function redcap_module_ajax($action, $payload, $project_id, $record, $instrument, $event_id, $repeat_instance, $survey_hash, $response_id, $survey_queue_hash, $page, $page_full, $user_id, $group_id)
    {
        try {
            if (empty($project_id) || empty($user_id)) {
                throw new UserFacingException('Please log in and open ChArt Studio from a project.');
            }
            $pid = (int)$project_id;
            $access = $this->getAccess($pid);
            if (!$access['canView']) {
                throw new UserFacingException('You do not have access to dashboards in this project.');
            }
            $payload = is_array($payload) ? $payload : [];

            switch ($action) {
                case 'bootstrap':
                    $data = $this->bootstrapData($pid, $access);
                    break;

                case 'render':
                    $dash = $this->findDashboard($pid, (string)($payload['id'] ?? ''));
                    $data = $this->renderCached($pid, $access, $dash, $payload['filters'] ?? [], !empty($payload['fresh']));
                    break;

                case 'render-draft':
                    $this->requireDesign($access);
                    $dash = Schema::dashboard($payload['dashboard'] ?? null);
                    $data = $this->renderDashboard($pid, $access, $dash, $payload['filters'] ?? []);
                    break;

                case 'save':
                    $this->requireDesign($access);
                    $dash = Schema::dashboard($payload['dashboard'] ?? null);
                    $seen = Schema::fieldList($payload['sharedSeen'] ?? [], 200);
                    $data = $this->saveDashboard($pid, $access, $dash, (string)($payload['baseUpdatedAt'] ?? ''), !empty($payload['force']), $seen);
                    break;

                case 'delete':
                    $this->requireDesign($access);
                    $this->deleteDashboard($pid, (string)($payload['id'] ?? ''));
                    $data = ['deleted' => true];
                    break;

                case 'autogenerate':
                    $this->requireDesign($access);
                    $catalog = Catalog::load($pid);
                    $data = ['dashboard' => Schema::dashboard(AutoGenerator::build($catalog, $access['forms']))];
                    break;

                case 'history':
                    $this->requireDesign($access);
                    $data = ['versions' => $this->historyList($pid, (string)($payload['id'] ?? ''))];
                    break;

                case 'test-calc':
                    $this->requireDesign($access);
                    $data = $this->testCalc($pid, $access, $payload);
                    break;

                case 'geojson':
                    $data = isset($payload['layer'])
                        ? $this->layerGeoJson($pid, (string)$payload['layer'])
                        : $this->geoJson($pid, (int)($payload['index'] ?? -1));
                    break;

                case 'layer-upload':
                    $this->requireDesign($access);
                    $data = $this->uploadLayer($pid, $access, $payload);
                    break;

                case 'layer-delete':
                    $this->requireDesign($access);
                    $this->deleteLayer($pid, (string)($payload['id'] ?? ''));
                    $data = ['deleted' => true];
                    break;

                default:
                    throw new UserFacingException('Unknown action.');
            }
            return ['ok' => true, 'data' => $data];
        } catch (ConflictException $e) {
            return ['ok' => false, 'conflict' => true, 'error' => $e->getMessage()];
        } catch (UserFacingException $e) {
            return ['ok' => false, 'error' => $e->getMessage()];
        } catch (\Throwable $e) {
            $this->log('ChArt Studio error', [
                'action' => substr((string)$action, 0, 40),
                'error' => substr($e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine(), 0, 1000),
            ]);
            return ['ok' => false, 'error' => 'Something went wrong. The details were saved in the module log.'];
        }
    }

    /* ------------------------------------------------------------------ */
    /* Page                                                                */
    /* ------------------------------------------------------------------ */

    public function renderPage(): void
    {
        $pid = (int)$this->getProjectId();
        $access = $pid ? $this->getAccess($pid) : ['canView' => false];
        if (!$access['canView']) {
            echo '<div class="red" style="max-width:720px;margin:20px 0">You do not have access to dashboards in this project. '
                . 'Ask a user with Project Design rights in this project for access.</div>';
            return;
        }
        $config = [
            'jsObject' => $this->getJavascriptModuleObjectName(),
            'topojsonUrl' => $this->getUrl('js/lib/topojson/world_110m.json'),
            'manualUrl' => $this->getUrl('docs/manual.html'),
            'logoUrl' => $this->getUrl('docs/img/chart-studio-mark.svg'),
        ];
        echo $this->initializeJavascriptModuleObject();
        echo '<link rel="stylesheet" href="' . $this->escape($this->getUrl('css/chart-studio.css')) . '">';
        echo '<div id="ds-app" class="ds-root" aria-live="polite"><div class="ds-loading"><i class="fas fa-spinner fa-spin"></i> Loading dashboards&hellip;</div></div>';
        echo '<script>window.ChartStudioConfig = ' . json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';</script>';
        echo '<script src="' . $this->escape($this->getUrl(self::PLOTLY_FILE)) . '"></script>';
        echo '<script src="' . $this->escape($this->getUrl('js/chart-studio.js')) . '"></script>';
    }

    /* ------------------------------------------------------------------ */
    /* Access                                                              */
    /* ------------------------------------------------------------------ */

    /**
     * @return array{canView:bool, canDesign:bool, groupId:?int, forms:?array<string,bool>, username:string}
     *   forms = null means every form (super users)
     */
    private function getAccess(int $pid): array
    {
        $username = (string)$this->getUser()->getUsername();
        $none = ['canView' => false, 'canDesign' => false, 'groupId' => null, 'forms' => [], 'username' => $username];
        if ($this->isSuperUser()) {
            return ['canView' => true, 'canDesign' => true, 'groupId' => null, 'forms' => null, 'username' => $username];
        }
        $all = \REDCap::getUserRights($username, $pid);
        $rights = is_array($all) ? ($all[$username] ?? null) : null;
        if (!is_array($rights)) {
            return $none;
        }
        if (!empty($rights['expiration']) && (string)$rights['expiration'] <= date('Y-m-d')) {
            return $none;
        }
        $design = !empty($rights['design']) && (string)$rights['design'] !== '0';
        $viewerAccess = (string)$this->getProjectSetting('viewer-access', $pid);
        $forms = [];
        foreach (($rights['forms'] ?? []) as $form => $value) {
            if (self::formViewable($value)) {
                $forms[(string)$form] = true;
            }
        }
        $groupId = isset($rights['group_id']) && $rights['group_id'] !== '' ? (int)$rights['group_id'] : null;
        return [
            'canView' => $design || $viewerAccess !== 'design',
            'canDesign' => $design,
            'groupId' => $groupId ?: null,
            'forms' => $forms,
            'username' => $username,
        ];
    }

    /**
     * Whether a form-rights value from REDCap::getUserRights() allows viewing data.
     * Legacy values: 0 = no access, 1 = view & edit, 2 = read-only, 3 = edit survey responses.
     * Newer bitmask (value >= 128): 128 alone = no access; bit 1 = read-only, bit 2 = view & edit.
     */
    private static function formViewable($value): bool
    {
        if (!is_numeric($value) || $value === '') {
            return false;
        }
        $v = (int)$value;
        return $v < 128 ? $v !== 0 : ($v !== 128 && ($v & 3) !== 0);
    }

    private function requireDesign(array $access): void
    {
        if (empty($access['canDesign'])) {
            throw new UserFacingException('Only users with Project Design rights can change dashboards.');
        }
    }

    /** Whether the user may see data from this field (calculated fields: all of their source fields). */
    private function fieldAllowed(Catalog $c, array $access, string $name): bool
    {
        if ($access['forms'] === null) {
            return true;
        }
        $f = $c->get($name);
        if ($f === null) {
            return true; // unknown names are reported by validation
        }
        if ($c->isCalc($name)) {
            foreach ($c->sourceFields($name) as $src) {
                if (!$this->fieldAllowed($c, $access, $src)) {
                    return false;
                }
            }
            return true;
        }
        if (!empty($f['virtual'])) {
            return true;
        }
        return isset($access['forms'][$f['form']]);
    }

    private function getMinCell(int $pid): int
    {
        $v = trim((string)$this->getProjectSetting('min-cell-size', $pid));
        return ctype_digit($v) ? min(1000, (int)$v) : 0;
    }

    /* ------------------------------------------------------------------ */
    /* Storage, history and conflicts                                      */
    /* ------------------------------------------------------------------ */

    private function readJsonSetting(int $pid, string $key): array
    {
        $raw = $this->getProjectSetting($key, $pid);
        if (is_string($raw) && $raw !== '') {
            $v = json_decode($raw, true);
            return is_array($v) ? $v : [];
        }
        return is_array($raw) ? $raw : [];
    }

    private function writeJsonSetting(int $pid, string $key, array $value): void
    {
        // Callers have already checked Project Design rights (requireDesign), so the
        // framework's own user-based setting check is redundant here.
        $this->disableUserBasedSettingPermissions();
        $this->setProjectSetting($key, json_encode($value), $pid);
    }

    private function loadDashboards(int $pid): array
    {
        return array_values(array_filter($this->readJsonSetting($pid, self::STORE_KEY), 'is_array'));
    }

    private function findDashboard(int $pid, string $id): array
    {
        foreach ($this->loadDashboards($pid) as $d) {
            if (($d['id'] ?? '') === $id) {
                // Older saved versions are upgraded to the current schema on read
                $clean = Schema::dashboard($d);
                $clean['id'] = $d['id'];
                $clean['updatedAt'] = (string)($d['updatedAt'] ?? '');
                return $this->withSharedCalcs($clean, $this->loadSharedCalcs($pid));
            }
        }
        throw new UserFacingException('That dashboard no longer exists. Reload the page.');
    }

    /** Project-wide calculated fields (each with 'dashboards': [] = every dashboard, or a list of dashboard ids). */
    private function loadSharedCalcs(int $pid): array
    {
        try {
            $list = Schema::calcs($this->readJsonSetting($pid, self::SHARED_CALCS_KEY));
        } catch (UserFacingException $e) {
            return [];
        }
        foreach ($list as $i => $c) {
            $list[$i]['shared'] = true;
        }
        return $list;
    }

    /** Puts the shared calculated fields that apply to this dashboard first (a dashboard's own calc of the same name wins). */
    private function withSharedCalcs(array $dash, array $library): array
    {
        $own = [];
        foreach ($dash['calcs'] ?? [] as $c) {
            if (empty($c['shared'])) {
                $own[$c['name']] = $c;
            }
        }
        $shared = [];
        foreach ($library as $c) {
            $applies = !$c['dashboards'] || in_array((string)($dash['id'] ?? ''), $c['dashboards'], true);
            if ($applies && !isset($own[$c['name']])) {
                $shared[] = $c;
            }
        }
        $dash['calcs'] = array_slice(array_merge($shared, array_values($own)), 0, Calcs::MAX_CALCS);
        return $dash;
    }

    /**
     * Saves the shared calculated fields sent with a dashboard to the project library, and removes
     * those the designer deleted or made local ($seen = shared names the editor started with).
     */
    private function storeSharedCalcs(int $pid, array $dash, array $seen): array
    {
        $library = $this->loadSharedCalcs($pid);
        $byName = [];
        foreach ($library as $c) {
            $byName[$c['name']] = $c;
        }
        $now = [];
        foreach ($dash['calcs'] as $c) {
            if (empty($c['shared'])) {
                continue;
            }
            // A shared calc used by this dashboard always applies to it
            if ($c['dashboards'] && !in_array($dash['id'], $c['dashboards'], true)) {
                $c['dashboards'][] = $dash['id'];
            }
            $now[$c['name']] = true;
            $byName[$c['name']] = $c;
        }
        foreach ($seen as $name) {
            if (!isset($now[$name])) {
                unset($byName[$name]);
            }
        }
        $list = array_values($byName);
        if (count($list) > Calcs::MAX_CALCS) {
            throw new UserFacingException('A project can have at most ' . Calcs::MAX_CALCS . ' shared calculated fields.');
        }
        if ($list != $library) {
            // Shared fields are loaded before a dashboard's own, so they may only use project fields and other shared fields.
            $check = Catalog::load($pid)->withCalcs($list);
            foreach ($list as $c) {
                $err = $check->get($c['name'])['error'] ?? null;
                if ($err) {
                    throw new UserFacingException('Shared calculated field "' . ($c['label'] ?: $c['name']) . '" can only use project fields and shared calculated fields listed above it. ' . $err);
                }
            }
            $this->writeJsonSetting($pid, self::SHARED_CALCS_KEY, $list);
        }
        return $list;
    }

    private function saveDashboard(int $pid, array $access, array $dash, string $baseUpdatedAt, bool $force, array $sharedSeen = []): array
    {
        $list = $this->loadDashboards($pid);
        $isNew = $dash['id'] === '';
        if ($isNew) {
            if (count($list) >= self::MAX_DASHBOARDS) {
                throw new UserFacingException('This project already has ' . self::MAX_DASHBOARDS . ' dashboards. Delete one first.');
            }
            $dash['id'] = Schema::newId();
        }
        // Validate calculated fields now so errors are reported on save, not later
        $catalog = Catalog::load($pid)->withCalcs($dash['calcs']);
        foreach ($dash['calcs'] as $calc) {
            $err = $catalog->get($calc['name'])['error'] ?? null;
            if ($err) {
                throw new UserFacingException('Calculated field "' . ($calc['label'] ?: $calc['name']) . '": ' . $err);
            }
        }

        $previous = null;
        $index = null;
        foreach ($list as $i => $d) {
            if (($d['id'] ?? '') === $dash['id']) {
                $previous = $d;
                $index = $i;
            }
        }
        if ($previous !== null && !$force && $baseUpdatedAt !== '' && ($previous['updatedAt'] ?? '') !== $baseUpdatedAt) {
            throw new ConflictException(($previous['updatedBy'] ?? 'Someone') . ' saved this dashboard at ' . ($previous['updatedAt'] ?? '?')
                . ', after you started editing. Save anyway and replace their changes?');
        }

        // Shared calculated fields live in the project library; the dashboard keeps only its own.
        $library = $this->storeSharedCalcs($pid, $dash, $sharedSeen);
        $dash['calcs'] = array_values(array_filter($dash['calcs'], fn ($c) => empty($c['shared'])));

        $dash['updatedAt'] = date('Y-m-d H:i:s');
        $dash['updatedBy'] = $access['username'];
        if ($index === null) {
            $list[] = $dash;
        } else {
            $list[$index] = $dash;
        }
        $this->writeJsonSetting($pid, self::STORE_KEY, array_values($list));

        if ($previous !== null) {
            $history = $this->readJsonSetting($pid, self::HISTORY_KEY);
            $versions = $history[$dash['id']] ?? [];
            array_unshift($versions, $previous);
            $history[$dash['id']] = array_slice($versions, 0, self::MAX_HISTORY);
            $this->writeJsonSetting($pid, self::HISTORY_KEY, $history);
        }
        $this->log($isNew ? 'Dashboard created' : 'Dashboard updated', ['dashboard_id' => $dash['id'], 'title' => $dash['title']]);
        return ['dashboard' => $this->withSharedCalcs($dash, $library)];
    }

    private function historyList(int $pid, string $id): array
    {
        $history = $this->readJsonSetting($pid, self::HISTORY_KEY);
        $out = [];
        foreach ($history[$id] ?? [] as $v) {
            if (is_array($v)) {
                $out[] = $v;
            }
        }
        return $out;
    }

    private function deleteDashboard(int $pid, string $id): void
    {
        $list = $this->loadDashboards($pid);
        $kept = array_values(array_filter($list, fn ($d) => ($d['id'] ?? '') !== $id));
        if (count($kept) === count($list)) {
            throw new UserFacingException('That dashboard no longer exists.');
        }
        $this->writeJsonSetting($pid, self::STORE_KEY, $kept);
        $history = $this->readJsonSetting($pid, self::HISTORY_KEY);
        unset($history[$id]);
        $this->writeJsonSetting($pid, self::HISTORY_KEY, $history);
        $this->log('Dashboard deleted', ['dashboard_id' => $id]);
    }

    /* ------------------------------------------------------------------ */
    /* Bootstrap                                                           */
    /* ------------------------------------------------------------------ */

    private function bootstrapData(int $pid, array $access): array
    {
        $c = Catalog::load($pid);
        $fields = [];
        foreach ($c->fields as $f) {
            if (!empty($f['isRecordId'])) {
                continue;
            }
            $fields[] = [
                'name' => $f['name'], 'label' => $f['label'], 'form' => $f['form'], 'kind' => $f['kind'], 'type' => $f['type'],
                'identifier' => $f['identifier'], 'choices' => $f['choices'], 'validation' => $f['validation'],
                'allowed' => $this->fieldAllowed($c, $access, $f['name']),
            ];
        }
        $groups = [];
        if ($access['groupId'] === null) {
            foreach ($c->groups as $g) {
                $groups[] = ['id' => $g['id'], 'label' => $g['label']];
            }
        }
        $events = array_values(array_map(fn ($e) => ['id' => $e['id'], 'label' => $e['label']], $c->events));
        $dashboards = [];
        $library = $this->loadSharedCalcs($pid);
        foreach ($this->loadDashboards($pid) as $d) {
            $clean = Schema::dashboard($d);
            $clean['id'] = (string)($d['id'] ?? '');
            $clean = $this->withSharedCalcs($clean, $library);
            $clean['updatedAt'] = (string)($d['updatedAt'] ?? '');
            $clean['updatedBy'] = (string)($d['updatedBy'] ?? '');
            if (!$access['canDesign']) {
                // Viewers don't need filter logic or formulas - only designers edit them.
                foreach ($clean['widgets'] as $i => $w) {
                    $clean['widgets'][$i]['filter'] = $w['filter'] !== '' ? '(filtered)' : '';
                    foreach ($w['steps'] as $j => $s) {
                        $clean['widgets'][$i]['steps'][$j]['filter'] = '';
                    }
                }
                foreach ($clean['calcs'] as $i => $calc) {
                    $clean['calcs'][$i]['expr'] = '';
                }
            }
            $dashboards[] = $clean;
        }
        return [
            'canDesign' => $access['canDesign'],
            'inGroup' => $access['groupId'] !== null ? ($c->groups[$access['groupId']]['label'] ?? 'your data access group') : null,
            'dashboards' => $dashboards,
            'sharedCalcs' => $access['canDesign'] ? $library : [],
            'fields' => $fields,
            'forms' => $c->forms,
            'groups' => $groups,
            'events' => $events,
            'longitudinal' => $c->longitudinal,
            'minCell' => $this->getMinCell($pid),
            'geoMaps' => array_map(fn ($g) => ['index' => $g['index'], 'name' => $g['name']], $this->geoMapList($pid)),
            'layers' => array_map([$this, 'publicLayer'], $this->loadLayers($pid)),
            'onlineMaps' => (bool)$this->getSystemSetting('allow-online-maps'),
        ];
    }

    /* ------------------------------------------------------------------ */
    /* Custom map boundaries                                               */
    /* ------------------------------------------------------------------ */

    /** @return array<int, array{index:int, name:string, edoc:int, key:string}> */
    private function geoMapList(int $pid): array
    {
        $out = [];
        try {
            foreach ($this->getSubSettings('geo-maps', $pid) ?: [] as $i => $g) {
                $edoc = (int)($g['geo-file'] ?? 0);
                if ($edoc > 0) {
                    $out[] = ['index' => (int)$i, 'name' => trim((string)($g['geo-name'] ?? '')) ?: 'Map ' . ($i + 1),
                        'edoc' => $edoc, 'key' => trim((string)($g['geo-key'] ?? ''))];
                }
            }
        } catch (\Throwable $e) {
            return [];
        }
        return $out;
    }

    private function geoJson(int $pid, int $index): array
    {
        foreach ($this->geoMapList($pid) as $g) {
            if ($g['index'] !== $index) {
                continue;
            }
            $attr = \REDCap::getFile($g['edoc']);
            $contents = is_array($attr) ? (string)($attr[2] ?? '') : '';
            if ($contents === '') {
                throw new UserFacingException('The boundary file for "' . $g['name'] . '" could not be read.');
            }
            // GeoJSON, KML, KMZ and CSV are all accepted here too
            $json = Layers::parse($contents, is_array($attr) ? (string)($attr[1] ?? 'file') : 'file');
            $key = $g['key'];
            if ($key === '') { // guess a sensible name property
                $props = $json['features'][0]['properties'] ?? [];
                foreach (['name', 'NAME', 'shapeName', 'ADM2_EN', 'ADM1_EN', 'district', 'DISTRICT', 'region'] as $k) {
                    if (array_key_exists($k, $props)) {
                        $key = $k;
                        break;
                    }
                }
            }
            return ['name' => $g['name'], 'key' => $key, 'geojson' => $json];
        }
        throw new UserFacingException('That map boundary file is no longer available.');
    }

    /* ------------------------------------------------------------------ */
    /* Uploaded map layers (KML, KMZ, GeoJSON, CSV)                        */
    /* ------------------------------------------------------------------ */

    private function loadLayers(int $pid): array
    {
        return array_values(array_filter($this->readJsonSetting($pid, self::LAYERS_KEY), fn ($l) => is_array($l) && !empty($l['id'])));
    }

    /** What the browser may see about a layer (no file ids). */
    public function publicLayer(array $l): array
    {
        return [
            'id' => (string)$l['id'], 'name' => (string)$l['name'], 'file' => (string)($l['file'] ?? ''),
            'points' => (int)($l['points'] ?? 0), 'lines' => (int)($l['lines'] ?? 0), 'areas' => (int)($l['areas'] ?? 0),
            'keys' => array_values(array_map('strval', $l['keys'] ?? [])), 'nameKey' => (string)($l['nameKey'] ?? ''),
            'uploadedBy' => (string)($l['uploadedBy'] ?? ''), 'uploadedAt' => (string)($l['uploadedAt'] ?? ''),
        ];
    }

    private function uploadLayer(int $pid, array $access, array $payload): array
    {
        $filename = basename(str_replace('\\', '/', (string)($payload['filename'] ?? 'layer')));
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        if (!in_array($ext, Layers::FORMATS, true)) {
            throw new UserFacingException('Upload a .kml, .kmz, .geojson, .json or .csv file.');
        }
        $data = base64_decode((string)($payload['data'] ?? ''), true);
        if ($data === false || $data === '') {
            throw new UserFacingException('The file could not be read. Please try again.');
        }
        $list = $this->loadLayers($pid);
        if (count($list) >= self::MAX_LAYERS) {
            throw new UserFacingException('This project already has ' . self::MAX_LAYERS . ' map layers. Delete one first.');
        }
        $fc = Layers::parse($data, $filename);
        $skipped = (int)($fc['skipped'] ?? 0);
        unset($fc['skipped']);
        $summary = Layers::summarize($fc);

        // Store the converted GeoJSON as a REDCap file in this project (edoc storage, like any upload)
        $tmp = $this->createTempFile();
        file_put_contents($tmp, json_encode($fc));
        $base = preg_replace('/[^A-Za-z0-9_.-]+/', '_', pathinfo($filename, PATHINFO_FILENAME)) ?: 'layer';
        $edoc = \REDCap::storeFile($tmp, $pid, 'dashboard_layer_' . $base . '.geojson');
        if (!is_numeric($edoc) || (int)$edoc <= 0) {
            throw new UserFacingException('The layer could not be saved to the project file storage.');
        }
        $name = trim(mb_substr(strip_tags((string)($payload['name'] ?? '')), 0, 80));
        $layer = [
            'id' => Schema::newId(),
            'name' => $name !== '' ? $name : $base,
            'file' => mb_substr($filename, 0, 120),
            'edoc' => (int)$edoc,
            'uploadedBy' => $access['username'],
            'uploadedAt' => date('Y-m-d H:i'),
        ] + $summary;
        $list[] = $layer;
        $this->writeJsonSetting($pid, self::LAYERS_KEY, $list);
        $this->log('Map layer uploaded', ['layer_id' => $layer['id'], 'name' => $layer['name'], 'features' => (string)$summary['features']]);
        return ['layer' => $this->publicLayer($layer), 'skipped' => $skipped];
    }

    private function deleteLayer(int $pid, string $id): void
    {
        $list = $this->loadLayers($pid);
        $kept = array_values(array_filter($list, fn ($l) => $l['id'] !== $id));
        if (count($kept) === count($list)) {
            throw new UserFacingException('That layer no longer exists.');
        }
        $this->writeJsonSetting($pid, self::LAYERS_KEY, $kept);
        $this->log('Map layer deleted', ['layer_id' => $id]);
    }

    private function layerGeoJson(int $pid, string $id): array
    {
        foreach ($this->loadLayers($pid) as $l) {
            if ($l['id'] !== $id) {
                continue;
            }
            $attr = \REDCap::getFile((int)$l['edoc']);
            $json = is_array($attr) ? json_decode((string)($attr[2] ?? ''), true) : null;
            if (!is_array($json)) {
                throw new UserFacingException('The file for map layer "' . $l['name'] . '" could not be read.');
            }
            return ['name' => $l['name'], 'key' => (string)($l['nameKey'] ?? ''), 'geojson' => $json];
        }
        throw new UserFacingException('That map layer is no longer available.');
    }

    /* ------------------------------------------------------------------ */
    /* Calculated field test                                               */
    /* ------------------------------------------------------------------ */

    private function testCalc(int $pid, array $access, array $payload): array
    {
        $calcs = Schema::calcs($payload['calcs'] ?? []);
        $name = (string)($payload['name'] ?? '');
        $c = Catalog::load($pid)->withCalcs($calcs);
        $f = $c->get($name);
        if ($f === null) {
            throw new UserFacingException('Give the calculation a name first.');
        }
        if (!empty($f['error'])) {
            return ['error' => $f['error']];
        }
        if (!$this->fieldAllowed($c, $access, $name)) {
            return ['error' => "You don't have access to a form this calculation uses."];
        }
        $scope = ['groups' => $access['groupId'] !== null ? [$access['groupId']] : null, 'events' => null];
        $rows = $this->fetchRows($pid, $c, [$name], '', $scope, []);
        $values = array_values(array_filter(array_column($rows, $name), fn ($v) => $v !== '' && $v !== null));
        $out = ['rows' => count($rows), 'filled' => count($values), 'kind' => $f['kind']];
        if ($f['kind'] === Catalog::KIND_NUMBER) {
            $nums = array_map('floatval', $values);
            if ($nums) {
                sort($nums);
                $out['min'] = $nums[0];
                $out['max'] = end($nums);
                $out['mean'] = array_sum($nums) / count($nums);
                $out['examples'] = array_slice(array_values(array_unique(array_map(fn ($v) => round($v, 3), $nums))), 0, 6);
            }
        } else {
            $counts = array_count_values(array_map('strval', $values));
            $out['categories'] = [];
            foreach ($f['choices'] as $code => $label) {
                $out['categories'][] = ['label' => $label, 'count' => $counts[(string)$code] ?? 0];
            }
        }
        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* Rendering                                                           */
    /* ------------------------------------------------------------------ */

    /** Serves a recent identical result from REDCap's temp folder, so many viewers don't each re-query. */
    private function renderCached(int $pid, array $access, array $dash, $filters, bool $fresh): array
    {
        $seconds = trim((string)$this->getProjectSetting('cache-seconds', $pid));
        $ttl = $seconds === '' ? 10 : min(3600, max(0, (int)$seconds));
        $dir = defined('APP_PATH_TEMP') ? (string)APP_PATH_TEMP : '';
        if ($ttl === 0 || $dir === '' || !is_dir($dir) || !is_writable($dir)) {
            return $this->renderDashboard($pid, $access, $dash, $filters);
        }
        $key = sha1(json_encode([$pid, $dash, $filters, $access['groupId'], $access['forms'] === null ? '*' : array_keys($access['forms']), $this->getMinCell($pid)]));
        $pattern = $dir . '*_chartstudio_' . $key . '.json';
        if (!$fresh) {
            foreach (glob($pattern) ?: [] as $file) {
                if (filemtime($file) >= time() - $ttl) {
                    $data = json_decode((string)file_get_contents($file), true);
                    if (is_array($data)) {
                        $data['cached'] = true;
                        return $data;
                    }
                }
            }
        }
        $data = $this->renderDashboard($pid, $access, $dash, $filters);
        foreach (glob($pattern) ?: [] as $file) {
            @unlink($file);
        }
        // The timestamp prefix lets REDCap's temp-folder cleanup remove old files.
        @file_put_contents($dir . date('YmdHis') . '_chartstudio_' . $key . '.json', json_encode($data));
        return $data;
    }

    private function renderDashboard(int $pid, array $access, array $dash, $filters): array
    {
        $filters = is_array($filters) ? $filters : [];
        $c = Catalog::load($pid)->withCalcs($dash['calcs'] ?? []);
        $minCell = $this->getMinCell($pid);
        $agg = new Aggregator($c, $minCell, fn ($name) => $this->fieldAllowed($c, $access, $name));
        $scope = $this->resolveScope($c, $access, $filters, $dash);
        $cross = !empty($dash['crossFilter']) ? $this->resolveCross($c, $access, $filters['cross'] ?? []) : [];

        $totalRows = $this->fetchRows($pid, $c, [], $scope['logic'], $scope, $cross);
        $total = count(array_unique(array_column($totalRows, $c->recordIdField)));
        $this->logicProbe = $totalRows ? [$pid, (string)$totalRows[0][$c->recordIdField]] : null;
        // Funnel/waterfall step counts by logic: [entries, records]. Steps repeated across charts are counted once,
        // and a step without its own logic is the dashboard total already counted here.
        $stepCounts = [self::combineLogic([(string)$scope['logic']]) => [count($totalRows), $total]];
        unset($totalRows);

        $results = [];
        $groups = []; // logic => ['fields' => [], 'widgets' => []]
        $stepWidgets = [];
        foreach ($dash['widgets'] as $w) {
            if ($w['type'] === 'text') {
                $results[$w['id']] = ['kind' => 'text'];
                continue;
            }
            $error = $agg->validate($w);
            if ($error === null) {
                $error = $this->checkLogic($c, $w['filter']);
            }
            if ($error === null && in_array($w['type'], ['funnel', 'waterfall'], true)) {
                foreach ($w['steps'] as $s) {
                    $error = $error ?? $this->checkLogic($c, $s['filter'], $s['label']);
                }
            }
            if ($error !== null) {
                $results[$w['id']] = ['kind' => 'error', 'message' => $error];
                continue;
            }
            $referenced = array_merge(Schema::widgetFields($w), Schema::logicFields($w['filter']));
            foreach ($w['steps'] as $s) {
                $referenced = array_merge($referenced, Schema::logicFields($s['filter']));
            }
            foreach ($referenced as $name) {
                if (!$this->fieldAllowed($c, $access, $name)) {
                    $results[$w['id']] = ['kind' => 'denied', 'message' => "You don't have access to the form this chart uses."];
                    continue 2;
                }
            }
            if (in_array($w['type'], ['funnel', 'waterfall'], true)) {
                $stepWidgets[] = $w;
                continue;
            }
            $logic = self::combineLogic([$scope['logic'], $w['filter']]);
            $groups[$logic]['widgets'][] = $w;
            $needed = Schema::widgetFields($w);
            if ($w['type'] === 'status') {
                foreach ($c->fields as $f) {
                    if (($f['type'] ?? '') === 'status' && $this->fieldAllowed($c, $access, $f['name'])) {
                        $needed[] = $f['name'];
                    }
                }
            }
            foreach ($needed as $name) {
                $groups[$logic]['fields'][$name] = true;
            }
        }

        foreach ($groups as $logic => $g) {
            try {
                $rows = $this->fetchRows($pid, $c, array_keys($g['fields'] ?? []), (string)$logic, $scope, $cross);
            } catch (\Throwable $e) {
                $rows = null;
            }
            foreach ($g['widgets'] as $w) {
                if ($rows === null) {
                    $results[$w['id']] = ['kind' => 'error', 'message' => 'The data for this chart could not be loaded. Check its filter logic.'];
                    continue;
                }
                try {
                    $results[$w['id']] = $agg->compute($w, $rows, $total);
                } catch (UserFacingException $e) {
                    $results[$w['id']] = ['kind' => 'error', 'message' => $e->getMessage()];
                }
            }
            unset($rows);
        }

        // Fast path: steps whose logic only compares choice codes ([field] = "code", <>, and/or, brackets) are
        // counted in memory from one data fetch, instead of one REDCap filter-logic pass per step.
        $fast = [];
        $fastFields = [];
        foreach ($stepWidgets as $w) {
            foreach ($w['steps'] as $s) {
                $own = (string)self::combineLogic([$w['filter'], $s['filter']]);
                if ($own !== '' && !array_key_exists($own, $fast)) {
                    $fast[$own] = $this->simpleChoiceLogic($c, $own, $fastFields);
                }
            }
        }
        $fast = array_filter($fast);
        if ($fast) {
            try {
                $base = $this->fetchRows($pid, $c, array_keys($fastFields), (string)$scope['logic'], $scope, $cross);
                foreach ($fast as $own => $test) {
                    $hit = array_filter($base, $test);
                    $stepCounts[(string)self::combineLogic([$scope['logic'], $own])] = [count($hit), count(array_unique(array_column($hit, $c->recordIdField)))];
                }
            } catch (\Throwable $e) {
                // fall back to REDCap filter logic below
            }
            unset($base, $hit);
        }

        foreach ($stepWidgets as $w) {
            $counts = [];
            try {
                foreach ($w['steps'] as $s) {
                    $logic = (string)self::combineLogic([$scope['logic'], $w['filter'], $s['filter']]);
                    if (!isset($stepCounts[$logic])) {
                        $rows = $this->fetchRows($pid, $c, [], $logic, $scope, $cross);
                        $stepCounts[$logic] = [count($rows), count(array_unique(array_column($rows, $c->recordIdField)))];
                        unset($rows);
                    }
                    $counts[] = $stepCounts[$logic][$w['unit'] === 'rows' ? 0 : 1];
                }
                $results[$w['id']] = $agg->steps($w, $counts);
            } catch (\Throwable $e) {
                $results[$w['id']] = ['kind' => 'error', 'message' => 'One of the steps could not be counted. Check its logic.'];
            }
        }

        $shownTotal = ($minCell > 1 && $total > 0 && $total < $minCell) ? null : $total;
        return [
            'widgets' => $results,
            'total' => $shownTotal,
            'minCell' => $minCell,
            'cross' => array_map(fn ($x) => ['field' => $x['field'], 'code' => $x['code']], $cross),
            'generatedAt' => date('c'),
        ];
    }

    /**
     * Turns the viewer's filter choices into getData() arguments. Users in a data access group
     * are always limited to their own group, whatever the browser sends.
     */
    private function resolveScope(Catalog $c, array $access, array $filters, array $dash): array
    {
        $scope = ['groups' => null, 'events' => null, 'logic' => ''];
        if ($access['groupId'] !== null) {
            $scope['groups'] = [$access['groupId']];
        } elseif (!empty($dash['dagFilter']) && isset($filters['dag']) && $filters['dag'] !== '') {
            $gid = (int)$filters['dag'];
            if (isset($c->groups[$gid])) {
                $scope['groups'] = [$gid];
            }
        }
        if ($c->longitudinal && !empty($dash['eventFilter']) && isset($filters['event']) && $filters['event'] !== '') {
            $eid = (int)$filters['event'];
            if (isset($c->events[$eid])) {
                $scope['events'] = [$eid];
            }
        }
        $allowedDates = array_values(array_unique(array_filter(array_merge([(string)($dash['dateFilterField'] ?? '')], $dash['dateFilterFields'] ?? []))));
        $df = $allowedDates[0] ?? '';
        if (isset($filters['dateField']) && in_array((string)$filters['dateField'], $allowedDates, true)) {
            $df = (string)$filters['dateField'];
        }
        $field = $df !== '' ? $c->get($df) : null;
        if ($field !== null && $field['kind'] === Catalog::KIND_DATE && !$c->isCalc($df) && $this->fieldAllowed($c, $access, $df)) {
            $parts = [];
            $from = self::validDate($filters['from'] ?? '');
            $to = self::validDate($filters['to'] ?? '');
            if ($from !== null) {
                $parts[] = '[' . $df . '] >= "' . $from . '"';
            }
            if ($to !== null) {
                $next = (new \DateTimeImmutable($to))->modify('+1 day')->format('Y-m-d');
                $parts[] = '[' . $df . '] <> "" and [' . $df . '] < "' . $next . '"';
            }
            $scope['logic'] = implode(' and ', $parts);
        }
        return $scope;
    }

    /**
     * Click-to-filter selections: [{field, code}]. Only category fields (and calculated categories)
     * the viewer may see, with codes the field actually has, are accepted.
     */
    private function resolveCross(Catalog $c, array $access, $list): array
    {
        $out = [];
        if (!is_array($list)) {
            return [];
        }
        foreach (array_slice($list, 0, self::MAX_CROSS_FILTERS) as $x) {
            $name = Schema::fieldName($x['field'] ?? '');
            $code = is_scalar($x['code'] ?? null) ? mb_substr((string)$x['code'], 0, 100) : '';
            $f = $name !== '' ? $c->get($name) : null;
            if ($f === null || $code === '' || !empty($f['error']) || !$this->fieldAllowed($c, $access, $name)) {
                continue;
            }
            if (!in_array($f['kind'], [Catalog::KIND_CATEGORY, Catalog::KIND_MULTI, Catalog::KIND_TEXT], true)) {
                continue;
            }
            if ($f['kind'] !== Catalog::KIND_TEXT && !array_key_exists($code, $f['choices'])) {
                continue;
            }
            $out[] = ['field' => $name, 'code' => $code, 'kind' => $f['kind']];
        }
        return $out;
    }

    /** @return array<int, array<string, mixed>> */
    private function fetchRows(int $pid, Catalog $c, array $fields, string $logic, array $scope, array $cross): array
    {
        $want = array_merge($fields, array_column($cross, 'field'));
        [$real, $calcs] = $c->expand($want);
        $request = [$c->recordIdField];
        $needDag = false;
        foreach ($real as $name) {
            if ($name === Catalog::DAG_FIELD) {
                $needDag = true;
            } elseif ($c->isRequestable($name)) {
                $request[] = $name;
            }
        }
        $params = [
            'project_id' => $pid,
            'return_format' => 'json-array',
            'fields' => array_values(array_unique($request)),
            'exportDataAccessGroups' => $needDag,
        ];
        if ($scope['groups'] !== null) {
            $params['groups'] = $scope['groups'];
        }
        if ($scope['events'] !== null) {
            $params['events'] = $scope['events'];
        }
        if ($logic !== '') {
            $params['filterLogic'] = $logic;
        }
        $rows = \REDCap::getData($params);
        if (!is_array($rows)) {
            throw new UserFacingException('The data could not be loaded.');
        }
        Calcs::apply($rows, $c, $calcs);
        return $cross ? $this->applyCross($rows, $c, $cross) : $rows;
    }

    /** Keeps whole records that match every click-to-filter selection (events are filtered row by row). */
    private function applyCross(array $rows, Catalog $c, array $cross): array
    {
        $rid = $c->recordIdField;
        foreach ($cross as $x) {
            $f = $c->get($x['field']);
            $match = function (array $r) use ($f, $x) {
                if ($f['kind'] === Catalog::KIND_MULTI) {
                    return (string)($r[Catalog::checkboxColumn($f['name'], $x['code'])] ?? '') === '1';
                }
                return trim((string)($r[$f['name']] ?? '')) === $x['code'];
            };
            if ($x['field'] === Catalog::EVENT_FIELD) {
                $rows = array_values(array_filter($rows, $match));
                continue;
            }
            $keep = [];
            foreach ($rows as $r) {
                if ($match($r)) {
                    $keep[(string)$r[$rid]] = true;
                }
            }
            $rows = array_values(array_filter($rows, fn ($r) => isset($keep[(string)$r[$rid]])));
        }
        return $rows;
    }

    /**
     * REDCap silently ignores logic it cannot parse, which would show unfiltered numbers
     * under a "filtered" chart. Catch that here and say so instead.
     */
    private function checkLogic(Catalog $c, string $logic, string $where = ''): ?string
    {
        if ($logic === '') {
            return null;
        }
        $prefix = $where !== '' ? "Step \"$where\": " : '';
        // REDCap::evaluateLogic() returns NULL when the logic is not syntactically valid (the probe record exists).
        if ($this->logicProbe !== null && \REDCap::evaluateLogic($logic, $this->logicProbe[0], $this->logicProbe[1]) === null) {
            return $prefix . 'The filter logic is not valid REDCap logic. Check it in the chart settings.';
        }
        $eventNames = array_column($c->events, 'unique');
        foreach (Schema::logicFields($logic) as $name) {
            if ($c->isCalc($name)) {
                return $prefix . "[$name] is a calculated field. Use it in the chart, or click a bar to filter by it - REDCap filter logic can only use project fields.";
            }
            if ($c->get($name) === null && $name !== $c->recordIdField && !in_array($name, $eventNames, true)) {
                return $prefix . "The filter uses [$name], which is not a field in this project.";
            }
        }
        return null;
    }

    /**
     * Turns logic made only of choice-code comparisons - [field] = "code" or [field] <> "code", joined with
     * and/or and brackets - into a row test. Choice fields hold their raw codes, so an exact string comparison
     * gives the same answer as REDCap. Returns null for anything else (numbers, dates, functions, checkboxes,
     * event prefixes...), which is then left to REDCap's own filter logic. Adds the fields used to $fields.
     */
    private function simpleChoiceLogic(Catalog $c, string $logic, array &$fields): ?callable
    {
        // Only for single-event projects without repeating forms: one row per record, so nothing to interpret.
        if ($c->longitudinal || $c->repeating) {
            return null;
        }
        $re = '/\G\s*(?:(\()|(\))|\b(and|or)\b|\[([a-z][a-z0-9_]*)\]\s*(=|<>|!=)\s*(?:"([^"]*)"|\'([^\']*)\'))/iu';
        $tokens = [];
        $pos = 0;
        $len = strlen($logic);
        while ($pos < $len) {
            if (trim(substr($logic, $pos)) === '') {
                break;
            }
            if (!preg_match($re, $logic, $m, 0, $pos) || $m[0] === '') {
                return null;
            }
            $pos += strlen($m[0]);
            if (($m[1] ?? '') !== '') {
                $tokens[] = ['('];
            } elseif (($m[2] ?? '') !== '') {
                $tokens[] = [')'];
            } elseif (($m[3] ?? '') !== '') {
                $tokens[] = [strtolower($m[3])];
            } else {
                $name = strtolower($m[4]);
                $f = $c->get($name);
                if ($f === null || $f['kind'] !== Catalog::KIND_CATEGORY || $c->isCalc($name) || !$c->isRequestable($name)) {
                    return null;
                }
                $value = ($m[6] ?? '') !== '' || !isset($m[7]) ? (string)($m[6] ?? '') : (string)$m[7];
                $tokens[] = ['cmp', $name, $m[5] === '=', $value];
            }
        }
        $i = 0;
        $parseOr = null;
        $parseAtom = function () use (&$tokens, &$i, &$parseOr): ?callable {
            $t = $tokens[$i] ?? null;
            if ($t === null) {
                return null;
            }
            if ($t[0] === '(') {
                $i++;
                $inner = $parseOr();
                if ($inner === null || ($tokens[$i][0] ?? '') !== ')') {
                    return null;
                }
                $i++;
                return $inner;
            }
            if ($t[0] !== 'cmp') {
                return null;
            }
            $i++;
            [, $name, $equals, $value] = $t;
            return fn (array $r): bool => ((string)($r[$name] ?? '') === $value) === $equals;
        };
        $parseAnd = function () use (&$tokens, &$i, $parseAtom): ?callable {
            $left = $parseAtom();
            while ($left !== null && ($tokens[$i][0] ?? '') === 'and') {
                $i++;
                $right = $parseAtom();
                if ($right === null) {
                    return null;
                }
                $l = $left;
                $left = fn (array $r): bool => $l($r) && $right($r);
            }
            return $left;
        };
        $parseOr = function () use (&$tokens, &$i, $parseAnd): ?callable {
            $left = $parseAnd();
            while ($left !== null && ($tokens[$i][0] ?? '') === 'or') {
                $i++;
                $right = $parseAnd();
                if ($right === null) {
                    return null;
                }
                $l = $left;
                $left = fn (array $r): bool => $l($r) || $right($r);
            }
            return $left;
        };
        $test = $parseOr();
        if ($test === null || $i !== count($tokens)) {
            return null;
        }
        foreach ($tokens as $t) {
            if ($t[0] === 'cmp') {
                $fields[$t[1]] = true;
            }
        }
        return $test;
    }

    private static function combineLogic(array $parts): string
    {
        $parts = array_values(array_filter(array_map('trim', $parts), fn ($p) => $p !== ''));
        if (count($parts) <= 1) {
            return $parts[0] ?? '';
        }
        return implode(' and ', array_map(fn ($p) => '(' . $p . ')', $parts));
    }

    private static function validDate($v): ?string
    {
        if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) {
            return null;
        }
        return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) ? $v : null;
    }
}
