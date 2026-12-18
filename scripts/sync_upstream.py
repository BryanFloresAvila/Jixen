#!/usr/bin/env python3
"""Synchronize upstream seeds, protocol parameters, and release metadata."""

import argparse
import datetime
import io
import json
import os
import re
import tarfile
import urllib.request

UPSTREAM_REPO = "cristianco7/XUPER-HYDRA-PORT-WEBOS"
SELF_REPO = os.environ.get("GITHUB_REPOSITORY", "BryanFloresAvila/xuper-tizen-tv")

SEEDS_SOURCE_URL = f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/seeds/seeds.json"
UPSTREAM_VERSION_URL = f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/main/version.json"
UPSTREAM_MAGIS_URLS = [
    f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/main/service/magis.js",
    f"https://raw.githubusercontent.com/{UPSTREAM_REPO}/main/services/magis.js",
]

USER_AGENT = "Jixen-Sync/1.0"


def fetch_bytes(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        if resp.status != 200:
            raise RuntimeError(f"HTTP {resp.status} for {url}")
        return resp.read()


def fetch_json(url, timeout=20):
    return json.loads(fetch_bytes(url, timeout=timeout).decode("utf-8"))


def extract_magis_from_ipk(ipk_bytes):
    """Parse Debian/webOS ar archive and locate service/magis.js inside data.tar.*."""
    if not ipk_bytes.startswith(b"!<arch>\n"):
        raise RuntimeError("Invalid IPK ar header")
    pos = 8
    n = len(ipk_bytes)
    while pos + 60 <= n:
        hdr = ipk_bytes[pos:pos + 60]
        pos += 60
        name = hdr[:16].decode("ascii", "replace").strip().rstrip("/")
        size = int(hdr[48:58].decode("ascii", "replace").strip())
        payload = ipk_bytes[pos:pos + size]
        pos += size + (size % 2)
        if name.startswith("data.tar"):
            with tarfile.open(fileobj=io.BytesIO(payload), mode="r:*") as tf:
                for member in tf.getmembers():
                    if member.isfile() and member.name.endswith("/magis.js"):
                        fp = tf.extractfile(member)
                        if fp:
                            return fp.read().decode("utf-8")
    raise RuntimeError("magis.js not found inside upstream IPK")


def fetch_upstream_magis(upstream_ver):
    for url in UPSTREAM_MAGIS_URLS:
        try:
            text = fetch_bytes(url, timeout=15).decode("utf-8")
            if "KEY_HEX=" in text and "HOSTS=" in text:
                return text, url
        except Exception:
            pass
    ipk_url = (upstream_ver or {}).get("ipkUrl")
    if not ipk_url:
        raise RuntimeError("No upstream magis.js or ipkUrl available")
    ipk_bytes = fetch_bytes(ipk_url, timeout=45)
    return extract_magis_from_ipk(ipk_bytes), ipk_url


def extract_js_str(src, name):
    m = re.search(rf'\b{re.escape(name)}\s*=\s*"([^"]*)"', src)
    return m.group(1) if m else None


def extract_js_array(src, name):
    m = re.search(rf'\b{re.escape(name)}\s*=\s*(\[[^\]]*\])', src)
    if not m:
        return None
    return json.loads(m.group(1))


def extract_js_obj(src, name):
    m = re.search(rf'\b{re.escape(name)}\s*=\s*\{{([^}}]*)\}}', src)
    if not m:
        return None
    out = {}
    for k, v in re.findall(r'([A-Za-z0-9_]+)\s*:\s*"([^"]*)"', m.group(1)):
        out[k] = v
    return out


def parse_protocol(magis_src):
    key_hex = extract_js_str(magis_src, "KEY_HEX")
    hosts = extract_js_array(magis_src, "HOSTS")
    apk_ver = extract_js_str(magis_src, "APK_VERSION")
    if not key_hex or not re.fullmatch(r"[0-9a-fA-F]{48}", key_hex):
        raise RuntimeError("Invalid or missing KEY_HEX in upstream magis.js")
    if not hosts or not all(isinstance(h, str) and "." in h for h in hosts):
        raise RuntimeError("Invalid or missing HOSTS in upstream magis.js")
    if not apk_ver or not apk_ver.isdigit():
        raise RuntimeError("Invalid or missing APK_VERSION in upstream magis.js")

    cfg = {
        "keyHex": key_hex,
        "hosts": hosts,
        "portalCode": extract_js_str(magis_src, "PORTAL_CODE") or "masnew",
        "appId": extract_js_str(magis_src, "APP_ID") or "com.android.msandroid",
        "apkVersion": apk_ver,
        "apkVerHeader": extract_js_str(magis_src, "APK_VER_HEADER") or apk_ver,
        "spkgVer": extract_js_str(magis_src, "SPKG_VER") or "",
        "clientMetaSalt": extract_js_str(magis_src, "CLIENT_META_SALT") or "",
        "sntokenSalt": extract_js_str(magis_src, "SNTOKEN_SALT") or "",
        "uaCdn": extract_js_str(magis_src, "UA_CDN") or "Ranger/4.9.4-17294ac0",
        "kinoSeedUrl": extract_js_str(magis_src, "KINO_SEED_URL") or "https://x.xkplugins.site/seed",
        "kinoBearer": extract_js_str(magis_src, "KINO_BEARER_DEFAULT") or "",
        "rootCodes": extract_js_obj(magis_src, "ROOT_CODES") or {},
    }
    return cfg


def write_json_if_changed(path, obj, ignore_keys=()):
    old = None
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as fp:
                old = json.load(fp)
        except Exception:
            old = None
    if old is not None:
        a = {k: v for k, v in old.items() if k not in ignore_keys}
        b = {k: v for k, v in obj.items() if k not in ignore_keys}
        if a == b:
            return False
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fp:
        json.dump(obj, fp, indent=2, ensure_ascii=False)
        fp.write("\n")
    return True


def read_widget_version(root_dir):
    cfg_xml = os.path.join(root_dir, "config.xml")
    if os.path.exists(cfg_xml):
        m = re.search(r'<widget[^>]+version="([^"]+)"', open(cfg_xml, encoding="utf-8").read())
        if m:
            return m.group(1)
    return "3.1.123"


def main():
    default_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--write-github-output", action="store_true")
    args = ap.parse_args()
    root_dir = os.path.abspath(args.root)

    now_iso = datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    changed = False

    # 1. Sync seeds.json and service/seeds-fallback.json
    seeds_data = fetch_json(SEEDS_SOURCE_URL, timeout=20)
    seeds_list = seeds_data.get("seeds") if isinstance(seeds_data, dict) else seeds_data
    if not isinstance(seeds_list, list) or not seeds_list:
        raise RuntimeError("Upstream seeds.json is empty or invalid")
    if isinstance(seeds_data, list):
        seeds_data = {"at": int(datetime.datetime.now(datetime.timezone.utc).timestamp() * 1000), "seeds": seeds_list}

    if write_json_if_changed(os.path.join(root_dir, "seeds.json"), seeds_data, ignore_keys=("at",)):
        changed = True
    freshest = sorted(seeds_list, key=lambda x: int(x.get("exp") or 0), reverse=True)[:40]
    fallback_obj = {"at": seeds_data.get("at"), "seeds": freshest}
    if write_json_if_changed(os.path.join(root_dir, "service", "seeds-fallback.json"), fallback_obj, ignore_keys=("at",)):
        changed = True

    # 2. Fetch upstream version.json + magis.js protocol constants
    upstream_ver = fetch_json(UPSTREAM_VERSION_URL, timeout=20)
    up_ver_str = str(upstream_ver.get("version") or read_widget_version(root_dir)).lstrip("v")
    magis_src, magis_source = fetch_upstream_magis(upstream_ver)
    proto = parse_protocol(magis_src)

    remote_cfg = {
        "schemaVersion": 1,
        "updatedAt": now_iso,
        "upstreamVersion": up_ver_str,
        "source": magis_source,
        **proto,
        "seedUrls": [
            f"https://raw.githubusercontent.com/{SELF_REPO}/main/seeds.json",
            f"https://cdn.jsdelivr.net/gh/{SELF_REPO}@main/seeds.json",
            SEEDS_SOURCE_URL,
        ],
    }
    if write_json_if_changed(os.path.join(root_dir, "remote-config.json"), remote_cfg, ignore_keys=("updatedAt",)):
        changed = True

    # 3. Update version.json & manifest.json
    app_ver = read_widget_version(root_dir)
    old_ver_path = os.path.join(root_dir, "version.json")
    old_wgt_sha = ""
    if os.path.exists(old_ver_path):
        try:
            old_wgt_sha = json.load(open(old_ver_path, encoding="utf-8")).get("wgtSha256", "")
        except Exception:
            pass
    wgt_url = f"https://github.com/{SELF_REPO}/releases/download/v{app_ver}/Jixen-unsigned.wgt"

    ver_obj = {
        "version": app_ver,
        "upstreamVersion": up_ver_str,
        "name": "Jixen",
        "packageId": "JixenTV001",
        "appId": "JixenTV001.Jixen",
        "updatedAt": now_iso,
        "wgtUrl": wgt_url,
        "wgtSha256": old_wgt_sha,
        "changelog": upstream_ver.get("changelog", ""),
    }
    if write_json_if_changed(old_ver_path, ver_obj, ignore_keys=("updatedAt",)):
        changed = True

    manifest_obj = {
        "id": "JixenTV001",
        "appId": "JixenTV001.Jixen",
        "name": "Jixen",
        "version": app_ver,
        "upstreamVersion": up_ver_str,
        "updatedAt": now_iso,
        "downloadUrl": wgt_url,
        "sha256": old_wgt_sha,
        "remoteConfigUrl": f"https://raw.githubusercontent.com/{SELF_REPO}/main/remote-config.json",
        "seedsUrl": f"https://raw.githubusercontent.com/{SELF_REPO}/main/seeds.json",
    }
    if write_json_if_changed(os.path.join(root_dir, "manifest.json"), manifest_obj, ignore_keys=("updatedAt",)):
        changed = True

    print(
        f"Synced upstream v{up_ver_str}: seeds={len(seeds_list)} (fallback={len(freshest)}), "
        f"apk={proto['apkVersion']}, hosts={len(proto['hosts'])}, changed={changed}"
    )

    gh_out = os.environ.get("GITHUB_OUTPUT")
    if args.write_github_output and gh_out:
        with open(gh_out, "a", encoding="utf-8") as fp:
            fp.write(f"changed={'true' if changed else 'false'}\n")
            fp.write(f"new_release={'true' if (changed or not old_wgt_sha) else 'false'}\n")
            fp.write(f"version={app_ver}\n")


if __name__ == "__main__":
    main()
