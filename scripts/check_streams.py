#!/usr/bin/env python3
"""Probe streams for Moldova, Russia and Romania; publish only verified HTTPS audio URLs."""
import json
import time
import urllib.request
import subprocess
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

# Use concrete Radio Browser mirrors only; avoid the unstable all.* DNS balancer.
API_HOSTS = [
    "https://de1.api.radio-browser.info",
    "https://nl1.api.radio-browser.info",
    "https://at1.api.radio-browser.info",
]
COUNTRIES = {"Moldova": "MD", "Russia": "RU", "Romania": "RO"}
OUT = Path("station-status.json")
USER_AGENT = "SolomudRadioHealthCheck/2.1"
MIRROR_ATTEMPTS = 2
COUNTRY_PAUSE_SECONDS = 0.75


def load_previous_report():
    try:
        data = json.loads(OUT.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("stations"), dict):
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return {"stations": {}, "countries": {}}


def get_stations(code):
    """Fetch a country list by trying each fixed mirror with bounded retries."""
    errors = []
    for host in API_HOSTS:
        for attempt in range(MIRROR_ATTEMPTS):
            try:
                req = urllib.request.Request(
                    f"{host}/json/stations/bycountrycodeexact/{code}?hidebroken=true&limit=1000",
                    headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
                )
                with urllib.request.urlopen(req, timeout=20) as response:
                    rows = json.loads(response.read().decode("utf-8"))
                if isinstance(rows, list) and rows:
                    return rows
                errors.append(f"{host}: empty/invalid list")
            except Exception as exc:
                errors.append(f"{host}: {type(exc).__name__}: {exc}")
            if attempt + 1 < MIRROR_ATTEMPTS:
                time.sleep(1.0)
        # Brief pause before moving to the next mirror.
        time.sleep(1.0)
    raise RuntimeError(f"Radio Browser API unavailable for {code}: {'; '.join(errors)}")


def probe(url):
    """Accept only HTTPS streams that FFmpeg can actually decode as audio."""
    if not url or not url.lower().startswith("https://"):
        return False, None, "https-required"
    started = time.monotonic()
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": USER_AGENT,
            "Range": "bytes=0-1023",
            "Icy-MetaData": "0",
        })
        with urllib.request.urlopen(req, timeout=7) as response:
            content_type = (response.headers.get("Content-Type") or "").lower()
            chunk = response.read(1)
            latency_ms = int((time.monotonic() - started) * 1000)
            audio_mime = any(token in content_type for token in (
                "audio/", "mpeg", "ogg", "aac", "mp4",
                "application/vnd.apple.mpegurl", "application/x-mpegurl",
                "application/octet-stream",
            ))
            if response.status >= 400 or not chunk:
                return False, latency_ms, "empty-response"
            if not audio_mime:
                return False, latency_ms, "not-audio"
    except Exception as exc:
        return False, int((time.monotonic() - started) * 1000), type(exc).__name__

    try:
        result = subprocess.run(
            ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error",
             "-rw_timeout", "7000000", "-i", url, "-map", "0:a:0",
             "-t", "2", "-f", "null", "-"],
            capture_output=True, text=True, timeout=10,
        )
        latency_ms = int((time.monotonic() - started) * 1000)
        if result.returncode != 0:
            return False, latency_ms, "decode-failed"
        if latency_ms > 9000:
            return False, latency_ms, "slow"
        return True, latency_ms, "decoded"
    except subprocess.TimeoutExpired:
        return False, int((time.monotonic() - started) * 1000), "decode-timeout"
    except Exception as exc:
        return False, int((time.monotonic() - started) * 1000), "decode-" + type(exc).__name__


