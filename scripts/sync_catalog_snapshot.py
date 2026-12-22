#!/usr/bin/env python3
"""Refresh data/portal.json from PortalCore using a seed from seeds.json.

The endpoint and wire format were verified against the Android APK in the
catalog audit: 3DES-ECB body + X-Request-Trace / X-Client-Meta headers,
POST /api/portalCore/getNextColumns with a root column code.
"""
import base64
import binascii
import datetime
import hashlib
import json
import os
import ssl
import sys
import time
import urllib.error
import urllib.request
import uuid

try:
    from Crypto.Cipher import DES3
    from Crypto.Util.Padding import pad, unpad
except ImportError:
    DES3 = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_FILE = os.path.join(ROOT, "remote-config.json")
SEEDS_FILE = os.path.join(ROOT, "seeds.json")
FALLBACK_SEEDS_FILE = os.path.join(ROOT, "service", "seeds-fallback.json")
SNAPSHOT_FILE = os.path.join(ROOT, "data", "portal.json")

DEFAULT_ROOT_CODES = {
    "featured": "masnew_featured",
    "movies": "masnew_movies",
    "series": "masnew_series",
    "anime": "masnew_anime",
    "kids": "masnew_kids",
    "free": "masnew_free",
    "explore": "masnew_explorar",
}
DEFAULT_ROOT_CATEGORY = {
    "featured": "destacado",
    "movies": "pelicula",
    "series": "serie",
    "anime": "anime",
    "kids": "infantil",
    "free": "gratis",
    "explore": "explorar",
}
FIXED_DEVICE = {
    "loginType": "2",
    "appLanguage": "es",
    "hardwareInfo": "ranchu",
    "model": "sdk_gphone64_arm64",
    "product": "sdk_gphone64_arm64",
    "cpu": "arm64-v8a",
    "B29": "",
    "reserve1": "583442714b345572434a4d5769637461545a735936413d3d",
    "deviceToken": "",
    "drmId": "0iSGEyv2EqiS/nqI/I3hqdu12irw5Q3/uqrWvRFx9bM=",
    "sdkVer": 33,
}
PAGE_SIZE = 60
MAX_PAGES = 8


def _json(path, default=None):
    try:
        with open(path, encoding="utf-8") as fp:
            return json.load(fp)
    except Exception:
        return default


def _crypto():
    if DES3 is None:
        raise RuntimeError("falta PyCryptodome: instala con 'pip install pycryptodome'")
    cfg = _json(CONFIG_FILE, {}) or {}
    key_hex = str(cfg.get("keyHex") or "db5ddfdb869cff5e1beffe1cd37fdadb4f7fdfcdde69dd5b")
    return bytes.fromhex(key_hex), str(cfg.get("clientMetaSalt") or "213f24ac-14b7-4c03-a209-383ead1b014f")


def _encrypt(plain, key):
    cipher = DES3.new(key, DES3.MODE_ECB)
    return binascii.hexlify(base64.b64encode(cipher.encrypt(pad(plain.encode("utf-8"), 8)))).decode()


def _decrypt(blob, key):
    raw = base64.b64decode(bytes.fromhex(blob).decode("ascii"))
    return unpad(DES3.new(key, DES3.MODE_ECB).decrypt(raw), 8).decode("utf-8")


def _seeds():
    now = time.time()
    for path in (SEEDS_FILE, FALLBACK_SEEDS_FILE):
        data = _json(path, {}) or {}
        rows = data.get("seeds", data) if isinstance(data, dict) else data
        out = [s for s in (rows or []) if isinstance(s, dict) and s.get("userId") and s.get("userToken") and s.get("sn")]
        out.sort(key=lambda s: int(s.get("exp") or 0), reverse=True)
        out = [s for s in out if int(s.get("exp") or 0) - now > 300]
        if out:
            return out
    return []


