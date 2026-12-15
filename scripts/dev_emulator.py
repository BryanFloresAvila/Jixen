#!/usr/bin/env python3
"""LAN-accessible Samsung Tizen TV Web Emulator for xupermh_tizen.

Runs the local Node backend (service/tizen-entry.js) and serves the web UI
inside an emulated 1920x1080 Samsung TV shell with touch/keyboard remote
control, Tizen/webOS API mocks, live error logs, and transparent reverse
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
        self.allowed_ports = {shim_port, 8910}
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
            conn.request("POST", "/luna/ping", body=b"{}", headers={"Content-Type": "application/json"})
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
<title>XuperMH · Samsung TV Emulator</title>
<style>
  :root {
    --bg: #0b0d12;
    --panel: #141821;
    --panel-2: #1c2230;
    --border: rgba(255,255,255,0.1);
    --text: #eef2f7;
    --muted: #93a0b4;
    --accent: #3b82f6;
    --danger: #ef4444;
    --warn: #f59e0b;
    --ok: #22c55e;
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
  }
  button {
    font: inherit;
    color: inherit;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: 10px;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }
  button:active { transform: scale(0.95); filter: brightness(1.2); }

  .shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
  }
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 10px;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    flex: 0 0 auto;
    min-height: 44px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
    flex: 0 0 auto;
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
  }
  .tb-btn {
    padding: 6px 10px;
    font-size: 12px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    white-space: nowrap;
  }
  .tb-btn.active { background: var(--accent); border-color: var(--accent); }
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    font-size: 11px;
    background: rgba(255,255,255,0.12);
  }
  .badge.has-errors { background: var(--danger); color: #fff; }

  .workspace {
    flex: 1 1 auto;
    min-height: 0;
    display: flex;
    flex-direction: row;
    position: relative;
  }
  .stage-wrap {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 8px;
    background: #050609;
    position: relative;
    overflow: hidden;
  }
  .tv-bezel {
    position: relative;
    background: #000;
    border: 2px solid #222938;
    border-radius: 8px;
    box-shadow: 0 12px 40px rgba(0,0,0,0.7);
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

  .remote-pane {
    width: 244px;
    flex: 0 0 auto;
    background: var(--panel);
    border-left: 1px solid var(--border);
    padding: 10px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .shell.remote-hidden .remote-pane { display: none; }

  .remote-section-title {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
    text-align: center;
  }
  .row {
    display: grid;
    gap: 6px;
  }
  .cols-2 { grid-template-columns: 1fr 1fr; }
  .cols-3 { grid-template-columns: repeat(3, 1fr); }
  .cols-4 { grid-template-columns: repeat(4, 1fr); }

  .r-btn {
    min-height: 38px;
    padding: 6px 4px;
    font-size: 12px;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .r-btn.ok {
    background: var(--accent);
    border-color: rgba(255,255,255,0.2);
    border-radius: 50%;
    min-height: 48px;
  }
  .r-btn.back { background: #262e40; }
  .r-btn.exit { background: #3b1d24; border-color: rgba(239,68,68,0.35); }
  .dpad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-rows: repeat(3, 46px);
    gap: 6px;
    align-items: stretch;
  }
  .dpad .empty { pointer-events: none; visibility: hidden; }
  .color-dot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    display: inline-block;
  }
  .numpad-wrap { display: none; }
  .numpad-wrap.open { display: block; }
  .numpad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    margin-top: 6px;
  }
  .r-btn.zero { grid-column: span 3; }
  .hint {
    font-size: 11px;
    line-height: 1.35;
    color: var(--muted);
    text-align: center;
  }

  .logs-drawer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 46%;
    min-height: 200px;
    background: rgba(15, 19, 27, 0.97);
    border-top: 1px solid var(--border);
    display: none;
    flex-direction: column;
    z-index: 40;
    backdrop-filter: blur(8px);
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
    border-bottom: 1px solid rgba(255,255,255,0.06);
    word-break: break-word;
    white-space: pre-wrap;
  }
  .log-item.error { color: #fca5a5; background: rgba(239,68,68,0.08); }
  .log-item.warn { color: #fcd34d; }
  .log-item.snapshot { color: #93c5fd; background: rgba(59,130,246,0.08); }

  @media (orientation: portrait), (max-width: 759px) {
    .workspace { flex-direction: column; }
    .remote-pane {
      width: 100%;
      max-height: 42vh;
      border-left: 0;
      border-top: 1px solid var(--border);
      padding: 8px 10px 14px;
      gap: 8px;
    }
    .dpad { grid-template-rows: repeat(3, 42px); }
    .r-btn { min-height: 36px; }
    .hint { display: none; }
  }
</style>
</head>
<body>
<div class="shell" id="shell">
  <header class="topbar">
    <div class="brand">
      <span class="dot"></span>
      <span>XuperMH · TV Emulator (1920×1080)</span>
    </div>
    <div class="toolbar">
      <button class="tb-btn" id="btn-reload" title="Recargar iframe de la app">Recargar TV</button>
      <button class="tb-btn active" id="btn-remote">Mando</button>
      <button class="tb-btn" id="btn-logs">Logs <span class="badge" id="err-badge">0</span></button>
      <button class="tb-btn" id="btn-snap" title="Guardar snapshot del estado actual">Snapshot</button>
    </div>
  </header>

  <main class="workspace">
    <section class="stage-wrap" id="stage-wrap">
      <div class="tv-bezel" id="tv-bezel">
        <div class="tv-scale" id="tv-scale">
          <iframe id="tv-frame" src="/app/index.html" allow="autoplay; fullscreen" allowfullscreen></iframe>
        </div>
      </div>
    </section>

    <aside class="remote-pane" id="remote-pane" aria-label="Control remoto Samsung">
      <div class="row cols-3">
        <button class="r-btn back" data-code="10009" data-key="Return">Volver</button>
        <button class="r-btn" data-code="457" data-key="Info">Info</button>
        <button class="r-btn exit" data-code="10182" data-key="Exit">Salir</button>
      </div>

      <div class="dpad">
        <div class="empty"></div>
        <button class="r-btn" data-code="38" data-key="ArrowUp">▲</button>
        <div class="empty"></div>
        <button class="r-btn" data-code="37" data-key="ArrowLeft">◀</button>
        <button class="r-btn ok" data-code="13" data-key="Enter">OK</button>
        <button class="r-btn" data-code="39" data-key="ArrowRight">▶</button>
        <div class="empty"></div>
        <button class="r-btn" data-code="40" data-key="ArrowDown">▼</button>
        <div class="empty"></div>
      </div>

      <div class="remote-section-title">Reproducción y Canales</div>
      <div class="row cols-4">
        <button class="r-btn" data-code="412" data-key="MediaRewind">⏪</button>
        <button class="r-btn" data-code="10252" data-key="MediaPlayPause">⏯</button>
        <button class="r-btn" data-code="417" data-key="MediaFastForward">⏩</button>
        <button class="r-btn" data-code="413" data-key="MediaStop">⏹</button>
      </div>
      <div class="row cols-2">
        <button class="r-btn" data-code="427" data-key="ChannelUp">CH +</button>
        <button class="r-btn" data-code="428" data-key="ChannelDown">CH −</button>
      </div>

      <div class="remote-section-title">Colores</div>
      <div class="row cols-4">
        <button class="r-btn" data-code="403" data-key="ColorF0Red" title="Rojo (Último canal)"><span class="color-dot" style="background:#ef4444"></span></button>
        <button class="r-btn" data-code="404" data-key="ColorF1Green" title="Verde (Formato)"><span class="color-dot" style="background:#22c55e"></span></button>
        <button class="r-btn" data-code="405" data-key="ColorF2Yellow" title="Amarillo (Favorito)"><span class="color-dot" style="background:#eab308"></span></button>
        <button class="r-btn" data-code="406" data-key="ColorF3Blue" title="Azul (Info)"><span class="color-dot" style="background:#3b82f6"></span></button>
      </div>

      <button class="r-btn" id="btn-numpad">Teclado 0–9</button>
      <div class="numpad-wrap" id="numpad-wrap">
        <div class="numpad">
          <button class="r-btn" data-code="49" data-key="1">1</button>
          <button class="r-btn" data-code="50" data-key="2">2</button>
          <button class="r-btn" data-code="51" data-key="3">3</button>
          <button class="r-btn" data-code="52" data-key="4">4</button>
          <button class="r-btn" data-code="53" data-key="5">5</button>
          <button class="r-btn" data-code="54" data-key="6">6</button>
          <button class="r-btn" data-code="55" data-key="7">7</button>
          <button class="r-btn" data-code="56" data-key="8">8</button>
          <button class="r-btn" data-code="57" data-key="9">9</button>
          <button class="r-btn zero" data-code="48" data-key="0">0 (Último canal)</button>
        </div>
      </div>

      <div class="hint">
        Teclado: Flechas · Enter · 0–9 · R/G/Y/B · Esc = Volver · Espacio = Play/Pause
      </div>
    </aside>

    <section class="logs-drawer" id="logs-drawer">
      <div class="logs-head">
        <strong>Logs &amp; Snapshots del TV</strong>
        <div class="toolbar">
          <button class="tb-btn" id="btn-snap-2">Snapshot</button>
          <button class="tb-btn" id="btn-copy-logs">Copiar</button>
          <button class="tb-btn" id="btn-clear-logs">Limpiar</button>
          <button class="tb-btn" id="btn-close-logs">Cerrar</button>
        </div>
      </div>
      <div class="logs-body" id="logs-body"></div>
    </section>
  </main>
</div>

<script>
(function () {
  "use strict";
  var shell = document.getElementById("shell");
  var stageWrap = document.getElementById("stage-wrap");
  var tvBezel = document.getElementById("tv-bezel");
  var tvScale = document.getElementById("tv-scale");
  var tvFrame = document.getElementById("tv-frame");
  var btnReload = document.getElementById("btn-reload");
  var btnRemote = document.getElementById("btn-remote");
  var btnLogs = document.getElementById("btn-logs");
  var btnSnap = document.getElementById("btn-snap");
  var btnSnap2 = document.getElementById("btn-snap-2");
  var btnCopyLogs = document.getElementById("btn-copy-logs");
  var btnClearLogs = document.getElementById("btn-clear-logs");
  var btnCloseLogs = document.getElementById("btn-close-logs");
  var btnNumpad = document.getElementById("btn-numpad");
  var numpadWrap = document.getElementById("numpad-wrap");
  var logsDrawer = document.getElementById("logs-drawer");
  var logsBody = document.getElementById("logs-body");
  var errBadge = document.getElementById("err-badge");

  var logs = [];
  var errCount = 0;

  function layoutStage() {
    var rect = stageWrap.getBoundingClientRect();
    var availW = Math.max(160, rect.width - 16);
    var availH = Math.max(90, rect.height - 16);
    var scale = Math.min(availW / 1920, availH / 1080);
    var w = Math.floor(1920 * scale);
    var h = Math.floor(1080 * scale);
    tvBezel.style.width = w + "px";
    tvBezel.style.height = h + "px";
    tvScale.style.transform = "scale(" + scale + ")";
  }

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(layoutStage).observe(stageWrap);
  }
  window.addEventListener("resize", layoutStage);
  window.addEventListener("orientationchange", function () { setTimeout(layoutStage, 120); });
  layoutStage();

  function sendKey(keyCode, key) {
    try {
      if (tvFrame.contentWindow) {
        tvFrame.contentWindow.postMessage({
          type: "__xuper_dev_key",
          keyCode: Number(keyCode),
          key: key || ""
        }, "*");
      }
    } catch (e) {}
  }

  function requestSnapshot() {
    try {
      if (tvFrame.contentWindow) {
        tvFrame.contentWindow.postMessage({ type: "__xuper_dev_snapshot" }, "*");
      }
    } catch (e) {}
  }

  var remoteBtns = document.querySelectorAll("[data-code]");
  for (var i = 0; i < remoteBtns.length; i++) {
    remoteBtns[i].addEventListener("click", function (ev) {
      ev.preventDefault();
      var code = this.getAttribute("data-code");
      var key = this.getAttribute("data-key");
      sendKey(code, key);
    });
  }

  btnReload.addEventListener("click", function () {
    tvFrame.src = "/app/index.html?dev=" + Date.now();
  });

  btnRemote.addEventListener("click", function () {
    var hidden = shell.classList.toggle("remote-hidden");
    btnRemote.classList.toggle("active", !hidden);
    setTimeout(layoutStage, 20);
  });

  if (btnNumpad && numpadWrap) {
    btnNumpad.addEventListener("click", function () {
      var open = numpadWrap.classList.toggle("open");
      btnNumpad.classList.toggle("active", open);
    });
  }

  function toggleLogs(force) {
    var open = typeof force === "boolean" ? force : !logsDrawer.classList.contains("open");
    logsDrawer.classList.toggle("open", open);
    btnLogs.classList.toggle("active", open);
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
    if (d.type === "__xuper_dev_log") {
      appendLog(d.entry);
    } else if (d.type === "__xuper_dev_snapshot_result") {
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
})();
</script>
</body>
</html>
"""

