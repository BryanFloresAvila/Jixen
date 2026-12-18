"use strict";

/**
 * Lightweight WHATWG URL wrapper matching the legacy url.parse / url.resolve
 * surface without triggering Node.js [DEP0169] deprecation warnings.
 * Returns a plain mutable object so callers (e.g. dnsx.prepare) can assign
 * properties like .method, .headers, and .rejectUnauthorized directly.
 */

var DUMMY_BASE = "http://127.0.0.1";

function emptyResult(raw) {
  return {
    href: raw,
    protocol: null,
    slashes: null,
    auth: null,
    host: null,
    port: null,
    hostname: null,
    hash: null,
    search: null,
    query: null,
    pathname: null,
    path: null
  };
}

function parseQuery(searchParams) {
  var out = {};
  searchParams.forEach(function (val, key) {
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      if (Array.isArray(out[key])) out[key].push(val);
      else out[key] = [out[key], val];
    } else {
      out[key] = val;
    }
  });
  return out;
}

function stripIpv6Brackets(h) {
  if (h && h.charAt(0) === "[" && h.charAt(h.length - 1) === "]") {
    h = h.slice(1, -1);
  }
  var m = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(h || "");
  if (m) {
    var hi = parseInt(m[1], 16);
    var lo = parseInt(m[2], 16);
    return "::ffff:" + ((hi >> 8) & 255) + "." + (hi & 255) + "." + ((lo >> 8) & 255) + "." + (lo & 255);
  }
  return h;
}

function parse(rawUrl, parseQueryString) {
  var raw = String(rawUrl == null ? "" : rawUrl);
  if (!raw) {
    var empty = emptyResult("");
    if (parseQueryString) empty.query = {};
    return empty;
  }

  var isAbsolute = /^[A-Za-z][A-Za-z0-9+.-]*:/.test(raw);
  var isProtocolRelative = raw.slice(0, 2) === "//";
  var u;

  try {
    if (isAbsolute) {
      u = new URL(raw);
    } else if (isProtocolRelative) {
      u = new URL("http:" + raw);
    } else {
      u = new URL(raw, DUMMY_BASE);
    }
  } catch (_e) {
    var bad = emptyResult(raw);
    if (parseQueryString) bad.query = {};
    return bad;
  }

  var pathname = u.pathname || "/";
  var search = u.search || "";
  var query = parseQueryString
    ? parseQuery(u.searchParams)
    : (search ? search.slice(1) : null);

  var auth = null;
  if (isAbsolute || isProtocolRelative) {
    if (u.username || u.password) {
      auth = u.password ? u.username + ":" + u.password : u.username;
    }
  }

  return {
    href: isAbsolute ? u.href : raw,
    protocol: isAbsolute ? u.protocol : null,
    slashes: isAbsolute || isProtocolRelative ? true : null,
    auth: auth,
    host: isAbsolute || isProtocolRelative ? u.host : null,
    port: (isAbsolute || isProtocolRelative) && u.port ? u.port : null,
    hostname: isAbsolute || isProtocolRelative ? stripIpv6Brackets(u.hostname) : null,
    hash: u.hash || null,
    search: search || null,
    query: query,
    pathname: pathname,
    path: pathname + search
  };
}

function resolve(from, to) {
  try {
    return new URL(String(to == null ? "" : to), String(from == null ? "" : from)).href;
  } catch (_e) {
    return "";
  }
}

module.exports = {
  parse: parse,
  resolve: resolve
};
