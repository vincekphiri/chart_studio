<?php
namespace ChartStudio\ChartStudioExternalModule;

/**
 * Reference map layers uploaded by designers: boundaries (e.g. a district or catchment areas)
 * and points (e.g. health facilities). Accepts GeoJSON, KML, KMZ and CSV, and converts all of
 * them to one GeoJSON FeatureCollection that the charts can draw.
 *
 * Layers are reference data, not project records, so they are shown to every dashboard viewer.
 */
class Layers
{
    public const MAX_BYTES = 20 * 1024 * 1024;
    public const MAX_FEATURES = 25000;
    public const FORMATS = ['geojson', 'json', 'kml', 'kmz', 'csv', 'txt'];

    /** Converts an uploaded file into a GeoJSON FeatureCollection. */
    public static function parse(string $contents, string $filename): array
    {
        if ($contents === '') {
            throw new UserFacingException('The file is empty.');
        }
        if (strlen($contents) > self::MAX_BYTES) {
            throw new UserFacingException('The file is larger than ' . (self::MAX_BYTES / 1024 / 1024) . ' MB.');
        }
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        if ($ext === 'kmz' || substr($contents, 0, 2) === 'PK') {
            $fc = self::fromKml(self::kmlFromKmz($contents));
        } elseif ($ext === 'kml' || preg_match('/^\s*(<\?xml|<kml)/i', $contents)) {
            $fc = self::fromKml($contents);
        } elseif ($ext === 'csv' || $ext === 'txt') {
            $fc = self::fromCsv($contents);
        } else {
            $fc = self::fromGeoJson($contents);
        }
        if (!$fc['features']) {
            throw new UserFacingException('No points, lines or areas with valid coordinates were found in the file.');
        }
        if (count($fc['features']) > self::MAX_FEATURES) {
            throw new UserFacingException('The file has more than ' . self::MAX_FEATURES . ' features. Please simplify it first.');
        }
        return $fc;
    }

    /** Counts, property names, a likely "name" property and the bounding box of a layer. */
    public static function summarize(array $fc): array
    {
        $counts = ['points' => 0, 'lines' => 0, 'areas' => 0];
        $keys = [];
        $box = [INF, INF, -INF, -INF];
        foreach ($fc['features'] as $f) {
            $type = $f['geometry']['type'] ?? '';
            if (strpos($type, 'Point') !== false) {
                $counts['points']++;
            } elseif (strpos($type, 'LineString') !== false) {
                $counts['lines']++;
            } elseif (strpos($type, 'Polygon') !== false) {
                $counts['areas']++;
            }
            foreach (array_keys($f['properties'] ?? []) as $k) {
                $keys[(string)$k] = true;
            }
            self::extend($box, $f['geometry']['coordinates'] ?? []);
        }
        $keys = array_slice(array_keys($keys), 0, 60);
        $nameKey = '';
        foreach (['name', 'Name', 'NAME', 'shapeName', 'facility', 'Facility', 'facility_name', 'title', 'label', 'district', 'DISTRICT', 'ADM2_EN', 'ADM1_EN', 'id'] as $k) {
            if (in_array($k, $keys, true)) {
                $nameKey = $k;
                break;
            }
        }
        return $counts + ['features' => count($fc['features']), 'keys' => $keys, 'nameKey' => $nameKey ?: ($keys[0] ?? ''),
            'bbox' => is_finite($box[0]) ? array_map(fn ($v) => round($v, 5), $box) : null];
    }

    private static function extend(array &$box, $coords): void
    {
        if (!is_array($coords) || !$coords) {
            return;
        }
        if (is_numeric($coords[0] ?? null) && is_numeric($coords[1] ?? null)) {
            $box[0] = min($box[0], (float)$coords[0]);
            $box[1] = min($box[1], (float)$coords[1]);
            $box[2] = max($box[2], (float)$coords[0]);
            $box[3] = max($box[3], (float)$coords[1]);
            return;
        }
        foreach ($coords as $c) {
            self::extend($box, $c);
        }
    }

    /* ------------------------------------------------------------------ */
    /* GeoJSON                                                             */
    /* ------------------------------------------------------------------ */

    private static function fromGeoJson(string $contents): array
    {
        $json = json_decode($contents, true);
        if (!is_array($json)) {
            throw new UserFacingException('The file is not valid GeoJSON, KML or CSV.');
        }
        $features = [];
        $add = function ($geometry, $props) use (&$features) {
            $g = self::cleanGeometry($geometry);
            if ($g !== null) {
                $features[] = ['type' => 'Feature', 'properties' => self::cleanProps($props), 'geometry' => $g];
            }
        };
        switch ($json['type'] ?? '') {
            case 'FeatureCollection':
                foreach ($json['features'] ?? [] as $f) {
                    if (is_array($f)) {
                        $add($f['geometry'] ?? null, $f['properties'] ?? []);
                    }
                }
                break;
            case 'Feature':
                $add($json['geometry'] ?? null, $json['properties'] ?? []);
                break;
            default:
                $add($json, []);
        }
        return ['type' => 'FeatureCollection', 'features' => $features];
    }