TIZEN_MOCK_JS = r"""(function () {
  "use strict";

  var ORIGIN = window.location.origin;
  var LOCAL_URL_PREFIX_RE = /^https?:\/\/(?:127\.0\.0\.1|localhost):(\d+)(\/.*)?$/i;

  function rewriteLocalUrl(rawUrl) {
    if (typeof rawUrl !== "string") return rawUrl;
    var m = LOCAL_URL_PREFIX_RE.exec(rawUrl);
    if (!m) return rawUrl;
    var port = m[1];
    var rest = m[2] || "/";
    if (rest.charAt(0) !== "/") rest = "/" + rest;
    return ORIGIN + "/__proxy/" + port + rest;
  }

  function postDevLog(entry, persist) {
    try {
      entry.ts = entry.ts || new Date().toISOString();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "__xuper_dev_log", entry: entry }, "*");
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
          appInfo: { id: "XuperMHTV1.XuperMH" },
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
      getModel: function () { return "Samsung Tizen TV (Dev Emulator)"; },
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
      Object.defineProperty(ev, "keyCode", { value: code });
      Object.defineProperty(ev, "which", { value: code });
      Object.defineProperty(ev, "key", { value: key || "" });
    } catch (e) {
      ev.keyCode = code;
      ev.which = code;
      ev.key = key || "";
    }
    (document.activeElement || document.body || window).dispatchEvent(ev);
  }

  function collectSnapshot() {
    var x = window.__xuper || null;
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
    if (d.type === "__xuper_dev_key") {
      var code = Number(d.keyCode) || 0;
      var key = d.key || "";
      if (!code) return;
      dispatchSyntheticKey("keydown", code, key);
      setTimeout(function () { dispatchSyntheticKey("keyup", code, key); }, 40);
    } else if (d.type === "__xuper_dev_snapshot") {
      var snap = collectSnapshot();
      postDevLog(snap, true);
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "__xuper_dev_snapshot_result", snapshot: snap.detail }, "*");
      }
    }
  });
})();
"""


