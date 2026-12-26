#!/usr/bin/env python3
"""LAN-accessible Smart TV Web Emulator for Jixen Media Player.

Runs the local Node backend (service/entry.js) and serves the web UI
inside an emulated 1920x1080 TV shell with touch/keyboard remote
control, Smart TV API mocks, live error logs, and transparent reverse
proxying of localhost service/media/HLS streams to iPad/iPhone on the same LAN.
"""

import argparse
import atexit
import datetime
import http.client
import json
import mimetypes
import os
import re
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
REAL_PROJECT_ROOT = os.path.realpath(PROJECT_ROOT)
DEV_DATA_DIR = os.path.join(SCRIPT_DIR, ".dev-data")
CLIENT_LOG_PATH = os.path.join(DEV_DATA_DIR, "client-logs.jsonl")
SERVICE_LOG_PATH = os.path.join(DEV_DATA_DIR, "service.log")
REMUX_LOG_PATH = os.path.join(DEV_DATA_DIR, "remux.log")
MAX_LOG_BYTES = 2 * 1024 * 1024
CHUNK_SIZE = 65536

LOCAL_URL_RE = re.compile(rb"http://(?:127\.0\.0\.1|localhost):(\d+)(/|[\"'\s]|$)")
VOD_PROXY_TS_RE = re.compile(r"/__proxy/(\d+)/media/([a-f0-9]{24})/stream\.ts(?:$|\?)")
HLS_DEV_RE = re.compile(r"^/__dev/hls/(\d+)/([a-f0-9]{24})/(index\.m3u8|init\.mp4|seg_\d+\.m4s)$")
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")

mimetypes.init()
mimetypes.add_type("application/javascript; charset=utf-8", ".js")
mimetypes.add_type("text/css; charset=utf-8", ".css")
mimetypes.add_type("application/json; charset=utf-8", ".json")
mimetypes.add_type("application/vnd.apple.mpegurl", ".m3u8")
mimetypes.add_type("video/mp2t", ".ts")
mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/iso.segment", ".m4s")
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("image/svg+xml", ".svg")


def detect_lan_ip():
    s = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        if ip:
            return ip
    except OSError:
        pass
    finally:
        if s is not None:
            try:
                s.close()
            except OSError:
                pass
    return "127.0.0.1"


