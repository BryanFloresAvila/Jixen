#!/usr/bin/env python3
"""Package Jixen Media Player into a deterministic .ipk archive (zero external deps)."""

import argparse
import gzip
import hashlib
import io
import json
import os
import re
import tarfile

FIXED_MTIME = 1765670400  # 2025-12-14T00:00:00Z (deterministic builds)
APP_ID = "app.jixen.media"
SERVICE_ID = "app.jixen.media.service"
APP_ROOT_IN_TAR = f"./usr/palm/applications/{APP_ID}"
SVC_ROOT_IN_TAR = f"./usr/palm/services/{SERVICE_ID}"
PKG_ROOT_IN_TAR = f"./usr/palm/packages/{APP_ID}"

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


def add_tar_bytes(tf, arcname, data_bytes, mode=0o644):
    ti = tarfile.TarInfo(name=arcname)
    ti.size = len(data_bytes)
    ti.mode = mode
    ti.uid = 0
    ti.gid = 0
    ti.uname = "root"
    ti.gname = "root"
    ti.mtime = FIXED_MTIME
    tf.addfile(ti, io.BytesIO(data_bytes))


def make_targz(add_entries_fn):
    buf = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=buf, mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode="w", format=tarfile.GNU_FORMAT) as tf:
            add_entries_fn(tf)
    return buf.getvalue()


def ar_member(name, payload):
    if len(name) > 16:
        raise ValueError(f"ar member name too long: {name}")
    header = (
        f"{name:<16}"
        f"{FIXED_MTIME:<12}"
        f"{0:<6}"
        f"{0:<6}"
        f"{'100644':<8}"
        f"{len(payload):<10}"
        "`\n"
    ).encode("ascii")
    assert len(header) == 60
    pad = b"\n" if (len(payload) % 2) == 1 else b""
    return header + payload + pad