def main():
    checked_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    previous = load_previous_report()
    previous_stations = previous.get("stations", {})
    statuses = {}
    country_stats = {}
    jobs = []

    for country, code in COUNTRIES.items():
        try:
            rows = get_stations(code)
        except Exception as exc:
            # Keep this country's last known report intact instead of discarding
            # good results for other countries because the directory API is down.
            old_rows = {
                uuid: dict(item) for uuid, item in previous_stations.items()
                if isinstance(item, dict) and item.get("country") == country
            }
            if not old_rows:
                raise RuntimeError(
                    f"Cannot refresh {code}, and no previous country data exists: {exc}"
                ) from exc
            statuses.update(old_rows)
            old_stats = previous.get("countries", {}).get(code, {})
            country_stats[code] = {
                "discovered": int(old_stats.get("discovered", len(old_rows))),
                "tested": int(old_stats.get("tested", len(old_rows))),
                "working": sum(1 for item in old_rows.values() if item.get("working")),
                "reusedPrevious": len(old_rows),
                "refreshError": str(exc)[:500],
            }
            print(f"{code}: API unavailable; preserved {len(old_rows)} previous station records.")
            time.sleep(COUNTRY_PAUSE_SECONDS)
            continue

        country_stats[code] = {
            "discovered": len(rows), "tested": 0, "working": 0,
            "reusedPrevious": 0,
        }
        for station in rows:
            uuid = station.get("stationuuid")
            if not uuid:
                continue
            candidates = list(dict.fromkeys(
                value for value in (station.get("url_resolved"), station.get("url"))
                if value and value.lower().startswith("https://")
            ))
            jobs.append((uuid, station.get("name", ""), country, code, candidates))
        time.sleep(COUNTRY_PAUSE_SECONDS)

    def check(job):
        uuid, name, country, code, candidates = job
        best_latency = None
        last_reason = "https-required" if not candidates else "unavailable"
        for candidate in candidates:
            # A single successful response is not enough to call a live stream stable.
            # Require two consecutive successful decodes before publishing it.
            sample_latencies = []
            stable = True
            for sample in range(2):
                ok, latency, reason = probe(candidate)
                if latency is not None:
                    sample_latencies.append(latency)
                    best_latency = latency if best_latency is None else min(best_latency, latency)
                if not ok:
                    stable = False
                    last_reason = reason
                    break
                if sample == 0:
                    time.sleep(0.35)
            if stable and len(sample_latencies) == 2:
                return uuid, {
                    "working": True, "latencyMs": max(sample_latencies), "streamUrl": candidate,
                    "reason": "decoded-stable", "name": name, "country": country,
                    "checkedAt": checked_at,
                }
        return uuid, {
            "working": False, "latencyMs": best_latency, "streamUrl": None,
            "reason": last_reason, "name": name, "country": country,
            "checkedAt": checked_at,
        }

    with ThreadPoolExecutor(max_workers=24) as pool:
        futures = [pool.submit(check, job) for job in jobs]
        for future in as_completed(futures):
            uuid, result = future.result()
            statuses[uuid] = result
            code = next(code for country, code in COUNTRIES.items()
                        if country == result["country"])
            country_stats[code]["tested"] += 1
            if result["working"]:
                country_stats[code]["working"] += 1

    # Refuse to overwrite a country's prior known-good data with an empty scan.
    empty_countries = [
        code for code, stats in country_stats.items()
        if stats["discovered"] == 0 or stats["working"] == 0
    ]
    if empty_countries:
        raise RuntimeError(
            "Refusing to publish an empty/unhealthy scan for: "
            + ", ".join(empty_countries)
        )

    OUT.write_text(json.dumps({
        "generatedAt": checked_at,
        "checked": len(statuses),
        "countries": country_stats,
        "stations": statuses,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total_working = sum(1 for item in statuses.values() if item.get("working"))
    print(f"Checked/preserved {len(statuses)} station records; {total_working} working.")
    for code, stats in country_stats.items():
        print(f"{code}: {stats['working']} working / {stats['tested']} tested"
              + (f" / {stats['reusedPrevious']} reused" if stats['reusedPrevious'] else ""))


if __name__ == "__main__":
    main()