class EmulatorState:
    def __init__(self, shim_port, server_port):
        self.shim_port = shim_port
        self.server_port = server_port
        self.allowed_ports = {shim_port, 8920}
        self.ports_lock = threading.Lock()
        self.log_lock = threading.Lock()
        self.service_proc = None
        self.service_log_fp = None
        self.ffmpeg_bin = shutil.which("ffmpeg")
        self.remux_lock = threading.Lock()
        self.remux_proc = None
        self.remux_log_fp = None
        self.remux_token = ""
        self.remux_dir = os.path.join(DEV_DATA_DIR, "remux")

    def _stop_remux_locked(self):
        proc = self.remux_proc
        self.remux_proc = None
        self.remux_token = ""
        if proc is not None and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=2)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        if self.remux_log_fp is not None:
            try:
                self.remux_log_fp.close()
            except Exception:
                pass
            self.remux_log_fp = None

    def stop_remux(self):
        with self.remux_lock:
            self._stop_remux_locked()

    def ensure_remux(self, port, tok, codec="hevc"):
        if not self.ffmpeg_bin:
            return False
        tok_dir = os.path.join(self.remux_dir, tok)
        m3u8_path = os.path.join(tok_dir, "index.m3u8")
        init_path = os.path.join(tok_dir, "init.mp4")

        with self.remux_lock:
            reuse = (
                self.remux_token == tok
                and self.remux_proc is not None
                and os.path.isdir(tok_dir)
                and (self.remux_proc.poll() is None or os.path.isfile(m3u8_path))
            )
            if not reuse:
                self._stop_remux_locked()
                os.makedirs(self.remux_dir, exist_ok=True)
                try:
                    for name in os.listdir(self.remux_dir):
                        shutil.rmtree(os.path.join(self.remux_dir, name), ignore_errors=True)
                except OSError:
                    pass
                os.makedirs(tok_dir, exist_ok=True)
                os.makedirs(DEV_DATA_DIR, exist_ok=True)
                self.remux_log_fp = open(REMUX_LOG_PATH, "ab")
                cmd = [
                    self.ffmpeg_bin,
                    "-hide_banner",
                    "-loglevel", "warning",
                    "-probesize", "2097152",
                    "-analyzeduration", "2000000",
                    "-fflags", "+genpts+discardcorrupt",
                    "-i", f"http://127.0.0.1:{port}/media/{tok}/stream.ts",
                    "-map", "0:v:0",
                    "-map", "0:a:0?",
                    "-c:v", "copy",
                ]
                if codec == "hevc":
                    cmd.extend(["-tag:v", "hvc1"])
                cmd.extend([
                    "-c:a", "aac",
                    "-b:a", "128k",
                    "-ac", "2",
                    "-f", "hls",
                    "-hls_time", "4",
                    "-hls_list_size", "0",
                    "-hls_playlist_type", "event",
                    "-hls_segment_type", "fmp4",
                    "-hls_fmp4_init_filename", "init.mp4",
                    "-hls_flags", "independent_segments",
                    "-hls_segment_filename", os.path.join(tok_dir, "seg_%05d.m4s"),
                    m3u8_path,
                ])
                self.remux_proc = subprocess.Popen(
                    cmd,
                    stdout=self.remux_log_fp,
                    stderr=subprocess.STDOUT,
                )
                self.remux_token = tok
            proc = self.remux_proc

        deadline = time.time() + 35.0
        while time.time() < deadline:
            if os.path.isfile(m3u8_path) and os.path.isfile(init_path) and os.path.getsize(init_path) > 0:
                try:
                    with open(m3u8_path, "r", encoding="utf-8", errors="replace") as fp:
                        txt = fp.read()
                    if "#EXTINF:" in txt:
                        return True
                except OSError:
                    pass
            if proc is not None and proc.poll() is not None:
                return os.path.isfile(m3u8_path)
            time.sleep(0.15)
        return os.path.isfile(m3u8_path)

    def is_port_allowed(self, port):
        with self.ports_lock:
            if port in self.allowed_ports:
                return True
        self.refresh_allowed_ports()
        with self.ports_lock:
            return port in self.allowed_ports

    def refresh_allowed_ports(self):
        conn = None
        try:
            conn = http.client.HTTPConnection("127.0.0.1", self.shim_port, timeout=3)
            conn.request("POST", "/rpc/ping", body=b"{}", headers={"Content-Type": "application/json"})
            resp = conn.getresponse()
            raw = resp.read()
            if resp.status == 200:
                data = json.loads(raw.decode("utf-8", "replace"))
                with self.ports_lock:
                    for key in ("proxyPort", "relayPort"):
                        val = data.get(key)
                        if isinstance(val, int) and val > 0:
                            self.allowed_ports.add(val)
        except Exception:
            pass
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass

    def append_client_log(self, entry):
        if not isinstance(entry, dict):
            entry = {"level": "info", "message": str(entry)}
        entry.setdefault("ts", datetime.datetime.now(datetime.timezone.utc).isoformat())
        line = json.dumps(entry, ensure_ascii=False) + "\n"
        with self.log_lock:
            os.makedirs(DEV_DATA_DIR, exist_ok=True)
            if os.path.exists(CLIENT_LOG_PATH) and os.path.getsize(CLIENT_LOG_PATH) > MAX_LOG_BYTES:
                try:
                    with open(CLIENT_LOG_PATH, "rb") as fp:
                        fp.seek(-MAX_LOG_BYTES // 2, os.SEEK_END)
                        tail = fp.read()
                    nl = tail.find(b"\n")
                    if nl != -1:
                        tail = tail[nl + 1:]
                    with open(CLIENT_LOG_PATH, "wb") as fp:
                        fp.write(tail)
                except OSError:
                    pass
            with open(CLIENT_LOG_PATH, "a", encoding="utf-8") as fp:
                fp.write(line)

    def read_client_logs(self, limit=100):
        with self.log_lock:
            if not os.path.exists(CLIENT_LOG_PATH):
                return []
            try:
                with open(CLIENT_LOG_PATH, "r", encoding="utf-8", errors="replace") as fp:
                    lines = fp.readlines()
            except OSError:
                return []
        entries = []
        for raw in lines[-limit:]:
            raw = raw.strip()
            if not raw:
                continue
            try:
                entries.append(json.loads(raw))
            except json.JSONDecodeError:
                entries.append({"level": "raw", "message": raw})
        return entries


EMULATOR_SHELL_HTML = r"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<title>Jixen · Media Player Emulator</title>
<style>
  :root {
    --bg: #050609;
    --glass: rgba(15, 19, 28, 0.56);
    --glass-strong: rgba(15, 19, 28, 0.9);
    --btn-glass: rgba(255, 255, 255, 0.1);
    --border: rgba(255, 255, 255, 0.16);
    --text: #eef2f7;
    --muted: #a3b1c6;
    --accent: #3b82f6;
    --danger: #ef4444;
    --ok: #22c55e;
    --sat: env(safe-area-inset-top, 0px);
    --sar: env(safe-area-inset-right, 0px);
    --sab: env(safe-area-inset-bottom, 0px);
    --sal: env(safe-area-inset-left, 0px);
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    touch-action: manipulation;
  }
  button {
    font: inherit;
    color: inherit;
    background: var(--btn-glass);
    border: 1px solid var(--border);
    border-radius: 12px;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  button:active {
    transform: scale(0.94);
    background: rgba(255, 255, 255, 0.24);
  }

  /* 100% Fullscreen TV Stage */
  .stage-wrap {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    width: 100dvw;
    height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #000;
    overflow: hidden;
  }
  @media (orientation: portrait) {
    .stage-wrap {
      align-items: flex-start;
      padding-top: var(--sat);
    }
  }
  .tv-bezel {
    position: relative;
    background: #000;
    overflow: hidden;
    flex: 0 0 auto;
  }
  .tv-scale {
    width: 1920px;
    height: 1080px;
    transform-origin: 0 0;
    background: #000;
  }
  #tv-frame {
    width: 1920px;
    height: 1080px;
    border: 0;
    display: block;
    background: #000;
  }

  /* Auto-fade top-right floating mini pill */
  .mini-pill {
    position: fixed;
    top: max(10px, var(--sat));
    right: max(10px, var(--sar));
    z-index: 60;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    border-radius: 999px;
    background: rgba(15, 19, 28, 0.62);
    border: 1px solid var(--border);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    opacity: 0.92;
    transition: opacity 0.28s ease;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
  }
  .mini-pill.dimmed { opacity: 0.34; }
  .mini-pill:hover,
  .mini-pill:active,
  .mini-pill.awake { opacity: 0.96; }
  .mp-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--ok);
    margin: 0 3px 0 4px;
    flex: 0 0 auto;
  }
  .mp-btn {
    height: 30px;
    min-width: 30px;
    padding: 0 9px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    border: 1px solid transparent;
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    white-space: nowrap;
  }
  .mp-btn.mode {
    background: rgba(59, 130, 246, 0.28);
    border-color: rgba(59, 130, 246, 0.55);
    color: #dbeafe;
  }
  .mp-btn.active {
    background: var(--accent);
    color: #fff;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 17px;
    height: 17px;
    padding: 0 5px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 800;
    background: rgba(255, 255, 255, 0.16);
  }
  .badge.has-errors { background: var(--danger); color: #fff; }

  /* Mode 1: Draggable Translucent Floating Remote */
  .float-remote {
    position: fixed;
    z-index: 50;
    width: 186px;
    padding: 8px;
    border-radius: 22px;
    background: var(--glass);
    border: 1px solid var(--border);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55);
    opacity: 0.54;
    transition: opacity 0.25s ease, width 0.2s ease, border-radius 0.2s ease;
    display: none;
    flex-direction: column;
    gap: 8px;
    touch-action: none;
  }
  body.mode-pad .float-remote { display: flex; }
  .float-remote:hover,
  .float-remote:active,
  .float-remote.awake,
  .float-remote.dragging {
    opacity: 0.96;
  }
  .float-remote.collapsed {
    width: 46px;
    height: 46px;
    padding: 0;
    border-radius: 50%;
    align-items: center;
    justify-content: center;
  }
  .float-remote.collapsed .fr-body,
  .float-remote.collapsed .fr-handle-title,
  .float-remote.collapsed .fr-min { display: none; }
  .fr-bubble-icon {
    display: none;
    font-size: 20px;
    line-height: 1;
    width: 46px;
    height: 46px;
    border-radius: 50%;
    border: 0;
    background: transparent;
    align-items: center;
    justify-content: center;
  }
  .float-remote.collapsed .fr-bubble-icon { display: flex; }
  .float-remote.collapsed .fr-head { display: none; }

  .fr-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px;
    padding: 2px 2px 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    cursor: grab;
    touch-action: none;
  }
  .float-remote.dragging .fr-head { cursor: grabbing; }
  .fr-handle-title {
    flex: 1 1 auto;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--muted);
    display: flex;
    align-items: center;
    gap: 5px;
    user-select: none;
    -webkit-user-select: none;
  }
  .fr-min {
    width: 24px;
    height: 22px;
    border-radius: 8px;
    font-size: 14px;
    line-height: 1;
    padding: 0;
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .fr-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .dpad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 44px);
    gap: 5px;
    align-items: stretch;
  }
  .dpad .empty { pointer-events: none; visibility: hidden; }
  .dpad-btn {
    border-radius: 14px;
    font-size: 16px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(255, 255, 255, 0.12);
    border: 1px solid rgba(255, 255, 255, 0.16);
    touch-action: none;
  }
  .dpad-btn.ok {
    border-radius: 50%;
    background: rgba(59, 130, 246, 0.78);
    border-color: rgba(255, 255, 255, 0.35);
    font-size: 13px;
    letter-spacing: 0.04em;
    color: #fff;
  }

  .fr-essentials {
    display: grid;
    grid-template-columns: 1.15fr 0.9fr 0.95fr;
    gap: 5px;
  }
  .fr-btn {
    height: 36px;
    padding: 0 4px;
    font-size: 11px;
    font-weight: 700;
    border-radius: 11px;
    display: flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
  }
  .fr-btn.active {
    background: rgba(59, 130, 246, 0.55);
    border-color: rgba(59, 130, 246, 0.8);
    color: #fff;
  }

  /* Extra Keys Popover (shared by Floating Remote & Trackpad Dock) */
  .extra-popover {
    position: fixed;
    z-index: 65;
    width: 248px;
    max-width: calc(100vw - 20px);
    padding: 10px;
    border-radius: 18px;
    background: var(--glass-strong);
    border: 1px solid rgba(255, 255, 255, 0.2);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.75);
    display: none;
    flex-direction: column;
    gap: 8px;
  }
  .extra-popover.open { display: flex; }
  .ep-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .ep-close {
    width: 24px;
    height: 24px;
    border-radius: 8px;
    font-size: 13px;
    padding: 0;
  }
  .ep-row { display: grid; gap: 6px; }
  .cols-2 { grid-template-columns: 1fr 1fr; }
  .cols-3 { grid-template-columns: repeat(3, 1fr); }
  .cols-4 { grid-template-columns: repeat(4, 1fr); }
  .ep-btn {
    min-height: 36px;
    padding: 4px;
    font-size: 12px;
    font-weight: 700;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .ep-btn.exit { background: rgba(239, 68, 68, 0.2); border-color: rgba(239, 68, 68, 0.4); }
  .ep-btn.zero { grid-column: span 3; }
  .color-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    display: inline-block;
  }
  .ep-hint {
    font-size: 10px;
    line-height: 1.35;
    color: var(--muted);
    text-align: center;
  }

  /* Mode 2: Transparent Apple TV Trackpad Overlay */
  .touch-pad {
    position: fixed;
    inset: 0;
    z-index: 42;
    display: none;
    touch-action: none;
    background: transparent;
  }
  body.mode-touch .touch-pad { display: block; }

  .tp-feedback {
    position: fixed;
    left: 50%;
    top: 50%;
    width: 72px;
    height: 72px;
    margin-left: -36px;
    margin-top: -36px;
    border-radius: 50%;
    background: rgba(15, 19, 28, 0.72);
    border: 1px solid rgba(255, 255, 255, 0.28);
    color: #fff;
    font-size: 28px;
    font-weight: 800;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    opacity: 0;
    transform: scale(0.8);
    transition: opacity 0.16s ease, transform 0.16s ease;
    z-index: 44;
  }
  .tp-feedback.show {
    opacity: 0.95;
    transform: scale(1);
  }

  .tp-tip {
    position: fixed;
    top: max(12px, var(--sat));
    left: 50%;
    transform: translateX(-50%);
    padding: 5px 12px;
    border-radius: 999px;
    background: rgba(15, 19, 28, 0.72);
    border: 1px solid var(--border);
    font-size: 11px;
    font-weight: 600;
    color: #dbeafe;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.3s ease;
    z-index: 45;
    white-space: nowrap;
  }
  .tp-tip.show { opacity: 0.95; }

  .touch-dock {
    position: fixed;
    left: 50%;
    bottom: max(12px, var(--sab));
    transform: translateX(-50%);
    z-index: 50;
    display: none;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border-radius: 999px;
    background: var(--glass);
    border: 1px solid var(--border);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
    opacity: 0.45;
    transition: opacity 0.25s ease;
  }
  body.mode-touch .touch-dock { display: flex; }
  .touch-dock:hover,
  .touch-dock:active,
  .touch-dock.awake { opacity: 0.96; }
  .td-btn {
    height: 36px;
    min-width: 44px;
    padding: 0 11px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
  }
  .td-btn.active {
    background: rgba(59, 130, 246, 0.6);
    border-color: rgba(59, 130, 246, 0.85);
    color: #fff;
  }

  /* Logs Drawer */
  .logs-drawer {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: 46%;
    min-height: 200px;
    background: rgba(12, 15, 22, 0.96);
    border-top: 1px solid var(--border);
    display: none;
    flex-direction: column;
    z-index: 80;
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    padding-bottom: var(--sab);
  }
  .logs-drawer.open { display: flex; }
  .logs-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border);
    gap: 8px;
  }
  .logs-actions { display: flex; align-items: center; gap: 6px; }
  .lg-btn { padding: 5px 10px; font-size: 12px; font-weight: 600; border-radius: 8px; }
  .logs-body {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: 8px 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
    line-height: 1.45;
  }
  .log-item {
    padding: 4px 6px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    word-break: break-word;
    white-space: pre-wrap;
  }
  .log-item.error { color: #fca5a5; background: rgba(239, 68, 68, 0.08); }
  .log-item.warn { color: #fcd34d; }
  .log-item.snapshot { color: #93c5fd; background: rgba(59, 130, 246, 0.08); }
</style>
</head>
<body class="mode-pad">

<main class="stage-wrap" id="stage-wrap">
  <div class="tv-bezel" id="tv-bezel">
    <div class="tv-scale" id="tv-scale">
      <iframe id="tv-frame" src="/app/index.html" allow="autoplay; fullscreen" allowfullscreen></iframe>
    </div>
  </div>
</main>

<!-- Auto-fade floating mini pill -->
<nav class="mini-pill" id="mini-pill" aria-label="Herramientas del emulador">
  <span class="mp-dot" title="Servicio conectado"></span>
  <button class="mp-btn mode" id="btn-mode" title="Cambiar modo: Pad / Touch / Limpio">Pad</button>
  <button class="mp-btn" id="btn-reload" title="Recargar TV">↻</button>
  <button class="mp-btn" id="btn-logs" title="Ver logs">Logs <span class="badge" id="err-badge">0</span></button>
  <button class="mp-btn" id="btn-snap" title="Guardar snapshot">📸</button>
</nav>

<!-- Mode 1: Draggable Translucent Floating Remote -->
<aside class="float-remote" id="float-remote" aria-label="Mando flotante">
  <div class="fr-head" id="fr-drag-handle">
    <span class="fr-handle-title">⋮⋮ Mando</span>
    <button class="fr-min" id="btn-fr-min" title="Minimizar">—</button>
  </div>
  <button class="fr-bubble-icon" id="btn-fr-expand" title="Expandir mando">🎮</button>
  <div class="fr-body">
    <div class="dpad">
      <div class="empty"></div>
      <button class="dpad-btn" data-code="38" data-key="ArrowUp" data-repeat="1" aria-label="Arriba">▲</button>
      <div class="empty"></div>
      <button class="dpad-btn" data-code="37" data-key="ArrowLeft" data-repeat="1" aria-label="Izquierda">◀</button>
      <button class="dpad-btn ok" data-code="13" data-key="Enter" aria-label="OK">OK</button>
      <button class="dpad-btn" data-code="39" data-key="ArrowRight" data-repeat="1" aria-label="Derecha">▶</button>
      <div class="empty"></div>
      <button class="dpad-btn" data-code="40" data-key="ArrowDown" data-repeat="1" aria-label="Abajo">▼</button>
      <div class="empty"></div>
    </div>
    <div class="fr-essentials">
      <button class="fr-btn" data-code="10009" data-key="Return">← Volver</button>
      <button class="fr-btn" data-code="10252" data-key="MediaPlayPause">⏯</button>
      <button class="fr-btn" id="btn-more-pad">⋯ Más</button>
    </div>
  </div>
</aside>

<!-- Mode 2: Transparent Apple TV Trackpad Overlay -->
<div class="touch-pad" id="touch-pad" aria-label="Trackpad táctil"></div>
<div class="tp-feedback" id="tp-feedback"></div>
<div class="tp-tip" id="tp-tip">Desliza para mover · Toca para OK</div>
<div class="touch-dock" id="touch-dock" aria-label="Controles rápidos">
  <button class="td-btn" data-code="10009" data-key="Return">← Volver</button>
  <button class="td-btn" data-code="10252" data-key="MediaPlayPause">⏯</button>
  <button class="td-btn" data-code="428" data-key="ChannelDown">CH−</button>
  <button class="td-btn" data-code="427" data-key="ChannelUp">CH+</button>
  <button class="td-btn" id="btn-more-touch">⋯ Más</button>
</div>

<!-- Shared Extra Controls Popover -->
<div class="extra-popover" id="extra-popover" aria-label="Controles adicionales">
  <div class="ep-head">
    <span>Controles extra</span>
    <button class="ep-close" id="btn-close-extra" aria-label="Cerrar">✕</button>
  </div>
  <div class="ep-row cols-4">
    <button class="ep-btn" data-code="412" data-key="MediaRewind" title="Retroceder">⏪</button>
    <button class="ep-btn" data-code="10252" data-key="MediaPlayPause" title="Play/Pause">⏯</button>
    <button class="ep-btn" data-code="417" data-key="MediaFastForward" title="Avanzar">⏩</button>
    <button class="ep-btn" data-code="413" data-key="MediaStop" title="Stop">⏹</button>
  </div>
  <div class="ep-row cols-2">
    <button class="ep-btn" data-code="427" data-key="ChannelUp">CH +</button>
    <button class="ep-btn" data-code="428" data-key="ChannelDown">CH −</button>
  </div>
  <div class="ep-row cols-2">
    <button class="ep-btn" data-code="457" data-key="Info">Info</button>
    <button class="ep-btn exit" data-code="10182" data-key="Exit">Salir</button>
  </div>
  <div class="ep-row cols-4">
    <button class="ep-btn" data-code="403" data-key="ColorF0Red" title="Rojo (Último canal)"><span class="color-dot" style="background:#ef4444"></span></button>
    <button class="ep-btn" data-code="404" data-key="ColorF1Green" title="Verde (Formato)"><span class="color-dot" style="background:#22c55e"></span></button>
    <button class="ep-btn" data-code="405" data-key="ColorF2Yellow" title="Amarillo (Favorito)"><span class="color-dot" style="background:#eab308"></span></button>
    <button class="ep-btn" data-code="406" data-key="ColorF3Blue" title="Azul (Info)"><span class="color-dot" style="background:#3b82f6"></span></button>
  </div>
  <div class="ep-row cols-3">
    <button class="ep-btn" data-code="49" data-key="1">1</button>
    <button class="ep-btn" data-code="50" data-key="2">2</button>
    <button class="ep-btn" data-code="51" data-key="3">3</button>
    <button class="ep-btn" data-code="52" data-key="4">4</button>
    <button class="ep-btn" data-code="53" data-key="5">5</button>
    <button class="ep-btn" data-code="54" data-key="6">6</button>
    <button class="ep-btn" data-code="55" data-key="7">7</button>
    <button class="ep-btn" data-code="56" data-key="8">8</button>
    <button class="ep-btn" data-code="57" data-key="9">9</button>
    <button class="ep-btn zero" data-code="48" data-key="0">0 (Último canal)</button>
  </div>
  <div class="ep-hint">Teclado: Flechas · Enter · 0–9 · R/G/Y/B · Esc = Volver · Espacio = Play/Pause</div>
</div>

<!-- Logs & Snapshots Drawer -->
<section class="logs-drawer" id="logs-drawer">
  <div class="logs-head">
    <strong>Logs &amp; Snapshots del TV</strong>
    <div class="logs-actions">
      <button class="lg-btn" id="btn-snap-2">Snapshot</button>
      <button class="lg-btn" id="btn-copy-logs">Copiar</button>
      <button class="lg-btn" id="btn-clear-logs">Limpiar</button>
      <button class="lg-btn" id="btn-close-logs">Cerrar</button>
    </div>
  </div>
  <div class="logs-body" id="logs-body"></div>
</section>

<script>
(function () {
  "use strict";
  var MODE_KEY = "jixen_emu_mode";
  var POS_KEY = "jixen_emu_pos";
  var MODES = ["pad", "touch", "clean"];
  var MODE_LABELS = { pad: "Pad", touch: "Touch", clean: "Limpio" };

  var stageWrap = document.getElementById("stage-wrap");
  var tvBezel = document.getElementById("tv-bezel");
  var tvScale = document.getElementById("tv-scale");
  var tvFrame = document.getElementById("tv-frame");

  var miniPill = document.getElementById("mini-pill");
  var btnMode = document.getElementById("btn-mode");
  var btnReload = document.getElementById("btn-reload");
  var btnLogs = document.getElementById("btn-logs");
  var btnSnap = document.getElementById("btn-snap");
  var btnSnap2 = document.getElementById("btn-snap-2");
  var btnCopyLogs = document.getElementById("btn-copy-logs");
  var btnClearLogs = document.getElementById("btn-clear-logs");
  var btnCloseLogs = document.getElementById("btn-close-logs");
  var errBadge = document.getElementById("err-badge");

  var floatRemote = document.getElementById("float-remote");
  var dragHandle = document.getElementById("fr-drag-handle");
  var btnFrMin = document.getElementById("btn-fr-min");
  var btnFrExpand = document.getElementById("btn-fr-expand");
  var btnMorePad = document.getElementById("btn-more-pad");
  var btnMoreTouch = document.getElementById("btn-more-touch");
  var extraPopover = document.getElementById("extra-popover");
  var btnCloseExtra = document.getElementById("btn-close-extra");

  var touchPad = document.getElementById("touch-pad");
  var touchDock = document.getElementById("touch-dock");
  var tpFeedback = document.getElementById("tp-feedback");
  var tpTip = document.getElementById("tp-tip");

  var logsDrawer = document.getElementById("logs-drawer");
  var logsBody = document.getElementById("logs-body");

  var logs = [];
  var errCount = 0;
  var currentMode = "pad";
  var pillDimTimer = null;
  var awakeTimer = null;
  var tpTipTimer = null;
  var tpFbTimer = null;

  function layoutStage() {
    var rect = stageWrap.getBoundingClientRect();
    var cs = window.getComputedStyle(stageWrap);
    var padT = parseFloat(cs.paddingTop) || 0;
    var padB = parseFloat(cs.paddingBottom) || 0;
    var padL = parseFloat(cs.paddingLeft) || 0;
    var padR = parseFloat(cs.paddingRight) || 0;
    var availW = Math.max(160, rect.width - padL - padR);
    var availH = Math.max(90, rect.height - padT - padB);
    var scale = Math.min(availW / 1920, availH / 1080);
    var w = Math.floor(1920 * scale);
    var h = Math.floor(1080 * scale);
    tvBezel.style.width = w + "px";
    tvBezel.style.height = h + "px";
    tvScale.style.transform = "scale(" + scale + ")";
    clampRemote();
    if (extraPopover.classList.contains("open")) positionExtraPopover();
  }

  function wakePill() {
    miniPill.classList.remove("dimmed");
    miniPill.classList.add("awake");
    if (pillDimTimer) clearTimeout(pillDimTimer);
    pillDimTimer = setTimeout(function () {
      miniPill.classList.remove("awake");
      miniPill.classList.add("dimmed");
    }, 3500);
  }

  function wakeControls() {
    floatRemote.classList.add("awake");
    touchDock.classList.add("awake");
    wakePill();
    if (awakeTimer) clearTimeout(awakeTimer);
    awakeTimer = setTimeout(function () {
      floatRemote.classList.remove("awake");
      touchDock.classList.remove("awake");
    }, 2400);
  }

  function defaultRemotePos() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var rw = floatRemote.offsetWidth || 186;
    var rh = floatRemote.offsetHeight || 220;
    if (vh > vw) {
      // Portrait: sit comfortably in the black area beneath the 16:9 TV
      var tvH = Math.floor(vw * 9 / 16);
      var belowY = tvH + Math.max(18, Math.floor((vh - tvH - rh) / 2));
      return { x: Math.round((vw - rw) / 2), y: Math.min(vh - rh - 16, belowY) };
    }
    return { x: vw - rw - 16, y: vh - rh - 18 };
  }

  function clampRemote(x, y) {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var rw = floatRemote.offsetWidth || (floatRemote.classList.contains("collapsed") ? 46 : 186);
    var rh = floatRemote.offsetHeight || (floatRemote.classList.contains("collapsed") ? 46 : 220);
    if (typeof x !== "number" || typeof y !== "number") {
      x = parseFloat(floatRemote.style.left);
      y = parseFloat(floatRemote.style.top);
      if (isNaN(x) || isNaN(y)) {
        var d = defaultRemotePos();
        x = d.x;
        y = d.y;
      }
    }
    x = Math.max(8, Math.min(vw - rw - 8, x));
    y = Math.max(8, Math.min(vh - rh - 8, y));
    floatRemote.style.left = Math.round(x) + "px";
    floatRemote.style.top = Math.round(y) + "px";
    return { x: Math.round(x), y: Math.round(y) };
  }

  function loadRemotePos() {
    try {
      var raw = localStorage.getItem(POS_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p.x === "number" && typeof p.y === "number") {
          clampRemote(p.x, p.y);
          return;
        }
      }
    } catch (e) {}
    var d = defaultRemotePos();
    clampRemote(d.x, d.y);
  }

  function saveRemotePos(x, y) {
    try { localStorage.setItem(POS_KEY, JSON.stringify({ x: x, y: y })); } catch (e) {}
  }

  function setMode(mode) {
    if (MODES.indexOf(mode) < 0) mode = "pad";
    currentMode = mode;
    document.body.classList.remove("mode-pad", "mode-touch", "mode-clean");
    document.body.classList.add("mode-" + mode);
    btnMode.textContent = MODE_LABELS[mode];
    toggleExtra(false);
    try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
    if (mode === "pad") {
      loadRemotePos();
    } else if (mode === "touch") {
      tpTip.classList.add("show");
      if (tpTipTimer) clearTimeout(tpTipTimer);
      tpTipTimer = setTimeout(function () { tpTip.classList.remove("show"); }, 2600);
    }
    wakeControls();
  }

  function positionExtraPopover() {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var pw = extraPopover.offsetWidth || 248;
    var ph = extraPopover.offsetHeight || 310;
    var anchor = currentMode === "touch" ? touchDock : floatRemote;
    var ar = anchor.getBoundingClientRect();
    var left = currentMode === "touch"
      ? (vw - pw) / 2
      : (ar.left > pw + 18 ? ar.left - pw - 10 : Math.min(vw - pw - 10, ar.right + 10));
    var top = currentMode === "touch"
      ? ar.top - ph - 10
      : Math.max(12, Math.min(vh - ph - 12, ar.top));
    left = Math.max(10, Math.min(vw - pw - 10, left));
    top = Math.max(10, Math.min(vh - ph - 10, top));
    extraPopover.style.left = Math.round(left) + "px";
    extraPopover.style.top = Math.round(top) + "px";
  }

  function toggleExtra(force) {
    var open = typeof force === "boolean" ? force : !extraPopover.classList.contains("open");
    extraPopover.classList.toggle("open", open);
    btnMorePad.classList.toggle("active", open);
    btnMoreTouch.classList.toggle("active", open);
    if (open) {
      positionExtraPopover();
      wakeControls();
    }
  }

  function sendKey(keyCode, key) {
    wakeControls();
    try {
      if (tvFrame.contentWindow) {
        tvFrame.contentWindow.postMessage({
          type: "__jixen_dev_key",
          keyCode: Number(keyCode),
          key: key || ""
        }, "*");
      }
    } catch (e) {}
  }

  function requestSnapshot() {
    wakePill();
    try {
      if (tvFrame.contentWindow) {
        tvFrame.contentWindow.postMessage({ type: "__jixen_dev_snapshot" }, "*");
      }
    } catch (e) {}
  }

  // Bind all remote buttons (with press-and-hold auto-repeat for D-Pad arrows)
  var remoteBtns = document.querySelectorAll("[data-code]");
  for (var i = 0; i < remoteBtns.length; i++) {
    (function (btn) {
      var code = btn.getAttribute("data-code");
      var key = btn.getAttribute("data-key");
      var canRepeat = btn.getAttribute("data-repeat") === "1";
      var holdDelay = null;
      var holdInt = null;
      var repeated = false;

      function stopHold() {
        if (holdDelay) { clearTimeout(holdDelay); holdDelay = null; }
        if (holdInt) { clearInterval(holdInt); holdInt = null; }
      }

      if (canRepeat) {
        btn.addEventListener("pointerdown", function (ev) {
          ev.preventDefault();
          repeated = false;
          sendKey(code, key);
          stopHold();
          holdDelay = setTimeout(function () {
            repeated = true;
            holdInt = setInterval(function () { sendKey(code, key); }, 135);
          }, 340);
        });
        btn.addEventListener("pointerup", stopHold);
        btn.addEventListener("pointercancel", stopHold);
        btn.addEventListener("pointerleave", stopHold);
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          if (repeated) { repeated = false; return; }
          if (ev.detail === 0) sendKey(code, key);
        });
      } else {
        btn.addEventListener("click", function (ev) {
          ev.preventDefault();
          sendKey(code, key);
        });
      }
    })(remoteBtns[i]);
  }

  // Drag handle for floating remote
  (function () {
    var dragging = false;
    var startX = 0, startY = 0, origX = 0, origY = 0;
    dragHandle.addEventListener("pointerdown", function (ev) {
      if (ev.target === btnFrMin) return;
      ev.preventDefault();
      dragging = true;
      floatRemote.classList.add("dragging");
      var r = floatRemote.getBoundingClientRect();
      startX = ev.clientX;
      startY = ev.clientY;
      origX = r.left;
      origY = r.top;
      try { dragHandle.setPointerCapture(ev.pointerId); } catch (e) {}
      wakeControls();
    });
    dragHandle.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      clampRemote(origX + (ev.clientX - startX), origY + (ev.clientY - startY));
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      floatRemote.classList.remove("dragging");
      var p = clampRemote();
      saveRemotePos(p.x, p.y);
      if (extraPopover.classList.contains("open")) positionExtraPopover();
    }
    dragHandle.addEventListener("pointerup", endDrag);
    dragHandle.addEventListener("pointercancel", endDrag);
  })();

  btnFrMin.addEventListener("click", function (ev) {
    ev.stopPropagation();
    toggleExtra(false);
    floatRemote.classList.add("collapsed");
    clampRemote();
  });
  btnFrExpand.addEventListener("click", function () {
    floatRemote.classList.remove("collapsed");
    clampRemote();
    wakeControls();
  });

  // Transparent Apple TV Trackpad gesture handler
  (function () {
    var active = false;
    var startX = 0, startY = 0, accX = 0, accY = 0, lastX = 0, lastY = 0;
    var moved = false;

    function showFeedback(symbol) {
      tpFeedback.textContent = symbol;
      tpFeedback.classList.add("show");
      if (tpFbTimer) clearTimeout(tpFbTimer);
      tpFbTimer = setTimeout(function () { tpFeedback.classList.remove("show"); }, 220);
    }

    function stepDir(dx, dy) {
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx > 0) { sendKey(39, "ArrowRight"); showFeedback("▶"); }
        else { sendKey(37, "ArrowLeft"); showFeedback("◀"); }
      } else {
        if (dy > 0) { sendKey(40, "ArrowDown"); showFeedback("▼"); }
        else { sendKey(38, "ArrowUp"); showFeedback("▲"); }
      }
    }

    touchPad.addEventListener("pointerdown", function (ev) {
      if (extraPopover.classList.contains("open")) {
        toggleExtra(false);
        return;
      }
      active = true;
      moved = false;
      startX = lastX = ev.clientX;
      startY = lastY = ev.clientY;
      accX = 0;
      accY = 0;
      try { touchPad.setPointerCapture(ev.pointerId); } catch (e) {}
      wakeControls();
    });
    touchPad.addEventListener("pointermove", function (ev) {
      if (!active) return;
      var dx = ev.clientX - lastX;
      var dy = ev.clientY - lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
      accX += dx;
      accY += dy;
      var thresh = moved ? 48 : 28;
      if (Math.hypot(accX, accY) >= thresh) {
        moved = true;
        stepDir(accX, accY);
        accX = 0;
        accY = 0;
      }
    });
    function endTouch() {
      if (!active) return;
      active = false;
      if (!moved && Math.hypot(lastX - startX, lastY - startY) < 16) {
        sendKey(13, "Enter");
        showFeedback("OK");
      }
    }
    touchPad.addEventListener("pointerup", endTouch);
    touchPad.addEventListener("pointercancel", endTouch);
  })();

  // Mini pill & buttons
  miniPill.addEventListener("pointerdown", wakePill);
  btnMode.addEventListener("click", function () {
    var next = MODES[(MODES.indexOf(currentMode) + 1) % MODES.length];
    setMode(next);
  });
  btnMorePad.addEventListener("click", function () { toggleExtra(); });
  btnMoreTouch.addEventListener("click", function () { toggleExtra(); });
  btnCloseExtra.addEventListener("click", function () { toggleExtra(false); });
  btnReload.addEventListener("click", function () {
    wakePill();
    tvFrame.src = "/app/index.html?dev=" + Date.now();
  });

  function toggleLogs(force) {
    var open = typeof force === "boolean" ? force : !logsDrawer.classList.contains("open");
    logsDrawer.classList.toggle("open", open);
    btnLogs.classList.toggle("active", open);
    if (open) toggleExtra(false);
    wakePill();
  }

  btnLogs.addEventListener("click", function () { toggleLogs(); });
  btnCloseLogs.addEventListener("click", function () { toggleLogs(false); });
  btnSnap.addEventListener("click", requestSnapshot);
  btnSnap2.addEventListener("click", requestSnapshot);

  btnClearLogs.addEventListener("click", function () {
    logs = [];
    errCount = 0;
    errBadge.textContent = "0";
    errBadge.classList.remove("has-errors");
    logsBody.innerHTML = "";
  });

  btnCopyLogs.addEventListener("click", function () {
    var txt = logs.map(function (item) {
      return "[" + (item.ts || "") + "] [" + (item.level || "info").toUpperCase() + "] " + (item.message || JSON.stringify(item));
    }).join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).catch(function () {});
    }
  });

  function appendLog(entry) {
    if (!entry) return;
    logs.push(entry);
    if (logs.length > 250) logs.shift();
    if (entry.level === "error") {
      errCount++;
      errBadge.textContent = String(errCount);
      errBadge.classList.add("has-errors");
    }
    var div = document.createElement("div");
    div.className = "log-item " + (entry.level || "info");
    var timeStr = (entry.ts || new Date().toISOString()).slice(11, 19);
    var body = entry.message || "";
    if (entry.detail) body += "\n" + (typeof entry.detail === "string" ? entry.detail : JSON.stringify(entry.detail, null, 2));
    div.textContent = "[" + timeStr + "] [" + String(entry.level || "info").toUpperCase() + "] " + body;
    logsBody.appendChild(div);
    while (logsBody.childNodes.length > 250) {
      logsBody.removeChild(logsBody.firstChild);
    }
    logsBody.scrollTop = logsBody.scrollHeight;
  }

  window.addEventListener("message", function (ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "__jixen_dev_log") {
      appendLog(d.entry);
    } else if (d.type === "__jixen_dev_snapshot_result") {
      appendLog({
        level: "snapshot",
        ts: new Date().toISOString(),
        message: "Estado guardado en Android (scripts/.dev-data/client-logs.jsonl)",
        detail: d.snapshot
      });
      toggleLogs(true);
    }
  });

  window.addEventListener("keydown", function (e) {
    var tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea") return;
    var k = e.keyCode || e.which;
    if (k === 37 || k === 38 || k === 39 || k === 40 || k === 13) {
      e.preventDefault();
      sendKey(k, e.key);
    } else if (k === 27 || k === 8) {
      e.preventDefault();
      sendKey(10009, "Return");
    } else if (k === 32) {
      e.preventDefault();
      sendKey(10252, "MediaPlayPause");
    } else if (k === 73) {
      sendKey(457, "Info");
    } else if ((k >= 48 && k <= 57) || (k >= 96 && k <= 105)) {
      var d = k >= 96 ? k - 96 : k - 48;
      e.preventDefault();
      sendKey(48 + d, String(d));
    } else if (k === 82) {
      sendKey(403, "ColorF0Red");
    } else if (k === 71) {
      sendKey(404, "ColorF1Green");
    } else if (k === 89) {
      sendKey(405, "ColorF2Yellow");
    } else if (k === 66) {
      sendKey(406, "ColorF3Blue");
    }
  });

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(layoutStage).observe(stageWrap);
  }
  window.addEventListener("resize", layoutStage);
  window.addEventListener("orientationchange", function () {
    setTimeout(function () {
      layoutStage();
      var d = defaultRemotePos();
      clampRemote(d.x, d.y);
    }, 150);
  });

  layoutStage();
  var savedMode = "pad";
  try {
    var m = localStorage.getItem(MODE_KEY);
    if (m && MODES.indexOf(m) >= 0) savedMode = m;
  } catch (e) {}
  setMode(savedMode);
  wakePill();
})();
</script>
</body>
</html>
"""

PLATFORM_MOCK_JS = r"""(function () {
  "use strict";

  var ORIGIN = window.location.origin;
  var LOCAL_URL_PREFIX_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost):(\d+)(\/.*)?$/i;

  function rewriteLocalUrl(rawUrl) {
    if (typeof rawUrl !== "string") return rawUrl;
    var m = LOCAL_URL_PREFIX_RE.exec(rawUrl);
    if (!m) return rawUrl;
    /* URL del propio emulador (p.ej. /__dev/hls/...): no envolverla en /__proxy/8080, que no está permitido. */
    try { if (new URL(rawUrl).origin === location.origin) return rawUrl; } catch (_e) {}
    var port = m[1];
    var rest = m[2] || "/";
    if (rest.charAt(0) !== "/") rest = "/" + rest;
    return ORIGIN + "/__proxy/" + port + rest;
  }

  function postDevLog(entry, persist) {
    try {
      entry.ts = entry.ts || new Date().toISOString();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "__jixen_dev_log", entry: entry }, "*");
      }
      if (persist && origFetch) {
        origFetch(ORIGIN + "/__dev/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
          keepalive: true
        }).catch(function () {});
      }
    } catch (e) {}
  }

  function formatArgs(args) {
    var out = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (a instanceof Error) {
        out.push(a.stack || a.message || String(a));
      } else if (typeof a === "object" && a !== null) {
        try { out.push(JSON.stringify(a)); } catch (e) { out.push(String(a)); }
      } else {
        out.push(String(a));
      }
    }
    return out.join(" ");
  }

  var origError = console.error;
  var origWarn = console.warn;
  console.error = function () {
    postDevLog({ level: "error", message: formatArgs(arguments) }, true);
    if (origError) return origError.apply(console, arguments);
  };
  console.warn = function () {
    postDevLog({ level: "warn", message: formatArgs(arguments) }, true);
    if (origWarn) return origWarn.apply(console, arguments);
  };

  window.addEventListener("error", function (ev) {
    var msg = (ev && ev.message) || "Uncaught error";
    var loc = ev && ev.filename ? (" @ " + ev.filename + ":" + ev.lineno + ":" + ev.colno) : "";
    var errStack = ev && ev.error && ev.error.stack ? ("\n" + ev.error.stack) : "";
    postDevLog({ level: "error", message: msg + loc + errStack }, true);
  });

  window.addEventListener("unhandledrejection", function (ev) {
    var r = ev && ev.reason;
    var msg = r instanceof Error ? (r.stack || r.message) : String(r);
    postDevLog({ level: "error", message: "Unhandled rejection: " + msg }, true);
  });

  // Patch fetch so localhost/127.0.0.1 service + proxy calls route through LAN proxy
  var origFetch = window.fetch ? window.fetch.bind(window) : null;
  if (origFetch) {
    window.fetch = function (input, init) {
      var targetUrl = "";
      var nextInput = input;
      if (typeof input === "string") {
        targetUrl = rewriteLocalUrl(input);
        nextInput = targetUrl;
      } else if (input && typeof input === "object" && typeof input.url === "string") {
        var rewritten = rewriteLocalUrl(input.url);
        targetUrl = rewritten;
        if (rewritten !== input.url && typeof Request === "function") {
          try { nextInput = new Request(rewritten, input); } catch (e) {}
        }
      }
      var isDevLogEndpoint = targetUrl.indexOf("/__dev/log") !== -1;
      return origFetch(nextInput, init).then(function (resp) {
        if (!isDevLogEndpoint && resp && !resp.ok) {
          postDevLog({
            level: "warn",
            message: "HTTP " + resp.status + " " + targetUrl
          }, true);
        }
        return resp;
      }, function (err) {
        if (!isDevLogEndpoint) {
          postDevLog({
            level: "error",
            message: "Fetch failed: " + targetUrl + " (" + ((err && err.message) || err) + ")"
          }, true);
        }
        throw err;
      });
    };
  }

  // Patch XMLHttpRequest.open for hls.js / legacy XHR callers
  if (window.XMLHttpRequest && XMLHttpRequest.prototype && XMLHttpRequest.prototype.open) {
    var origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      var args = Array.prototype.slice.call(arguments);
      if (typeof url === "string") {
        args[1] = rewriteLocalUrl(url);
      }
      return origXhrOpen.apply(this, args);
    };
  }

  // Mock Tizen & WebAPIs (intentionally leave webapis.avplay undefined so HTML5/HLS runs)
  var registeredKeys = {};
  function MockApplicationControl(operation, uri, mime, category, data) {
    this.operation = operation || "";
    this.uri = uri || "";
    this.mime = mime || "";
    this.category = category || "";
    this.data = data || [];
  }

  window.tizen = {
    ApplicationControl: MockApplicationControl,
    tvinputdevice: {
      registerKey: function (key) { registeredKeys[String(key)] = true; },
      unregisterKey: function (key) { delete registeredKeys[String(key)]; },
      getSupportedKeys: function () { return []; }
    },
    application: {
      getCurrentApplication: function () {
        return {
          appInfo: { id: "JixenTV001.Jixen" },
          exit: function () {
            postDevLog({ level: "info", message: "tizen.application.exit() called" }, false);
          }
        };
      },
      launch: function (_id, onSuccess) {
        if (typeof onSuccess === "function") setTimeout(onSuccess, 10);
      },
      launchAppControl: function (_ctrl, _id, onSuccess) {
        if (typeof onSuccess === "function") setTimeout(onSuccess, 10);
      }
    },
    systeminfo: {
      getCapability: function (key) {
        if (String(key).indexOf("platform.version") !== -1) return "9.0";
        return true;
      },
      getPropertyValue: function (prop, onSuccess) {
        if (prop === "DISPLAY" && typeof onSuccess === "function") {
          setTimeout(function () {
            onSuccess({ resolutionWidth: 1920, resolutionHeight: 1080, dotsPerInchWidth: 96, dotsPerInchHeight: 96 });
          }, 0);
        }
      }
    }
  };

  window.webapis = {
    productinfo: {
      getModel: function () { return "Smart TV (Dev Emulator)"; },
      getFirmware: function () { return "T-EMULATOR-9.0"; },
      isUdPanelSupported: function () { return true; }
    }
  };

  // Ensure inline playback on iPhone / iPad Safari
  function enforceInlineVideo(el) {
    if (!el || el.tagName !== "VIDEO") return;
    try {
      el.playsInline = true;
      el.setAttribute("playsinline", "");
      el.setAttribute("webkit-playsinline", "");
    } catch (e) {}
  }

  function scanVideos(root) {
    if (!root || !root.querySelectorAll) return;
    var list = root.querySelectorAll("video");
    for (var i = 0; i < list.length; i++) enforceInlineVideo(list[i]);
  }

  function setupVideoObserver() {
    scanVideos(document);
    if (typeof MutationObserver !== "function" || !document.documentElement) return;
    var obs = new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (!node || node.nodeType !== 1) continue;
          if (node.tagName === "VIDEO") enforceInlineVideo(node);
          else scanVideos(node);
        }
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", setupVideoObserver, { once: true });
  } else {
    setupVideoObserver();
  }

  function dispatchSyntheticKey(type, code, key) {
    var ev = document.createEvent("Event");
    ev.initEvent(type, true, true);
    try {
      Object.defineProperty(ev, "keyCode", { value: code, configurable: true });
      Object.defineProperty(ev, "which", { value: code, configurable: true });
      Object.defineProperty(ev, "key", { value: key || "", configurable: true });
    } catch (e) {
      ev.keyCode = code;
      ev.which = code;
      ev.key = key || "";
    }
    (document.activeElement || document.body || window).dispatchEvent(ev);
  }

  function collectSnapshot() {
    var x = window.__jixen || null;
    var active = document.activeElement;
    var vid = document.querySelector("video");
    var snap = {
      level: "snapshot",
      ts: new Date().toISOString(),
      message: "TV State Snapshot",
      detail: {
        url: window.location.href,
        state: x && x.state ? {
          screen: x.state.screen,
          section: x.state.section,
          liveFilter: x.state.liveFilter,
          playerMode: x.state.playerMode
        } : null,
        activeElement: active ? {
          tag: active.tagName,
          id: active.id || "",
          className: typeof active.className === "string" ? active.className : "",
          text: (active.textContent || "").trim().slice(0, 80)
        } : null,
        video: vid ? {
          currentSrc: vid.currentSrc || vid.src || "",
          readyState: vid.readyState,
          networkState: vid.networkState,
          paused: vid.paused,
          currentTime: vid.currentTime,
          duration: vid.duration,
          error: vid.error ? { code: vid.error.code, message: vid.error.message || "" } : null
        } : null
      }
    };
    return snap;
  }

  window.addEventListener("message", function (ev) {
    var d = ev && ev.data;
    if (!d || typeof d !== "object") return;
    if (d.type === "__jixen_dev_key") {
      var code = Number(d.keyCode) || 0;
      var key = d.key || "";
      if (!code) return;
      dispatchSyntheticKey("keydown", code, key);
      setTimeout(function () { dispatchSyntheticKey("keyup", code, key); }, 40);
    } else if (d.type === "__jixen_dev_snapshot") {
      var snap = collectSnapshot();
      postDevLog(snap, true);
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "__jixen_dev_snapshot_result", snapshot: snap.detail }, "*");
      }
    }
  });
})();
"""


def transform_index_html(raw_bytes):
    html = raw_bytes.decode("utf-8", "replace")
    html = re.sub(
        r"<script\s+type=[\"']module[\"']>\s*import\s*\{\s*Service\s*\}\s*from\s*['\"]wrt:service['\"];\s*window\.__jixenNativeService\s*=\s*Service;\s*</script>",
        "<!-- dev-emulator: wrt:service stubbed -->",
        html,
        flags=re.IGNORECASE,
    )
    html = html.replace(
        '<script src="$WEBAPIS/webapis/webapis.js"></script>',
        '<script src="/__dev/platform-mock.js"></script>',
    )
    html = html.replace(
        "<script src='$WEBAPIS/webapis/webapis.js'></script>",
        '<script src="/__dev/platform-mock.js"></script>',
    )
    return html.encode("utf-8")


class DevEmulatorHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "JixenDevEmulator/1.0"

    def log_message(self, fmt, *args):
        # Quiet normal asset logs; errors still surface via stderr
        pass

    def _send_bytes(self, status, content_type, data, extra_headers=None, head_only=False):
        try:
            self.send_response(status)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store, must-revalidate")
            self.send_header("Access-Control-Allow-Origin", "*")
            if extra_headers:
                for k, v in extra_headers.items():
                    self.send_header(k, v)
            self.end_headers()
            if not head_only and data:
                self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def _send_json(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(status, "application/json; charset=utf-8", body)

    def do_OPTIONS(self):
        try:
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "*")
            self.send_header("Content-Length", "0")
            self.end_headers()
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_HEAD(self):
        self._dispatch(head_only=True)

    def do_GET(self):
        self._dispatch(head_only=False)

    def do_POST(self):
        self._dispatch(head_only=False)

    def _dispatch(self, head_only=False):
        parsed = urllib.parse.urlsplit(self.path)
        pathname = urllib.parse.unquote(parsed.path or "/")

        if pathname == "/" and self.command in ("GET", "HEAD"):
            self._send_bytes(200, "text/html; charset=utf-8", EMULATOR_SHELL_HTML.encode("utf-8"), head_only=head_only)
            return

        if pathname in (
            "/__dev/platform-mock.js",
            "/app/$WEBAPIS/webapis/webapis.js",
            "/$WEBAPIS/webapis/webapis.js",
        ) and self.command in ("GET", "HEAD"):
            self._send_bytes(200, "application/javascript; charset=utf-8", PLATFORM_MOCK_JS.encode("utf-8"), head_only=head_only)
            return

        if pathname == "/__dev/log" and self.command == "POST":
            self._handle_post_log()
            return

        if pathname == "/__dev/logs" and self.command == "GET":
            entries = self.server.state.read_client_logs(limit=100)
            self._send_json(200, {"ok": True, "entries": entries})
            return

        hls_match = HLS_DEV_RE.match(pathname)
        if hls_match and self.command in ("GET", "HEAD"):
            self._handle_dev_hls(
                int(hls_match.group(1)),
                hls_match.group(2),
                hls_match.group(3),
                parsed.query,
                head_only=head_only,
            )
            return

        proxy_match = re.match(r"^/__proxy/(\d+)(/.*)?$", pathname)
        if proxy_match:
            target_port = int(proxy_match.group(1))
            rest_path = proxy_match.group(2) or "/"
            if parsed.query:
                rest_path += "?" + parsed.query
            self._handle_proxy(target_port, rest_path, head_only=head_only)
            return

        if pathname == "/app" or pathname.startswith("/app/"):
            if self.command not in ("GET", "HEAD"):
                self._send_json(405, {"ok": False, "error": "Method not allowed"})
                return
            rel = pathname[5:] if pathname.startswith("/app/") else ""
            if not rel or rel.endswith("/"):
                rel = "index.html"
            self._serve_app_file(rel, head_only=head_only)
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def _handle_post_log(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(min(length, 256 * 1024)) if length > 0 else b"{}"
        try:
            entry = json.loads(raw.decode("utf-8", "replace"))
        except json.JSONDecodeError:
            entry = {"level": "raw", "message": raw.decode("utf-8", "replace")}
        self.server.state.append_client_log(entry)
        self._send_json(200, {"ok": True})

    def _serve_app_file(self, rel, head_only=False):
        rel = rel.lstrip("/")
        candidate = os.path.realpath(os.path.join(REAL_PROJECT_ROOT, rel))
        if candidate != REAL_PROJECT_ROOT and not candidate.startswith(REAL_PROJECT_ROOT + os.sep):
            self._send_json(403, {"ok": False, "error": "Forbidden"})
            return
        if not os.path.isfile(candidate):
            self._send_json(404, {"ok": False, "error": "File not found"})
            return
        try:
            with open(candidate, "rb") as fp:
                data = fp.read()
        except OSError as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if os.path.normpath(rel) == "index.html":
            data = transform_index_html(data)
            ctype = "text/html; charset=utf-8"
        else:
            ctype, _ = mimetypes.guess_type(candidate)
            if not ctype:
                ctype = "application/octet-stream"
            elif ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
                if "charset=" not in ctype:
                    ctype += "; charset=utf-8"

        self._send_bytes(200, ctype, data, head_only=head_only)

    def _handle_dev_hls(self, port, tok, fname, query, head_only=False):
        state = self.server.state
        if not state.is_port_allowed(port):
            self._send_json(403, {"returnValue": False, "errorText": "Port not allowed: " + str(port)})
            return
        if fname == "index.m3u8":
            qs = urllib.parse.parse_qs(query or "")
            codec = (qs.get("codec") or ["hevc"])[0].lower()
            if codec not in ("hevc", "avc"):
                codec = "hevc"
            if not state.ensure_remux(port, tok, codec):
                self._send_bytes(502, "text/plain; charset=utf-8", b"remux failed", head_only=head_only)
                return

        fpath = os.path.join(state.remux_dir, tok, fname)
        if not os.path.isfile(fpath):
            self._send_bytes(404, "text/plain; charset=utf-8", b"hls segment not found", head_only=head_only)
            return

        try:
            with open(fpath, "rb") as fp:
                data = fp.read()
        except OSError as exc:
            self._send_bytes(500, "text/plain; charset=utf-8", str(exc).encode("utf-8"), head_only=head_only)
            return

        if fname == "index.m3u8":
            ctype = "application/vnd.apple.mpegurl"
            cache_hdr = "no-store"
        elif fname == "init.mp4":
            ctype = "video/mp4"
            cache_hdr = "private, max-age=300"
        else:
            ctype = "video/iso.segment"
            cache_hdr = "private, max-age=300"

        total_len = len(data)
        range_hdr = (self.headers.get("Range") or "").strip()
        if range_hdr and total_len > 0:
            rm = RANGE_RE.match(range_hdr)
            if rm:
                start_s, end_s = rm.group(1), rm.group(2)
                if start_s == "" and end_s != "":
                    suffix = int(end_s)
                    start = max(0, total_len - suffix)
                    end = total_len - 1
                else:
                    start = int(start_s) if start_s else 0
                    end = int(end_s) if end_s else total_len - 1
                if start >= total_len or start > end:
                    try:
                        self.send_response(416)
                        self.send_header("Content-Range", f"bytes */{total_len}")
                        self.send_header("Access-Control-Allow-Origin", "*")
                        self.send_header("Content-Length", "0")
                        self.end_headers()
                    except (BrokenPipeError, ConnectionResetError):
                        pass
                    return
                end = min(end, total_len - 1)
                slice_bytes = data[start:end + 1]
                try:
                    self.send_response(206)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Length", str(len(slice_bytes)))
                    self.send_header("Content-Range", f"bytes {start}-{end}/{total_len}")
                    self.send_header("Accept-Ranges", "bytes")
                    self.send_header("Cache-Control", cache_hdr)
                    self.send_header("Access-Control-Allow-Origin", "*")
                    self.end_headers()
                    if not head_only and slice_bytes:
                        self.wfile.write(slice_bytes)
                except (BrokenPipeError, ConnectionResetError):
                    pass
                return

        self._send_bytes(
            200,
            ctype,
            data,
            extra_headers={"Accept-Ranges": "bytes", "Cache-Control": cache_hdr},
            head_only=head_only,
        )

    def _handle_proxy(self, target_port, rest_path, head_only=False):
        state = self.server.state
        if not state.is_port_allowed(target_port):
            self._send_json(403, {"returnValue": False, "errorText": "Port not allowed: " + str(target_port)})
            return

        if rest_path.startswith("/rpc/abortMedia") or rest_path.startswith("/media/abort"):
            state.stop_remux()

        length = int(self.headers.get("Content-Length") or 0)
        req_body = self.rfile.read(length) if length > 0 else None

        fwd_headers = {}
        for h in ("Content-Type", "Range", "If-Range", "Accept"):
            val = self.headers.get(h)
            if val:
                fwd_headers[h] = val
        fwd_headers["Accept-Encoding"] = "identity"
        if req_body is not None:
            fwd_headers["Content-Length"] = str(len(req_body))

        conn = None
        try:
            conn = http.client.HTTPConnection("127.0.0.1", target_port, timeout=35)
            conn.request(self.command, rest_path, body=req_body, headers=fwd_headers)
            resp = conn.getresponse()

            ctype = resp.getheader("Content-Type") or "application/octet-stream"
            ctype_lower = ctype.lower()
            path_only = rest_path.split("?", 1)[0].lower()
            should_rewrite = (
                "application/json" in ctype_lower
                or "mpegurl" in ctype_lower
                or path_only.endswith(".m3u8")
            )

            req_host = self.headers.get("Host") or ("127.0.0.1:" + str(state.server_port))
            proxy_prefix = ("http://" + req_host + "/__proxy/").encode("utf-8")

            if should_rewrite and not head_only:
                raw_body = resp.read()
                rewritten = LOCAL_URL_RE.sub(
                    lambda m: proxy_prefix + m.group(1) + m.group(2),
                    raw_body,
                )
                if (
                    state.ffmpeg_bin
                    and target_port == state.shim_port
                    and rest_path.startswith("/rpc/resolve")
                    and not rest_path.startswith("/rpc/resolveLive")
                ):
                    try:
                        jdata = json.loads(rewritten.decode("utf-8", "replace"))
                        pp = jdata.get("proxyPath")
                        if jdata.get("returnValue") is True and isinstance(pp, str):
                            pm = VOD_PROXY_TS_RE.search(pp)
                            if pm:
                                codec_src = str(jdata.get("codec") or "") + " " + str(jdata.get("mime") or "")
                                codec_tag = "hevc" if re.search(r"hevc|h\.?265|hev1|hvc1", codec_src, re.I) else "avc"
                                jdata["proxyPath"] = f"http://{req_host}/__dev/hls/{pm.group(1)}/{pm.group(2)}/index.m3u8?codec={codec_tag}"
                                jdata["mime"] = "application/vnd.apple.mpegurl"
                                jdata["isHls"] = True
                                rewritten = json.dumps(jdata, ensure_ascii=False).encode("utf-8")
                    except Exception:
                        pass
                self.send_response(resp.status)
                for k, v in resp.getheaders():
                    kl = k.lower()
                    if kl in ("content-length", "transfer-encoding", "connection", "access-control-allow-origin", "cache-control"):
                        continue
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(rewritten)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Access-Control-Allow-Headers", "*")
                self.end_headers()
                if rewritten:
                    self.wfile.write(rewritten)
                return

            self.send_response(resp.status)
            has_acc = False
            for k, v in resp.getheaders():
                kl = k.lower()
                if kl in ("transfer-encoding", "connection", "access-control-allow-origin"):
                    continue
                if kl == "access-control-allow-headers":
                    has_acc = True
                self.send_header(k, v)
            self.send_header("Access-Control-Allow-Origin", "*")
            if not has_acc:
                self.send_header("Access-Control-Allow-Headers", "*")
            self.end_headers()

            if head_only:
                return

            while True:
                chunk = resp.read(CHUNK_SIZE)
                if not chunk:
                    break
                self.wfile.write(chunk)
                self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as exc:
            try:
                self._send_json(502, {"returnValue": False, "errorText": "Upstream proxy error: " + str(exc)})
            except (BrokenPipeError, ConnectionResetError):
                pass
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def wait_for_service_health(shim_port, proc, timeout_sec=10.0):
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        if proc is not None and proc.poll() is not None:
            return False
        conn = None
        try:
            conn = http.client.HTTPConnection("127.0.0.1", shim_port, timeout=1.5)
            conn.request("GET", "/health")
            resp = conn.getresponse()
            raw = resp.read()
            if resp.status == 200:
                data = json.loads(raw.decode("utf-8", "replace"))
                if data.get("ok"):
                    return True
        except Exception:
            pass
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass
        time.sleep(0.25)
    return False


def start_node_service(state):
    os.makedirs(DEV_DATA_DIR, exist_ok=True)
    entry_js = os.path.join(PROJECT_ROOT, "service", "entry.js")
    env = os.environ.copy()
    env["JIXEN_DATA_DIR"] = DEV_DATA_DIR
    env["JIXEN_DEVICE_FILE"] = os.path.join(DEV_DATA_DIR, "jixen-device.json")
    env["JIXEN_BUS_PORT"] = str(state.shim_port)

    log_fp = open(SERVICE_LOG_PATH, "ab")
    state.service_log_fp = log_fp
    proc = subprocess.Popen(
        ["node", entry_js],
        cwd=os.path.join(PROJECT_ROOT, "service"),
        env=env,
        stdout=log_fp,
        stderr=subprocess.STDOUT,
    )
    state.service_proc = proc

    if not wait_for_service_health(state.shim_port, proc, timeout_sec=10.0):
        stop_node_service(state)
        raise RuntimeError(
            "Node service did not become healthy on 127.0.0.1:%d (see %s)"
            % (state.shim_port, SERVICE_LOG_PATH)
        )
    state.refresh_allowed_ports()


def stop_node_service(state):
    state.stop_remux()
    proc = state.service_proc
    state.service_proc = None
    if proc is not None and proc.poll() is None:
        try:
            proc.terminate()
            proc.wait(timeout=3)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
    if state.service_log_fp is not None:
        try:
            state.service_log_fp.close()
        except Exception:
            pass
        state.service_log_fp = None


def main():
    ap = argparse.ArgumentParser(description="Jixen Media Player Emulator")
    ap.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    ap.add_argument("--lan", action="store_true", help="Bind on 0.0.0.0 for LAN access from iPad/iPhone")
    ap.add_argument("--port", type=int, default=8080, help="HTTP port for emulator (default: 8080)")
    ap.add_argument("--shim-port", type=int, default=18560, help="Backend local-bus RPC port (default: 18560)")
    ap.add_argument("--no-service", action="store_true", help="Do not spawn service/entry.js")
    args = ap.parse_args()

    bind_host = "0.0.0.0" if args.lan else args.host
    os.makedirs(DEV_DATA_DIR, exist_ok=True)
    state = EmulatorState(args.shim_port, args.port)

    atexit.register(stop_node_service, state)

    def _handle_sig(_signum, _frame):
        stop_node_service(state)
        sys.exit(0)

    signal.signal(signal.SIGINT, _handle_sig)
    signal.signal(signal.SIGTERM, _handle_sig)

    if not args.no_service:
        start_node_service(state)

    server = ReusableThreadingHTTPServer((bind_host, args.port), DevEmulatorHandler)
    server.state = state

    lan_ip = detect_lan_ip()
    print("============================================================")
    print("Jixen Media Player Emulator running")
    print("  Local URL : http://127.0.0.1:%d/" % args.port)
    if bind_host == "0.0.0.0":
        print("  LAN URL   : http://%s:%d/" % (lan_ip, args.port))
    print("  Backend   : http://127.0.0.1:%d/health" % args.shim_port)
    print("  ClientLog : %s" % CLIENT_LOG_PATH)
    print("============================================================", flush=True)

    try:
        server.serve_forever()
    finally:
        server.server_close()
        stop_node_service(state)


if __name__ == "__main__":
    main()
