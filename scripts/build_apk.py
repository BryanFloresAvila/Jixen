#!/usr/bin/env python3
"""Sync assets and build Jixen Media Player universal Android APK."""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request
import zipfile

NODEJS_MOBILE_VERSION = "v18.20.4"
NODEJS_MOBILE_ZIP_NAME = f"nodejs-mobile-{NODEJS_MOBILE_VERSION}-android.zip"
NODEJS_MOBILE_URL = (
    f"https://github.com/nodejs-mobile/nodejs-mobile/releases/download/"
    f"{NODEJS_MOBILE_VERSION}/{NODEJS_MOBILE_ZIP_NAME}"
)

EXCLUDE_TOP_DIRS = {".git", ".github", "scripts", "rust", "service", "android", "__pycache__"}
EXCLUDE_ROOT_FILES = {
    "config.xml",
    "README.md",
    ".gitignore",
    "remote-config.json",
    "seeds.json",
    "version.json",
    "manifest.json",
}
EXCLUDE_EXTS = (".wgt", ".ipk", ".apk", ".pyc", ".p12")


def read_widget_version(root_dir):
    cfg = os.path.join(root_dir, "config.xml")
    if os.path.exists(cfg):
        txt = open(cfg, encoding="utf-8").read()
        m = re.search(r'<widget\b[^>]*\bversion=["\']([^"\']+)["\']', txt)
        if m:
            return m.group(1).strip().lstrip("v")
    return "1.0.0"


def transform_index_html(raw_bytes):
    """Strip WGT-only runtime tags ($WEBAPIS and wrt:service ES module)."""
    html = raw_bytes.decode("utf-8", "replace")
    html = re.sub(
        r"<script\s+src=[\"']\$WEBAPIS/webapis/webapis\.js[\"']\s*>\s*</script>\s*",
        "",
        html,
        flags=re.IGNORECASE,
    )
    html = re.sub(
        r"<script\s+type=[\"']module[\"']>\s*import\s*\{\s*Service\s*\}\s*from\s*['\"]wrt:service['\"];[^<]*</script>\s*",
        "",
        html,
        flags=re.IGNORECASE,
    )
    return html.encode("utf-8")