def _portal_call(path, body, cfg, seed, host=None):
    key, salt = _crypto()
    trace = str(uuid.uuid4())
    meta = hashlib.md5((trace + salt).encode()).hexdigest()
    headers = {
        "apk": str(cfg.get("appId") or "com.android.msandroid"),
        "apkVer": str(cfg.get("apkVerHeader") or cfg.get("apkVersion") or "49920"),
        "spkgVer": str(cfg.get("spkgVer") or "2024-12-06 10:43:45_33_13_"),
        "X-Request-Trace": trace,
        "X-Client-Meta": meta,
        "User-Agent": "okhttp/3.12.12",
        "Content-Type": "application/json;charset=utf-8",
    }
    request_body = {
        **FIXED_DEVICE,
        "apkVersion": str(cfg.get("apkVersion") or "49920"),
        "sysVersion": str(cfg.get("spkgVer") or "2024-12-06 10:43:45_33_13_"),
        "appId": str(cfg.get("appId") or "com.android.msandroid"),
        "sn": str(seed["sn"]),
        "portalCode": str(cfg.get("portalCode") or "masnew"),
        "userId": str(seed["userId"]),
        "userToken": str(seed["userToken"]),
        **body,
    }
    data = _encrypt(json.dumps(request_body, ensure_ascii=False, separators=(",", ":")), key).encode("ascii")
    hosts = [host] if host else [str(h) for h in (cfg.get("hosts") or []) if h]
    last = "sin hosts"
    for h in hosts:
        for scheme in ("https", "http"):
            try:
                req = urllib.request.Request(
                    f"{scheme}://{h}/api/portalCore/{path}", data=data, method="POST", headers=headers
                )
                with urllib.request.urlopen(req, timeout=20, context=ssl._create_unverified_context() if scheme == "https" else None) as resp:
                    outer = json.loads(resp.read().decode("utf-8"))
                if str(outer.get("returnCode", "0")) not in ("0", "None"):
                    return outer, None
                payload = outer.get("data")
                if isinstance(payload, str) and payload:
                    payload = json.loads(_decrypt(payload, key))
                return outer, payload or {}
            except Exception as exc:
                last = f"{scheme}://{h}: {exc}"
                continue
    return {"returnCode": "transport", "errorMessage": last}, None


def _image_of(asset, kind):
    posters = asset.get("posterList") or []
    if kind in ("icon", "poster", "stage"):
        for p in posters:
            if p and p.get("fileType") == kind and str(p.get("fileUrl") or "").strip():
                return str(p["fileUrl"]).strip()
    if kind == "icon":
        return str(asset.get("iconUrl") or asset.get("icon") or asset.get("coverUrl") or asset.get("cover") or asset.get("posterUrl") or asset.get("poster") or asset.get("imageUrl") or asset.get("image") or "").strip()
    if kind == "poster":
        return str(asset.get("posterUrl") or asset.get("poster") or asset.get("coverUrl") or asset.get("cover") or asset.get("iconUrl") or asset.get("icon") or asset.get("imageUrl") or asset.get("image") or "").strip()
    return str(asset.get("backdropUrl") or asset.get("backdrop") or asset.get("landscapeUrl") or asset.get("landscape") or asset.get("wideImage") or asset.get("bannerImage") or "").strip()


def _genres(asset):
    return [x.strip() for x in str(asset.get("tags") or "").split(",") if x.strip()]


def _normalize(asset, category, row):
    program_type = str(asset.get("programType") or "movie").strip() or "movie"
    volume = int(asset.get("volumnCount") or asset.get("volumeCount") or 0 or 0)
    is_series = program_type in ("teleplay", "series") or volume > 1
    release = str(asset.get("releaseTime") or asset.get("releaseDate") or "").strip()
    score = asset.get("score")
    score = "—" if score is None or score == "" else str(score)
    return {
        "id": str(asset.get("contentId") or "").strip(),
        "title": str(asset.get("name") or asset.get("title") or "").strip(),
        "category": category,
        "kind": "serie" if is_series else "película",
        "score": score,
        "year": release[:4] if release else "—",
        "duration": str(asset.get("duration") or ""),
        "genres": _genres(asset),
        "director": str(asset.get("director") or ""),
        "actors": str(asset.get("actorDisplay") or asset.get("actors") or ""),
        "synopsis": str(asset.get("description") or asset.get("synopsis") or ""),
        "poster": _image_of(asset, "icon") or _image_of(asset, "poster"),
        "landscape": _image_of(asset, "poster") or _image_of(asset, "stage"),
        "backdrop": _image_of(asset, "stage") or _image_of(asset, "poster"),
        "type": "teleplay" if is_series else program_type,
        "alias": str(asset.get("alias") or ""),
        "row": row,
        "streamUrl": "",
    }


