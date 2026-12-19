#!/usr/bin/env python3
"""Sync shared web/config assets and build Jixen universal native Kotlin APK."""

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess

EXCLUDE_TOP_DIRS = {".git", ".github", "scripts", "rust", "service", "android", "__pycache__"}
EXCLUDE_ROOT_FILES = {
    "config.xml",
    "README.md",
    "INSTALL.md",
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
    """Mirror frontend -> assets/web and seeds fallback -> assets/config."""
    abs_root = os.path.abspath(root_dir)
    android_assets = os.path.join(abs_root, "android", "app", "src", "main", "assets")
    web_out = os.path.join(android_assets, "web")
    cfg_out = os.path.join(android_assets, "config")
    version = read_widget_version(abs_root)

    for target in (web_out, cfg_out):
        if os.path.exists(target):
            shutil.rmtree(target)
        os.makedirs(target, exist_ok=True)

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

    fallback_src = os.path.join(abs_root, "service", "seeds-fallback.json")
    has_fallback = False
    if os.path.exists(fallback_src):
        shutil.copy2(fallback_src, os.path.join(cfg_out, "seeds-fallback.json"))
        has_fallback = True

    return version, web_count, has_fallback


def find_gradle(android_dir):
    gradlew = os.path.join(android_dir, "gradlew")
    if os.path.exists(gradlew) and os.access(gradlew, os.X_OK):
        return gradlew
    found = shutil.which("gradle")
    if found:
        return found
    raise RuntimeError("Gradle not found. Install Gradle 8.11.1+ or add android/gradlew.")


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
    ap = argparse.ArgumentParser(description="Build lightweight Jixen native Kotlin APK")
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--out", default=os.path.join(default_root, "Jixen.apk"))
    ap.add_argument("--sync-assets-only", action="store_true")
    ap.add_argument("--update-manifests", action="store_true")
    ap.add_argument("--debug", action="store_true")
    args = ap.parse_args()

    version, web_count, has_fallback = sync_assets(args.root)
    print(
        f"Synced Android assets: version={version}, web_files={web_count}, "
        f"seeds_fallback={has_fallback}"
    )
    if args.sync_assets_only:
        return

    android_dir = os.path.join(os.path.abspath(args.root), "android")
    gradle = find_gradle(android_dir)
    task = ":app:assembleDebug" if args.debug else ":app:assembleRelease"
    cmd = [gradle, task, "--no-daemon"]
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