    private static function cleanGeometry($g): ?array
    {
        if (!is_array($g)) {
            return null;
        }
        $type = (string)($g['type'] ?? '');
        $depth = ['Point' => 1, 'MultiPoint' => 2, 'LineString' => 2, 'MultiLineString' => 3, 'Polygon' => 3, 'MultiPolygon' => 4][$type] ?? 0;
        if ($depth === 0 || !isset($g['coordinates'])) {
            return null;
        }
        $coords = self::cleanCoords($g['coordinates'], $depth);
        return $coords === null ? null : ['type' => $type, 'coordinates' => $coords];
    }

    /** Keeps only numeric [lon, lat] pairs in valid ranges, at the expected nesting depth. */
    private static function cleanCoords($c, int $depth)
    {
        if (!is_array($c)) {
            return null;
        }
        if ($depth === 1) {
            $lon = $c[0] ?? null;
            $lat = $c[1] ?? null;
            if (!is_numeric($lon) || !is_numeric($lat) || abs((float)$lat) > 90 || abs((float)$lon) > 180) {
                return null;
            }
            return [round((float)$lon, 6), round((float)$lat, 6)];
        }
        $out = [];
        foreach ($c as $child) {
            $v = self::cleanCoords($child, $depth - 1);
            if ($v !== null) {
                $out[] = $v;
            }
        }
        return $out ? $out : null;
    }