def transform_index_html(raw_bytes):
    html = raw_bytes.decode("utf-8", "replace")
    html = re.sub(
        r"<script\s+type=[\"']module[\"']>\s*import\s*\{\s*Service\s*\}\s*from\s*['\"]wrt:service['\"];\s*window\.__tizenWrtService\s*=\s*Service;\s*</script>",
        "<!-- dev-emulator: wrt:service stubbed -->",
        html,
        flags=re.IGNORECASE,
    )
    html = html.replace(
        '<script src="$WEBAPIS/webapis/webapis.js"></script>',
        '<script src="/__dev/tizen-mock.js"></script>',
    )
    html = html.replace(
        "<script src='$WEBAPIS/webapis/webapis.js'></script>",
        '<script src="/__dev/tizen-mock.js"></script>',
    )
    return html.encode("utf-8")


class DevEmulatorHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "XuperDevEmulator/1.0"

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
            "/__dev/tizen-mock.js",
            "/app/$WEBAPIS/webapis/webapis.js",
            "/$WEBAPIS/webapis/webapis.js",
        ) and self.command in ("GET", "HEAD"):
            self._send_bytes(200, "application/javascript; charset=utf-8", TIZEN_MOCK_JS.encode("utf-8"), head_only=head_only)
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

        if rest_path.startswith("/luna/abortMedia") or rest_path.startswith("/media/abort"):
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
                    and rest_path.startswith("/luna/resolve")
                    and not rest_path.startswith("/luna/resolveLive")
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
    entry_js = os.path.join(PROJECT_ROOT, "service", "tizen-entry.js")
    env = os.environ.copy()
    env["XUPER_DATA_DIR"] = DEV_DATA_DIR
    env["XUPER_DEVICE_FILE"] = os.path.join(DEV_DATA_DIR, "xuper-device.json")
    env["XUPER_SHIM_PORT"] = str(state.shim_port)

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
    ap = argparse.ArgumentParser(description="XuperMH Samsung TV Web Emulator")
    ap.add_argument("--host", default="127.0.0.1", help="Bind address (default: 127.0.0.1)")
    ap.add_argument("--lan", action="store_true", help="Bind on 0.0.0.0 for LAN access from iPad/iPhone")
    ap.add_argument("--port", type=int, default=8080, help="HTTP port for emulator (default: 8080)")
    ap.add_argument("--shim-port", type=int, default=18550, help="Backend webos-service shim port (default: 18550)")
    ap.add_argument("--no-service", action="store_true", help="Do not spawn service/tizen-entry.js")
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
    print("XuperMH Samsung TV Web Emulator running")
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