def _merge_categories(current, extra):
    parts = [x.strip() for x in str(current or "").split(",") if x.strip()]
    for x in str(extra or "").split(","):
        if x.strip() and x.strip() not in parts:
            parts.append(x.strip())
    return ",".join(parts)


def build_snapshot(seed):
    cfg = _json(CONFIG_FILE, {}) or {}
    remote_roots = {str(k): str(v) for k, v in (cfg.get("rootCodes") or {}).items() if v}
    root_codes = dict(DEFAULT_ROOT_CODES)
    root_codes.update(remote_roots)
    root_categories = dict(DEFAULT_ROOT_CATEGORY)
    for k in root_codes:
        root_categories.setdefault(k, k)

    items = []
    by_id = {}
    roots_meta = {}
    for root in root_codes:
        code = root_codes[root]
        added = 0
        rows = 0
        page = 1
        root_ok = False
        while page <= MAX_PAGES:
            outer, payload = _portal_call(
                "getNextColumns",
                {"columnCode": code, "pageNum": page, "pageSize": PAGE_SIZE, "version": ""},
                cfg,
                seed,
            )
            recs = (payload or {}).get("recommendList") or []
            if not recs:
                break
            page_assets = 0
            for group in recs:
                rows += 1
                group_name = str(group.get("name") or group.get("alias") or "").strip()
                for asset in group.get("assetList") or []:
                    cid = str(asset.get("contentId") or "").strip()
                    if not cid:
                        continue
                    page_assets += 1
                    category = root_categories.get(root, root)
                    if cid in by_id:
                        it = by_id[cid]
                        it["category"] = _merge_categories(it.get("category"), category)
                        if not it.get("row") and group_name:
                            it["row"] = group_name
                        # Complete missing metadata if a later root has it.
                        for k, v in _normalize(asset, category, group_name).items():
                            if v and (not it.get(k) or it.get(k) in ("—", [])):
                                it[k] = v
                    else:
                        it = _normalize(asset, category, group_name)
                        if not it["id"]:
                            continue
                        by_id[cid] = it
                        items.append(it)
                        added += 1
            root_ok = root_ok or page_assets > 0
            if len(recs) < PAGE_SIZE:
                break
            page += 1
        roots_meta[code] = {"rows": rows, "added": added}
        print(f"[catalog] {root}: {rows} filas, {added} nuevos", flush=True)
        if not root_ok:
            print(f"[catalog] aviso: la raíz {root} no devolvió contenido", flush=True)
    if not items:
        raise RuntimeError("PortalCore no devolvió ningún título")
    return {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.") + f"{datetime.datetime.now(datetime.timezone.utc).microsecond // 1000:03d}Z",
        "source": "PortalCore getNextColumns (seed session)",
        "roots": roots_meta,
        "items": items,
    }


def main():
    try:
        seeds = _seeds()
        if not seeds:
            print("[catalog] sin semillas vigentes; se conserva el snapshot actual", flush=True)
            return 0
        seed = seeds[0]
        snapshot = build_snapshot(seed)
        payload = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
        old = _json(SNAPSHOT_FILE)
        if old and old.get("items") == snapshot["items"]:
            print("[catalog] snapshot sin cambios", flush=True)
            return 0
        os.makedirs(os.path.dirname(SNAPSHOT_FILE), exist_ok=True)
        with open(SNAPSHOT_FILE + ".tmp", "w", encoding="utf-8") as fp:
            fp.write(payload)
        os.replace(SNAPSHOT_FILE + ".tmp", SNAPSHOT_FILE)
        print(f"[catalog] snapshot actualizado: {len(snapshot['items'])} títulos, {len(snapshot['roots'])} raíces", flush=True)
        return 0
    except Exception as exc:
        # Keep the previous committed snapshot: a failed refresh must not break auto-sync.
        print(f"[catalog] error al refrescar snapshot: {exc}", file=sys.stderr, flush=True)
        return 0


if __name__ == "__main__":
    sys.exit(main())