    private static function cleanProps($props): array
    {
        $out = [];
        if (!is_array($props)) {
            return $out;
        }
        foreach (array_slice($props, 0, 60, true) as $k => $v) {
            if (is_scalar($v) || $v === null) {
                $out[mb_substr((string)$k, 0, 60)] = is_string($v) ? mb_substr(trim(strip_tags($v)), 0, 300) : $v;
            }
        }
        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* KML / KMZ                                                           */
    /* ------------------------------------------------------------------ */

    private static function kmlFromKmz(string $contents): string
    {
        if (!class_exists('\ZipArchive')) {
            throw new UserFacingException('KMZ files are not supported on this server. Save the map as KML instead.');
        }
        $tmp = tempnam(sys_get_temp_dir(), 'dskmz');
        file_put_contents($tmp, $contents);
        $zip = new \ZipArchive();
        try {
            if ($zip->open($tmp) !== true) {
                throw new UserFacingException('The KMZ file could not be opened.');
            }
            for ($i = 0; $i < $zip->numFiles; $i++) {
                $name = (string)$zip->getNameIndex($i);
                $stat = $zip->statIndex($i);
                if (strtolower(pathinfo($name, PATHINFO_EXTENSION)) === 'kml' && ($stat['size'] ?? 0) <= self::MAX_BYTES * 3) {
                    $kml = (string)$zip->getFromIndex($i);
                    $zip->close();
                    return $kml;
                }
            }
            $zip->close();
        } finally {
            @unlink($tmp);
        }
        throw new UserFacingException('The KMZ file does not contain a KML document.');
    }

    private static function fromKml(string $contents): array
    {
        if (preg_match('/<!DOCTYPE|<!ENTITY/i', $contents)) {
            throw new UserFacingException('The KML file contains a DOCTYPE, which is not allowed.');
        }
        $prev = libxml_use_internal_errors(true);
        // LIBXML_NONET: never fetch anything over the network; entities are not substituted.
        $xml = simplexml_load_string($contents, \SimpleXMLElement::class, LIBXML_NONET | LIBXML_COMPACT);
        libxml_clear_errors();
        libxml_use_internal_errors($prev);
        if ($xml === false) {
            throw new UserFacingException('The KML file could not be read.');
        }
        $features = [];
        // Namespace-agnostic: find every Placemark at any depth
        foreach ($xml->xpath('//*[local-name()="Placemark"]') ?: [] as $pm) {
            $props = [];
            $name = self::child($pm, 'name');
            if ($name !== null) {
                $props['name'] = trim((string)$name);
            }
            $desc = self::child($pm, 'description');
            if ($desc !== null && trim(strip_tags((string)$desc)) !== '') {
                $props['description'] = mb_substr(trim(strip_tags((string)$desc)), 0, 300);
            }
            foreach ($pm->xpath('.//*[local-name()="Data"]') ?: [] as $d) {
                $k = (string)$d['name'];
                $v = self::child($d, 'value');
                if ($k !== '' && $v !== null) {
                    $props[$k] = trim((string)$v);
                }
            }
            foreach ($pm->xpath('.//*[local-name()="SimpleData"]') ?: [] as $d) {
                $k = (string)$d['name'];
                if ($k !== '') {
                    $props[$k] = trim((string)$d);
                }
            }
            foreach (self::kmlGeometries($pm) as $g) {
                $features[] = ['type' => 'Feature', 'properties' => self::cleanProps($props), 'geometry' => $g];
                if (count($features) > self::MAX_FEATURES) {
                    break 2;
                }
            }
        }
        return ['type' => 'FeatureCollection', 'features' => $features];
    }

    private static function child(\SimpleXMLElement $el, string $name): ?\SimpleXMLElement
    {
        $r = $el->xpath('./*[local-name()="' . $name . '"]');
        return $r ? $r[0] : null;
    }

    /** @return array<int, array> GeoJSON geometries found in a Placemark (MultiGeometry is flattened). */
    private static function kmlGeometries(\SimpleXMLElement $pm): array
    {
        $out = [];
        foreach ($pm->xpath('.//*[local-name()="Point"]') ?: [] as $p) {
            $c = self::kmlCoords((string)(self::child($p, 'coordinates') ?? ''));
            if ($c) {
                $out[] = ['type' => 'Point', 'coordinates' => $c[0]];
            }
        }
        foreach ($pm->xpath('.//*[local-name()="LineString"]') ?: [] as $l) {
            $c = self::kmlCoords((string)(self::child($l, 'coordinates') ?? ''));
            if (count($c) >= 2) {
                $out[] = ['type' => 'LineString', 'coordinates' => $c];
            }
        }
        foreach ($pm->xpath('.//*[local-name()="Polygon"]') ?: [] as $poly) {
            $rings = [];
            foreach (['outerBoundaryIs', 'innerBoundaryIs'] as $which) {
                foreach ($poly->xpath('./*[local-name()="' . $which . '"]//*[local-name()="coordinates"]') ?: [] as $coords) {
                    $ring = self::kmlCoords((string)$coords);
                    if (count($ring) >= 4) {
                        $rings[] = $ring;
                    }
                }
            }
            if ($rings) {
                $out[] = ['type' => 'Polygon', 'coordinates' => $rings];
            }
        }
        return $out;
    }

    /** "lon,lat[,alt] lon,lat[,alt] ..." -> [[lon, lat], ...] */
    private static function kmlCoords(string $s): array
    {
        $out = [];
        foreach (preg_split('/\s+/', trim($s)) ?: [] as $tuple) {
            $p = explode(',', $tuple);
            if (count($p) >= 2 && is_numeric($p[0]) && is_numeric($p[1]) && abs((float)$p[1]) <= 90 && abs((float)$p[0]) <= 180) {
                $out[] = [round((float)$p[0], 6), round((float)$p[1], 6)];
            }
        }
        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* CSV (points)                                                        */
    /* ------------------------------------------------------------------ */

    private static function fromCsv(string $contents): array
    {
        $contents = preg_replace('/^\xEF\xBB\xBF/', '', $contents) ?? $contents; // strip BOM
        $firstLine = strtok($contents, "\r\n") ?: '';
        $delims = [',' => substr_count($firstLine, ','), ';' => substr_count($firstLine, ';'), "\t" => substr_count($firstLine, "\t")];
        arsort($delims);
        $delim = (string)array_key_first($delims);

        $fh = fopen('php://memory', 'r+');
        fwrite($fh, $contents);
        rewind($fh);
        $header = fgetcsv($fh, 0, $delim, '"', '\\');
        if (!$header) {
            throw new UserFacingException('The CSV file has no header row.');
        }
        $header = array_map(fn ($h) => mb_substr(trim((string)$h), 0, 60), $header);
        $lower = array_map('strtolower', $header);
        $find = function (array $names) use ($lower) {
            foreach ($names as $n) {
                $i = array_search($n, $lower, true);
                if ($i !== false) {
                    return $i;
                }
            }
            return null;
        };
        $latI = $find(['latitude', 'lat', 'gps_lat', 'y', 'lat_dd', 'latitude_dd', 'gps_latitude']);
        $lonI = $find(['longitude', 'lon', 'lng', 'long', 'gps_lon', 'gps_long', 'x', 'lon_dd', 'longitude_dd', 'gps_longitude']);
        if ($latI === null || $lonI === null) {
            fclose($fh);
            throw new UserFacingException('The CSV needs latitude and longitude columns (for example "latitude" and "longitude"). Found: ' . implode(', ', array_slice($header, 0, 12)));
        }
        $features = [];
        $skipped = 0;
        while (($row = fgetcsv($fh, 0, $delim, '"', '\\')) !== false) {
            if ($row === [null] || count($row) < 2) {
                continue;
            }
            $lat = str_replace(',', '.', trim((string)($row[$latI] ?? '')));
            $lon = str_replace(',', '.', trim((string)($row[$lonI] ?? '')));
            if (!is_numeric($lat) || !is_numeric($lon) || abs((float)$lat) > 90 || abs((float)$lon) > 180) {
                $skipped++;
                continue;
            }
            $props = [];
            foreach ($header as $i => $h) {
                if ($i !== $latI && $i !== $lonI && $h !== '') {
                    $props[$h] = mb_substr(trim((string)($row[$i] ?? '')), 0, 300);
                }
            }
            $features[] = ['type' => 'Feature', 'properties' => $props,
                'geometry' => ['type' => 'Point', 'coordinates' => [round((float)$lon, 6), round((float)$lat, 6)]]];
            if (count($features) > self::MAX_FEATURES) {
                break;
            }
        }
        fclose($fh);
        return ['type' => 'FeatureCollection', 'features' => $features, 'skipped' => $skipped];
    }
}
