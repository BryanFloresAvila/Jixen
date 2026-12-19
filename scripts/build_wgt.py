#!/usr/bin/env python3
"""Package Jixen media player into a deterministic unsigned .wgt archive."""

import argparse
import hashlib
import json
import os
import zipfile

EXCLUDE_TOP_DIRS = {".git", ".github", "scripts", "rust", "android", "__pycache__"}
EXCLUDE_ROOT_FILES = {
    "README.md",
    "INSTALL.md",
    ".gitignore",
    "remote-config.json",
    "seeds.json",
    "version.json",
    "manifest.json",
}


def should_include(root_dir, full_path, filename):
    rel = os.path.relpath(full_path, root_dir)
    parts = rel.split(os.sep)
    if parts[0] in EXCLUDE_TOP_DIRS:
        return False
    if len(parts) == 1 and filename in EXCLUDE_ROOT_FILES:
        return False
    if filename.endswith((".wgt", ".ipk", ".apk", ".pyc", ".p12")) or filename == ".DS_Store":
        return False
    return True


def build_wgt(root_dir, out_path):
    abs_root = os.path.abspath(root_dir)
    abs_out = os.path.abspath(out_path)
    os.makedirs(os.path.dirname(abs_out) or ".", exist_ok=True)
    tmp_out = abs_out + ".tmp"

    file_count = 0
    with zipfile.ZipFile(tmp_out, "w", zipfile.ZIP_DEFLATED) as zf:
        for cur_root, dirs, files in os.walk(abs_root):
            dirs[:] = sorted(
                d for d in dirs
                if d not in ("__pycache__", ".git")
                and not (os.path.abspath(cur_root) == abs_root and d in EXCLUDE_TOP_DIRS)
            )
            for fname in sorted(files):
                fpath = os.path.join(cur_root, fname)
                if os.path.abspath(fpath) == abs_out or os.path.abspath(fpath) == tmp_out:
                    continue
                if not should_include(abs_root, fpath, fname):
                    continue
                rel = os.path.relpath(fpath, abs_root).replace(os.sep, "/")
                zi = zipfile.ZipInfo(rel, date_time=(2026, 12, 14, 0, 0, 0))
                zi.compress_type = zipfile.ZIP_DEFLATED
                zi.external_attr = (0o755 if os.access(fpath, os.X_OK) else 0o644) << 16
                with open(fpath, "rb") as fp:
                    zf.writestr(zi, fp.read())
                file_count += 1

    os.replace(tmp_out, abs_out)
    h = hashlib.sha256()
    size = os.path.getsize(abs_out)
    with open(abs_out, "rb") as fp:
        for chunk in iter(lambda: fp.read(65536), b""):
            h.update(chunk)
    return size, h.hexdigest(), file_count


def update_manifests(root_dir, out_name, sha256_hex):
    repo_slug = os.environ.get("GITHUB_REPOSITORY", "BryanFloresAvila/xuper-tizen-tv")
    for name in ("version.json", "manifest.json"):
        p = os.path.join(root_dir, name)
        if not os.path.exists(p):
            continue
        with open(p, "r", encoding="utf-8") as fp:
            data = json.load(fp)
        ver = str(data.get("version") or "1.0.0").lstrip("v")
        wgt_url = f"https://github.com/{repo_slug}/releases/download/v{ver}/{out_name}"
        if name == "version.json":
            data["wgtUrl"] = wgt_url
            data["wgtSha256"] = sha256_hex
        else:
            data["downloadUrl"] = wgt_url
            data["sha256"] = sha256_hex
        with open(p, "w", encoding="utf-8") as fp:
            json.dump(data, fp, indent=2, ensure_ascii=False)
            fp.write("\n")


def main():
    default_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--out", default=os.path.join(default_root, "Jixen-unsigned.wgt"))
    ap.add_argument("--update-manifests", action="store_true")
    args = ap.parse_args()

    size, digest, count = build_wgt(args.root, args.out)
    print(f"Built {args.out}: {size} bytes, {count} files, sha256={digest}")
    if args.update_manifests:
        update_manifests(args.root, os.path.basename(args.out), digest)
        print("Updated version.json and manifest.json with wgt sha256")


if __name__ == "__main__":
    main()
