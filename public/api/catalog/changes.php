<?php
/*
 * GET /api/catalog/changes.php?since=<version>
 *   -> 200 { "version": <newest version>, "products": [ ...changed entries... ] }
 *
 * What changed since the version a phone has: entries in the catalogue file
 * newer than it, plus edits made in Firestore after the file was built. The
 * Firestore part is fetched at most once every 30 seconds for everyone (kept
 * in dashit-data), and the answer may be cached by the CDN for 30 seconds, so
 * however many phones ask, Firestore is read about twice a minute.
 */

require __DIR__ . '/_catalog.php';

header('Access-Control-Allow-Origin: *');
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    dashit_respond(405, ['error' => 'Use GET.']);
}
dashit_rate_limit('catalog-changes', 600);

$since = filter_var($_GET['since'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
if ($since === false || $since === null) {
    dashit_respond(400, ['error' => 'Which version?']);
}
// If the cron job has stopped, the shop's own visitors keep the file current.
dashit_catalog_refresh_if_stale();
$file = dashit_catalog_read();
if ($file === null) {
    // No file yet (the cron hasn't run): the phone keeps what it has.
    dashit_respond(503, ['error' => 'The catalogue is being prepared.']);
}
$fileVersion = (int) $file['version'];

$byId = [];
if ($since < $fileVersion) {
    foreach ($file['products'] as $entry) {
        if ((int) ($entry['updatedAt'] ?? 0) > $since) $byId[$entry['id']] = $entry;
    }
}

// Edits newer than the file, shared by everyone for 5 seconds on disk without
// stacking CDN/browser caching on top. A 1-read `dashit_catalog_newest` check
// skips querying updated product docs when nothing changed since the last check.
$cache = dashit_private_dir('dashit-data') . '/catalog-live.json';
$live = is_file($cache) ? json_decode((string) file_get_contents($cache), true) : null;
$fresh = is_array($live) && ($live['fileVersion'] ?? -1) === $fileVersion && time() - (int) ($live['at'] ?? 0) < 5;
if (!$fresh) {
    $lock = @fopen("$cache.lock", 'c');
    if ($lock !== false && flock($lock, LOCK_EX)) {
        $live = is_file($cache) ? json_decode((string) file_get_contents($cache), true) : null;
        $sameFile = is_array($live) && ($live['fileVersion'] ?? -1) === $fileVersion;
        $fresh = $sameFile && time() - (int) ($live['at'] ?? 0) < 5;
        if (!$fresh) {
            $account = dashit_firebase_service_account();
            $cachedProducts = $sameFile && is_array($live['products'] ?? null) ? $live['products'] : [];
            $cachedVersion = $sameFile ? max($fileVersion, (int) ($live['version'] ?? $fileVersion)) : $fileVersion;
            $newest = $account === null ? null : dashit_catalog_newest($account);

            if ($sameFile && $newest !== null && $newest <= $cachedVersion) {
                $live = [
                    'fileVersion' => $fileVersion,
                    'version' => $cachedVersion,
                    'at' => time(),
                    'products' => $cachedProducts,
                ];
            } else {
                $cursor = $sameFile ? $cachedVersion : $fileVersion;
                $changed = $account === null ? null : dashit_catalog_changed_since($account, $cursor, 500);
                if ($changed !== null) {
                    $mergedById = [];
                    foreach ($cachedProducts as $entry) {
                        if (isset($entry['id'])) $mergedById[$entry['id']] = $entry;
                    }
                    foreach ($changed as $entry) {
                        if (isset($entry['id'])) $mergedById[$entry['id']] = $entry;
                    }
                    $cachedProducts = array_values($mergedById);
                }
                $liveVersion = max($fileVersion, $cachedVersion, (int) ($newest ?? 0));
                foreach ($cachedProducts as $entry) {
                    $liveVersion = max($liveVersion, (int) ($entry['updatedAt'] ?? 0));
                }
                $live = [
                    'fileVersion' => $fileVersion,
                    'version' => $liveVersion,
                    'at' => time(),
                    'products' => $cachedProducts,
                ];
            }
            @mkdir(dirname($cache), 0700, true);
            file_put_contents("$cache.tmp", json_encode($live, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
            rename("$cache.tmp", $cache);
        }
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
foreach (($live['products'] ?? []) as $entry) {
    if ((int) ($entry['updatedAt'] ?? 0) > $since) $byId[$entry['id']] = $entry;
}

$version = max($since, $fileVersion);
foreach ($byId as $entry) $version = max($version, (int) ($entry['updatedAt'] ?? 0));

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
echo json_encode(['version' => $version, 'products' => array_values($byId)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