def sync_assets(root_dir):
    """Mirror frontend -> assets/web and backend -> assets/service with manifest."""
    abs_root = os.path.abspath(root_dir)
    android_assets = os.path.join(abs_root, "android", "app", "src", "main", "assets")
    web_out = os.path.join(android_assets, "web")
    svc_out = os.path.join(android_assets, "service")
    version = read_widget_version(abs_root)

    for target in (web_out, svc_out):
        if os.path.exists(target):
            shutil.rmtree(target)
        os.makedirs(target, exist_ok=True)

    # 1. Frontend web assets
    web_count = 0
    for cur_root, dirs, files in os.walk(abs_root):
        dirs[:] = sorted(
            d for d in dirs
            if d not in ("__pycache__", ".git")
            and not (os.path.abspath(cur_root) == abs_root and d in EXCLUDE_TOP_DIRS)
        )
        for fname in sorted(files):
            fpath = os.path.join(cur_root, fname)
            rel = os.path.relpath(fpath, abs_root).replace(os.sep, "/")
            parts = rel.split("/")
            if len(parts) == 1 and fname in EXCLUDE_ROOT_FILES:
                continue
            if fname.endswith(EXCLUDE_EXTS) or fname == ".DS_Store":
                continue
            dest = os.path.join(web_out, *parts)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            raw = open(fpath, "rb").read()
            if rel == "index.html":
                raw = transform_index_html(raw)
            with open(dest, "wb") as fp:
                fp.write(raw)
            web_count += 1

    # 2. Backend service assets (exclude WGT-only entry.js)
    svc_dir = os.path.join(abs_root, "service")
    svc_files = []
    combined_hash = hashlib.sha256()
    for cur_root, dirs, files in os.walk(svc_dir):
        dirs[:] = sorted(d for d in dirs if d not in ("__pycache__", ".git", "node_modules"))
        for fname in sorted(files):
            fpath = os.path.join(cur_root, fname)
            rel = os.path.relpath(fpath, svc_dir).replace(os.sep, "/")
            if rel == "entry.js" or fname.endswith((".pyc",)) or fname == ".DS_Store":
                continue
            dest = os.path.join(svc_out, *rel.split("/"))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            raw = open(fpath, "rb").read()
            with open(dest, "wb") as fp:
                fp.write(raw)
            combined_hash.update(rel.encode("utf-8"))
            combined_hash.update(b"\0")
            combined_hash.update(raw)
            combined_hash.update(b"\0")
            svc_files.append(rel)

    svc_files.sort()
    manifest = {
        "version": version,
        "sha256": combined_hash.hexdigest(),
        "files": svc_files,
    }
    manifest_path = os.path.join(svc_out, "service-manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as fp:
        json.dump(manifest, fp, indent=2, ensure_ascii=False)
        fp.write("\n")

    return version, web_count, len(svc_files), manifest["sha256"]


def ensure_libnode(android_dir, abis, skip_download=False):
    cache_dir = os.path.join(android_dir, ".cache")
    zip_path = os.path.join(cache_dir, NODEJS_MOBILE_ZIP_NAME)
    libnode_dir = os.path.join(android_dir, "libnode")

    missing_abis = [
        abi for abi in abis
        if not os.path.exists(os.path.join(libnode_dir, "bin", abi, "libnode.so"))
    ]
    missing_headers = not os.path.exists(os.path.join(libnode_dir, "include", "node", "node.h"))

    if not missing_abis and not missing_headers:
        print(f"Using cached libnode in {libnode_dir}")
        return

    if not os.path.exists(zip_path):
        if skip_download:
            raise RuntimeError(
                f"Missing {zip_path} and --skip-download was specified"
            )
        os.makedirs(cache_dir, exist_ok=True)
        tmp_zip = zip_path + ".part"
        print(f"Downloading {NODEJS_MOBILE_URL} -> {zip_path}")
        req = urllib.request.Request(
            NODEJS_MOBILE_URL,
            headers={"User-Agent": "Jixen-APK-Builder/1.0"},
        )
        with urllib.request.urlopen(req, timeout=180) as resp, open(tmp_zip, "wb") as out:
            shutil.copyfileobj(resp, out, length=1024 * 1024)
        os.replace(tmp_zip, zip_path)

    print(f"Extracting libnode ({', '.join(abis)}) into {libnode_dir}")
    abi_set = set(abis)
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            name = info.filename
            if info.is_dir():
                continue
            extract = False
            if name.startswith("include/node/"):
                extract = True
            elif name.startswith("bin/") and name.endswith("/libnode.so"):
                parts = name.split("/")
                if len(parts) == 3 and parts[1] in abi_set:
                    extract = True
            if not extract:
                continue
            dest = os.path.join(libnode_dir, *name.split("/"))
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with zf.open(info, "r") as src, open(dest, "wb") as dst:
                shutil.copyfileobj(src, dst, length=1024 * 1024)

    for abi in abis:
        so_path = os.path.join(libnode_dir, "bin", abi, "libnode.so")
        if not os.path.exists(so_path):
            raise RuntimeError(f"Expected {so_path} after extraction, but it is missing")


def find_gradle(android_dir):
    gradlew = os.path.join(android_dir, "gradlew")
    if os.path.exists(gradlew) and os.access(gradlew, os.X_OK):
        return gradlew
    found = shutil.which("gradle")
    if found:
        return found
    raise RuntimeError(
        "Gradle not found. Install Gradle 8.11.1+ or add android/gradlew."
    )


def find_built_apk(android_dir, is_debug):
    variant = "debug" if is_debug else "release"
    out_dir = os.path.join(android_dir, "app", "build", "outputs", "apk", variant)
    candidates = (
        ["app-debug.apk"]
        if is_debug
        else ["app-release.apk", "app-release-unsigned.apk"]
    )
    for name in candidates:
        p = os.path.join(out_dir, name)
        if os.path.exists(p):
            return p
    raise RuntimeError(f"No built APK found in {out_dir}")


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fp:
        for chunk in iter(lambda: fp.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def update_manifests(root_dir, out_name, sha256_hex, version):
    repo_slug = os.environ.get("GITHUB_REPOSITORY", "BryanFloresAvila/xuper-tizen-tv")
    apk_url = f"https://github.com/{repo_slug}/releases/download/v{version}/{out_name}"
    for name in ("version.json", "manifest.json"):
        p = os.path.join(root_dir, name)
        if not os.path.exists(p):
            continue
        with open(p, "r", encoding="utf-8") as fp:
            data = json.load(fp)
        data["apkUrl"] = apk_url
        data["apkSha256"] = sha256_hex
        with open(p, "w", encoding="utf-8") as fp:
            json.dump(data, fp, indent=2, ensure_ascii=False)
            fp.write("\n")


def main():
    default_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser(description="Build Jixen universal Android APK")
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--out", default=os.path.join(default_root, "Jixen.apk"))
    ap.add_argument("--abis", default="arm64-v8a,armeabi-v7a")
    ap.add_argument("--sync-assets-only", action="store_true")
    ap.add_argument("--skip-download", action="store_true")
    ap.add_argument("--update-manifests", action="store_true")
    ap.add_argument("--debug", action="store_true")
    args = ap.parse_args()

    abis = [a.strip() for a in args.abis.split(",") if a.strip()]
    if not abis:
        sys.exit("No ABIs specified")

    version, web_count, svc_count, svc_sha = sync_assets(args.root)
    print(
        f"Synced Android assets: version={version}, web_files={web_count}, "
        f"service_files={svc_count}, service_sha256={svc_sha}"
    )

    if args.sync_assets_only:
        return

    android_dir = os.path.join(os.path.abspath(args.root), "android")
    ensure_libnode(android_dir, abis, skip_download=args.skip_download)

    gradle = find_gradle(android_dir)
    task = ":app:assembleDebug" if args.debug else ":app:assembleRelease"
    cmd = [gradle, task, f"-PjixenAbis={','.join(abis)}", "--no-daemon"]
    print(f"Running: {' '.join(cmd)} (cwd={android_dir})")
    subprocess.run(cmd, cwd=android_dir, check=True)

    built_apk = find_built_apk(android_dir, args.debug)
    abs_out = os.path.abspath(args.out)
    os.makedirs(os.path.dirname(abs_out) or ".", exist_ok=True)
    tmp_out = abs_out + ".tmp"
    shutil.copy2(built_apk, tmp_out)
    os.replace(tmp_out, abs_out)

    size = os.path.getsize(abs_out)
    digest = sha256_file(abs_out)
    print(f"Built {abs_out}: {size} bytes, version={version}, sha256={digest}")

    if args.update_manifests:
        update_manifests(args.root, os.path.basename(abs_out), digest, version)
        print("Updated version.json and manifest.json with apk sha256")


if __name__ == "__main__":
    main()