def build_ipk(root_dir, out_path):
    abs_root = os.path.abspath(root_dir)
    abs_out = os.path.abspath(out_path)
    os.makedirs(os.path.dirname(abs_out) or ".", exist_ok=True)
    version = read_widget_version(abs_root)

    appinfo = {
        "id": APP_ID,
        "version": version,
        "vendor": "JeedX",
        "type": "web",
        "main": "index.html",
        "title": "Jixen",
        "icon": "icon.png",
        "largeIcon": "icon.png",
        "bgColor": "#08090C",
        "iconColor": "#101218",
        "resolution": "1920x1080",
        "disableBackHistoryAPI": True,
        "handlesRelaunch": False,
        "requiredPermissions": [
            "time.query",
            "activity.operation",
            "application.launcher",
        ],
    }

    packageinfo = {
        "id": APP_ID,
        "version": version,
        "app": APP_ID,
        "services": [SERVICE_ID],
    }

    services_json = {
        "id": SERVICE_ID,
        "description": "Jixen Media Player local catalog and playback service",
        "engine": "node",
        "activityTimeout": 86400,
        "services": [{"name": SERVICE_ID}],
    }

    installed_bytes = 0
    file_count = 0

    def populate_data(tf):
        nonlocal installed_bytes, file_count

        # 1. Generated metadata JSONs
        for arc, obj in (
            (f"{PKG_ROOT_IN_TAR}/packageinfo.json", packageinfo),
            (f"{APP_ROOT_IN_TAR}/appinfo.json", appinfo),
            (f"{SVC_ROOT_IN_TAR}/services.json", services_json),
        ):
            raw = (json.dumps(obj, indent=2, ensure_ascii=False) + "\n").encode("utf-8")
            add_tar_bytes(tf, arc, raw)
            installed_bytes += len(raw)
            file_count += 1

        # 2. Frontend app files
        for cur_root, dirs, files in os.walk(abs_root):
            dirs[:] = sorted(
                d for d in dirs
                if d not in ("__pycache__", ".git")
                and not (os.path.abspath(cur_root) == abs_root and d in EXCLUDE_TOP_DIRS)
            )
            for fname in sorted(files):
                fpath = os.path.join(cur_root, fname)
                if os.path.abspath(fpath) == abs_out:
                    continue
                rel = os.path.relpath(fpath, abs_root).replace(os.sep, "/")
                parts = rel.split("/")
                if len(parts) == 1 and fname in EXCLUDE_ROOT_FILES:
                    continue
                if fname.endswith((".wgt", ".ipk", ".apk", ".pyc", ".p12")) or fname == ".DS_Store":
                    continue
                raw = open(fpath, "rb").read()
                if rel == "index.html":
                    raw = transform_index_html(raw)
                mode = 0o755 if os.access(fpath, os.X_OK) else 0o644
                add_tar_bytes(tf, f"{APP_ROOT_IN_TAR}/{rel}", raw, mode=mode)
                installed_bytes += len(raw)
                file_count += 1

        # 3. Backend service files (excluding WGT-only entry.js)
        svc_dir = os.path.join(abs_root, "service")
        for cur_root, dirs, files in os.walk(svc_dir):
            dirs[:] = sorted(d for d in dirs if d not in ("__pycache__", ".git", "node_modules"))
            for fname in sorted(files):
                fpath = os.path.join(cur_root, fname)
                rel = os.path.relpath(fpath, svc_dir).replace(os.sep, "/")
                if rel == "entry.js" or fname.endswith((".pyc",)) or fname == ".DS_Store":
                    continue
                raw = open(fpath, "rb").read()
                mode = 0o755 if os.access(fpath, os.X_OK) else 0o644
                add_tar_bytes(tf, f"{SVC_ROOT_IN_TAR}/{rel}", raw, mode=mode)
                installed_bytes += len(raw)
                file_count += 1

    data_tgz = make_targz(populate_data)
    installed_kb = max(1, (installed_bytes + 1023) // 1024)

    control_txt = (
        f"Package: {APP_ID}\n"
        f"Version: {version}\n"
        "Section: misc\n"
        "Priority: optional\n"
        "Architecture: all\n"
        f"Installed-Size: {installed_kb}\n"
        "Maintainer: JeedX <jixen@jixen.app>\n"
        "Description: Jixen Media Player\n"
        "webOS-Package-Format-Version: 2\n"
        "webOS-Packager-Version: 1.0.0\n"
    ).encode("utf-8")

    control_tgz = make_targz(lambda tf: add_tar_bytes(tf, "./control", control_txt))
    debian_binary = b"2.0\n"

    ar_data = (
        b"!<arch>\n"
        + ar_member("debian-binary", debian_binary)
        + ar_member("control.tar.gz", control_tgz)
        + ar_member("data.tar.gz", data_tgz)
    )

    tmp_out = abs_out + ".tmp"
    with open(tmp_out, "wb") as fp:
        fp.write(ar_data)
    os.replace(tmp_out, abs_out)

    digest = hashlib.sha256(ar_data).hexdigest()
    return len(ar_data), digest, file_count, version


def update_manifests(root_dir, out_name, sha256_hex, version):
    repo_slug = os.environ.get("GITHUB_REPOSITORY", "BryanFloresAvila/xuper-tizen-tv")
    ipk_url = f"https://github.com/{repo_slug}/releases/download/v{version}/{out_name}"
    for name in ("version.json", "manifest.json"):
        p = os.path.join(root_dir, name)
        if not os.path.exists(p):
            continue
        with open(p, "r", encoding="utf-8") as fp:
            data = json.load(fp)
        data["ipkUrl"] = ipk_url
        data["ipkSha256"] = sha256_hex
        with open(p, "w", encoding="utf-8") as fp:
            json.dump(data, fp, indent=2, ensure_ascii=False)
            fp.write("\n")


def main():
    default_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ap = argparse.ArgumentParser(description="Build deterministic Jixen .ipk package")
    ap.add_argument("--root", default=default_root)
    ap.add_argument("--out", default=os.path.join(default_root, "Jixen.ipk"))
    ap.add_argument("--update-manifests", action="store_true")
    args = ap.parse_args()

    size, digest, count, version = build_ipk(args.root, args.out)
    print(f"Built {args.out}: {size} bytes, {count} files, version={version}, sha256={digest}")
    if args.update_manifests:
        update_manifests(args.root, os.path.basename(args.out), digest, version)
        print("Updated version.json and manifest.json with ipk sha256")


if __name__ == "__main__":
    main()
