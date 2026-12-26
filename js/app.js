!function() {
  "use strict";

  /* === SECTION: SAFE HTML & LAZY SNAPSHOT HELPERS === */
  function _diag(src, err) {
  try {
    window.JixenDiag && window.JixenDiag.log && window.JixenDiag.log(src, err)
  } catch (_e) {}
}
function _esc(v) {
    return window.JixenSafe && window.JixenSafe.escapeHtml ? window.JixenSafe.escapeHtml(v): String(v == null ? "": v).replace(/[&<>"']/g, function(c) {
      return {
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[c]
    })
  }
  function _loadPortalSnapshot(cb) {
    if (window.JixenPortalLoader && window.JixenPortalLoader.load)return window.JixenPortalLoader.load(cb);
    var e = window.JIXEN_PORTAL;
    cb(e ? null: new Error("no snapshot"), e || null)
  }
  var e = "1.0.0";
  function t(e) {
    return'<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 3.2l4.1 8.3 9.2 1.3-6.7 6.5 1.6 9.1-8.2-4.3-8.2 4.3 1.6-9.1-6.7-6.5 9.2-1.3z" fill="'+(e ? "currentColor": "none")+'" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>'
  }
  function a(e, t, a) {
    var n = document.createElement(e);
    return t && (n.className = t), null != a && (n.textContent = a), n
  }
  function n(e) {
    return document.getElementById(e)
  }
  function r(e) {
    if (e)for (;e.firstChild; )e.removeChild(e.firstChild)
  }
  function i(e, t, a, n, r) {
    return e.style.position = "absolute", e.style.left = t+"px", e.style.top = a+"px", void 0 !== n && (e.style.width = n+"px"), void 0 !== r && (e.style.height = r+"px"), e
  }
  function o(e, t) {
    for (;e && e !== document; ) {
      if (1 === e.nodeType) {
        var a = e.matches || e.webkitMatchesSelector || e.mozMatchesSelector || e.msMatchesSelector;
        if (a && a.call(e, t))return e
      }
      e = e.parentNode
    }
    return null
  }
  function l(e, t) {
    for (;e && e !== document && e !== document.body; ) {
      if (1 === e.nodeType)if (t) {
        if (e.scrollWidth > e.clientWidth+4) {
          var a = window.getComputedStyle ? window.getComputedStyle(e).overflowX: "";
          if ("auto" === a || "scroll" === a || e.classList.contains("catalog-rail") || e.classList.contains("scrollable") || e.classList.contains("search-suggestions"))return e
        }
      } else if (e.scrollHeight > e.clientHeight+4) {
        var n = window.getComputedStyle ? window.getComputedStyle(e).overflowY: "";
        if ("auto" === n || "scroll" === n || e.classList.contains("scrollable") || e.classList.contains("search-results") || e.classList.contains("da-body") || e.classList.contains("pc-list") || e.classList.contains("settings-body") || e.classList.contains("pe-seasons") || e.classList.contains("pe-episodes"))return e
      }
      e = e.parentNode
    }
    return null
  }
  function s(e) {
    return e < 10 ? "0"+e: ""+e
  }
  function d(e) {
    return (e = String(e).toLowerCase()).normalize && (e = e.normalize("NFD").replace(/[\u0300-\u036f]/g, "")), e
  }
  window.APP_VERSION = e;
  var c = ["Acción", "Drama", "Comedia", "Suspenso", "Aventura", "Animación", "Familiar", "Ciencia ficción"], u = [], p = {
    Destacado: "destacado", "Película": "pelicula", Serie: "serie", Gratis: "gratis", Infantil: "infantil", UHD: "uhd", Extra: "extra"
  };
  function f(e, t, a) {
    for (var n = 1;n <= t;n++) {
      var r = c[(a+n)%c.length], i = c[(a+n+3)%c.length];
      u.push({
        id: u.length+1, title: e+" demo "+s(n), category: p[e] || "", score: (7.9+(a+n)%16/10).toFixed(1), year: 2018+(a+n)%7, duration: 1+(a+n)%2+" h "+(10+(7*a+5*n)%45)+" min", genres: r === i ? [r]: [r, i], director: "Director demo "+s(n), actors: "Actor demo "+s(n)+", Actriz demo "+s(n+1), synopsis: "Sinopsis de demostración para "+e.toLowerCase()+" demo "+s(n)+'. Este texto sólo existe para comprobar el recorte a dos líneas, el interlineado y la sangría de la etiqueta "Sinopsis :" definidos en activity_voddetails.', kind: e.toLowerCase()
      })
    }
  }
  f("Destacado", 5, 1), f("Película", 7, 2), f("Serie", 7, 3), f("Gratis", 5, 4), f("Infantil", 8, 5), f("UHD", 4, 6), f("Extra", 4, 7);
  var v = window.JIXEN_API || {}, h = /[?&]service=([^&]+)/.exec(window.location.search || "");
  h && (v.devServiceUrl = decodeURIComponent(h[1]));
  var g = {
    loading: !1, source: "demo", error: null
  }, m = {
    refreshing: !1, lastSync: 0, roots: 0, error: null
  }, y = (Array.isArray(v.roots) && v.roots.length ? v.roots.slice(): ["featured", "movies", "series", "anime", "kids", "free", "explore"]), b = {
    at: 0, total: 0, moviezone: 0
  };
  function C(e) {
    if ("[object Array]" === Object.prototype.toString.call(e))return e;
    if (!e)return[];
    for (var t = ["items", "movies", "results", "recommendList", "movieList", "totalMovieList", "programList", "data"], a = 0;a < t.length;a++) {
      if ("[object Array]" === Object.prototype.toString.call(e[t[a]]))return e[t[a]];
      if (e[t[a]] && "object" == typeof e[t[a]]) {
        var n = C(e[t[a]]);
        if (n.length)return n
      }
    }
    return[]
  }
  function w(e) {
    var t = v[e+"Url"];
    if (t)return String(t);
    var a = String(v.baseUrl || "").replace(/\/$/, ""), n = String(v[e+"Path"] || "");
    return a && n ? a+("/" === n.charAt(0) ? n: "/"+n): ""
  }
  function S() {
    var e = v.session || {};
    return {
      userId: String(e.userId || ""), userToken: String(e.userToken || ""), portalCode: String(e.portalCode || ""), homePageCode: String(e.homePageCode || ""), version: String(e.version || "4.34.4")
    }
  }
  function x() {
    var e = S();
    return!!(e.userId && e.userToken && e.portalCode)
  }
  function M(e, t) {
    var a = S();
    return"catalog" === e ? {
      userId: a.userId, userToken: a.userToken, portalCode: a.portalCode, homePageCode: a.homePageCode, version: a.version
    }
    : "search" === e ? {
      userToken: a.userToken, userId: a.userId, portalCode: a.portalCode, columnId: "", value: t || "", type: "", pageSize: 20, pageNum: 1, filter: ""
    }
    : {
      userToken: a.userToken, userId: a.userId, portalCode: a.portalCode, programId: t
    }
  }
  function _(e) {
    return e ? (e = String(e), /^https?:\/\//i.test(e) || 0 === e.indexOf("data:") ? e: v.imageBaseUrl ? String(v.imageBaseUrl).replace(/\/$/, "")+"/"+e.replace(/^\//, ""): e): ""
  }
  function k(e, t) {
    return null == e || "" === e ? t: String(e)
  }
  function T(e) {
    return!!e && ("movie" === e.type || "película" === e.kind || "pelicula" === e.category ? !!(e.seasons && e.seasons.length > 1) || !!(e.episodes && e.episodes.length > 1): "teleplay" === e.type || "series" === e.type || "serie" === e.kind || e.category && -1 !== e.category.indexOf("serie") || e.episodes && e.episodes.length > 1 || e.seasons && e.seasons.length > 0 || e.volumeCount && parseInt(e.volumeCount, 10) > 1)
  }
  function L(e, t) {
    var a = (e = e || {}).genres || e.genre || [];
    "string" == typeof a && (a = a.split(",")), "[object Array]" !== Object.prototype.toString.call(a) && (a = []);
    for (var n = [], r = 0;r < a.length;r++)n.push("string" == typeof a[r] ? a[r]: a[r].name || "");
    var i = e.duration || e.runtime || e.runtimeMinutes || "";
    "number" == typeof i && (i = Math.floor(i/60)+" h "+i%60+" min");
    var o = k(e.type || e.programType, ""), l = "teleplay" === o || "series" === o || "serie" === d(k(e.kind || "", "")) || -1 !== d(k(e.category || "", "")).indexOf("serie") || e.episodes && e.episodes.length > 0 || e.seasons && e.seasons.length > 0 || e.volumeCount && parseInt(e.volumeCount, 10) > 1 || e.volumnCount && parseInt(e.volumnCount, 10) > 1;
    return {
      id: k(e.id || e.vodId || e.programId || e.program_id || e.tmdb_id, "api-"+t), title: k(e.title || e.name || e.programName || e.programTitle || e.original_title, "Sin título"), category: d(k(e.category || e.section || e.collection || e.homeSection, "")), score: k(e.score || e.vote_average || e.rating || e.movieRate || e.programScore, "—"), year: k(e.year || e.release_year || e.programYear || (e.releaseDate || e.releaseTime || e.release_date || "").slice(0, 4), "—"), duration: k(i, "—"), genres: n.length ? n: ["Sin clasificar"], director: k(e.director, "—"), actors: k(e.actors || e.actorDisplay || e.cast, "—"), synopsis: k(e.synopsis || e.overview || e.description || e.programUpdateContent, "Sin sinopsis disponible."), kind: l ? "serie": k(e.kind || e.media_type, "película"), poster: _(e.posterUrl || e.poster_url || e.poster || e.poster_path || e.image || e.imageUrl || e.cover || e.coverUrl || e.programPoster || e.programImage), landscape: _(e.landscapeUrl || e.landscape_url || e.landscape || e.wideImage || e.bannerImage), backdrop: _(e.backdropUrl || e.backdrop_url || e.backdrop || e.backdrop_path), streamUrl: e.streamUrl || e.stream_url || "", type: o || (l ? "teleplay": "movie"), row: k(e.row, ""), alias: k(e.alias, ""), country: k(e.country || e.originalCountry, ""), releaseDate: k(e.releaseDate || e.releaseTime, ""), tagline: k(e.tagline || e.viewPoint, ""), volumeCount: parseInt(e.volumeCount || e.volumnCount, 10) || 0, updateCount: parseInt(e.updateCount, 10) || 0, episodes: e.episodes || [], seasons: e.seasons || [], moreAudio: void 0 !== e.moreAudio ? e.moreAudio: 0, moreSubtitle: void 0 !== e.moreSubtitle ? e.moreSubtitle: 0, source: k(e.source, ""), _portal: !0 === e.portal || !0 === e._portal || v && "portal" === v.mode && String(e.id || "").length > 10
    }
  }
  function E(e, t, a) {
    a = a || {};
    var n = new XMLHttpRequest, r = !1, i = parseInt(v.timeoutMs, 10) || 1e4;
    function o(e, a) {
      r || (r = !0, t(e, a))
    }
    n.open(a.method || "GET", e, !0), n.timeout = i;
    var l = v.headers || {};
    for (var s in l)Object.prototype.hasOwnProperty.call(l, s) && n.setRequestHeader(s, l[s]);
    void 0 === a.body || l["Content-Type"] || l["content-type"] || n.setRequestHeader("Content-Type", "application/json;charset=utf-8"), n.onreadystatechange = function() {
      if (4 === n.readyState)if (n.status < 200 || n.status >= 300)o("HTTP "+n.status);
      else try {
        o(null, JSON.parse(n.responseText))
      } catch (e) {
        o("La API no devolvió JSON válido")
      }
    }, n.onerror = function() {
      o("Error de red o CORS")
    }, n.ontimeout = function() {
      o("Tiempo de espera agotado")
    };
    try {
      n.send(void 0 === a.body ? null: JSON.stringify(a.body))
    } catch (e) {
      o(e.message || "No se pudo iniciar la petición")
    }
  }
  function D(e) {
    return d(String(e || "")).replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim()
  }
  function I(e) {
    var t = String(e && (e.title || e.name) || "")+" "+String(e && e.alias || ""), a = /\b(?:t|temp\.?|temporada|season|s)\s*(\d{1,2})\b/i.exec(t), n = a ? parseInt(a[1], 10): 0;
    return!n || n > 99 ? 0: n
  }
  function A(e) {
    return D(String(e && e.title || "").replace(/\s*[-–:|]?\s*(?:t|temp\.?|temporada|season|s)\s*\d{1,2}\s*$/i, ""))
  }
  function N(e) {
    var t = String(e || "").toLowerCase();
    return!!t && (!!/[ãõç]/.test(t) || (!!/^(os|as)\s+(simpsons|vingadores|forças|forcas)\b/.test(t) || (!!/(gatinhos|gatinhas|vingadores|monstros|guerreiros|sobre rodas|casa d[oa]s?\b)/.test(t) || (!!/\b(não|nao|uma|você|voce|menino|menina|mulher|garota|garoto|escola|ilha)\b/.test(t) || /(nhos|nhas)\b/.test(t)))))
  }
  function O(e) {
    var t = parseInt(e && e.moreAudio, 10) || 0, a = parseInt(e && e.moreSubtitle, 10) || 0, n = parseFloat(e && e.score);
    return 1e3*t+100*a+(isFinite(n) ? n: 0)
  }
  function P(e) {
    if (!e || !T(e))return null;
    var t = String(e.title || e.alias || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, ""), a = /^(.*?)(?:\s*[-–:|]?\s*(?:temporada|season)\s*(\d+)|\s*[-–:|]?\s*[st]\s*0?(\d+))\s*$/i.exec(t);
    if (!a || !a[1])return null;
    var n = parseInt(a[2] || a[3], 10);
    return!n || n > 99 ? null: {
      title: a[1].replace(/\s+$/, ""), number: n
    }
  }
  function q(e, t, a) {
    if (!e.length)return!1;
    for (var r = {}, i = 0;i < u.length;i++)r[String(u[i].id)] = u[i];
    u.splice(0, u.length);
    for (var l = [], s = 0;s < e.length;s++) {
      var c = L(e[s], s+1);
      a && !1 !== e[s].portal && (c._portal = !0);
      var p = r[String(c.id)];
      p && (p.episodes && (c.episodes = p.episodes), p.seasons && (c.seasons = p.seasons), p._detailsLoaded && (c._detailsLoaded = !0), !c.streamUrl && p.streamUrl && (c.streamUrl = p.streamUrl)), l.push(c)
    }
    for (var f = function(e) {
      for (var t = {}, a = [], n = 0;n < e.length;n++) {
        var r = P(e[n]);r ? (t[i = d(r.title)] || (t[i] = {
          title: r.title, items: []
        }), t[i].items.push({
          item: e[n], number: r.number
        })): a.push(e[n])
      } for (var i in t)if (t.hasOwnProperty(i)) {
        var o = t[i];if (o.items.length < 2)a.push(o.items[0].item);else {
          o.items.sort(function(e, t) {
            return e.number-t.number
          });var l = o.items[0].item, s = {};l._catalogSeasons = [], l._seriesGroup = !0, l._seriesTitle = o.title, l.title = o.title, l.alias = o.title, l.seasons = [];for (var c = 0;c < o.items.length;c++) {
            for (var u = o.items[c], p = String(u.item.category || "").split(","), f = 0;f < p.length;f++)p[f] && (s[p[f]] = !0);var v = {
              id: u.item.id, number: u.number, title: o.title
            };l._catalogSeasons.push(v), l.seasons.push(v)
          } l.category = Object.keys(s).join(","), a.push(l)
        }
      } return a
    }(function(e) {
      if (!e || !e.length)return e;var t, a, n, r = {}, i = [], o = [];for (t = 0;t < e.length;t++)n = D((a = e[t]).alias) || D(a.title), r[n += "|"+I(a)] || (r[n] = [], i.push(n)), r[n].push(a);for (t = 0;t < i.length;t++) {
        var l, s, d = r[i[t]], c = null, u = !1, p = !0, f = A(d[0]);if (d.length < 2)o.push(d[0]);else {
          for (l = 0;l < d.length;l++)N(d[l].title) && (u = !0), A(d[l]) !== f && (p = !1);if (u || p) {
            for (l = 0;l < d.length;l++)N((s = d[l]).title) || (!c || O(s) > O(c)) && (c = s);if (!c)for (l = 0;l < d.length;l++)(!c || O(d[l]) > O(c)) && (c = d[l]);o.push(c || d[0])
          } else for (l = 0;l < d.length;l++)o.push(d[l])
        }
      } return o
    }(l)), v = 0;v < f.length;v++)u.push(f[v]);
    if (te.detail) {
      for (var h = !1, m = 0;m < u.length;m++)if (String(u[m].id) === String(te.detail.id)) {
        te.detail = u[m], h = !0;
        break
      }
      h || (te.detail = u[0])
    }
    return g.source = t, g.error = null, function() {
      if (Ze) {
        var e = n("home-tabs"), t = !(!e || !e.classList.contains("is-expanded") || e.classList.contains("is-collapsed")), a = !(!te.focus || void 0 === te.focus._tab), r = !(!te.focus || !o(te.focus, "#home-notify")), i = !(!te.focus || !o(te.focus, ".home-page"));
        if (et = [], tt = [], Yt(), ea(te.tab, !1), "home" === te.screen) {
          if (a && tt[te.tab])kt(tt[te.tab], !0);
          else if (r) {
            var l = Tt(n("home-notify"));
            l && kt(l, !0)
          } else if (i) {
            var s = et[Y[te.tab].page], d = s ? Tt(s): null;
            d && kt(d, !0)
          }
          if (t && e) {
            e.classList.add("is-expanded"), e.classList.remove("is-collapsed");
            var c = document.querySelector(".home-sidebar-bg");
            c && (c.classList.add("is-on"), c.classList.remove("is-collapsed"))
          }
        }
      }
      Me && (mr(), te.searchQuery && Lr()), te.detail && pr(te.detail)
    }(), $(), !0
  }

  /* === SECTION: STATE, PORTAL & CATALOG === */
  function F() {
    var e = window.JIXEN_CATALOG;
    return e ? C(e): []
  }
  function V() {
    return!!(window.JixenBridge && "function" == typeof window.JixenBridge.request)
  }
  var R = "El servicio local de Jixen no responde. Reinicia la aplicación e inténtalo de nuevo.", B = 8920;
  var H = {
    live: null, vod: null
  };
  function U(e, t) {
    try {
      if (!t)return;
      var a = t.url || "";
      if (!/^https?:\/\//i.test(a))return;
      if (/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/i.test(a))return;
      H[e] = {
        url: a, headers: t.headers || {}
      }
    } catch (e) {}
  }
  function z(e, t, a, n) {
    var r = v.serviceId || "app.jixen.media.service", i = !1, o = n || parseInt(v.timeoutMs, 10) || 2e4, l = null, s = !1;
    function d(n, r) {
      var c, u;
      if (!i)return n && !s && /denied|permission|not permitted/i.test(String(n)) ? (s = !0, void function(e, t, a, n) {
        var r = !1, i = null, o = null, l = n || parseInt(v.timeoutMs, 10) || 2e4;function s(e, t) {
          r || (r = !0, i && (clearTimeout(i), i = null), a(e, t))
        } i = setTimeout(function() {
          try {
            o && o.abort()
          } catch (e) {} s("El servicio no respondió por la vía local", null)
        }, l+1e3);try {
          (o = new XMLHttpRequest).open("GET", "http://127.0.0.1:"+B+"/"+encodeURIComponent(e)+"?q="+encodeURIComponent(JSON.stringify(t || {})), !0), o.timeout = l, o.onreadystatechange = function() {
            var e;if (4 === o.readyState) {
              if (o.status < 200 || o.status >= 300)return s("Servicio local: HTTP "+o.status, null);try {
                e = JSON.parse(o.responseText)
              } catch (e) {
                return s("El servicio local no devolvió JSON válido", null)
              } return!1 === e.returnValue ? s(e.errorText || "Error del servicio", null): s(null, e)
            }
          }, o.onerror = function() {
            s("No se pudo hablar con el servicio de la TV", null)
          }, o.ontimeout = function() {
            s("El servicio no respondió por la vía local", null)
          }, o.send(null)
        } catch (e) {
          s(e.message || "No se pudo hablar con el servicio de la TV", null)
        }
      }(e, t, d, o)): (i = !0, l && (clearTimeout(l), l = null), void a(n ? (c = n, u = String(null == c ? "": c), /denied|permission|not permitted/i.test(u) ? R+" ("+u+")": u): n, r))
    }
    if (l = setTimeout(function() {
      d("El servicio local no respondió en "+Math.round(o/1e3)+" s. Inténtalo de nuevo.", null)
    }, o+1e3), V())try {
      return window.JixenBridge.request(e, t || {}, {
        timeoutMs: n || parseInt(v.timeoutMs, 10) || 2e4, onSuccess: function(e) {
          d(null, e)
        }, onFailure: function(e) {
          d(e && e.errorText || "Error del servicio Jixen", null)
        }
      }), !0
    } catch (e) {
      if (!v.devServiceUrl)return d("Error comunicando con el servicio: "+(e.message || e), null), !1
    }
    return v.devServiceUrl ? (E(String(v.devServiceUrl).replace(/\/$/, "")+"/"+e+"?"+function(e) {
      var t = [];for (var a in e)Object.prototype.hasOwnProperty.call(e, a) && t.push(encodeURIComponent(a)+"="+encodeURIComponent(e[a]));return t.join("&")
    }(t || {}), function(e, t) {
      d(e, t)
    }, null), !0): (d("El servicio Jixen no está disponible", null), !1)
  }
  function j() {
    if (m.refreshing) return;
    m.refreshing = !0, m.error = null, $();
    var e = {}, pending = y.length, failed = [], settled = !1;
    function commit() {
      !(function(e) {
        var t = {}, a = [], n = {};function r(e) {
          if (e && e.id) {
            var r = String(e.id);if (t[r]) {
              var i = t[r];for (var o in e)Object.prototype.hasOwnProperty.call(e, o) && "row" !== o && "" !== e[o] && "—" !== e[o] && null !== e[o] && void 0 !== e[o] && (i[o] = e[o])
            } else t[r] = e, a.push(r);var l = String(e.category || "").split(",");n[r] = n[r] || {};for (var s = 0;s < l.length;s++)l[s] && (n[r][l[s]] = !0)
          }
        } for (var i = 0;i < y.length;i++)for (var o = e[y[i]] || [], l = 0;l < o.length;l++)o[l].portal = !0, r(o[l]);for (var s = 0, d = 0, c = 0;c < y.length;c++)for (var u = e[y[c]] || [], p = 0;p < u.length;p++)s++, "moviezone" === u[p].source && d++;if (s && (b.at = Date.now(), b.total = s, b.moviezone = d), a.length) {
          for (var f = [], v = 0;v < a.length;v++) {
            var h = t[a[v]];h.category = Object.keys(n[a[v]]).join(","), f.push(h)
          } for (var g = function() {
            for (var e = F(), t = [], a = 0;a < e.length;a++)if (e[a] && e[a].streamUrl) {
              var n = {};for (var r in e[a])Object.prototype.hasOwnProperty.call(e[a], r) && (n[r] = e[a][r]);n.category = "demo", n.portal = !1, t.push(n)
            } return t
          }(), m = 0;m < g.length;m++)f.push(g[m]);f.length && q(f, "portal", !0)
        }
      })(e)
    }
    function scheduleRetry(ms) {
      if (m.retryTimer) return;
      m.retryTimer = setTimeout(function() {
        m.retryTimer = null, j()
      }, ms)
    }
    function settle() {
      if (settled) return;
      settled = !0, m.refreshing = !1, m.lastSync = Date.now(), m.roots = Object.keys(e).length, commit(), $();
      if (!m.roots && !u.length)_loadPortalSnapshot(function(err, snap) {
        var t = snap ? C(snap): [];t.length && !u.length && (m.error = null, q(t, "portal-snapshot", !0), $())
      });
      if (failed.length) {
        if (m.roots)return void scheduleRetry(8e3);
        m.error = m.error || "El portal de Jixen no respondió desde tu red", en("El portal de Jixen no respondió. Reintentando en 20 segundos…"), scheduleRetry(2e4)
      } else m.retryTimer && (clearTimeout(m.retryTimer), m.retryTimer = null)
    }
    function load(root, attempt) {
      z("home", {
        root: root
      }, function(o, l) {
        if (!o && l && !1 !== l.returnValue && l.items && l.items.length) {
          e[root] = l.items, m.roots = Object.keys(e).length, commit(), $();
          return void (--pending <= 0 && settle())
        }
        if (attempt < 2)return void setTimeout(function() {
          load(root, attempt+1)
        }, 450);
        failed.push(root), o && !m.roots && (m.error = o), --pending <= 0 && settle()
      })
    }
    for (var k = 0;k < y.length;k++)load(y[k], 1)
  }
  function W(e, t) {
    return q(F(), e || "bundled") ? (t && (g.error = t), $(), !0): (g.error = t || "No hay catálogo local ni remoto", $(), !1)
  }
  function X() {
    if (v.enabled)if ("portal" !== v.mode)if ("static" !== v.mode) {
      var e = w("catalog");
      "jixen" !== v.mode || x() ? e ? (g.loading = !0, $(), E(e, function(e, t) {
        g.loading = !1;var a = function(e) {
          if (!e || "object" != typeof e)return"";var t = e.returnCode || e.code || e.errorCode || "", a = e.errorMessage || e.message || e.msg || "";return t || a ? (t ? String(t)+": ": "")+(a ? String(a): "La API rechazó la petición"): ""
        }(t);if (e || a || !q(C(t), "api")) {
          var n = e || a || "La API no devolvió películas";W("bundled-fallback", n) || (g.error = n)
        } $()
      }, "jixen" === v.mode ? {
        method: "POST", body: M("catalog")
      }: null)): v.useBundledCatalog ? W("bundled", null): g.error = "Falta baseUrl/catalogUrl del catálogo autorizado": g.error = "Falta la sesión Jixen (userId, userToken y portalCode)"
    } else W("bundled", null);
    else!function() {
      !1 !== v.refresh ? j(): _loadPortalSnapshot(function(err, snap) {
        var t = snap ? C(snap): [];t.length ? q(t, "portal-snapshot", !0): (g.error = "Sin snapshot del portal"), $()
      })
    }();
    $()
  }
  function $() {
    var e = n("catalog-feedback"), t = n("catalog-feedback-title"), a = n("catalog-feedback-detail"), r = e && e.querySelector(".catalog-feedback-mark"), i = n("catalog-feedback-retry"), o = !u.length && (!!g.loading || !!m.refreshing), l = String(g.error || m.error || "").replace(/^\s+|\s+$/g, ""), s = o || !!l || !u.length;
    if (e && t && a && i) {
      if (!s)return e.classList.remove("is-visible"), void e.setAttribute("aria-busy", "false");
      e.classList.add("is-visible"), e.setAttribute("aria-busy", o ? "true": "false"), r && r.classList.toggle("is-loading", o), r && r.classList.toggle("is-error", !o && !!l), r && r.classList.toggle("is-empty", !o && !l), t.textContent = o ? "Cargando catálogo…": l ? "No se pudo cargar el catálogo": "El catálogo está vacío", a.textContent = o ? "Estamos conectando con el catálogo. Puede tardar un momento.": (l && /unexpected token|syntaxerror|m[oó]dulo|econnrefused|not found|undefined/i.test(l) ? "No se pudo conectar con el servicio local. Pulsa Reintentar en unos segundos.": l) || "No hay títulos disponibles en este momento.", i.style.display = o ? "none": "inline-flex", i._catalogWired || (i._activate = function() {
        g.loading || X()
      }, i.addEventListener("click", i._activate), i._catalogWired = !0)
    }
  }
  function G(e, t) {
    var a = e && e._seriesGroup ? e.id: null, n = e && e._seriesGroup ? e._seriesTitle: null, r = L(t, e.id);
    for (var i in r)Object.prototype.hasOwnProperty.call(r, i) && "—" !== r[i] && "" !== r[i] && "Sin título" !== r[i] && "Sin sinopsis disponible." !== r[i] && (e[i] = r[i]);
    null !== a && (e.id = a, e.title = n, e.alias = n, e.seasons = e._catalogSeasons || e.seasons)
  }
  function Q(e, t) {
    if (t = t || function() {}, !e)return t(null);
    if (e._detailsLoaded)return t(e);
    if (e._detailLoading)return e._detailWait = e._detailWait || [], void e._detailWait.push(t);
    if ("portal" === v.mode && e._portal)return e._detailLoading = !0, e._detailWait = [t], void z("detail", {
      contentId: e.id
    }, function(t, a) {
      if (e._detailLoading = !1, !t && a && !1 !== a.returnValue && a.item) {
        if (G(e, a.item), e.episodes = a.episodes || [], e.seasons = e._catalogSeasons || a.seasons || [], e.seasonId || (e.seasonId = e.id), e.seasons && e.seasons.length && e.seasons.sort(function(e, t) {
          return (parseInt(e.number, 10) || 0)-(parseInt(t.number, 10) || 0)
        }), (!e.seasons || !e.seasons.length) && T(e)) {
          var n = 1, r = /S(\d+)/i.exec(e.alias || "") || /T(\d+)/i.exec(e.title || "");r && (n = parseInt(r[1], 10) || 1), e.seasons = [{
            id: e.id, number: n
          }]
        } if (e.seasons && e.seasons.length) {
          for (var i = 0, o = 0;o < e.seasons.length;o++)if (e.seasons[o].id === e.id) {
            i = o;break
          } te.detailSeason = i
        } e.episodes && e.episodes.length && !te.detailEpisode && (te.detailEpisode = e.episodes[0]), oo(e), e._detailsLoaded = !0
      } else e._detailsLoaded = !0, e.episodes || (e.episodes = []), e.seasons || (e.seasons = []);var l = e._detailWait || [];e._detailWait = [];for (var s = l.length > 0, d = 0;d < l.length;d++)l[d](e);te.detail === e && "detail" === te.screen && (pr(e), ur(), s || Ve && Ve.src && !Ve.paused || Ks(e, te.detailEpisode))
    });
    var a = w("detail");
    return v.enabled && a && ("jixen" !== v.mode || x()) ? (e._detailLoading = !0, void E(a.replace("{id}", encodeURIComponent(e.id)), function(a, n) {
      if (e._detailLoading = !1, !a) {
        var r = C(n), i = r.length ? r[0]: n && (n.item || n.movie || n);i && "object" == typeof i && (G(e, i), e._detailsLoaded = !0, te.detail === e && "detail" === te.screen && (pr(e), ur(), Ve && Ve.src && !Ve.paused || Ks(e, te.detailEpisode)))
      } t(e)
    }, "jixen" === v.mode ? {
      method: "POST", body: M("detail", e.id)
    }: null)): t(e)
  }
  var J = [], K = {
    tv: '<svg viewBox="0 0 33 33"><rect x="3.5" y="7" width="26" height="17" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M11 24.5v3h11v-3" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>', thumb: '<svg viewBox="0 0 33 33"><path d="M12 15.5V28H7.6A2.6 2.6 0 0 1 5 25.4v-7.3a2.6 2.6 0 0 1 2.6-2.6H12z" fill="currentColor"/><path d="M14 15.6l4.3-9.2a2.2 2.2 0 0 1 4 1.6V13h5.6a2.9 2.9 0 0 1 2.8 3.6l-2 9A3.4 3.4 0 0 1 25.4 28H14z" fill="currentColor"/></svg>', film: '<svg viewBox="0 0 33 33"><circle cx="16.5" cy="16.5" r="11.5" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="16.5" cy="16.5" r="2.4" fill="currentColor"/><circle cx="16.5" cy="9.5" r="2.1" fill="currentColor"/><circle cx="16.5" cy="23.5" r="2.1" fill="currentColor"/><circle cx="9.5" cy="16.5" r="2.1" fill="currentColor"/><circle cx="23.5" cy="16.5" r="2.1" fill="currentColor"/></svg>', strip: '<svg viewBox="0 0 33 33"><rect x="4" y="7" width="25" height="19" rx="2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M9 7v19M24 7v19" stroke="currentColor" stroke-width="1.8"/><rect x="5.6" y="9" width="2.4" height="2.6" fill="currentColor"/><rect x="5.6" y="15.2" width="2.4" height="2.6" fill="currentColor"/><rect x="5.6" y="21.4" width="2.4" height="2.6" fill="currentColor"/><rect x="25" y="9" width="2.4" height="2.6" fill="currentColor"/><rect x="25" y="15.2" width="2.4" height="2.6" fill="currentColor"/><rect x="25" y="21.4" width="2.4" height="2.6" fill="currentColor"/></svg>', kids: '<svg viewBox="0 0 33 33"><circle cx="8.6" cy="8.6" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="24.4" cy="8.6" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="16.5" cy="18" r="9.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="13" cy="17" r="1.5" fill="currentColor"/><circle cx="20" cy="17" r="1.5" fill="currentColor"/><ellipse cx="16.5" cy="21.6" rx="2.4" ry="1.7" fill="currentColor"/></svg>', anime: '<svg viewBox="0 0 33 33"><circle cx="8.5" cy="9" r="4.5" fill="currentColor"/><circle cx="24.5" cy="9" r="4.5" fill="currentColor"/><path d="M16.5 9c5.8 0 10.5 4.6 10.5 10.3 0 5.7-4.7 9.7-10.5 9.7S6 25 6 19.3C6 13.6 10.7 9 16.5 9z" fill="currentColor"/><circle cx="12.5" cy="18" r="1.6" fill="#0b0b0b"/><circle cx="20.5" cy="18" r="1.6" fill="#0b0b0b"/><ellipse cx="16.5" cy="23" rx="3" ry="2" fill="#0b0b0b"/></svg>', compass: '<svg viewBox="0 0 33 33"><circle cx="16.5" cy="16.5" r="11.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M22 11l-3.2 7.8L11 22l3.2-7.8z" fill="currentColor"/></svg>', novel: '<svg viewBox="0 0 33 33"><path d="M5 6.5h9.5c2.2 0 3.7 1 4.5 2.3.8-1.3 2.3-2.3 4.5-2.3H28v20h-5.5c-2.1 0-3.4.6-4.5 1.8-1.1-1.2-2.4-1.8-4.5-1.8H5z" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M18 9v19" stroke="currentColor" stroke-width="2.2"/></svg>', history: '<svg viewBox="0 0 33 33"><circle cx="16.5" cy="17" r="10.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16.5 10.5V17l5 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M8 7v6h6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>'
  }, Y = [{
    label: "TV", page: 0, icon: "tv"
  }, {
    label: "DESTACADOS", page: 1, icon: "thumb"
  }, {
    label: "PELÍCULA", page: 2, icon: "film"
  }, {
    label: "SERIES", page: 3, icon: "strip"
  }, {
    label: "KIDS", page: 4, icon: "kids"
  }, {
    label: "ANIME", page: 5, icon: "anime"
  }, {
    label: "NOVELAS", page: 6, icon: "novel"
  }, {
    label: "HISTORIAL", page: -1, icon: "history", action: "history"
  }], Z = [{
    id: "profile", label: "Mi cuenta", desc: "Tu perfil en este televisor", group: "Tu cuenta"
  }, {
    id: "history", label: "Mi lista", desc: "Historial y favoritos", group: "Tu cuenta"
  }, {
    id: "addons", label: "Agregar Addons", desc: "Anime, Cine, Novelas y TDT", group: "Contenido"
  }, {
    id: "playback", label: "Configuración global", desc: "Subtítulos y preferencias", group: "Aplicación"
  }, {
    id: "parent", label: "Control parental", desc: "Bloqueo de contenido adulto", group: "Aplicación"
  }, {
    id: "display", label: "Pantalla y compatibilidad", desc: "Ajuste para TVs con imagen recortada", group: "Aplicación"
  }, {
    id: "netdiag", label: "Diagnóstico", desc: "Pruebas de red y streaming", group: "Sistema"
  }, {
    id: "about", label: "Sobre nosotros", desc: "Versión y sincronización", group: "Sistema"
  }], ee = {
    profile: '<svg viewBox="0 0 32 32"><circle cx="16" cy="10" r="5"/><path d="M6 27c.7-6 4.3-9 10-9s9.3 3 10 9"/></svg>', history: '<svg viewBox="0 0 32 32"><rect x="4" y="4" width="9" height="9"/><rect x="19" y="4" width="9" height="9"/><rect x="4" y="19" width="9" height="9"/><rect x="19" y="19" width="9" height="9"/></svg>', addons: '<svg viewBox="0 0 32 32"><rect x="5" y="5" width="9" height="9" rx="1.5"/><rect x="18" y="5" width="9" height="9" rx="1.5"/><rect x="5" y="18" width="9" height="9" rx="1.5"/><path d="M22.5 18v9M18 22.5h9"/></svg>', share: '<svg viewBox="0 0 32 32"><circle cx="8" cy="16" r="3"/><circle cx="24" cy="7" r="3"/><circle cx="24" cy="25" r="3"/><path d="M10.6 14.5l10.8-6M10.6 17.5l10.8 6"/></svg>', parent: '<svg viewBox="0 0 32 32"><rect x="7" y="14" width="18" height="14" rx="2"/><path d="M11 14V10a5 5 0 0 1 10 0v4"/><path d="M16 19v4"/></svg>', display: '<svg viewBox="0 0 32 32"><rect x="4" y="6" width="24" height="18" rx="2"/><path d="M10 28h12M16 24v4"/><path d="M8 10h16v10H8z"/></svg>', playback: '<svg viewBox="0 0 32 32"><rect x="4" y="6" width="24" height="20" rx="3"/><path d="M13 11l8 5-8 5z"/></svg>', netdiag: '<svg viewBox="0 0 32 32"><path d="M3 13a19 19 0 0 1 26 0"/><path d="M8 18a12 12 0 0 1 16 0"/><path d="M13 23a6 6 0 0 1 6 0"/><circle cx="16" cy="27.5" r="1.2"/></svg>', feedback: '<svg viewBox="0 0 32 32"><path d="M6 4h15l5 5v19H6z"/><path d="M20 4v6h6M10 16h12M10 21h8"/></svg>', about: '<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="12"/><path d="M16 14v8M16 10h.1"/></svg>', telegram: '<svg viewBox="0 0 32 32"><path d="M27 6L3 15l7 2.5L22 9l-9 10.5L13 27l4-5 6 3z"/></svg>', donations: '<svg viewBox="0 0 32 32"><path d="M16 27S4 20.5 4 12.8A6.8 6.8 0 0 1 16 8a6.8 6.8 0 0 1 12 4.8C28 20.5 16 27 16 27z"/></svg>'
  }, te = {
    screen: "welcome", tab: 0, channel: 0, focus: null, detail: null, detailReturn: null, detailRange: 0, detailSeason: 0, detailNeedsRebuild: !1, playerReturn: null, playerMode: "live", playerItem: null, playerEpisode: null, playerSeasonIndex: 0, episodeBrowserOpen: !1, categoryPickerOpen: !1, liveSearchOpen: !1, browserSeason: 0, episodeBrowserPage: 0, audioPreferenceCode: "es-lat", resumePosition: 0, streamError: "", streamMode: "normal", trackIndex: 0, channelsOpen: !1, infobar: !0, infoTimer: null, searchQuery: "", searchNumeric: !1, searchSeq: 0, searchFocus: null, playback: {
      streamMode: "normal", screen: 1, audio: 0, subLang: 0, size: 0, style: 0, subtitle: !1, subtitleBg: "outline", quality: "auto"
    }, crOn: !1, favs: {}, adultEnabled: !1, liveFavorites: {}
  };
  window.X = te;
  var ae = "jixen_local_profile_v1", ne = "jixen_global_playback_v1", re = {
    id: "", createdAt: 0, history: []
  };
  function ie(e, t) {
    try {
      var a = localStorage.getItem(e);
      return a ? JSON.parse(a): t
    } catch (e) {
      return t
    }
  }
  function oe(e, t) {
    try {
      localStorage.setItem(e, JSON.stringify(t))
    } catch (e) {
      _diag("storage.save", e)
    }
  }
  function le() {
    oe(ne, te.playback)
  }
  function se(e) {
    if (!e || !e.id)return!1;
    var t = String(e.id), a = !te.favs[t];
    return a ? te.favs[t] = !0: delete te.favs[t], re.favs = te.favs, oe(ae, re), a
  }
  function de(e) {
    return e ? String(e.channelCode || e.streamUrl || e.id || e.index || e.name || ""): ""
  }
  function ce(e) {
    var t = e || {}, a = [t.name || "", t.category || "", t.group || "", t.groupTitle || "", t.tags || ""].join(" ");
    return /(^|[^a-z])(xxx|adult|porno|porn|sex|erotic|onlyfans|18\+|\+18)([^a-z]|$)/i.test(a)
  }
  function ue(e) {
    var t = String(qa || "").replace(/^\s+|\s+$/g, "");
    return!(!e || !te.adultEnabled && ce(e) || Pa && !te.liveFavorites[de(e)] || t && !(d((e.name || "")+" "+(e.category || "")).indexOf(d(t)) >= 0))
  }
  function pe(e) {
    var t = de(e);
    if (!t)return!1;
    var a = !te.liveFavorites[t];
    return a ? te.liveFavorites[t] = !0: delete te.liveFavorites[t], re.liveFavorites = te.liveFavorites, oe(ae, re), a
  }
  var fe = !1;
  !function() {
    var e = ie(ne, null);
    if (e)for (var t in te.playback)te.playback.hasOwnProperty(t) && void 0 !== e[t] && (te.playback[t] = e[t]);
    try {
      localStorage.getItem("jixen_legacy_smooth_v1") && (localStorage.removeItem("jixen_legacy_smooth_v1"), "smooth" === te.playback.streamMode && (te.playback.streamMode = "normal", te.streamMode = "normal", oe(ne, te.playback)))
    } catch (e) {}
    try {
      if (!localStorage.getItem("jixen_smooth_modes_purged_v1")) {
        localStorage.setItem("jixen_smooth_modes_purged_v1", "1");
        var a = localStorage.getItem("jixen_stream_modes_v1");
        if (a) {
          var n, r = JSON.parse(a), i = {};
          for (n in r)r.hasOwnProperty(n) && !0 !== r[n] && (i[n] = r[n]);
          localStorage.setItem("jixen_stream_modes_v1", JSON.stringify(i))
        }
      }
    } catch (e) {}
    try {
      localStorage.getItem("jixen_subtitle_pref_v2") || (te.playback.subtitle = !1, localStorage.setItem("jixen_subtitle_pref_v2", "1"), oe(ne, te.playback))
    } catch (e) {}
    try {
      localStorage.getItem("jixen_aspect_contain_v1") || (te.playback.screen = 1, localStorage.setItem("jixen_aspect_contain_v1", "1"), oe(ne, te.playback))
    } catch (e) {}
    var o = ie(ae, null);
    o && o.id ? (re = o).history && re.history.length || (re.history = []): (re.id = "TV-"+String(Date.now()).slice(-8), re.createdAt = Date.now(), oe(ae, re)), re.favs || (re.favs = {}), re.liveFavorites || (re.liveFavorites = {}), re.uiScaleMode || (re.uiScaleMode = "auto"), te.favs = re.favs, te.liveFavorites = re.liveFavorites, te.adultEnabled = !0 === re.adultEnabled
  }();
  var ve, he, ge, me, ye, be, Ce, we, Se, xe, Me, _e, ke, Te, Le, Ee, De, Ie, Ae, Ne, Oe, Pe, qe, Fe, Ve, Re, Be, He, Ue, ze, je, We, Xe, $e, Ge, Qe, Je, Ke, Ye, Ze = !1, et = [], tt = [], at = [], nt = [], rt = {}, it = [], ot = "history", lt = {}, st = {}, dt = null, ct = null, ut = null, pt = null, ft = null, vt = null, ht = "", gt = 18, mt = !1, yt = 0, bt = null, Ct = null;
  function wt(e) {
    if (!e)return!1;
    if (e.offsetWidth < 1 || e.offsetHeight < 1)return!1;
    if (null === e.offsetParent)return!1;
    if (Ot && Ot.isOpen()) {
      var t = Ot.getActiveDialog();
      if (t && t.el) {
        for (var a = e;a; ) {
          if (a === t.el)return!0;
          a = a.parentNode
        }
        return!1
      }
    }
    if (Da)return!!o(e, "#dialog-addons");
    if (pt)return!!o(e, ".catalog-filter-dialog");
    if (vt)return!!o(e, ".pc-favorite-confirm");
    if (Hi)return!!o(e, "#dialog-playsettings");
    if (Ia)return!!o(e, "#dialog-update");
    if (Bi)return!!o(e, "#player-playsetting-view");
    if (hr)return!!o(e, ".season-popup");
    var n = o(e, ".home-page");
    if (n && !n.classList.contains("is-current"))return!1;
    var r = o(e, ".settings-panel");
    if (r && !r.classList.contains("is-active"))return!1;
    var i = o(e, ".search-hot");
    if (i && i.classList.contains("is-hidden"))return!1;
    var l = o(e, ".search-results");
    if (l && !l.classList.contains("is-active"))return!1;
    var s = o(e, ".player-channels");
    if (s && !s.classList.contains("is-active"))return!1;
    var d = o(e, ".player-infobar");
    return!(d && !d.classList.contains("is-active"))
  }
  function St() {
    var e = null;
    if (Ot && Ot.isOpen()) {
      var t = Ot.getActiveDialog();
      t && t.el && (e = t.el)
    }
    if (e || (Da ? e = n("dialog-addons"): pt ? e = pt: vt ? e = vt: Hi ? e = n("dialog-playsettings"): Ia ? e = n("dialog-update"): Bi ? e = n("player-playsetting-view"): hr && (e = hr)), "detail" !== te.screen || e)if ("search" !== te.screen || e)if ("section" !== te.screen || e)if ("settings" !== te.screen || e)if ("player" !== te.screen || e) {
      if ("home" === te.screen && !e) {
        var a = document.querySelector(".home-page.is-current"), r = [], i = function(e) {
          if (e)for (var t = 0;t < e.length;t++)wt(e[t]) && r.push(e[t])
        };
        return i(document.querySelectorAll(".home-tabs .focusable")), i(document.querySelectorAll("#home-notify .focusable")), a && i(a.querySelectorAll(".focusable")), i(document.querySelectorAll(".live-fast .focusable")), i(document.querySelectorAll("#catalog-feedback .focusable")), r
      }
    } else e = n("screen-player");
    else e = n("screen-settings");
    else e = n("screen-section");
    else e = n("screen-search");
    else e = n("screen-detail");
    for (var o = (e = e || document).querySelectorAll(".focusable"), l = [], s = 0;s < o.length;s++)wt(o[s]) && l.push(o[s]);
    return l
  }
  function xt(e, t, a, n) {
    if (e) {
      n = n || 190;
      var r = "number" == typeof t && null !== t, i = "number" == typeof a && null !== a, o = e.scrollLeft || 0, l = e.scrollTop || 0, s = r ? t-o: 0, d = i ? a-l: 0;
      if (Math.abs(s) < 2 && Math.abs(d) < 2)return r && (e.scrollLeft = t), void (i && (e.scrollTop = a));
      e._smoothAnim && (cancelAnimationFrame(e._smoothAnim), e._smoothAnim = null);
      var c = window.performance && window.performance.now ? window.performance.now(): Date.now();
      e._smoothAnim = requestAnimationFrame(function u(p) {
        var f = (window.performance && window.performance.now ? p: Date.now())-c, v = Math.min(1, f/n), h = v*(2-v);r && (e.scrollLeft = Math.round(o+s*h)), i && (e.scrollTop = Math.round(l+d*h)), v < 1 ? e._smoothAnim = requestAnimationFrame(u): (r && (e.scrollLeft = t), i && (e.scrollTop = a), e._smoothAnim = null)
      })
    }
  }
  function Mt(e) {
    for (;e && e !== document && e !== document.body; ) {
      if (1 === e.nodeType) {
        if (e.classList && (e.classList.contains("scrollable") || e.classList.contains("catalog-rail") || e.classList.contains("home-page") || e.classList.contains("pc-list") || e.classList.contains("pcat-grid") || e.classList.contains("search-results") || e.classList.contains("search-grid") || e.classList.contains("search-suggestions") || e.classList.contains("settings-right") || e.classList.contains("settings-body") || e.classList.contains("psv-scroll") || e.classList.contains("dps-body") || e.classList.contains("pe-seasons") || e.classList.contains("pe-episodes")))return e;
        if (e.scrollHeight > e.clientHeight+4 || e.scrollWidth > e.clientWidth+4) {
          var t = window.getComputedStyle ? window.getComputedStyle(e).overflowY: "", a = window.getComputedStyle ? window.getComputedStyle(e).overflowX: "";
          if ("auto" === t || "scroll" === t || "auto" === a || "scroll" === a)return e
        }
      }
      e = e.parentNode
    }
    return null
  }
  function _t(e) {
    for (var t = e;t; ) {
      var a = Mt(t.parentNode);
      if (!a)break;
      var n = e.getBoundingClientRect(), r = a.getBoundingClientRect(), i = 0, o = 0;
      if (n.top < r.top+8 ? i = -(r.top-n.top+24): n.bottom > r.bottom-8 && (i = n.bottom-r.bottom+24), a.scrollWidth > a.clientWidth+2 && (n.left < r.left+8 ? o = -(r.left-n.left+24): n.right > r.right-8 && (o = n.right-r.right+24)), 0 !== o || 0 !== i)if (a.classList.contains("catalog-rail") && 0 !== o);
      else xt(a, 0 !== o ? Math.max(0, a.scrollLeft+o): null, 0 !== i ? Math.max(0, a.scrollTop+i): null, 190);
      t = a
    }
  }
  function kt(e, t) {
    if (e)if (te.focus !== e) {
      te.focus && te.focus.classList.remove("is-focused"), te.focus = e, e.classList.add("is-focused"), e._onFocus && e._onFocus(), Qo();
      var a = n("home-tabs");
      if (a && "home" === te.screen) {
        var r = o(e, ".home-tabs");
        a.classList.toggle("is-expanded", !!r), a.classList.toggle("is-collapsed", !r);
        var i = document.querySelector(".home-sidebar-bg");
        i && (i.classList.toggle("is-on", !!r), i.classList.toggle("is-collapsed", !r));
        var l = n("screen-home");
        l && l.classList.toggle("is-rail-open", !!r)
      }
      t || _t(e), "player" !== te.screen && aa()
    } else t || _t(e)
  }
  function Tt(e) {
    for (var t = e.querySelectorAll(".focusable"), a = 0;a < t.length;a++)if (wt(t[a]))return t[a];
    return null
  }
  var Lt, Et, Dt, It, At, Nt, Ot = (Lt = [], Et = 0, At = function() {
    for (var e = Lt.length;e--; ) {
      var t = Lt[e];if (t.el && !Dt(t.el)) {
        if (t.onClose && "function" == typeof t.onClose)try {
          t.onClose()
        } catch (e) {} t.el = null, t.returnFocus = null, t.initialFocus = null, t.fallbackFocus = null, t.canClose = null, t.onClose = null, Lt.splice(e, 1)
      }
    }
  }, Nt = function(e, t) {
    var a = e;if (a && It(a))return kt(a), !0;if (t) {
      var r = "function" == typeof t ? t(): t;if (r && It(r))return kt(r), !0
    } var i = function() {
      if (Lt.length > 0) {
        var e = Lt[Lt.length-1];if (e && e.el && Dt(e.el))for (var t = e.el.querySelectorAll(".focusable"), a = 0;a < t.length;a++)if (It(t[a]))return t[a]
      } var r = te && te.screen ? "screen-"+te.screen: "", i = r ? n(r) || document.getElementById(r): null;if (i) {
        var o = Tt(i);if (o)return o
      } var l = i || document.documentElement || document;if (l && l.querySelectorAll)for (var s = l.querySelectorAll(".focusable"), d = 0;d < s.length;d++)if (It(s[d]))return s[d];return null
    }();return!!i && (kt(i), !0)
  }, {
    open: function(e, t, a) {
      if (!e || !t)return!1;At();for (var n = 0;n < Lt.length;n++)if (Lt[n].id === e) {
        Lt[n].el = t, a && (a.onClose && (Lt[n].onClose = a.onClose), a.initialFocus && (Lt[n].initialFocus = a.initialFocus), a.returnFocus && (Lt[n].returnFocus = a.returnFocus), a.fallbackFocus && (Lt[n].fallbackFocus = a.fallbackFocus)), t.classList.contains("is-active") || t.classList.add("is-active");var r = a && a.initialFocus ? a.initialFocus: null;return r && It(r) && kt(r), !0
      } var i = null;a && a.returnFocus ? i = a.returnFocus: te && te.focus && Dt(te.focus) ? i = te.focus: document.activeElement && Dt(document.activeElement) && (i = document.activeElement);var o = {
        id: e, el: t, returnFocus: i, fallbackFocus: a && a.fallbackFocus ? a.fallbackFocus: null, canClose: a && a.canClose ? a.canClose: null, onClose: a && a.onClose ? a.onClose: null, initialFocus: a && a.initialFocus ? a.initialFocus: null
      };if (Lt.push(o), t.classList.add("is-active"), o.initialFocus && It(o.initialFocus))kt(o.initialFocus);else for (var l = t.querySelectorAll(".focusable"), s = 0;s < l.length;s++)if (It(l[s])) {
        kt(l[s]);break
      } return!0
    }, close: function(e, t) {
      if (At(), 0 === Lt.length)return!1;var a = Lt[Lt.length-1];if (null != e && a.id !== e)return!1;if (a.canClose && "function" == typeof a.canClose)try {
        if (!a.canClose())return!1
      } catch (e) {} var n = Lt.pop();if (n.el && n.el.classList.remove("is-active"), n.onClose && "function" == typeof n.onClose)try {
        n.onClose()
      } catch (e) {
        console.error("[DialogManager] error en onClose:", e)
      } var r = n.returnFocus, i = n.fallbackFocus;return n.el = null, n.returnFocus = null, n.initialFocus = null, n.fallbackFocus = null, n.canClose = null, n.onClose = null, t || Nt(r, i), !0
    }, handleBack: function() {
      if (At(), 0 === Lt.length)return!1;var e = Date.now ? Date.now(): (new Date).getTime();return e-Et < 220 || (Et = e, this.close())
    }, isOpen: function(e) {
      if (!e)return Lt.length > 0;for (var t = 0;t < Lt.length;t++)if (Lt[t].id === e)return!0;return!1
    }, getActiveDialog: function() {
      return Lt.length > 0 ? Lt[Lt.length-1]: null
    }, getStackCount: function() {
      return Lt.length
    }, restoreFocus: Nt, isNavigable: It = function(e) {
      if (!e || !Dt(e))return!1;if (e.offsetWidth < 1 || e.offsetHeight < 1 || null === e.offsetParent)return!1;if (Lt.length > 0) {
        var t = Lt[Lt.length-1];if (t && t.el)return function(e, t) {
          if (!e || !t)return!1;for (var a = t;a; ) {
            if (a === e)return!0;a = a.parentNode
          } return!1
        }(t.el, e)
      } return wt(e)
    }, isConnected: Dt = function(e) {
      if (!e)return!1;for (var t = e;t; ) {
        if (t === document || t === document.documentElement)return!0;t = t.parentNode
      } return!1
    }, reset: function() {
      for (;Lt.length > 0; ) {
        var e = Lt.pop();e.el && e.el.classList.remove("is-active"), e.el = null, e.returnFocus = null, e.initialFocus = null, e.fallbackFocus = null, e.canClose = null, e.onClose = null
      } Et = 0
    }
  });
  function Pt(e) {
    if (te.focus) {
      if (!wt(te.focus)) {
        var t = Tt(document.getElementById("screen-"+te.screen) || document);
        if (t)return void kt(t)
      }
      if (!te.focus._onMove || !te.focus._onMove(e)) {
        for (var a = "home" === te.screen && o(te.focus, ".home-page"), r = "home" === te.screen && o(te.focus, ".home-tabs"), i = St(), l = te.focus.getBoundingClientRect(), s = l.left+l.width/2, d = l.top+l.height/2, c = null, u = 1e9, p = 0;p < i.length;p++) {
          var f = i[p];
          if (f !== te.focus && (!a || !o(f, ".home-tabs")) && (!r || o(f, ".home-tabs"))) {
            var v, h, g, m = f.getBoundingClientRect(), y = m.left+m.width/2-s, b = m.top+m.height/2-d;
            if ("left" === e) {
              if (y > -4)continue;
              v = Math.max(0, l.left-m.right), h = Math.abs(b), g = m.bottom > l.top+2 && m.top < l.bottom-2
            } else if ("right" === e) {
              if (y < 4)continue;
              v = Math.max(0, m.left-l.right), h = Math.abs(b), g = m.bottom > l.top+2 && m.top < l.bottom-2
            } else if ("up" === e) {
              if (b > -4)continue;
              v = Math.max(0, l.top-m.bottom), h = Math.abs(y), g = m.right > l.left+2 && m.left < l.right-2
            } else {
              if (b < 4)continue;
              v = Math.max(0, m.top-l.bottom), h = Math.abs(y), g = m.right > l.left+2 && m.left < l.right-2
            }
            var C = v+2*h+(g ? 0: 320);
            C < u && (u = C, c = f)
          }
        }
        c ? kt(c): ("left" === e || "up" === e) && n && tt[te.tab] && kt(tt[te.tab])
      }
    } else {
      var w = St();
      w.length && kt(w[0])
    }
  }
  function qt(e) {
    "player" !== e && (te.channelsOpen || qe && qe.classList.contains("is-active")) && Fd();
    for (var t = document.querySelectorAll(".screen"), a = 0;a < t.length;a++)t[a].classList.remove("is-active");
    var r = n("screen-"+e);
    if (r && r.classList.add("is-active"), te.screen = e, "home" !== e && (!window.__jixenSeamlessLive || "player" !== e) && za(), "player" !== e && te.episodeBrowserOpen && al(!0), "player" !== e && te.categoryPickerOpen && Yl(!0), "player" !== e && "home" !== e && te.liveSearchOpen && closeLiveSearch(!0), "player" !== e && "detail" !== e) {
      var i = n("screen-detail");
      i && (i.style.backgroundImage = "none", i.classList.remove("is-synopsis-open")), Hi && Tl(), Bi && $o();
      var o = n("screen-player");
      o && (o.classList.remove("is-mini"), o.classList.remove("is-active")), window.__jixenSeamlessLive ? exitSeamlessLive("home" !== e): zs(), Qi++, so = [], Ri && (Ri.innerHTML = "")
    }
    aa()
  }
  window.DialogManager = Ot, void 0 !== te && (te.dialogManager = Ot);
  var Ft = 0, Vt = 0;
  function Rt() {
    var e = Date.now();
    if (!(e-Ft < 250))if (Ft = e, "welcome" !== te.screen)if (Hi)Tl();
    else {
      if (pt)return void br();
      if (vt)return void ts();
      if (te.liveSearchOpen)return Ft = Date.now(), void closeLiveSearch();
      if (te.categoryPickerOpen)return Ft = Date.now(), void Yl();
      if (_numBuf)return void _liveNumClear();
      if ("player" === te.screen)return _nextEpState ? void _cancelNextEpCountdown(): Wn ? void $n(): mt ? void Bs(!1): Fa ? void $l(): te.episodeBrowserOpen ? (Ft = Date.now(), void al()): Bi ? void $o(): void (te.channelsOpen ? Fd(): te.infobar ? oi(): te.vodInfobarVisible ? si(): function() {
        oi(), si(), $n();var e = te.playerReturn;if (e && "detail" === e.screen) {
          var t = n("screen-player"), a = n("screen-detail");try {
            window.JixenNativePlayer && window.JixenNativePlayer.isActive() && window.JixenNativePlayer.stop()
          } catch (e) {} if (t && (t.classList.add("is-mini"), t.classList.add("is-active")), a && a.classList.add("is-active"), te.screen = "detail", Ve && !Ve.paused)try {
            Ve.pause()
          } catch (e) {} var r = !1;if (te.detailNeedsRebuild && te.detail) {
            te.detailNeedsRebuild = !1, pr(te.detail), r = !0;var i = xe ? xe.querySelector(".detail-season"): null;i && kt(i)
          } else te.detail && wl(te.detail);if (!r)if (e.focus && wt(e.focus))kt(e.focus);else {
            var o = Se ? Se.querySelector(".focusable"): null;o && kt(o)
          }
        } else {
          zs();var l = n("screen-player");l && (l.classList.remove("is-mini"), l.classList.remove("is-active")), e && "search" === e.screen ? (qt("search"), kt(e.focus)): (qt("home"), ea(te.tab, !1), 0 === te.tab ? (Ja(Pa, te.channel), st[te.channel] ? kt(st[te.channel]): at[0] ? kt(at[0]): tt[0] && kt(tt[0]), Ka()): e && e.focus && wt(e.focus) ? kt(e.focus): tt[te.tab] && kt(tt[te.tab]))
        }
      }());
      if ("detail" !== te.screen) {
        if ("section" === te.screen)return void or();
        if ("search" === te.screen) {
          try {
            De && De.blur && De.blur()
          } catch (e) {}
          try {
            document.activeElement && document.activeElement.blur && document.activeElement.blur()
          } catch (e) {}
          Tr();
          var t = te.searchReturn;
          if (te.searchReturn = null, t && "section" === t.screen)return qt("section"), void (t.focus && wt(t.focus) ? kt(t.focus): n("screen-section") && kt(n("screen-section").querySelector(".focusable") || n("screen-section")));
          qt("home");
          var a = "number" == typeof te.tab && te.tab >= 0 ? te.tab: 0;
          ea(a, !1);
          var r = tt && tt[a] || tt && tt[0] || Tt(n("screen-home"));
          return void (r && kt(r))
        }
        if ("settings" === te.screen) {
          if (te.focus && function(e) {
            for (;e && e !== document && e !== document.body; ) {
              if ("settings-right" === e.id || e.classList && (e.classList.contains("settings-right") || e.classList.contains("settings-panel")))return e;e = e.parentNode
            } return null
          }(te.focus)) {
            var i = document.querySelector(".settings-item.is-selected") || it && it[0] || n("settings-menu") && n("settings-menu").querySelector(".focusable") || null;
            if (i)return void kt(i)
          }
          return qt("home"), ea(te.tab, !1), void (tt[te.tab] && kt(tt[te.tab]))
        }
        if ("home" === te.screen) {
          if (0 !== te.tab)return ea(0, !0), void (tt[0] && kt(tt[0]));
          var _nowB = Date.now();
          if (_nowB-_exitBackAt > 2500)return _exitBackAt = _nowB, void en("Pulsa Volver otra vez para salir");
          _exitBackAt = 0, window.JixenBridge && window.JixenBridge.exitApp ? window.JixenBridge.exitApp(): window.JixenDevice && window.JixenDevice.exit && window.JixenDevice.exit()
        }
      } else {
        if (Ot && Ot.isOpen("seasonPopup"))return void Ot.close("seasonPopup");
        if (hr) {
          gr();
          var o = xe ? xe.querySelector(".detail-season"): null;
          return void (o && kt(o))
        }
        var l = n("screen-detail");
        if (l && l.classList.contains("is-synopsis-open"))return void function() {
          var e = n("screen-detail");
          if (e) {
            var t = !e.classList.contains("is-synopsis-open");
            e.classList.toggle("is-synopsis-open", t);
            var a = document.querySelector(".detail-more");
            a && (a.textContent = t ? "Menos": "Más")
          }
        }();
        l && (l.style.backgroundImage = "none", l.classList.remove("is-synopsis-open")), zs();
        var s = n("screen-player");
        s && (s.classList.remove("is-mini"), s.classList.remove("is-active"));
        var d = te.detailReturn;
        if (d && "search" === d.screen)if (qt("search"), d.focus && wt(d.focus))kt(d.focus);
        else {
          var c = Tt(Ee) || n("search-suggestions") && Tt(n("search-suggestions")) || nt && nt[0] || De;
          c && kt(c)
        } else d && "section" === d.screen ? (qt("section"), kt(d.focus)): (qt("home"), ea(te.tab, !1), d && d.focus && wt(d.focus) ? kt(d.focus): tt[te.tab] && kt(tt[te.tab]))
      }
    } else zt()
  }
  function Bt() {
    te.focus && te.focus._activate && te.focus._activate()
  }
  function Ht(e, t) {
    e && (e.onclick = function(a) {
      return a && a.preventDefault && a.preventDefault(), a && a.stopPropagation && a.stopPropagation(), kt(e), t ? t.call(e, a): e._activate && e._activate(), !1
    })
  }

  /* === SECTION: NAVIGATION & REMOTE KEYS === */
  function _isBackKey(code, key, allowBackspace) {
    return 461 === code || 10009 === code || 27 === code || (allowBackspace && 8 === code) || "Back" === key || "GoBack" === key || "Escape" === key || "Return" === key || "XF86Back" === key
  }
  function Ut(e) {
    var t = e.keyCode || e.which, a = e.key || "", n = !0;
    if ("welcome" === te.screen)return zt(), void (e.preventDefault && e.preventDefault());
    if (window.DialogManager && window.DialogManager.isOpen("urlKeyboard")) {
      if (_isBackKey(t, a, !1))return Vt = Date.now(), Ft = Date.now()+250, Ln(!1), void (e.preventDefault && e.preventDefault());
      if (8 === t || "Backspace" === a)return xn && xn.length > 0 && (xn = xn.slice(0, -1), kn()), void (e.preventDefault && e.preventDefault());
      if (a && 1 === a.length && 13 !== t && 32 !== t && !e.ctrlKey && !e.altKey && !e.metaKey)return xn += a, kn(), void (e.preventDefault && e.preventDefault());
      if (32 === t)return xn += " ", kn(), void (e.preventDefault && e.preventDefault())
    }
    if (te.liveSearchOpen) {
      var _lsIn = document.getElementById("ls-input"), _typingIn = _lsIn && document.activeElement === _lsIn;
      if (_isBackKey(t, a, !1)) {
        Vt = Date.now(), Ft = Date.now()+250, closeLiveSearch(), e.preventDefault && e.preventDefault(), e.stopPropagation && e.stopPropagation();
        return
      }
      if (_typingIn) {
        if (40 === t) {
          _lsIn.blur && _lsIn.blur();
          var _k0 = document.querySelector("#ls-kbd .ls-key.focusable") || document.querySelector("#ls-results .ls-row.focusable");
          _k0 && kt(_k0), e.preventDefault && e.preventDefault()
        } else if (13 === t) {
          var _r0 = document.querySelector("#ls-results .ls-row.focusable");
          _r0 && (_lsIn.blur && _lsIn.blur(), kt(_r0)), e.preventDefault && e.preventDefault()
        }
        return
      }
      if (8 === t || "Backspace" === a) {
        qa && qa.length > 0 ? (qa = qa.slice(0, -1), _syncLiveSearchUi()): closeLiveSearch();
        e.preventDefault && e.preventDefault();
        return
      }
      if (a && 1 === a.length && 13 !== t && 32 !== t && !e.ctrlKey && !e.altKey && !e.metaKey) {
        qa = (qa || "")+a, _syncLiveSearchUi(), e.preventDefault && e.preventDefault();
        return
      }
      if (37 === t)Pt("left");
      else if (38 === t)Pt("up");
      else if (39 === t)Pt("right");
      else if (40 === t)Pt("down");
      else if (13 === t || 32 === t)Bt();
      else n = !1;
      n && e.preventDefault && e.preventDefault();
      return
    }
    if ("search" === te.screen && !e.ctrlKey && !e.altKey && !e.metaKey)if (8 === t || "Backspace" === a) {
      if (te.searchQuery && te.searchQuery.length > 0)return kr(te.searchQuery.slice(0, -1)), void (e.preventDefault && e.preventDefault())
    } else {
      if (a && 1 === a.length && 13 !== t && 32 !== t)return kr(te.searchQuery+a), void (e.preventDefault && e.preventDefault());
      if (32 === t && (te.focus === De || document.activeElement === De))return kr(te.searchQuery+" "), void (e.preventDefault && e.preventDefault());
      if (t >= 48 && t <= 57 && !a)return kr(te.searchQuery+String.fromCharCode(t)), void (e.preventDefault && e.preventDefault());
      if (t >= 65 && t <= 90 && !a)return kr(te.searchQuery+String.fromCharCode(t)), void (e.preventDefault && e.preventDefault())
    }
    if ("search" === te.screen && _isBackKey(t, a, !0)) {
      Ft = Date.now()+350, Vt = Date.now(), e.preventDefault && e.preventDefault(), e.stopPropagation && e.stopPropagation();
      try {
        De && De.blur && De.blur()
      } catch (e) {}
      try {
        document.activeElement && document.activeElement.blur && document.activeElement.blur()
      } catch (e) {}
      Tr();
      var r = te.searchReturn;
      if (te.searchReturn = null, r && "section" === r.screen) {
        qt("section");
        var i = r.focus || document.getElementById("screen-section") && document.getElementById("screen-section").querySelector(".section-sidebar-btn");
        return void (i && kt(i))
      }
      return qt("home"), ea(l = "number" == typeof te.tab && te.tab >= 0 ? te.tab: 0, !1), void ((s = tt && tt[l] || tt && tt[0] || Tt(document.getElementById("screen-home"))) && kt(s))
    }
    if ("settings" === te.screen && _isBackKey(t, a, !0)) {
      var l, s;
      if (Vt = Date.now(), Ot && Ot.isOpen())if (Ft = Date.now()+250, Ot.handleBack())return e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation());
      if (te.focus && function(e) {
        for (;e && e !== document && e !== document.body; ) {
          if ("settings-right" === e.id || e.classList && (e.classList.contains("settings-right") || e.classList.contains("settings-panel")))return e;e = e.parentNode
        } return null
      }(te.focus)) {
        e.preventDefault && e.preventDefault(), e.stopPropagation && e.stopPropagation(), Ft = Date.now()+250, Vt = Date.now();
        var d = document.querySelector(".settings-item.is-selected") || it && it[0] || document.getElementById("settings-menu") && document.getElementById("settings-menu").querySelector(".focusable") || null;
        if (d)return void kt(d)
      }
      return e.preventDefault && e.preventDefault(), e.stopPropagation && e.stopPropagation(), Ft = Date.now()+250, Vt = Date.now(), qt("home"), ea(l = "number" == typeof te.tab && te.tab >= 0 ? te.tab: 0, !1), void ((s = tt && tt[l] || tt && tt[0] || Tt(document.getElementById("screen-home"))) && kt(s))
    }
    if (_isBackKey(t, a, !0)) {
      if (Vt = Date.now(), Ot && Ot.isOpen())if (Ft = Date.now()+250, Ot.handleBack())return e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation());
      return Da ? (Ft = Date.now(), Sn(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): te.liveSearchOpen ? (Ft = Date.now(), closeLiveSearch(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): te.categoryPickerOpen ? (Yl(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): te.episodeBrowserOpen ? (al(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): pt ? (Ft = Date.now()+350, br(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): vt ? (ts(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): Ia ? (Ft = Date.now(), Oa || an(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): Hi ? (Ft = Date.now(), Tl(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): Bi ? (Ft = Date.now(), $o(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation())): (Rt(), e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation()))
    }
    if (Da)return 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t ? Pt("down"): 13 === t || 32 === t ? Bt(): n = !1, void (n && e.preventDefault && e.preventDefault());
    if (te.categoryPickerOpen)return 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t ? Pt("down"): 13 === t || 32 === t ? Bt(): n = !1, void (n && e.preventDefault && e.preventDefault());
    if (te.episodeBrowserOpen)37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t ? Pt("down"): 13 === t || 32 === t ? Bt(): n = !1, n && e.preventDefault && e.preventDefault();
    else {
      if (_numBuf && 13 === t)return _liveNumCommit(), void (e.preventDefault && e.preventDefault());
      if ((403 === t || "ColorF0Red" === a || "Red" === a) && ("player" === te.screen && "live" === te.playerMode || "home" === te.screen && 0 === te.tab))return _liveRecall(), void (e.preventDefault && e.preventDefault());
      if ((404 === t || "ColorF1Green" === a || "Green" === a) && "player" === te.screen)return _cycleLiveAspect(), void (e.preventDefault && e.preventDefault());
      var _dg = t >= 48 && t <= 57 ? String(t-48): t >= 96 && t <= 105 ? String(t-96): /^[0-9]$/.test(a) ? a: "";
      if (_dg && !e.ctrlKey && !e.altKey && !e.metaKey && !Fa && !Hi && !Bi && !te.categoryPickerOpen && !Da && !pt && !vt && ("player" === te.screen && "live" === te.playerMode || "home" === te.screen && 0 === te.tab))return _liveNumPush(_dg), void (e.preventDefault && e.preventDefault());
      if (405 === t || "ColorF2Yellow" === a || "Yellow" === a) {
        if (te.focus && void 0 !== te.focus._channel)return Ra(te.focus._channel, te.focus), void (e.preventDefault && e.preventDefault());
        if ("player" === te.screen && "live" === te.playerMode)return Ra(te.channel, null), void (e.preventDefault && e.preventDefault())
      }
      if ((406 === t || "ColorF3Blue" === a || "Blue" === a || 457 === t || "Info" === a) && "player" === te.screen)return Qn(), void (e.preventDefault && e.preventDefault());
      var c = 427 === t || 33 === t || "ChannelUp" === a || "PageUp" === a;
      if (c || (428 === t || 34 === t || "ChannelDown" === a || "PageDown" === a))if ("player" === te.screen && "live" === te.playerMode || "home" === te.screen && 0 === te.tab)return function(e) {
        var t = Za();
        if (!t || !t.length) {
          t = [];
          for (var a = 0;a < J.length;a++)t.push(a)
        }
        if (!t.length)return;
        var n = t.indexOf(te.channel);
        -1 === n && (n = 0);
        var r = (n+e+t.length)%t.length, i = t[r];
        if (Ya(i, !0), "home" === te.screen && 0 === te.tab) {
          var o = at.filter(function(e) {
            return e._channel === i
          })[0];
          o && (kt(o), Ka())
        }
      }(c ? 1: -1), void (e.preventDefault && e.preventDefault());
      var f = 10252 === t || "MediaPlayPause" === a, u = !f && (415 === t || "MediaPlay" === a || "Play" === a), p = 19 === t || "MediaPause" === a || "Pause" === a, v = 417 === t || "MediaFastForward" === a || "FastForward" === a, h = 412 === t || "MediaRewind" === a || "Rewind" === a, g = 413 === t || "MediaStop" === a || "Stop" === a;
      if ("player" === te.screen) {
        if (f)return ni(), void (e.preventDefault && e.preventDefault());
        if (u)return dd = !1, window.JixenNativePlayer && window.JixenNativePlayer.isActive() ? window.JixenNativePlayer.isPaused() && (window.JixenNativePlayer.resume(), ai("none"), ii()): Ve && Ve.paused && (Ts(), ai("none"), ii()), void (e.preventDefault && e.preventDefault());
        if (p) {
          if (window.JixenNativePlayer && window.JixenNativePlayer.isActive()) {
            if (!window.JixenNativePlayer.isPaused()) {
              dd = !0;
              try {
                window.JixenNativePlayer.pause()
              } catch (e) {
                _diag("avplay.pause", e)
              }
              ai("pause"), ii()
            }
          } else if (Ve && !Ve.paused) {
            dd = !0;
            try {
              Ve.pause()
            } catch (e) {}
            ai("pause"), ii()
          }
          return void (e.preventDefault && e.preventDefault())
        }
        if (v)return Fs(15), void (e.preventDefault && e.preventDefault());
        if (h)return Fs(-15), void (e.preventDefault && e.preventDefault());
        if (g)return Rt(), void (e.preventDefault && e.preventDefault())
      }
      var m = 457 === t || 93 === t || 467 === t || "Menu" === a || "ContextMenu" === a;
      if ("player" === te.screen && "vod" === te.playerMode && m)return Hi ? Tl(): Bi ? $o(): Xo(), void (e.preventDefault && e.preventDefault());
      if ("player" === te.screen && (37 === t || 38 === t || 39 === t || 40 === t)) {
        if (_nextEpState)return 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t && Pt("down"), void (e.preventDefault && e.preventDefault());
        if (Hi)return 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t && Pt("down"), void (e.preventDefault && e.preventDefault());
        if (Bi)return Wo(), 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t && Pt("down"), void (e.preventDefault && e.preventDefault());
        if ("vod" === te.playerMode) {
          if (te.focus === Ge && mt) {
            if (37 === t)return Us(-1), void (e.preventDefault && e.preventDefault());
            if (39 === t)return Us(1), void (e.preventDefault && e.preventDefault());
            if (38 === t || 40 === t)return Bs(!1), void (e.preventDefault && e.preventDefault())
          }
          if (37 === t)return Fs(-10), void (e.preventDefault && e.preventDefault());
          if (39 === t)return Fs(10), void (e.preventDefault && e.preventDefault());
          if (40 === t)return Xo(), void (e.preventDefault && e.preventDefault());
          if (38 === t)return Hs(), void (e.preventDefault && e.preventDefault())
        } else {
          var y = te.focus && o(te.focus, ".player-channels");
          if (te.channelsOpen || y) {
            var b = te.focus && te.focus.classList && te.focus.classList.contains("pc-toolbar-btn"), C = te.focus && te.focus.classList && te.focus.classList.contains("pc-channel-fav"), w = te.focus && te.focus.classList && te.focus.classList.contains("pc-row"), S = te.focus && te.focus.classList && (te.focus.classList.contains("pc-search-input") || te.focus.classList.contains("pc-search-clear"));
            if (b || C || w || S) {
              var x = 37 === t ? "left": 38 === t ? "up": 39 === t ? "right": "down";
              return te.focus._onMove && te.focus._onMove(x), void (e.preventDefault && e.preventDefault())
            }
            if (te.focus && te.focus.classList && te.focus.classList.contains("pc-cat-pill"))return 37 === t ? Pt("left"): 38 === t ? Pt("up"): 39 === t ? Pt("right"): 40 === t && Pt("down"), void (e.preventDefault && e.preventDefault());
            if (38 === t) {
              var M = Za(), _ = te.focus && void 0 !== te.focus._channel ? te.focus._channel: te.channel, k = M.indexOf(_), T = qe && qe.querySelector(".pc-btn-search");
              return k > 0 ? es(M[k-1]): T ? kt(T): es(M[0]), void (e.preventDefault && e.preventDefault())
            }
            if (40 === t) {
              _ = te.focus && void 0 !== te.focus._channel ? te.focus._channel: te.channel;
              var L = (M = Za()).indexOf(_);
              return L >= 0 && L < M.length-1 && es(M[L+1]), void (e.preventDefault && e.preventDefault())
            }
            if (39 === t)return Fd(), void (e.preventDefault && e.preventDefault())
          } else {
            if (38 === t)return te.channel > 0 ? Ya(te.channel-1, !1): J.length && Ya(J.length-1, !1), ii(), void (e.preventDefault && e.preventDefault());
            if (40 === t)return te.channel < J.length-1 ? Ya(te.channel+1, !1): J.length && Ya(0, !1), ii(), void (e.preventDefault && e.preventDefault());
            if (37 === t)return qd(), void (e.preventDefault && e.preventDefault());
            te.infobar ? ri(): ii()
          }
        }
      }
      if (37 === t)Pt("left");
      else if (38 === t)Pt("up");
      else if (39 === t)Pt("right");
      else if (40 === t)Pt("down");
      else if (13 === t || 32 === t) {
        if (te.episodeBrowserOpen)return void Bt();
        _nextEpState ? Bt(): Hi ? Bt(): Bi ? (Wo(), Bt()): "player" === te.screen && "vod" === te.playerMode && te.focus === Ge && mt ? Bs(!0): "player" === te.screen && te.streamError && Ve && Ve.src && !o(te.focus, ".player-channels") ? (Ts(), te.streamError = "", js("")): "player" === te.screen && "vod" === te.playerMode ? ni(): Bt()
      } else n = !1;
      n && e.preventDefault && e.preventDefault()
    }
  }
  function zt() {
    Ct && (clearTimeout(Ct), Ct = null), bt && (clearInterval(bt), bt = null);
    var e = n("screen-welcome"), t = n("screen-home");
    try {
      Ze || Yt()
    } catch (e) {
      console.error("buildHome error:", e)
    }
    try {
      qt("home")
    } catch (a) {
      console.error("showScreen error:", a), e && e.classList.remove("is-active"), t && t.classList.add("is-active"), te.screen = "home"
    }
    e && e.classList.contains("is-active") && e.classList.remove("is-active"), t && !t.classList.contains("is-active") && (t.classList.add("is-active"), te.screen = "home");
    try {
      ea(0, !1)
    } catch (e) {
      console.error("selectTab error:", e)
    }
    try {
      var a = void 0 !== tt && tt && tt[0] ? tt[0]: ye;
      a && kt(a)
    } catch (e) {
      console.error("setFocus error:", e)
    }
    try {
      var r = n("home-tabs");
      r && (r.classList.add("is-expanded"), r.classList.remove("is-collapsed"));
      var i = document.querySelector(".home-sidebar-bg");
      i && (i.classList.add("is-on"), i.classList.remove("is-collapsed"));
      var o = n("screen-home");
      o && o.classList.add("is-rail-open")
    } catch (e) {}
    setTimeout(vn, 1800)
  }
  function jt(e) {
    if (!e)return"";
    var t = String(e).toLowerCase();
    return t.normalize && (t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")), t = (t = (t = (t = t.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ")).replace(/\b(?:temp(?:orada)?|season|t|s|part(?:e)?|vol(?:umen)?|cap(?:itulo)?)\s*[-_.]?\s*\d+\b.*$/i, "")).replace(/\b(?:latino|castellano|sub(?:titulado)?|dual|audio|hd|4k|1080p|720p)\b.*$/i, "")).replace(/[^a-z0-9]+/g, " ").trim()
  }
  function Wt(e, t, a) {
    if (t = t || 6, !e || !e.length)return[];
    for (var n = [], r = 0;r < e.length;r++) {
      var i = e[r];
      i && i.id && (i.landscape || i.backdrop || i.poster) && n.push(i)
    }
    n.length || (n = e.slice());
    for (var o = n[0] && n[0].row ? String(n[0].row).toLowerCase(): "", l = [], s = 0;s < n.length;s++) {
      var d = String(n[s].row || "").trim().toLowerCase();
      d && -1 === l.indexOf(d) && l.push(d)
    }
    if (!(a && !1 === a.preferNewReleases))for (var c = 0;c < l.length;c++)if (/estreno|teatral|cartelera|novedad|^2026$|^2025$/.test(l[c])) {
      o = l[c];
      break
    }
    for (var u = [], p = [], f = 0;f < n.length;f++) {
      var v = n[f], h = String(v.row || "").toLowerCase();
      if (o && h === o)u.push(v);
      else {
        var g = 0;
        /top|clasificad/i.test(h) && (g += 140), /estreno|teatral|cartelera|novedad/i.test(h) && (g += 120), (/2026/.test(h) || "2026" === String(v.year)) && (g += 90), (/2025/.test(h) || "2025" === String(v.year)) && (g += 60), /netflix|hbo|disney|prime|apple|paramount/i.test(h) && (g += 40), g += 6*(parseFloat(v.score) || 0);
        var m = parseInt(v.year, 10) || 0;
        m > 2e3 && (g += 2*(m-2e3)), p.push({
          item: v, score: g
        })
      }
    }
    p.sort(function(e, t) {
      return t.score-e.score
    });
    for (var y = u.slice(), b = 0;b < p.length;b++)y.push(p[b].item);
    for (var C = [], w = {}, S = 0;S < y.length;S++) {
      var x = y[S], M = jt(x.title || x.name || x.alias);
      if (M && !w[M] && (w[M] = !0, C.push(x), C.length >= 24))break
    }
    for (var _ = [], k = {}, T = {}, L = function(e) {
      if (!e || !e.id || T[e.id])return!1;var t = jt(e.title || e.name || e.alias);return (!t || !k[t]) && (t && (k[t] = !0), T[e.id] = !0, _.push(e), !0)
    }, E = 0;E < C.length && _.length < t;E++)L(C[E]);
    if (_.length < t)for (var D = 0;D < C.length && _.length < t;D++)L(C[D]);
    if (_.length < t)for (var I = 0;I < e.length && _.length < t;I++)L(e[I]);
    return _.length ? _: e.slice(0, t)
  }
  var Xt = [function(e) {
    me = a("div", "live-main"), (_a = document.createElement("video")).className = "live-preview-video", _a.preload = "auto", _a.muted = !1, _a.volume = 1, _a.autoplay = !0, _a.removeAttribute("muted"), _a.setAttribute("playsinline", ""), _a.setAttribute("webkit-playsinline", ""), me.appendChild(_a), me.appendChild(a("div", "live-frame")), me.appendChild(a("div", "live-logo")), ka = a("div", "live-preview-status"), me.appendChild(ka), e.appendChild(me);var t = a("div", "live-info"); (ge = a("div", "live-channel")).style.right = "112.5px", t.appendChild(ge);var n = a("div", "live-fullscreen focusable");n._activate = function() {
      Zs("live"), Fd()
    }, n._onMove = function(e) {
      if ("down" === e) {
        var t = document.querySelector(".live-fast .fast-btn");return!!t && (kt(t), !0)
      } if ("right" === e) {
        var a = at.filter(function(e) {
          return e._channel === te.channel
        })[0] || at[0];return!!a && (kt(a), !0)
      } return"up" === e && (!!tt[0] && (kt(tt[0]), !0))
    }, Ht(n), t.appendChild(n), me.appendChild(t);var r = a("div", "live-arrow-up"), i = a("div", "live-arrow-down");e.appendChild(r), e.appendChild(i), function() {
      var t = a("div", "live-fast"), n = a("button", "fast-btn f-srch focusable"), pBtn = a("button", "fast-btn f-country focusable"), o = a("button", "fast-btn f-cat focusable"), r = a("button", "fast-btn f-fav focusable"), i = a("button", "fast-btn f-all focusable");
      n.setAttribute("aria-label", "Buscar canal"), pBtn.setAttribute("aria-label", "Filtrar por país"), o.setAttribute("aria-label", "Categorías de canales"), r.setAttribute("aria-label", "Canales favoritos"), i.setAttribute("aria-label", "Todos los canales");
      n.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 19l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Buscar</span>';
      pBtn.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M5.5 16h21M16 5c3.5 3.6 5.2 7.3 5.2 11S19.5 23.4 16 27c-3.5-3.6-5.2-7.3-5.2-11S12.5 8.6 16 5z" fill="none" stroke="currentColor" stroke-width="2.2"/></svg><span>Países</span>';
      o.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 8h22M5 16h22M5 24h22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="11" cy="8" r="3" fill="currentColor"/><circle cx="22" cy="16" r="3" fill="currentColor"/><circle cx="15" cy="24" r="3" fill="currentColor"/></svg><span>Categorías</span>';
      r.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l4 8 9 1-6.5 6 1.7 9L16 22.5 7.8 27l1.7-9L3 12l9-1z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg><span>Favoritos</span>';
      i.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 16h18M16 7v18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>Todos</span>';
      r.classList.toggle("is-active", Pa);
      var _fastList = [n, pBtn, o, r, i];
      function _wireFast(btn, idx) {
        btn._onMove = function(dir) {
          if ("left" === dir)return idx > 0 ? (kt(_fastList[idx-1]), !0): !0;
          if ("right" === dir) {
            if (idx < _fastList.length-1)return kt(_fastList[idx+1]), !0;
            var chEl = at.filter(function(x) { return x._channel === te.channel })[0] || at[0];
            return!chEl || kt(chEl), !0
          }
          if ("up" === dir) {
            var fsEl = document.querySelector(".live-info .live-fullscreen");
            return fsEl ? (kt(fsEl), !0): (!tt[0] || kt(tt[0]), !0)
          }
          if ("down" === dir) {
            var chD = at.filter(function(x) { return x._channel === te.channel })[0] || at[0];
            return chD && kt(chD), !0
          }
          return!1
        };
        Ht(btn);
        t.appendChild(btn)
      }
      n._activate = function() {
        openLiveSearch(n)
      }, pBtn._activate = function() {
        Kl(pBtn, "countries")
      }, o._activate = function() {
        Kl(o, "featured")
      }, r._activate = function() {
        Pa = !Pa, Ba(), Ja(Pa), en(Pa ? "Mostrando canales favoritos": "Mostrando todos los canales"), kt(r)
      }, i._activate = function() {
        Ua(i)
      };
      for (var _fi = 0;_fi < _fastList.length;_fi++) {
        _wireFast(_fastList[_fi], _fi);
        (function(btn, idx) {
          var prevMove = btn._onMove;
          btn._onMove = function(dir) {
            if ("down" === dir) {
              var qEls = document.querySelectorAll("#live-quick-cats .live-quick-chip.focusable");
              if (qEls && qEls.length) {
                var targetIdx = Math.min(qEls.length-1, Math.min(5, Math.round(idx*5/Math.max(1, _fastList.length-1))));
                return kt(qEls[targetIdx]), !0
              }
            }
            return prevMove(dir)
          }
        })(_fastList[_fi], _fi)
      }
      e.appendChild(t);
      var qSec = a("div", "live-quick-section");
      qSec.id = "live-quick-section";
      var qHead = a("div", "live-quick-head");
      qHead.appendChild(a("div", "live-quick-title", "Explorar rápido"));
      qHead.appendChild(a("div", "live-quick-hint", "Elige una categoría para filtrar los canales"));
      var qGrid = a("div", "live-quick-cats");
      qGrid.id = "live-quick-cats";
      qSec.appendChild(qHead), qSec.appendChild(qGrid), e.appendChild(qSec), _renderLiveQuickCats()
    }(), function() {
      var fb = a("div", "live-filter-bar");
      fb.id = "live-filter-bar";
      var fi = a("button", "live-filter-info live-filter-trigger focusable");
      fi.id = "live-filter-info", fi.type = "button", fi.setAttribute("aria-label", "Cambiar filtro de canales");
      fi._activate = function() {
        Kl(fi, ba && "country" === _liveCatMeta(ba).group ? "countries": "featured")
      };
      var fc = a("button", "live-filter-clear focusable", "✕ Ver todos");
      fc.id = "live-filter-clear", fc.type = "button", fc.style.display = "none";
      fi._onMove = function(dir) {
        if ("left" === dir) {
          var fsEl = document.querySelector(".live-info .live-fullscreen");
          return!fsEl || (kt(fsEl), !0)
        }
        if ("right" === dir)return fc && wt(fc) ? (kt(fc), !0): !0;
        if ("up" === dir)return!tt[0] || (kt(tt[0]), !0);
        if ("down" === dir) {
          var chEl = at.filter(function(x) { return x._channel === te.channel })[0] || at[0];
          return!chEl || (kt(chEl), !0)
        }
        return!0
      };
      fc._activate = function() {
        Ua(document.querySelector(".live-fast .f-all"))
      }, fc._onMove = function(dir) {
        if ("left" === dir)return fi && wt(fi) ? (kt(fi), !0): !0;
        if ("up" === dir)return!tt[0] || (kt(tt[0]), !0);
        if ("down" === dir) {
          var chEl = at.filter(function(x) { return x._channel === te.channel })[0] || at[0];
          return!chEl || (kt(chEl), !0)
        }
        return!0
      }, Ht(fi), Ht(fc), fb.appendChild(fi), fb.appendChild(fc), e.appendChild(fb)
    }(), be = a("div", "live-list scrollable"), e.appendChild(be), Ja(!1), Qa(), (ye = a("div", "live-focus focusable"))._onMove = function(e) {
      if ("up" === e)return!(t = document.querySelector(".live-fast .f-srch")) || kt(t), !0;if ("down" === e) {
        te.channel < J.length-1 && Ya(te.channel+1);var t = at.filter(function(e) {
          return e._channel === te.channel
        })[0];return t && kt(t), !0
      } if ("right" === e) {
        var a = at.filter(function(e) {
          return e._channel === te.channel
        })[0];return a ? kt(a): at.length && kt(at[0]), !0
      } return"left" === e && (tt[0] && kt(tt[0]), !0)
    }, ye._activate = function() {
      Zs("live")
    }, e.appendChild(ye)
  }, function(e) {
    var t = Un("destacado"), a = Wt(t, 10), n = a.slice(0, 6), r = !(!n[0] || !n[0]._portal);On(e, n, {
      titles: r, dots: r ? 4: 0, shade: r, pool: a
    });var i = t.filter(function(e) {
      for (var t = 0;t < n.length;t++)if (n[t] && n[t].id === e.id)return!1;return!0
    });i.length && lr(e, i, 860, {
      sectionTitle: "Destacados", popularTitle: "Títulos más vistos", bentoItems: n, fallbackRow: "Títulos destacados"
    })
  }, function(e) {
    var t = Un("pelicula"), a = Wt(t, 10), n = a.slice(0, 6), r = !(!n[0] || !n[0]._portal);On(e, n, {
      titles: r, dots: r ? 4: 0, shade: r, pool: a
    });var i = t.filter(function(e) {
      for (var t = 0;t < n.length;t++)if (n[t] && n[t].id === e.id)return!1;return!0
    });i.length && lr(e, i, 860, {
      sectionTitle: "Películas", popularTitle: "Películas más populares", bentoItems: n, fallbackRow: "Más películas"
    })
  }, function(e) {
    var t = Un("serie"), a = Wt(t, 10), n = a.slice(0, 6), r = !(!n[0] || !n[0]._portal);On(e, n, {
      titles: r, dots: r ? 3: 2, shade: r, pool: a
    });var i = t.filter(function(e) {
      for (var t = 0;t < n.length;t++)if (n[t] && n[t].id === e.id)return!1;return!0
    });i.length && lr(e, i, 860, {
      sectionTitle: "Series", popularTitle: "Series más populares", bentoItems: n, fallbackRow: "Más series"
    })
  }, function(e) {
    var t = Un("infantil"), a = Wt(t, 10, {
      preferNewReleases: !1
    }), n = a.slice(0, 6), r = !(!n[0] || !n[0]._portal);On(e, n, {
      titles: r, dots: r ? 3: 2, shade: r, pool: a
    });var i = t.filter(function(e) {
      for (var t = 0;t < n.length;t++)if (n[t] && n[t].id === e.id)return!1;return!0
    });i.length && lr(e, i, 860, {
      sectionTitle: "Infantil", popularTitle: "Contenido infantil popular", bentoItems: n, fallbackRow: "Más infantil"
    })
  }, function(e) {
    var t = Un("anime"), a = Wt(t, 10, {
      preferNewReleases: !1
    }), n = a.slice(0, 6), r = !(!n[0] || !n[0]._portal);On(e, n, {
      titles: r, dots: r ? 3: 2, shade: r, pool: a
    });var i = t.filter(function(e) {
      for (var t = 0;t < n.length;t++)if (n[t] && n[t].id === e.id)return!1;return!0
    });i.length && lr(e, i, 860, {
      sectionTitle: "Anime", popularTitle: "Anime más popular", bentoItems: n, fallbackRow: "Anime y animación"
    })
  }, function(e) {
    var t = Un("novela");if (t.length) {
      var n = Wt(t, 10), r = n.slice(0, 6), o = !(!r[0] || !r[0]._portal);On(e, r, {
        titles: o, dots: o ? 3: 2, shade: o, pool: n
      });var l = t.filter(function(e) {
        for (var t = 0;t < r.length;t++)if (r[t] && r[t].id === e.id)return!1;return!0
      });l.length && lr(e, l, 860, {
        sectionTitle: "Novelas", popularTitle: "Novelas y Dramas más populares", bentoItems: r, fallbackRow: "Más telenovelas y dramas"
      })
    } else {
      var s = a("div", "catalog-empty", "No se encontraron novelas en el catálogo actual.");i(s, 192, 170, 1500, 80), e.appendChild(s)
    }
  }], $t = {}, Gt = null, Qt = null;
  function Jt(e) {
    Qt && (clearTimeout(Qt), Qt = null);
    for (var t = 0;t < tt.length;t++)tt[t].classList.toggle("is-selected", t === e);
    Y[e] && Y[e].action || (Qt = setTimeout(function() {
      Qt = null, ea(e, !1)
    }, 260))
  }
  function Kt(e) {
    !$t[e] && et[e] && Xt[e] && ($t[e] = !0, Xt[e](et[e]))
  }
  function Yt() {
    Ze = !0, ve = n("home-pages"), he = n("home-notify"), r(ve), et = [], $t = {};
    for (var e = 0;e < Xt.length;e++) {
      var t = a("div", "home-page scrollable");
      0 === e && t.classList.add("is-current"), ve.appendChild(t), et.push(t)
    }
    Kt(Y[te.tab] && Y[te.tab].page >= 0 ? Y[te.tab].page: 0), function() {
      var e = n("home-tabs");
      r(e), e.classList.add("scrollable"), e.classList.add("is-expanded"), tt = [];
      var t = a("div", "tabs-brand"), i = a("div", "tabs-mark"), o = a("img", "tabs-mark-img"), l = a("div", "tabs-brand-text");
      o.src = "images/logo-mark.png", o.alt = "Jixen", i.appendChild(o), l.appendChild(a("div", "tabs-word", "jixen")), l.appendChild(a("div", "tabs-tag", "MEDIA PLAYER")), t.appendChild(i), t.appendChild(l), e.appendChild(t);
      for (var s = 0;s < Y.length;s++) {
        0 === s && e.appendChild(a("div", "tabs-group", "En vivo")), 1 === s && e.appendChild(a("div", "tabs-group", "Explorar")), "history" === Y[s].action && e.appendChild(a("div", "tabs-group", "Tu biblioteca"));
        var d = a("div", "tab-item focusable");
        d.appendChild(a("div", "tab-pill"));
        var c = a("div", "tab-icon");
        c.innerHTML = K[Y[s].icon] || "", d.appendChild(c);
        var u = a("div", "tab-title", Y[s].label);
        d.appendChild(u), d._tab = s, d._activate = function(e) {
          return function() {
            if ("history" === Y[e].action)return ot = "history", Or(), void Pr(1, !0);
            if (te.tab !== e && ea(e, !1), 0 === e) {
              var t = at.filter(function(e) {
                return e._channel === te.channel
              })[0];
              t ? kt(t): at.length ? kt(at[0]): ye && kt(ye)
            } else if (Y[e].page >= 0) {
              var a = Tt(et[Y[e].page]);
              a && kt(a)
            }
          }
        }(s), d._onMove = function(e) {
          return function(t) {
            if ("left" === t)return!(e > 0 && tt[e-1]) || (kt(tt[e-1]), !0);
            if ("right" === t) {
              if (e < tt.length-1 && tt[e+1])return kt(tt[e+1]), !0;
              var a = he ? he.querySelector(".notify-item"): null;
              return!a || (kt(a), !0)
            }
            if ("down" === t) {
              if ("history" === Y[e].action)return ot = "history", Or(), Pr(1, !0), !0;
              if (te.tab !== e && ea(e, !1), 0 === e) {
                var n = at.filter(function(e) {
                  return e._channel === te.channel
                })[0];
                n ? kt(n): at.length ? kt(at[0]): ye && kt(ye)
              } else if (Y[e].page >= 0) {
                var r = Tt(et[Y[e].page]);
                r && kt(r)
              }
              return!0
            }
            return"up" === t
          }
        }(s), e.appendChild(d), tt.push(d)
      }
    }(), function() {
      r(he);
      for (var e = [{
        cls: "search", svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="14" cy="14" r="8.5" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M20.5 20.5L28 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>', label: "Buscar"
      }, {
        cls: "filter", svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 9h22M5 16h22M5 23h22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="11" cy="9" r="3.2" fill="currentColor"/><circle cx="22" cy="16" r="3.2" fill="currentColor"/><circle cx="15" cy="23" r="3.2" fill="currentColor"/></svg>', label: "Filtrar catálogo"
      }, {
        cls: "personal", svg: '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="11" r="5.2" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M6 27c.8-5.8 4.6-8.8 10-8.8S25.2 21.2 26 27" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>', label: "Mi cuenta"
      }], t = 0;t < e.length;t++) {
        var n = e[t], i = a("div", "notify-item focusable "+n.cls+(n.small ? " is-small": "")), o = a("div", "n-normal");
        o.innerHTML = n.svg || "", n.label && i.setAttribute("aria-label", n.label), i.appendChild(o), "personal" === n.cls ? i._activate = function() {
          Or()
        }
        : "search" === n.cls ? i._activate = function() {
          Sr()
        }
        : i._activate = function() {
          wr(i)
        }, i._onMove = function(e) {
          return function(t) {
            if ("left" === t) {
              if (e > 0)return kt(he.querySelectorAll(".notify-item")[e-1]), !0;
              if (tt && tt.length) {
                var a = tt.length-1;
                return kt(tt[a]), te.tab !== a && Jt(a), !0
              }
              return!0
            }
            if ("right" === t)return!(e < 2) || (kt(he.querySelectorAll(".notify-item")[e+1]), !0);
            if ("down" === t) {
              if (0 === te.tab) {
                var n = document.querySelector(".live-fast .f-srch");
                if (n)return kt(n), !0;
                var r = at.filter(function(e) {
                  return e._channel === te.channel
                })[0] || at[0];
                return!r || (kt(r), !0)
              }
              if (Y[te.tab] && Y[te.tab].page >= 0) {
                var i = Tt(et[Y[te.tab].page]);
                if (i)return kt(i), !0
              }
              return!0
            }
            return"up" === t
          }
        }(t), he.appendChild(i)
      }
      var l = a("div", "notify-divider");
      he.appendChild(l);
      var s = a("div", "notify-wifi");
      s.innerHTML = '<svg viewBox="0 0 30 22"><path d="M15 19.5a2.1 2.1 0 1 1 0-4.2 2.1 2.1 0 0 1 0 4.2z" fill="currentColor"/><path d="M8.4 12.2a9.6 9.6 0 0 1 13.2 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4.2 7.6a15.6 15.6 0 0 1 21.6 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>', he.appendChild(s);
      var d = a("div", "notify-time");
      d.id = "notify-time", he.appendChild(d), Zt(), Gt && clearInterval(Gt), Gt = setInterval(Zt, 3e4)
    }()
  }
  function Zt() {
    var e = n("notify-time");
    if (e) {
      var t = new Date, a = t.getHours(), r = a >= 12 ? "PM": "AM";
      0 == (a %= 12) && (a = 12);
      var i = t.getMinutes();
      e.textContent = a+":"+s(i)+" "+r
    }
  }
  function ea(e, t) {
    (te.channelsOpen || qe && qe.classList.contains("is-active")) && Fd();
    var a = Y[e];
    if (a && !a.action) {
      var n = Y[te.tab] ? Y[te.tab].page: a.page;
      te.tab = e;
      for (var r = 0;r < tt.length;r++)tt[r].classList.toggle("is-selected", r === e);
      for (var i = 1;i < et.length;i++)if (i !== a.page && et[i])for (var o = et[i].querySelectorAll("img[src]"), l = 0;l < o.length;l++)o[l].removeAttribute("src");
      a.page >= 0 && Kt(a.page), 0 === a.page ? ja(J[te.channel]): za();
      for (var s = 0;s < et.length;s++)et[s].classList.remove("is-entering", "from-left", "from-right"), et[s].classList.toggle("is-current", s === a.page);
      if (a.page !== n && et[a.page]) {
        var d = et[a.page];
        d.classList.add("is-entering", a.page > n ? "from-right": "from-left"), setTimeout(function() {
          d.classList.remove("is-entering", "from-left", "from-right")
        }, 180)
      }
      if (t)if (0 === a.page) {
        var c = at.filter(function(e) {
          return e._channel === te.channel
        })[0];
        c ? kt(c): at.length ? kt(at[0]): ye && kt(ye)
      } else {
        var u = Tt(et[a.page]);
        u && kt(u)
      }
      aa(160)
    }
  }
  window.switchTab = ea;
  var ta = null, _lastHydrateAt = 0;
  function _hydrateVisiblePosters() {
    _lastHydrateAt = Date.now();
    if ("player" !== te.screen) {
      var e = null;if (e = "home" === te.screen ? document.querySelector(".home-page.is-current"): "detail" === te.screen ? n("screen-detail"): "search" === te.screen ? n("screen-search"): "section" === te.screen ? n("screen-section"): document.querySelector(".screen.is-active") || document) {
        var t = window.innerWidth || 1920, a = window.innerHeight || 1080, r = function(e) {
          e && !e.hasAttribute("src") && (e.style.display = "", e.src = e.getAttribute("data-poster-src"))
        }, i = function(e) {
          e && e.hasAttribute("src") && e.removeAttribute("src")
        }, l = e.querySelectorAll(".catalog-rail");if (l && l.length) {
          var s = e.scrollTop || 0, d = e.querySelectorAll(".bento img[data-poster-src]");if (s < 900)for (var c = 0;c < d.length;c++)r(d[c]);else for (var u = 0;u < d.length;u++)i(d[u]);for (var p = 0;p < l.length;p++) {
            var f = l[p], v = f.getBoundingClientRect();if (v.bottom < -500 || v.top > a+800)for (var h = f.querySelectorAll("img[src]"), g = 0;g < h.length;g++)i(h[g]);else if (!(v.bottom < -80 || v.top > a+160))for (var m = f.querySelectorAll("img[data-poster-src]"), y = f.scrollLeft || 0, rw = f.clientWidth || 1824, b = 0;b < m.length;b++) {
              var C = m[b], w = C.parentElement, S = w && w.offsetLeft || 0;ra(S, y, rw) ? r(C): ia(S, y, rw) && i(C)
            }
          }
        } else for (var x = e.querySelectorAll("img[data-poster-src]"), M = 0;M < x.length;M++) {
          var _ = x[M], k = o(_, ".poster, .bento"), T = k && k.classList.contains("bento"), L = k && k.getBoundingClientRect ? k.getBoundingClientRect(): null;T || L && L.bottom > -80 && L.top < a+180 && L.right > -80 && L.left < t+180 ? r(_): L && (L.bottom < -400 || L.top > a+600 || L.right < -400 || L.left > t+600) && i(_)
        }
      }
    }
  }
  function aa(e) {
    var t = "number" == typeof e ? e: 80;
    ta && clearTimeout(ta), ta = setTimeout(function() {
      ta = null, _hydrateVisiblePosters()
    }, t)
  }
  function _onScrollHydrate() {
    if ("player" === te.screen)return;
    var now = Date.now();
    if (now-_lastHydrateAt >= 90) {
      ta && (clearTimeout(ta), ta = null), _hydrateVisiblePosters()
    }
    aa(110)
  }
  function na(e) {
    return 2*(e > 0 ? e: 1280)+200
  }
  function ra(e, t, a) {
    var n = e || 0, r = t || 0;
    return n+264 >= r-80 && n <= r+na(a)
  }
  function ia(e, t, a) {
    var n = e || 0, r = t || 0;
    return n+264 < r-400 || n > r+na(a)+400
  }
  var oa = {};
  function la(e, t, a, n) {
    e && (e.decoding = "async", e.loading = "lazy");
    var r = function() {
      e.style.display = "none", t && (t.classList.add("is-img-error"), n && sa(t, a))
    };
    e.onerror = function() {
      if (this.src && 0 === this.src.indexOf("https://") && !this._httpFallback)return this._httpFallback = !0, void (this.src = this.src.replace("https://", "http://"));
      (function(e, t) {
        if (!e)return!1;var a = e.getAttribute("data-poster-src") || "";if (!/^https?:\/\//i.test(a))return!1;var n = oa[a];return n ? e.src !== n && (e.src = n, !0): (e._proxyPending || (e._proxyPending = !0, z("imageProxy", {
          url: a
        }, function(n, r) {
          if (e._proxyPending = !1, !n && r && !1 !== r.returnValue && r.url) {
            var i = Object.keys(oa);return i.length > 300 && delete oa[i[0]], oa[a] = r.url, void (e.src = r.url)
          } t && t()
        })), !0)
      })(this, r) || r()
    }
  }
  function sa(e, t) {
    if (e && !e.querySelector(".p-fallback")) {
      var n = String(t && (t.title || t.name || t.alias) || "Contenido");
      e.classList.add("is-no-poster"), e.setAttribute("aria-label", n);
      var r = a("div", "p-fallback");
      r.appendChild(a("div", "p-shade")), r.appendChild(a("div", "p-fallback-label", "Sin carátula")), r.appendChild(a("div", "p-title", n)), e.appendChild(r)
    }
  }
  function da(e, t, n, r, o, l) {
    var s = a("div", "poster focusable"+((l = l || {}).gold ? " gold": "")+(l.type3 ? " type3": ""));
    if (i(s, t, n, r, o), e && e.poster) {
      var d = a("img", "p-img");
      d.setAttribute("data-poster-src", e.poster), la(d, s, e, !(!l || !l.gold)), s.appendChild(d)
    } else l.gold && sa(s, e);
    return l.gold || (s.appendChild(a("div", "p-shade")), s.appendChild(a("div", "p-title", e.title))), s._item = e, s._activate = function() {
      sr(e)
    }, s
  }
  var ca = [{
    name: "DSports / DirecTV Sports", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ca/DirecTV_Sports_Latin_America_%282018%29.png/960px-DirecTV_Sports_Latin_America_%282018%29.png", streamUrl: "tvplus:directvsports", channelCode: "cyx_DDF490BFAF3D882ACE33C"
  }, {
    name: "DSports 2", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/1/10/DIRECTV_Sports_2_Latin_America_%282018%29.svg/960px-DIRECTV_Sports_2_Latin_America_%282018%29.svg.png", streamUrl: "tvplus:directvsports2", channelCode: "cyx_61366620180839483689757919"
  }, {
    name: "DSports +", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/DIRECTV_Sports%2B_Latin_America_%282018%29.png/960px-DIRECTV_Sports%2B_Latin_America_%282018%29.png", streamUrl: "tvplus:directvsportsplus", channelCode: "cyx_DDF490BFAF3D882ACE33C"
  }, {
    name: "ON DIRECTV HD", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ca/DirecTV_Sports_Latin_America_%282018%29.png/960px-DirecTV_Sports_Latin_America_%282018%29.png", channelCode: "cyx_61366620180839483689757919"
  }, {
    name: "ESPN", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espn", channelCode: "ST☆R+HD_cyx"
  }, {
    name: "ESPN 2", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/ESPN2_logo.svg/960px-ESPN2_logo.svg.png", streamUrl: "tvplus:espn2", channelCode: "ST☆R+ 2 HD_cyx"
  }, {
    name: "ESPN 3", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/ESPN3_logo.svg/960px-ESPN3_logo.svg.png", streamUrl: "tvplus:espn3", channelCode: "ST☆R+ 3 HD_cyx"
  }, {
    name: "ESPN 4", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/ESPN_4_logo.svg/960px-ESPN_4_logo.svg.png", streamUrl: "tvplus:espn4", channelCode: "ST☆R+ 4 HD_cyx"
  }, {
    name: "ESPN 5", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espn5", channelCode: "ST☆R+HD_cyx"
  }, {
    name: "ESPN 6", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espn6", channelCode: "ST☆R+ 2 HD_cyx"
  }, {
    name: "ESPN 7", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espn7", channelCode: "ST☆R+ 3 HD_cyx"
  }, {
    name: "ESPN Premium", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/ESPN_Premium_logo.svg/960px-ESPN_Premium_logo.svg.png", streamUrl: "tvplus:espnpremiumlat", channelCode: "ST☆R+HD_cyx"
  }, {
    name: "ESPN México", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espnmexico", channelCode: "ST☆R+HD_cyx"
  }, {
    name: "ESPN 2 México", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/bf/ESPN2_logo.svg/960px-ESPN2_logo.svg.png", streamUrl: "tvplus:espn2mexico", channelCode: "ST☆R+ 2 HD_cyx"
  }, {
    name: "ESPN 3 México", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/ESPN3_logo.svg/960px-ESPN3_logo.svg.png", streamUrl: "tvplus:espn3mexico", channelCode: "ST☆R+ 3 HD_cyx"
  }, {
    name: "ESPN 4 México", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/7/78/ESPN_4_logo.svg/960px-ESPN_4_logo.svg.png", streamUrl: "tvplus:espn4mexico", channelCode: "ST☆R+ 4 HD_cyx"
  }, {
    name: "ESPN 5 México", logo: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/ESPN_wordmark.svg/960px-ESPN_wordmark.svg.png", streamUrl: "tvplus:espn5mexico", channelCode: "ST☆R+HD_cyx"
  }];
  function ua(e) {
    var t, a, n, r = e && e.channels, i = [];
    if (!r || !r.length)return null;
    for (t = 0;t < r.length;t++)(a = r[t]) && (a.streamUrl || a.channelCode) && (n = {
      name: a.name, logo: a.logo || "", group: a.group || e.name || "Addon", isAddon: !0, now: "En vivo", next: "", time: "", fav: !1, url: a.streamUrl || "", streamUrl: a.streamUrl || "", channelCode: a.channelCode || "m3u_"+(i.length+1), index: i.length+1
    }, i.push(n));
    return i
  }
  var pa = [{
    id: "es_tdt", name: "España - Canales Nacionales y TDT", url: "https://iptv-org.github.io/iptv/countries/es.m3u", desc: "320+ canales: La 1, La 2, Antena 3, Telecinco, laSexta, autonómicas"
  }, {
    id: "co_nat", name: "Colombia - Canales Nacionales", url: "https://iptv-org.github.io/iptv/countries/co.m3u", desc: "Caracol, RCN, Señal Colombia, Teleantioquia, canales regionales"
  }, {
    id: "mx_nat", name: "México - Televisión Abierta y Cable", url: "https://iptv-org.github.io/iptv/countries/mx.m3u", desc: "Las Estrellas, Azteca 7, Azteca Uno, Canal 5, Imagen TV"
  }, {
    id: "ar_nat", name: "Argentina - Canales Nacionales", url: "https://iptv-org.github.io/iptv/countries/ar.m3u", desc: "Telefe, El Trece, TV Pública, América TV, El Nueve"
  }, {
    id: "cl_nat", name: "Chile - Televisión Nacional", url: "https://iptv-org.github.io/iptv/countries/cl.m3u", desc: "TVN, Mega, Chilevisión, Canal 13, La Red"
  }, {
    id: "pe_nat", name: "Perú - Canales Nacionales", url: "https://iptv-org.github.io/iptv/countries/pe.m3u", desc: "América TV, ATV, Latina Televisión, Panamericana, TV Perú"
  }, {
    id: "latam_spa", name: "Latinoamérica e Hispanoamérica", url: "https://iptv-org.github.io/iptv/languages/spa.m3u", desc: "800+ canales en español de toda América Latina y el Caribe"
  }, {
    id: "movies_iptv", name: "Cine y Películas 24/7", url: "https://iptv-org.github.io/iptv/categories/movies.m3u", desc: "Cine continuo, películas clásicas, acción, suspenso y comedia 24/7"
  }, {
    id: "series_iptv", name: "Series y Maratones 24/7", url: "https://iptv-org.github.io/iptv/categories/series.m3u", desc: "Canales continuos de series de culto, sitcoms y drama"
  }, {
    id: "sports_iptv", name: "Deportes Internacionales", url: "https://iptv-org.github.io/iptv/categories/sports.m3u", desc: "Fútbol, baloncesto, automovilismo y eventos deportivos"
  }, {
    id: "directv_espn", name: "DirecTV Sports y ESPN", desc: "DSports (1, 2, +), ON DIRECTV, ESPN (1-7, Premium, México 1-5), TyC Sports, TUDN, Sky Sports, Fox Sports y más con resolución dinámica", channels: ca
  }, {
    id: "animation_iptv", name: "Animación y Caricaturas 24/7", url: "https://iptv-org.github.io/iptv/categories/animation.m3u", desc: "Canales continuos de animación infantil, caricaturas y anime"
  }, {
    id: "documentary_iptv", name: "Documentales y Ciencia", url: "https://iptv-org.github.io/iptv/categories/documentary.m3u", desc: "Naturaleza, historia, ciencia, tecnología y cultura"
  }, {
    id: "music_iptv", name: "Música y Conciertos", url: "https://iptv-org.github.io/iptv/categories/music.m3u", desc: "Canales musicales, conciertos en vivo, pop, rock, urbano y latino"
  }];
  function fa(e, t) {
    if (!(e && e.filter && t && t.length))return t || [];
    var a = null;
    try {
      a = new RegExp(e.filter, "i")
    } catch (e) {
      a = null
    }
    if (!a)return t;
    for (var n = [], r = 0;r < t.length;r++) {
      var i = t[r];
      i && a.test(String(i.name || "")+" "+String(i.group || "")) && n.push(i)
    }
    return n
  }
  function va() {
    var e = null;
    try {
      var t = localStorage.getItem("jixen_m3u_addons");
      if (t) {
        var a = JSON.parse(t);
        Array.isArray(a) && a.length && (e = a)
      }
    } catch (t) {}
    if (e && e.length) {
      for (var n = {}, r = 0;r < e.length;r++)e[r] && e[r].id && (n[e[r].id] = !0);
      for (var i = e.slice(), o = !1, l = 0;l < pa.length;l++)if (n[pa[l].id]) {
        if (pa[l].channels && pa[l].channels.length)for (var s = 0;s < i.length;s++)if (i[s] && i[s].id === pa[l].id) {
          var d = !1;
          try {
            d = !!i[s].channels && JSON.stringify(i[s].channels) === JSON.stringify(pa[l].channels)
          } catch (t) {}
          d || (i[s] = pa[l], o = !0);
          break
        }
      } else i.push(pa[l]), n[pa[l].id] = !0, o = !0;
      if (o)try {
        localStorage.setItem("jixen_m3u_addons", JSON.stringify(i))
      } catch (t) {
        _diag("addons.save", t)
      }
      return i
    }
    var c = pa.slice();
    try {
      localStorage.setItem("jixen_m3u_addons", JSON.stringify(c))
    } catch (t) {
      _diag("addons.save", t)
    }
    return c
  }
  function ha(e) {
    try {
      localStorage.setItem("jixen_m3u_addons", JSON.stringify(e || []))
    } catch (e) {
      _diag("addons.save", e)
    }
  }
  var ga = {
    id: "directv_espn_live", name: "DirecTV / ESPN", channels: ca
  }, ma = [{
    id: 76182, name: "Todos", code: "ba397e42-b664-11ed-8c55-768dd7bc60d3"
  }, {
    id: 76206, name: "Deportes", code: "dc520f12-b664-11ed-8b54-768dd7bc60d3"
  }, ga, {
    id: 87034, name: "Vivo gratis", code: "77EA75EF523AB44B01D707781892485E"
  }, {
    id: 76205, name: "Cine y Series", code: "db7b71dc-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 77970, name: "Más popular", code: "78C5EC9959371B7FEFE6E14AF48A1904"
  }, {
    id: 77690, name: "Venezuela", code: "235F792997A0A714FCD96778BCF05172"
  }, {
    id: 76188, name: "Colombia", code: "d463893e-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76190, name: "Ecuador", code: "d66e9124-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76207, name: "Chile", code: "dd9600fe-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76197, name: "México", code: "d908f618-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76187, name: "Perú", code: "d425d4d6-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76202, name: "Bolivia", code: "daa53324-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76201, name: "Uruguay", code: "da865fe4-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 77688, name: "Paraguay", code: "CE922BD5FE46DFBDE587348E82E4F239"
  }, {
    id: 77689, name: "Panamá", code: "313CC1DF490076FB3F72EA0086645764"
  }, {
    id: 77988, name: "Puerto Rico", code: "E07E20F2A12DB9436DCCB6F3B9B5024B"
  }, {
    id: 76191, name: "España", code: "d6962ea0-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 77691, name: "Costa Rica", code: "30CBEC64059510DC85E03A61AEEE431A"
  }, {
    id: 76194, name: "Estados Unidos", code: "d862ef98-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 79127, name: "Centroamérica", code: "427FC371C2D4A520799642758D171591"
  }, {
    id: 79134, name: "Honduras", code: "983EFE77932E9378816362F80E7DD93E"
  }, {
    id: 79145, name: "El Salvador", code: "5AA6C7CDB005B41F1E13BE66088FB351"
  }, {
    id: 79147, name: "República Dominicana", code: "EDB4CA7F458A2553ACBE9A607DD02934"
  }, {
    id: 76193, name: "Noticias", code: "d8332ccc-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 77977, name: "Full HD", code: "C4088392E9152F9E5C7D1671005951A2"
  }, {
    id: 76204, name: "HD+(265)", code: "db2f3830-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76198, name: "PlayBack", code: "d9fc1c26-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76186, name: "NFL PASS", code: "d3d9d2ca-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76184, name: "NBA PASS", code: "d36df230-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76195, name: "MLB PASS", code: "d881fb4a-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76196, name: "Cultura", code: "d89d00a2-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76183, name: "Música", code: "d314839e-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 79146, name: "Infantil", code: "64334F25B2394B11A1FF1B060D6B377C"
  }, {
    id: 79148, name: "Religioso", code: "E75C698363490CE8F2441F43FB96E752"
  }, {
    id: 76192, name: "Desde Internet", code: "d69d9f50-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76200, name: "EVENTOS PPV", code: "da7619a4-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76189, name: "24/7", code: "d51b21ac-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: 76208, name: "18+", code: "ddc200aa-b664-11ed-8b54-768dd7bc60d3"
  }, {
    id: "addons", name: "Addons M3U", isAddon: !0
  }], ya = ma.slice(), ba = ma[0], Ca = !1, wa = !1, Sa = !1, xa = 0, Ma = null, _a = null, ka = null, Ta = 0, La = null, Ea = "", Da = !1, Ia = !1, Aa = null, Na = !1, Oa = !1, Pa = !1, qa = "", Fa = !1, Va = null;
  function Ra(e, a) {
    var n = J[e];
    if (n) {
      var r = pe(n);
      if (n.fav = r, en(r ? "Canal añadido a favoritos": "Canal quitado de favoritos"), a) {
        var i = a.querySelector(".channel-star");
        i && (i.innerHTML = t(r))
      }
      "player" === te.screen ? ns(e): "home" === te.screen && Ja(Pa), Ba()
    }
  }
  function Ba() {
    for (var e = document.querySelectorAll(".f-fav, .pc-btn-fav"), t = 0;t < e.length;t++)e[t].classList.toggle("is-active", !!Pa)
  }
  function Ha(e) {
    return!(!e || "76182" !== String(e.id) && !/^(todos?|all|channellist)$/i.test(String(e.name || "")))
  }
  var _COUNTRY_IDS = {
    76187: "🇵🇪", 76197: "🇲🇽", 76188: "🇨🇴", 76190: "🇪🇨", 76207: "🇨🇱", 77690: "🇻🇪", 76202: "🇧🇴", 76201: "🇺🇾", 77688: "🇵🇾", 77689: "🇵🇦", 77988: "🇵🇷", 76191: "🇪🇸", 77691: "🇨🇷", 76194: "🇺🇸", 79127: "🌎", 79134: "🇭🇳", 79145: "🇸🇻", 79147: "🇩🇴"
  };
  var _COUNTRY_PATTERNS = [
    [/^peru$/, "🇵🇪"], [/^mexico$/, "🇲🇽"], [/^colombia$/, "🇨🇴"], [/^argentina$/, "🇦🇷"], [/^chile$/, "🇨🇱"], [/^ecuador$/, "🇪🇨"], [/^venezuela$/, "🇻🇪"], [/^bolivia$/, "🇧🇴"], [/^uruguay$/, "🇺🇾"], [/^paraguay$/, "🇵🇾"], [/^panama$/, "🇵🇦"], [/^puerto rico$/, "🇵🇷"], [/^espana$|^spain$/, "🇪🇸"], [/^costa rica$/, "🇨🇷"], [/^estados unidos$|^usa$|^ee\.?\s*uu\.?$/, "🇺🇸"], [/^centroamerica$/, "🌎"], [/^honduras$/, "🇭🇳"], [/^el salvador$/, "🇸🇻"], [/^republica dominicana$|^rep\.?\s*dom\.?$/, "🇩🇴"], [/^guatemala$/, "🇬🇹"], [/^nicaragua$/, "🇳🇮"], [/^brasil$|^brazil$/, "🇧🇷"], [/^italia$|^italy$/, "🇮🇹"], [/^francia$|^france$/, "🇫🇷"], [/^reino unido$|^uk$/, "🇬🇧"], [/^alemania$|^germany$/, "🇩🇪"], [/^portugal$/, "🇵🇹"], [/^canada$/, "🇨🇦"]
  ];
  var _LIVE_QUICK_IDS = [77970, 76206, 76205, 76193, 79146, 76189, 76183, 76196, 76200, 87034, 77977];
  var _LIVE_QUICK_PATTERNS = [
    /popular|vistos/i,
    /deport|sport/i,
    /cine|serie|pelic|movie/i,
    /noticia|news/i,
    /infantil|kids|anim/i,
    /24\/7|maraton/i,
    /music/i,
    /cultur|docum/i,
    /ppv|evento/i,
    /abierta|gratis|free/i,
    /full hd|1080/i
  ];
  var _LIVE_FRIENDLY_BY_ID = {
    76182: { icon: "📺", name: "Todos los canales", desc: "Lista completa sin filtros", priority: 0 },
    77970: { icon: "🔥", name: "Más Vistos", desc: "Los canales más populares", priority: 1 },
    76206: { icon: "⚽", name: "Deportes", desc: "Fútbol, tenis, motor y más", priority: 2 },
    76205: { icon: "🎬", name: "Cine y Series", desc: "Películas y maratones", priority: 3 },
    76193: { icon: "📰", name: "Noticias", desc: "Actualidad las 24 horas", priority: 4 },
    79146: { icon: "🧸", name: "Infantil", desc: "Dibujos y familia", priority: 5 },
    76189: { icon: "🕒", name: "Maratones 24/7", desc: "Series y cine sin parar", priority: 6 },
    76183: { icon: "🎵", name: "Música", desc: "Videos y conciertos", priority: 7 },
    76196: { icon: "🏛", name: "Cultura", desc: "Documentales e historia", priority: 8 },
    76200: { icon: "🎟", name: "Eventos en Vivo", desc: "Partidos y peleas especiales", priority: 9 },
    87034: { icon: "📡", name: "TV Abierta", desc: "Señales libres en vivo", priority: 10 },
    77977: { icon: "🎞", name: "Full HD", desc: "Imagen nítida 1080p", priority: 11 },
    76204: { icon: "✨", name: "Alta Definición", desc: "Máxima calidad de imagen", priority: 12 },
    76198: { icon: "⏪", name: "Repeticiones", desc: "Programas recientes", priority: 13 },
    76186: { icon: "🏈", name: "NFL", desc: "Fútbol americano en vivo", priority: 14 },
    76184: { icon: "🏀", name: "NBA", desc: "Baloncesto en vivo", priority: 15 },
    76195: { icon: "⚾", name: "MLB", desc: "Béisbol en vivo", priority: 16 },
    directv_espn_live: { icon: "🏆", name: "Deportes Extra", desc: "Señales deportivas en directo", priority: 17 },
    79148: { icon: "🕊", name: "Religioso", desc: "Canales de fe y familia", priority: 18 },
    76192: { icon: "🌐", name: "Canales Web", desc: "Señales desde internet", priority: 19 },
    addons: { icon: "🧩", name: "Listas Extra", desc: "Canales agregados", priority: 20 }
  };
  function _liveCatMeta(cat) {
    if (!cat)return {
      group: "genre", icon: "📺", name: "Todos los canales", desc: "Lista completa sin filtros", priority: 0
    };
    if (cat.isVirtualFav)return {
      group: "genre", icon: "★", name: "Mis Favoritos", desc: "Tus canales guardados", priority: 0
    };
    var raw = String(cat.name || "").replace(/^\s+|\s+$/g, "");
    var idKey = String(cat.id || "");
    var preset = _LIVE_FRIENDLY_BY_ID[idKey];
    if (preset)return {
      group: "genre", icon: preset.icon, name: preset.name, desc: preset.desc, priority: preset.priority
    };
    var cleanName = "ChannelList" === raw || "76182" === idKey ? "Todos los canales": raw || "Categoría";
    if (_COUNTRY_IDS[idKey])return {
      group: "country", icon: _COUNTRY_IDS[idKey], name: cleanName, desc: "Canales de "+cleanName, priority: 50
    };
    var norm = d(cleanName).replace(/^\s+|\s+$/g, "");
    for (var i = 0;i < _COUNTRY_PATTERNS.length;i++)if (_COUNTRY_PATTERNS[i][0].test(norm))return {
      group: "country", icon: _COUNTRY_PATTERNS[i][1], name: cleanName, desc: "Canales de "+cleanName, priority: 50
    };
    var icon = "📡", desc = "Canales en vivo", priority = 30;
    if (Ha(cat)) {
      icon = "📺", cleanName = "Todos los canales", desc = "Lista completa sin filtros", priority = 0
    } else if (/popular/i.test(norm)) {
      icon = "🔥", cleanName = "Más Vistos", desc = "Los canales más populares", priority = 1
    } else if (/deport|sport|directv|espn|futbol/i.test(norm)) {
      icon = "⚽", desc = "Fútbol, tenis, motor y más", priority = 2
    } else if (/nfl/i.test(norm)) {
      icon = "🏈", desc = "Fútbol americano en vivo", priority = 14
    } else if (/nba/i.test(norm)) {
      icon = "🏀", desc = "Baloncesto en vivo", priority = 15
    } else if (/mlb/i.test(norm)) {
      icon = "⚾", desc = "Béisbol en vivo", priority = 16
    } else if (/cine|serie|pelic|movie/i.test(norm)) {
      icon = "🎬", desc = "Películas y maratones", priority = 3
    } else if (/noticia|news/i.test(norm)) {
      icon = "📰", desc = "Actualidad las 24 horas", priority = 4
    } else if (/infantil|kids|anim/i.test(norm)) {
      icon = "🧸", desc = "Dibujos y familia", priority = 5
    } else if (/24\/7/.test(cleanName)) {
      icon = "🕒", desc = "Series y cine sin parar", priority = 6
    } else if (/music/i.test(norm)) {
      icon = "🎵", desc = "Videos y conciertos", priority = 7
    } else if (/cultur|docum/i.test(norm)) {
      icon = "🏛", desc = "Documentales e historia", priority = 8
    } else if (/ppv|evento/i.test(norm)) {
      icon = "🎟", desc = "Partidos y peleas especiales", priority = 9
    } else if (/vivo gratis|abierta/i.test(norm)) {
      icon = "📡", desc = "Señales libres en vivo", priority = 10
    } else if (/full hd|1080/i.test(norm)) {
      icon = "🎞", desc = "Imagen nítida 1080p", priority = 11
    } else if (/hd\+|4k|uhd/i.test(norm)) {
      icon = "✨", desc = "Máxima calidad de imagen", priority = 12
    } else if (/playback|repetic/i.test(norm)) {
      icon = "⏪", desc = "Programas recientes", priority = 13
    } else if (/relig/i.test(norm)) {
      icon = "🕊", desc = "Canales de fe y familia", priority = 18
    } else if (/internet|web/i.test(norm)) {
      icon = "🌐", desc = "Señales desde internet", priority = 19
    } else if (cat.isAddon || /addon|m3u/i.test(norm)) {
      icon = "🧩", desc = "Canales agregados", priority = 20
    } else if (/18\+|\+18|adult/.test(cleanName)) {
      icon = "🔒", desc = "Contenido restringido", priority = 99
    }
    return {
      group: "genre", icon: icon, name: cleanName, desc: desc, priority: priority
    }
  }
  function _getLiveQuickCategories() {
    var pool = (ya && ya.length ? ya: ma).slice();
    if (!te.adultEnabled)pool = pool.filter(function(c) {
      return!(!c || !c.isAddon && ce(c))
    });
    var chosen = [], used = {};
    for (var i = 0;i < _LIVE_QUICK_IDS.length;i++) {
      var wantId = String(_LIVE_QUICK_IDS[i]), hit = null;
      for (var j = 0;j < pool.length;j++) {
        if (pool[j] && String(pool[j].id) === wantId) {
          hit = pool[j];
          break
        }
      }
      if (!hit && _LIVE_QUICK_PATTERNS[i]) {
        for (var k = 0;k < pool.length;k++) {
          var cand = pool[k];
          if (!cand || used[String(cand.id)] || Ha(cand))continue;
          var nm = d(String(cand.name || ""));
          if (_LIVE_QUICK_PATTERNS[i].test(nm)) {
            hit = cand;
            break
          }
        }
      }
      if (hit && !used[String(hit.id)]) {
        used[String(hit.id)] = !0, chosen.push(hit)
      }
    }
    if (chosen.length < 11) {
      for (var m = 0;m < pool.length && chosen.length < 11;m++) {
        var extra = pool[m];
        if (!extra || used[String(extra.id)] || Ha(extra) || "country" === _liveCatMeta(extra).group)continue;
        used[String(extra.id)] = !0, chosen.push(extra)
      }
    }
    return chosen.slice(0, 11)
  }
  function _renderLiveQuickCats() {
    var grid = document.getElementById("live-quick-cats");
    if (!grid)return;
    r(grid);
    var items = _getLiveQuickCategories().concat([{
      id: "__open_countries__", isCountryShortcut: !0, name: "Por País…", icon: "🌍"
    }]);
    var chips = [];
    for (var i = 0;i < items.length;i++)(function(cat, idx) {
      var meta = cat.isCountryShortcut ? {
        icon: cat.icon, name: cat.name
      }: _liveCatMeta(cat);
      var btn = a("button", "live-quick-chip focusable");
      btn.type = "button";
      btn._catId = String(cat.id);
      btn.appendChild(a("span", "lqc-ico", meta.icon));
      btn.appendChild(a("span", "lqc-txt", meta.name));
      btn.setAttribute("aria-label", cat.isCountryShortcut ? "Filtrar por país": "Filtrar canales por "+meta.name);
      if (!cat.isCountryShortcut && ba && String(ba.id) === String(cat.id) && !Pa)btn.classList.add("is-selected");
      btn._activate = function() {
        if (cat.isCountryShortcut)return void Kl(btn, "countries");
        en(meta.icon+" "+meta.name);
        Wa(cat, function() {
          "home" === te.screen && (Ja(Pa), at[0] && wt(at[0]) ? (kt(at[0]), J[0] && ja(J[0])): _renderLiveQuickCats())
        })
      };
      btn._onMove = function(dir) {
        var col = idx%6, row = Math.floor(idx/6);
        if ("left" === dir)return col > 0 && chips[idx-1] ? (kt(chips[idx-1]), !0): !0;
        if ("right" === dir) {
          if (col < 5 && chips[idx+1])return kt(chips[idx+1]), !0;
          var chEl = at.filter(function(x) { return x._channel === te.channel })[0] || at[0];
          return!chEl || (kt(chEl), !0)
        }
        if ("up" === dir) {
          if (row > 0 && chips[idx-6])return kt(chips[idx-6]), !0;
          var fBtns = document.querySelectorAll(".live-fast .fast-btn.focusable");
          if (fBtns && fBtns.length) {
            var fi = Math.min(fBtns.length-1, Math.round(col*(fBtns.length-1)/5));
            return kt(fBtns[fi]), !0
          }
          return!tt[0] || (kt(tt[0]), !0)
        }
        if ("down" === dir)return row === 0 && chips[idx+6] ? (kt(chips[idx+6]), !0): !0;
        return!1
      };
      Ht(btn), grid.appendChild(btn), chips.push(btn)
    })(items[i], i)
  }
  function _syncLiveFilterBar(count) {
    var fb = document.getElementById("live-filter-bar"), fi = document.getElementById("live-filter-info"), fc = document.getElementById("live-filter-clear");
    var m = _liveCatMeta(ba);
    var total = "number" == typeof count ? count: Za().length;
    var isAll = Ha(ba);
    var label = isAll ? "Todos los canales": m.icon+" "+m.name;
    var hasFilter = !!(Pa || qa || ba && !isAll);
    if (qa)label = '🔍 "'+qa+'"';
    else if (Pa)label = "★ Favoritos"+(isAll ? "": " · "+m.name);
    if (fi) {
      fi.innerHTML = '<span class="live-filter-trigger-copy"><span class="lfb-prefix">Viendo:</span><span class="lfb-label"></span></span><span class="lfb-count"></span>';
      fi.querySelector(".lfb-label").textContent = label;
      fi.querySelector(".lfb-count").textContent = total+(1 === total ? " canal": " canales")
    }
    if (fc)fc.style.display = hasFilter ? "": "none";
    if (qe) {
      var badge = qe.querySelector(".pc-cat-badge");
      if (badge)badge.textContent = qa ? '🔍 "'+qa+'"': Pa ? "★ "+m.name: m.icon+" "+m.name
    }
    var countryBtn = document.querySelector(".live-fast .f-country"), catBtn = document.querySelector(".live-fast .f-cat");
    countryBtn && countryBtn.classList.toggle("is-active", "country" === m.group && !Pa);
    catBtn && catBtn.classList.toggle("is-active", "genre" === m.group && !isAll && !Pa);
    var pcCountry = qe && qe.querySelector(".pc-btn-country"), pcCat = qe && qe.querySelector(".pc-btn-filter");
    pcCountry && pcCountry.classList.toggle("is-active", "country" === m.group && !Pa);
    pcCat && pcCat.classList.toggle("is-active", "genre" === m.group && !isAll && !Pa);
    fb && fb.classList.toggle("has-filter", hasFilter);
    var qChips = document.querySelectorAll("#live-quick-cats .live-quick-chip");
    for (var qi = 0;qi < qChips.length;qi++) {
      var cEl = qChips[qi];
      cEl.classList.toggle("is-selected", !Pa && !qa && ba && cEl._catId === String(ba.id))
    }
  }
  function Ua(e) {
    Pa = !1, qa = "", Ba(), Wa(function() {
      for (var e = ya && ya.length ? ya: ma, t = 0;t < e.length;t++)if (Ha(e[t]))return e[t];return {
        id: 76182, name: "Todos"
      }
    }()), "home" === te.screen ? Ja(!1): "player" === te.screen && ns(0), _syncLiveFilterBar(), en("Mostrando todos los canales"), e && kt(e)
  }
  function exitSeamlessLive(e) {
    window.__jixenSeamlessLive = !1;
    try {
      document.documentElement.classList.remove("is-live-seamless-fs")
    } catch (t) {}
    e && za()
  }
  function za() {
    if (Ta++, Ea = "", La && (clearTimeout(La), La = null), me && me.classList.remove("is-preview-playing", "is-preview-loading"), ka && (ka.textContent = ""), _a) {
      _a.onloadeddata = _a.oncanplay = _a.onplaying = _a.ontimeupdate = _a.onerror = null;
      try {
        window.JixenHLS && window.JixenHLS.detach(_a)
      } catch (e) {}
      try {
        _a.muted = !0, _a.pause()
      } catch (e) {}
      _a.removeAttribute("src");
      for (;_a.firstChild; )_a.removeChild(_a.firstChild);
      try {
        _a.load()
      } catch (e) {
        _diag("live.load", e)
      }
    }
  }
  var _liveCache = {
    key: "", url: "", raw: null, at: 0
  };
  function ja(e) {
    La && clearTimeout(La), La = setTimeout(function() {
      La = null, function(e) {
        if (_a && e && (e.channelCode || e.streamUrl) && "home" === te.screen && 0 === te.tab) {
          var t = e.channelCode || e.streamUrl;if (t !== Ea || !me || !me.classList.contains("is-preview-loading") && !me.classList.contains("is-preview-playing")) {
            za(), Ea = t;var a = ++Ta;me.classList.add("is-preview-loading"), ka && (ka.textContent = "Cargando "+(e.name || "canal")+"…");var playPrev = function(n) {
              if (a !== Ta || "home" !== te.screen || 0 !== te.tab)return;var r = function() {
                a === Ta && (me.classList.remove("is-preview-loading"), me.classList.add("is-preview-playing"), ka && (ka.textContent = ""))
              };_a.onloadeddata = r, _a.oncanplay = r, _a.onplaying = r, _a.ontimeupdate = function() {
                (_a.currentTime > 0 || _a.videoWidth > 0) && r()
              }, _a.onerror = function() {
                a === Ta && (me.classList.remove("is-preview-loading", "is-preview-playing"), ka && (ka.textContent = ""))
              };try {
                _a.muted = !1, _a.volume = 1, _a.removeAttribute("muted");
                for (;_a.firstChild; )_a.removeChild(_a.firstChild);
                var _isNativeHost = !!(window.JixenDevice && window.JixenDevice.isNativeMediaHost);
                if (_isNativeHost) {
                  var _isHlsPrev = /\.m3u8(\?|#|$)/i.test(n) || n.indexOf("/stream.m3u8") !== -1;
                  var _mo = {
                    mediaTransportType: _isHlsPrev ? "HLS": "URI"
                  };
                  var _mime = (_isHlsPrev ? "application/vnd.apple.mpegurl": "video/mp2t")+";mediaOption="+encodeURI(JSON.stringify(_mo));
                  _a.removeAttribute("src");
                  try {
                    _a.mediaOption = _mo
                  } catch (e) {}
                  if (_isHlsPrev)try {
                    _a.load()
                  } catch (e) {}
                  var _srcEl = document.createElement("source");
                  _srcEl.setAttribute("src", n), _srcEl.setAttribute("type", _mime), _a.appendChild(_srcEl), _a.load();
                  var _p = _a.play();
                  _p && _p.catch && _p.catch (function() {})
                } else if (window.JixenHLS && window.JixenHLS.isSupported() && window.JixenHLS.isHlsUrl(n)) {
                  window.JixenHLS.attach(_a, n, {
                    isLive: !0, onError: _a.onerror
                  })
                } else {
                  _a.setAttribute("type", "application/x-mpegurl"), _a.src = n, _a.load();var i = _a.play();i && i.catch && i.catch (function() {})
                }
              } catch (e) {
                me.classList.remove("is-preview-loading")
              }
            };if (_liveCache.key === t && _liveCache.url && Date.now()-_liveCache.at < 12e4)return _liveCache.raw && U("live", _liveCache.raw), void playPrev(_liveCache.url);z("resolveLive", e.streamUrl ? {
              streamUrl: e.streamUrl
            }: {
              channelCode: e.channelCode
            }, function(e, res) {
              if (a === Ta && "home" === te.screen && 0 === te.tab) {
                !e && res && U("live", res);var n = !e && res && !1 !== res.returnValue && (res.proxyPath || res.url);if (!n)return me.classList.remove("is-preview-loading"), void (ka && (ka.textContent = ""));_liveCache = {
                  key: t, url: n, raw: res, at: Date.now()
                }, playPrev(n)
              }
            })
          }
        }
      }(e || J[te.channel])
    }, 220)
  }
  function Wa(e, t) {
    var a, n;
    e && (ba = e, qa = "", Pa = !1, Ba(), Ql(), _syncLiveFilterBar(), e.addonUrl || e.channels && e.channels.length ? (n = function() {
      _syncLiveFilterBar(), t && t()
    }, js("Cargando canales de "+((a = e).name || "Addon")+"…"), Xa([a], function(e) {
      if (!e || !e.length)return js(""), en("No hay señales disponibles en "+(a.name || "esta categoría")+" en este momento."), J.splice(0, J.length), Ja(Pa), ns(), void (n && n());$a(e, n)
    })): e.isAddon ? Ga(function() {
      _syncLiveFilterBar(), t && t()
    }): Qa(e.id, function() {
      _syncLiveFilterBar(), t && t()
    }, !0))
  }
  function Xa(e, t) {
    if (!e || !e.length)return t && t([]);
    var a, n = [], r = e.length;
    function i() {
      --r <= 0 && t && t(n)
    }
    for (a = 0;a < e.length;a++)(function(e) {
      var t, a = ua(e);if (a && a.length) {
        for (t = 0;t < a.length;t++)n.push(a[t]);return i()
      } if (!e.url)return i();z("fetchM3u", {
        url: e.url
      }, function(t, a) {
        for (var r = a && a.channels ? fa(e, a.channels): [], o = 0;o < r.length;o++)n.push(r[o]);i()
      })
    })(e[a])
  }
  function $a(e, t) {
    js(""), J.splice(0, J.length);
    for (var a = 0;a < e.length;a++)e[a].index = a+1, J.push(e[a]);
    te.channel = 0, Ja(Pa), ns(), J[0] && ge && (ge.textContent = J[0].name), "player" === te.screen && "live" === te.playerMode && (Od(), Ad(J[0], !0)), t && t()
  }
  function Ga(e) {
    var t = va();
    if (!t || !t.length)return J.splice(0, J.length), Ja(Pa), ns(), void (e && e());
    js("Cargando canales de Addon…"), Xa(t, function(t) {
      $a(t, e)
    })
  }
  var _LIVE_CACHE_KEY = "jixen_live_cache_v1", _LIVE_CACHE_TTL = 6048e5, _liveCatsBusy = !1;
  function _loadLiveBootCache() {
    try {
      var e = localStorage.getItem(_LIVE_CACHE_KEY);
      if (!e)return!1;
      var t = JSON.parse(e);
      if (!t || !t.at || Date.now()-t.at >= _LIVE_CACHE_TTL || !Array.isArray(t.channels) || !t.channels.length)return!1;
      if (!J.length) {
        for (var a = 0;a < t.channels.length;a++) {
          var n = t.channels[a];
          n && J.push(n)
        }
        var r = re && re.liveChannel;
        if (r)for (var i = 0;i < J.length;i++)if (de(J[i]) === r) {
          te.channel = i, fe = !0;
          break
        }
        te.channel >= J.length && (te.channel = 0), wa = !0
      }
      return Array.isArray(t.categories) && t.categories.length && !ya.length && (ya = t.categories, Ca = !0, ba || (ba = ya[0])), !0
    } catch (e) {
      return!1
    }
  }
  function _saveLiveBootCache() {
    try {
      if (!J.length)return;
      for (var e = [], t = Math.min(J.length, 250), a = 0;a < t;a++) {
        var n = J[a];
        n && e.push({
          channelCode: n.channelCode || "", index: n.index || a+1, name: n.name || "", logo: n.logo || "", uhd: !!n.uhd, fav: !!n.fav, now: n.now || "En vivo"
        })
      }
      localStorage.setItem(_LIVE_CACHE_KEY, JSON.stringify({
        at: Date.now(), channels: e, categories: ya || []
      }))
    } catch (e) {}
  }
  function _fetchLiveCategoriesParallel() {
    Ca && ya.length || _liveCatsBusy || (_liveCatsBusy = !0, z("liveCategories", {}, function(e, t) {
      _liveCatsBusy = !1;var a = [];if (t && t.categories && t.categories.length)for (var n = 0;n < t.categories.length;n++) {
        var r = t.categories[n], i = r.name;"ChannelList" !== i && 76182 !== r.id || (i = "Todos"), a.push({
          id: r.id, name: i, code: r.code, isAddon: !1
        })
      } else a = ma.slice(); !function() {
        for (var e = 0;e < a.length;e++)if (a[e] && a[e].id === ga.id)return;a.push(ga)
      }(), a.push({
        id: "addons", name: "Addons M3U", isAddon: !0
      }), ya = a, Ca = !0, ba || (ba = ya[0]), Ql(), _renderLiveQuickCats(), J.length && _saveLiveBootCache()
    }))
  }

  /* === SECTION: LIVE TV CHANNELS & PREVIEW === */
  function Qa(e, t, a) {
    var n = e || 76182;
    if (a || !Sa || Ma !== n) {
      var r = ++xa;
      Ma = n, Sa = !0, wa = !!J.length, J.length || (te.channel = 0, Ja(Pa), ns()), Ca || _fetchLiveCategoriesParallel();
      var i = 1, o = !1, l = 0;
      !function e() {
        z("liveChannels", {
          columnId: n, pageNum: i, pageSize: 60
        }, function(a, s) {
          if (r === xa) {
            var d = s && s.channels ? s.channels: [];if (!a && d.length) {
              1 === i && J.splice(0, J.length);for (var c = {}, u = 0;u < J.length;u++)J[u] && J[u].channelCode && (c[J[u].channelCode] = !0);for (var p = 0;p < d.length;p++) {
                var f = d[p]; !f || f.channelCode && c[f.channelCode] || (f.channelCode && (c[f.channelCode] = !0), J.push(f))
              }
            } if (!a) {
              l = 0;var v = 1 === i, h = !(s && s.hasMore && d.length);wa = !0, !fe && function() {
                var e, t = re && re.liveChannel;if (!t)return!1;for (e = 0;e < J.length;e++)if (de(J[e]) === t)return te.channel = e, !0;return!1
              }() && (fe = !0), te.channel >= J.length && (te.channel = 0), (v || h) && (Ja(Pa), "player" === te.screen && te.channelsOpen && ns()), J[te.channel] && ge && (ge.textContent = J[te.channel].name), 76182 === n && (v || h) && J.length && _saveLiveBootCache(), "player" === te.screen && "live" === te.playerMode ? (v || h) && Od(): v && ja(J[te.channel])
            } if (o || (o = !0, t && t(a, s)), !a && s && s.hasMore && d.length)return i++, void setTimeout(e, 25);if (a && wa && l < 2)return l++, void setTimeout(e, 900);if (a && wa)return Ja(Pa), en("Lista incompleta: el portal no respondió. Vuelve a elegir la categoría."), void (Sa = !1);Sa = !1, a && !wa && setTimeout(function() {
              r === xa && Qa(n)
            }, 2500)
          }
        })
      }()
    }
  }
  function _createLiveListRow(p, d, s) {
    var f = a("div", "live-row focusable");
    f._channel = p;
    var v = a("div", "row-icon");
    J[p].logo && (v.style.backgroundImage = "url("+J[p].logo+")", v.style.backgroundSize = "contain", v.style.backgroundRepeat = "no-repeat", v.style.backgroundPosition = "center");
    var h = a("div", "row-play"), g = a("div", "row-name", J[p].name), m = !(!te.liveFavorites[de(J[p])] && !J[p].fav), y = a("button", "channel-star focusable"+(m ? " is-favorite": ""));
    return y.innerHTML = t(m), f.appendChild(v), f.appendChild(h), f.appendChild(g), f.appendChild(y), p === te.channel && f.classList.add("is-current"), f._activate = function(e) {
      return function() {
        te.channel === e ? Zs("live"): Ya(e, !0)
      }
    }(p), f._onMove = function(e, rowStar) {
      return function(dir) {
        if ("left" === dir) {
          var n = document.querySelector(".live-fast .f-all") || document.querySelector(".live-fast .fast-btn");
          return n ? (kt(n), !0): (tt[0] && kt(tt[0]), !0)
        }
        if ("up" === dir) {
          var r = (o = s.indexOf(e)) > 0 ? s[o-1]: -1, i = r >= 0 ? st[r]: null;
          if (r >= 0)return i || (Ja(!!d, r), i = st[r]), !i || (kt(i), !0);
          var fiEl = document.getElementById("live-filter-info");
          if (fiEl && wt(fiEl))return kt(fiEl), !0;
          var clEl = document.getElementById("live-filter-clear");
          return clEl && wt(clEl) ? (kt(clEl), !0): (!tt[0] || kt(tt[0]), !0)
        }
        if ("down" === dir) {
          var o, l = (o = s.indexOf(e)) < s.length-1 ? s[o+1]: -1, c = l >= 0 ? st[l]: null;
          if (l >= 0)return c || (Ja(!!d, l), c = st[l]), !c || (kt(c), !0);
          var u = document.querySelector(".live-fast .fast-btn");
          return!u || (kt(u), !0)
        }
        return"right" === dir && (kt(rowStar), !0)
      }
    }(p, y), y._channel = p, y._activate = function(e, starEl) {
      return function() {
        Ra(e, null), starEl = at.filter(function(item) {
          return item._channel === e
        })[0], starEl && kt(starEl.querySelector(".channel-star"))
      }
    }(p, y), y._onMove = function(e, rowEl) {
      return function(dir) {
        if ("left" === dir)return kt(rowEl), !0;
        if ("up" === dir || "down" === dir) {
          var n = s.indexOf(e), r = "up" === dir ? n-1: n+1, i = r >= 0 && r < s.length ? s[r]: -1, o = i >= 0 ? st[i]: null, l = o && o.querySelector(".channel-star");
          if (i >= 0)return l || (Ja(d, i), l = (o = st[i]) && o.querySelector(".channel-star")), !l || (kt(l), !0);
          if ("up" === dir) {
            var clBtn = document.getElementById("live-filter-clear");
            if (clBtn && wt(clBtn))return kt(clBtn), !0;
            var fiBtn = document.getElementById("live-filter-info");
            if (fiBtn && wt(fiBtn))return kt(fiBtn), !0;
            var c = document.querySelector(".live-fast .f-srch");
            return!c || (kt(c), !0)
          }
          return!0
        }
        return"right" === dir
      }
    }(p, f), f._magicActivate = function(e) {
      return function() {
        te.channel === e ? Zs("live"): Ya(e, !0)
      }
    }(p), Ht(f, f._magicActivate), Ht(y), f
  }
  function _expandLiveListOnScroll(el) {
    if (!el || el._winBusy || !el._liveWin)return;
    var w = el._liveWin;
    if (w.end < w.list.length && el.scrollTop+el.clientHeight >= el.scrollHeight-360) {
      el._winBusy = !0;
      var nextEnd = Math.min(w.list.length, w.end+24), frag = document.createDocumentFragment();
      for (var k = w.end;k < nextEnd;k++) {
        var p = w.list[k];
        if (st[p])continue;
        var row = _createLiveListRow(p, w.favOnly, w.list);
        frag.appendChild(row), st[p] = row, at.push(row)
      }
      el.appendChild(frag), w.end = nextEnd, el._winBusy = !1
    } else if (w.start > 0 && el.scrollTop <= 240) {
      el._winBusy = !0;
      var nextStart = Math.max(0, w.start-24), prevH = el.scrollHeight, pFrag = document.createDocumentFragment(), added = [];
      for (var j = nextStart;j < w.start;j++) {
        var chIdx = w.list[j];
        if (st[chIdx])continue;
        var pRow = _createLiveListRow(chIdx, w.favOnly, w.list);
        pFrag.appendChild(pRow), st[chIdx] = pRow, added.push(pRow)
      }
      el.insertBefore(pFrag, el.firstChild), at = added.concat(at), w.start = nextStart;
      var deltaH = el.scrollHeight-prevH;
      deltaH > 0 && (el.scrollTop += deltaH), el._winBusy = !1
    }
  }
  function Ja(e, n) {
    var i = te.focus, o = i && void 0 !== i._channel ? i._channel: -1, l = i && i.classList && i.classList.contains("channel-star");
    if (be)if (r(be), be._liveWin = null, at = [], st = {}, J.length) {
      var s = Za();
      e && (s = s.filter(function(e) {
        return!!te.liveFavorites[de(J[e])]
      }));
      _syncLiveFilterBar(s.length);
      if (!s.length) {
        var _empty = a("div", "live-list-status live-empty-state");
        _empty.appendChild(a("div", "live-empty-msg", qa ? 'Sin canales para "'+qa+'"': Pa ? "Aún no tienes canales favoritos aquí": "No se encontraron canales en esta categoría"));
        var _rst = a("button", "live-empty-reset focusable", "Mostrar todos los canales");
        _rst.type = "button", _rst._activate = function() {
          Ua(document.querySelector(".live-fast .f-all"))
        }, _rst._onMove = function(dir) {
          if ("left" === dir) {
            var fbEl = document.querySelector(".live-fast .f-all") || document.querySelector(".live-fast .fast-btn");
            return!fbEl || (kt(fbEl), !0)
          }
          if ("up" === dir) {
            var clEl = document.getElementById("live-filter-clear");
            return clEl && wt(clEl) ? (kt(clEl), !0): (!tt[0] || kt(tt[0]), !0)
          }
          return!0
        }, Ht(_rst), _empty.appendChild(_rst), be.appendChild(_empty);
        return
      }
      var d = !!e, centerPos = s.indexOf(null == n ? te.channel: n);
      centerPos < 0 && (centerPos = 0);
      var winStart = Math.max(0, centerPos-Math.floor(gt/2)), winEnd = Math.min(s.length, winStart+gt);
      winStart = Math.max(0, winEnd-gt), be._liveWin = {
        favOnly: d, list: s, start: winStart, end: winEnd
      };
      for (var u = winStart;u < winEnd;u++) {
        var p = s[u], f = _createLiveListRow(p, d, s);
        be.appendChild(f), st[p] = f, at.push(f)
      }
      if (J[te.channel] && ge && (ge.textContent = J[te.channel].name), Ka(), "home" === te.screen && o >= 0 && !wt(i)) {
        var b = at.filter(function(e) {
          return e._channel === o
        })[0];
        b && kt(l && b.querySelector(".channel-star") || b)
      }
    } else _syncLiveFilterBar(0), be.appendChild(a("div", "live-list-status", wa ? "No se encontraron canales": "Cargando canales…"))
  }
  function Ka() {
    if (at.length) {
      var e = at.filter(function(e) {
        return e._channel === te.channel
      })[0];
      if (e) {
        var t = 120*at.indexOf(e), a = Math.max(0, be.scrollHeight-be.clientHeight), n = be.scrollTop;
        t < n && (n = t), t+100.5 > n+be.clientHeight && (n = t+100.5-be.clientHeight), xt(be, null, Math.max(0, Math.min(a, n)), 180)
      }
    }
  }
  var _prevLiveCh = -1, _numBuf = "", _numTimer = null, _numOsd = null, _exitBackAt = 0, _nextEpState = null;
  function _findLiveIdx(e) {
    if (!(e >= 1))return-1;
    for (var t = 0;t < J.length;t++)if ((J[t].index || t+1) === e)return t;
    return e <= J.length ? e-1: -1
  }
  function _liveRecall() {
    var e = -1;
    if ("number" == typeof _prevLiveCh && _prevLiveCh >= 0 && _prevLiveCh < J.length && _prevLiveCh !== te.channel)e = _prevLiveCh;
    else for (var t = re && re.recentChannels || [], a = 0;a < t.length && e < 0;a++)for (var n = 0;n < J.length;n++)if (de(J[n]) === t[a] && n !== te.channel) {
      e = n;
      break
    }
    if (e >= 0) {
      if (Ya(e, !0), "home" === te.screen && 0 === te.tab) {
        var r = st[e] || at.filter(function(t) {
          return t._channel === e
        })[0];
        r && kt(r), Ka()
      }
      en("Último canal: "+(J[e] && J[e].name || ""))
    } else en("No hay canal anterior")
  }
  function _aspectLabel(e) {
    return"cover" === e ? "Completa": "16-9" === e ? "16:9": "4-3" === e ? "4:3": "Normal"
  }
  function _cycleLiveAspect() {
    var e = ["contain", "cover", "16-9", "4-3"], t = e[(e.indexOf(Zi)+1)%e.length];
    _l(t, !0), en("Formato: "+_aspectLabel(t))
  }
  function _syncLiveQualityBadge() {
    if (Pe) {
      var e = Pe.querySelector(".pi-clock");
      if (e) {
        var t = new Date, a = t.getHours(), n = a >= 12 ? "PM": "AM";
        0 == (a %= 12) && (a = 12), e.textContent = a+":"+s(t.getMinutes())+" "+n
      }
      var r = Pe.querySelector(".pi-scale");
      r && (r.textContent = _aspectLabel(Zi));
      var i = Pe.querySelector(".pi-quality");
      if (i) {
        var o = window.__jixenSeamlessLive && _a ? _a: Ve, l = o && Number(o.videoHeight) || 0;
        i.textContent = l >= 2e3 ? "4K": l >= 1e3 ? "1080p": l >= 700 ? "720p": l > 0 ? "SD": J[te.channel] && J[te.channel].uhd ? "4K": "HD"
      }
      Pd()
    }
  }
  function _liveNumClear() {
    _numTimer && (clearTimeout(_numTimer), _numTimer = null), _numBuf = "", _numOsd && _numOsd.classList.remove("is-active")
  }
  function _liveNumCommit() {
    var e = parseInt(_numBuf, 10);
    if (_liveNumClear(), e >= 1) {
      var t = _findLiveIdx(e);
      if (t >= 0) {
        if (Ya(t, !0), "home" === te.screen && 0 === te.tab) {
          var a = st[t] || at.filter(function(e) {
            return e._channel === t
          })[0];
          a && kt(a), Ka()
        }
      } else en("Canal "+e+" no encontrado")
    }
  }
  function _liveNumPush(e) {
    if ("0" === e && !_numBuf)return _liveRecall();
    _numBuf.length >= 4 && (_numBuf = _numBuf.slice(1)), _numBuf += e, _numOsd || ((_numOsd = a("div", "live-num-osd")).id = "live-num-osd", (n("app") || document.body).appendChild(_numOsd));
    var t = parseInt(_numBuf, 10), r = _findLiveIdx(t), i = r >= 0 && J[r] ? J[r].name || "": "Sin coincidencia";
    _numOsd.innerHTML = '<div class="lno-num">CH '+_esc(_numBuf)+'</div><div class="lno-name"></div>';
    var o = _numOsd.querySelector(".lno-name");
    o && (o.textContent = i), _numOsd.classList.add("is-active"), _numTimer && clearTimeout(_numTimer), _numTimer = setTimeout(_liveNumCommit, 1250)
  }
  function _cancelNextEpCountdown() {
    _nextEpState && (_nextEpState.timer && clearInterval(_nextEpState.timer), _nextEpState.el && _nextEpState.el.parentNode && _nextEpState.el.parentNode.removeChild(_nextEpState.el), _nextEpState = null, "player" === te.screen && Oe && wt(Oe) && kt(Oe))
  }
  function _showNextEpCountdown(e, t, r) {
    _cancelNextEpCountdown();
    var i = a("div", "next-ep-countdown is-active");
    i.id = "next-ep-countdown";
    var o = t && (t.title || t.name) || (t && t.number ? "Capítulo "+t.number: "Siguiente episodio"), l = 6;
    i.appendChild(a("div", "nec-title", "Siguiente episodio")), i.appendChild(a("div", "nec-ep", (e && e.title ? e.title+" · ": "")+o));
    var s = a("div", "nec-timer", "Reproduciendo en "+l+" s…");
    i.appendChild(s);
    var d = a("div", "nec-actions"), c = a("button", "nec-btn nec-play focusable", "Ver ahora (OK)"), u = a("button", "nec-btn nec-cancel focusable", "Cancelar");
    function p() {
      var e = r;
      _cancelNextEpCountdown(), e && e()
    }
    c._activate = p, c._onMove = function(e) {
      return"right" === e && (kt(u), !0)
    }, u._activate = function() {
      _cancelNextEpCountdown()
    }, u._onMove = function(e) {
      return"left" === e && (kt(c), !0)
    }, Ht(c, p), Ht(u, u._activate), d.appendChild(c), d.appendChild(u), i.appendChild(d), (n("screen-player") || document.body).appendChild(i), _nextEpState = {
      el: i, sec: l, confirm: p, timer: setInterval(function() {
        if (_nextEpState)return--_nextEpState.sec <= 0 ? void p(): void (s.textContent = "Reproduciendo en "+_nextEpState.sec+" s…")
      }, 1e3)
    }, kt(c)
  }
  function Ya(e, t) {
    e < 0 && (e = 0), e > J.length-1 && (e = J.length-1), "number" == typeof te.channel && te.channel >= 0 && te.channel !== e && (_prevLiveCh = te.channel), te.channel = e, "home" === te.screen && 0 === te.tab && Ja(Pa, e);
    for (var a = 0;a < at.length;a++)at[a].classList.toggle("is-current", at[a]._channel === e);
    J[e] && ge && (ge.textContent = J[e].name), Ka(), "player" === te.screen ? (Oe && Od(), "live" === te.playerMode && Ad(J[e], !!t)): "home" === te.screen && 0 === te.tab && ja(J[e])
  }
  function Za() {
    for (var e = [], t = 0;t < J.length;t++)ue(J[t]) && e.push(t);
    return e
  }
  function en(e) {
    var t = n("app-toast");
    t || ((t = a("div", "app-toast")).id = "app-toast", (n("app") || document.body).appendChild(t)), t.textContent = e, t.style.display = "block", t.style.opacity = "1", en._timer && clearTimeout(en._timer), en._timer = setTimeout(function() {
      t.style.opacity = "0", setTimeout(function() {
        t.style.display = "none"
      }, 300)
    }, 3200)
  }
  function tn(e) {
    Aa = e || {}, Ia = !0;
    var t = n("dialog-update");
    if (t) {
      t.classList.add("is-active");
      var i = n("du-title");
      i && (i.textContent = "Nueva versión disponible");
      var o = n("du-version-subtitle");
      o && (o.textContent = "Versión "+(e.latestVersion || "")+(e.releaseDate ? " ("+e.releaseDate+")": ""));
      var l = n("du-changelog");
      l && (l.textContent = e.changelog || "Mejoras de estabilidad, rendimiento y optimizaciones de catálogo.");
      var s = n("du-status-container");
      s && (s.style.display = "none");
      var d = n("du-footer-actions");
      if (d) {
        r(d);
        var c = a("button", "du-btn du-btn-primary focusable", "Actualizar ahora");
        c.id = "du-btn-update", c._activate = function() {
          !function() {
            if (Aa && Aa.ipkUrl) {
              Oa = !0;
              var e = n("du-status-container");
              e && (e.style.display = "block");
              var t = n("du-progress-bar"), i = n("du-status-text"), o = n("du-status-subtext"), l = n("du-footer-actions");
              l && r(l), t && (t.style.width = "4%"), i && (i.textContent = "Iniciando descarga..."), o && (o.textContent = "Por favor no apagues la TV ni salgas de la aplicación.");
              if (i && (i.textContent = "Sincronización automática activa"), Oa = !1, l) {
                var d = a("button", "du-btn du-btn-secondary focusable", "Cerrar");
                d._activate = function() {
                  an()
                }, l.appendChild(d), kt(d)
              }
            }
          }()
        };
        var u = a("button", "du-btn du-btn-secondary focusable", "Más tarde");
        u.id = "du-btn-later", u._activate = function() {
          Na = !0, an()
        }, d.appendChild(c), d.appendChild(u), window.DialogManager ? window.DialogManager.open("updateDialog", t, {
          returnFocus: te.focus, initialFocus: c, canClose: function() {
            return!Oa
          }, fallbackFocus: function() {
            if ("home" === te.screen) {
              var e = document.querySelector(".home-tab.is-selected");return e && wt(e) ? e: firstFocusable()
            } if ("settings" === te.screen) {
              var t = document.querySelector(".settings-item.is-selected");return t && wt(t) ? t: firstFocusable()
            } return null
          }, onClose: function() {
            Ia = !1, t && t.classList.remove("is-active")
          }
        }): kt(c)
      }
    }
  }
  function an(e) {
    if (window.DialogManager && window.DialogManager.isOpen("updateDialog"))window.DialogManager.close("updateDialog", !!e);
    else {
      Ia = !1;
      var t = n("dialog-update");
      if (t && t.classList.remove("is-active"), !e)if ("home" === te.screen) {
        var a = document.querySelector(".home-tab.is-selected");
        if (a)kt(a);
        else {
          var r = firstFocusable();
          r && kt(r)
        }
      } else if ("settings" === te.screen) {
        var i = document.querySelector(".settings-item.is-selected");
        if (i)kt(i);
        else {
          var o = firstFocusable();
          o && kt(o)
        }
      }
    }
  }
  var nn = "jixen_notice_v1", rn = 0;
  function on() {
    try {
      return!!localStorage.getItem(nn)
    } catch (e) {
      return!1
    }
  }
  function ln() {}
  function sn() {}
  var dn = "jixen_donations_notice_v1", cn = 0;
  function un() {}
  function pn() {}
  function fn() {}
  function vn() {}
  var hn = ["https://raw.githubusercontent.com/BryanFloresAvila/xuper-tizen-tv/main/version.json", "https://cdn.jsdelivr.net/gh/BryanFloresAvila/xuper-tizen-tv@main/version.json"];
  function gn(e) {
    for (var t = String(e || "").replace(/^[^\d]*/, "").split("."), a = [], n = 0;n < t.length;n++)a.push(parseInt(t[n], 10) || 0);
    return a
  }
  function mn(e, t) {
    for (var a = gn(e), n = gn(t), r = Math.max(a.length, n.length), i = 0;i < r;i++) {
      var o = a[i] || 0, l = n[i] || 0;
      if (o !== l)return o > l ? 1: -1
    }
    return 0
  }
  function yn(e, t) {
    if (e >= hn.length)return t("No se pudo consultar el servidor de actualizaciones");
    var a = new XMLHttpRequest, n = !1, r = setTimeout(function() {
      if (!n) {
        n = !0;try {
          a.abort()
        } catch (e) {} yn(e+1, t)
      }
    }, 12e3);
    function i() {
      n || (n = !0, clearTimeout(r), yn(e+1, t))
    }
    try {
      a.open("GET", hn[e]+"?t="+Date.now(), !0), a.onreadystatechange = function() {
        if (4 === a.readyState)if (a.status < 200 || a.status >= 300)i();
        else {
          var e;
          try {
            e = JSON.parse(a.responseText)
          } catch (e) {
            return void i()
          }
          e && e.version ? n || (n = !0, clearTimeout(r), t(null, e)): i()
        }
      }, a.onerror = i, a.ontimeout = i, a.send(null)
    } catch (e) {
      i()
    }
  }
  function bn(e, t) {
    yn(0, function(a, n) {
      if (a)return t(a);var r = n.version || "0.0.0";t(null, {
        updateAvailable: mn(r, e) > 0, currentVersion: e, latestVersion: r, ipkUrl: n.ipkUrl || "", changelog: n.changelog || "", releaseDate: n.releaseDate || "", viaFallback: !0
      })
    })
  }
  function Cn(t, a) {
    var n = e;
    function r(e) {
      a && a(null, e), e && e.updateAvailable ? t && Na || tn(e): t || en("Tienes la versión más reciente (v"+n+")")
    }
    z("checkUpdate", {
      currentVersion: n
    }, function(e, i) {
      if (!e)return r(i);/denied|permission|not permitted|method|not exist|no existe|unknown|módulo|modulo|no carg|no disponible|no está disponible/i.test(String(e || "")) ? bn(n, function(n, i) {
        if (!n && i)return r(i);a && a(e, null), t || en("El módulo de actualizaciones necesita reiniciarse: desenchufa la TV 30 segundos y vuelve a intentarlo.")
      }): (a && a(e, null), t || en("No se pudo comprobar actualizaciones: "+e))
    }, 15e3)
  }
  function wn(e) {
    Da = !0;
    var t = n("dialog-addons");
    if (t) {
      var a = e || te.focus;
      t.classList.add("is-active"), En();
      var r = n("da-btn-write-url") || n("da-custom-url") || t.querySelector(".focusable");
      window.DialogManager ? window.DialogManager.open("addons", t, {
        returnFocus: a, initialFocus: r, fallbackFocus: function() {
          if (te.channelsOpen && qe) {
            var e = qe.querySelector("#pc-btn-addons");if (e && wt(e))return e;if (Oe && wt(Oe))return Oe
          } return null
        }, onClose: function() {
          Da = !1, t && t.classList.remove("is-active")
        }
      }): r && kt(r)
    }
  }
  function Sn() {
    if (window.DialogManager && window.DialogManager.isOpen("addons"))window.DialogManager.close("addons");
    else {
      Da = !1;
      var e = n("dialog-addons");
      if (e && (e.classList.remove("is-active"), te.channelsOpen))kt((qe ? qe.querySelector("#pc-btn-addons"): null) || Oe)
    }
  }
  window.openAddonsDialog = wn, window.closeAddonsDialog = Sn;
  var xn = "", Mn = null, _n = null;
  function kn() {
    var e = n("url-kb-input");
    e && (e.value = xn)
  }
  function Tn(e, t) {
    if (xn = e || "", Mn = t, _n = n("dialog-url-kb"), function() {
      var e = n("url-kb-grid");if (e && !(e.children.length > 0)) {
        for (var t = [["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "_"], ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p", "/", ":"], ["a", "s", "d", "f", "g", "h", "j", "k", "l", ".", "?", "="], ["z", "x", "c", "v", "b", "n", "m", "@", "#", "&", "%", "+"], [{
          label: "https://", val: "https://"
        }, {
          label: "http://", val: "http://"
        }, {
          label: ".m3u8", val: ".m3u8"
        }, {
          label: ".m3u", val: ".m3u"
        }, {
          label: ".com", val: ".com"
        }, {
          label: "Espacio", val: " ", cls: "url-kb-key-space"
        }, {
          label: "Borrar", action: "backspace", cls: "url-kb-key-del"
        }, {
          label: "Listo", action: "save", cls: "url-kb-key-done"
        }]], r = 0;r < t.length;r++) {
          for (var i = a("div", "url-kb-row"), o = 0;o < t[r].length;o++) {
            var l = t[r][o], s = "object" == typeof l, d = s ? l.label: l, c = s ? l.val: l, u = s ? l.action: null, p = a("button", "url-kb-key focusable"+(s && l.cls ? " "+l.cls: ""), d); (function(e, t) {
              p._activate = function() {
                "backspace" === t ? xn.length > 0 && (xn = xn.slice(0, -1), kn()): "save" === t ? Ln(!0): e && (xn += e, kn())
              }, Ht(p)
            })(c, u), i.appendChild(p)
          } e.appendChild(i)
        } var f = n("url-kb-btn-backspace");f && (f._activate = function() {
          xn.length > 0 && (xn = xn.slice(0, -1), kn())
        }, Ht(f));var v = n("url-kb-btn-clear");v && (v._activate = function() {
          xn = "", kn()
        }, Ht(v));var h = n("url-kb-btn-save");h && (h._activate = function() {
          Ln(!0)
        }, Ht(h));var g = n("url-kb-btn-cancel");g && (g._activate = function() {
          Ln(!1)
        }, Ht(g))
      }
    }(), kn(), _n) {
      _n.classList.add("is-active");
      var r = _n.querySelector(".url-kb-key");
      window.DialogManager ? window.DialogManager.open("urlKeyboard", _n, {
        returnFocus: te.focus, initialFocus: r, onClose: function() {
          _n && _n.classList.remove("is-active")
        }
      }): r && kt(r)
    }
  }
  function Ln(e) {
    if (e && Mn && Mn(xn), window.DialogManager && window.DialogManager.isOpen("urlKeyboard"))window.DialogManager.close("urlKeyboard");
    else if (_n) {
      _n.classList.remove("is-active");
      var t = n("da-custom-url");
      t && kt(t)
    }
  }
  function En() {
    for (var e = n("da-presets-list"), t = n("da-installed-list"), i = va(), o = {}, l = 0;l < i.length;l++)o[i[l].id || i[l].url] = !0;
    if (e) {
      r(e);
      for (var s = 0;s < pa.length;s++)(function(t) {
        var n = a("div", "da-preset-item"), r = a("div", "da-preset-info");r.appendChild(a("div", "da-preset-name", t.name)), r.appendChild(a("div", "da-preset-desc", t.desc)), n.appendChild(r);var i = !!o[t.id || t.url], l = a("button", "da-preset-btn focusable"+(i ? " is-installed": ""), i ? "Instalado": "+ Instalar");l._activate = function() {
          i || (l.textContent = "Instalando…", Dn(t, function(e, t) {
            e ? (l.textContent = "Error", setTimeout(function() {
              l.textContent = "+ Instalar"
            }, 2e3)): (En(), ba && ba.isAddon && Ga())
          }))
        }, Ht(l), n.appendChild(l), e.appendChild(n)
      })(pa[s])
    }
    if (t)if (r(t), i.length)for (var d = 0;d < i.length;d++)(function(e, n) {
      var r = a("div", "da-installed-item"), o = a("div", "da-installed-info"), l = a("div", "da-preset-name", e.name), s = a("div", "da-preset-desc", (e.count ? e.count+" canales • ": "")+(e.url || "lista curada"));o.appendChild(l), o.appendChild(s), r.appendChild(o);var d = a("button", "da-del-btn focusable", "Eliminar");d._activate = function() {
        i.splice(n, 1), ha(i), En(), ba && ba.isAddon && Ga()
      }, Ht(d), r.appendChild(d), t.appendChild(r)
    })(i[d], d);
    else t.appendChild(a("div", "da-installed-empty", "No hay addons personalizados instalados aún. Instala una lista recomendada arriba o escribe una URL."));
    var c = n("da-custom-url"), u = n("da-btn-write-url"), p = function() {
      Tn(c && c.value || "", function(e) {
        c && (c.value = e);var t = n("da-btn-add-custom");t && kt(t)
      })
    };
    c && (c._activate = p, Ht(c)), u && (u._activate = p, Ht(u));
    var f = n("da-btn-add-custom");
    f && (f._activate = function() {
      var e = n("da-custom-url"), t = e ? (e.value || "").trim(): "";t && /^https?:\/\//i.test(t) ? (f.textContent = "Descargando…", Dn({
        id: "custom_"+Date.now(), name: "Lista Personalizada", url: t
      }, function(t, a) {
        f.textContent = "Agregar", t ? alert("No se pudo cargar la lista M3U: "+t): (e && (e.value = ""), En(), ba && ba.isAddon && Ga())
      })): alert("Por favor introduce una URL válida (http:// o https://)")
    }, Ht(f));
    var v = n("da-btn-exit");
    v && (v._activate = function() {
      Sn()
    }, Ht(v))
  }
  function Dn(e, t) {
    var a = ua(e);
    if (a && a.length) {
      var n, r = va(), i = !1;
      for (n = 0;n < r.length;n++)if (r[n] && (r[n].id === e.id || e.url && r[n].url === e.url)) {
        r[n] = {
          id: e.id || r[n].id, name: e.name || r[n].name, desc: e.desc || r[n].desc || "", channels: e.channels, count: a.length
        }, i = !0;
        break
      }
      return i || r.push({
        id: e.id || "addon_"+Date.now(), name: e.name || "Lista M3U", desc: e.desc || "", channels: e.channels, count: a.length
      }), ha(r), void (t && t(null, a.length))
    }
    z("fetchM3u", {
      url: e.url
    }, function(a, n) {
      var r = n && n.channels ? fa(e, n.channels): [];if (!a && r.length) {
        for (var i = va(), o = !1, l = 0;l < i.length;l++)if (i[l].url === e.url) {
          i[l].count = r.length, e.filter && (i[l].filter = e.filter), o = !0;break
        } o || i.push({
          id: e.id || "addon_"+Date.now(), name: e.name || "Lista M3U", url: e.url, count: r.length, filter: e.filter || ""
        }), ha(i), t && t(null, r.length)
      } else t && t(a || "No se encontraron canales en la lista")
    })
  }
  window.openUrlKeyboard = Tn, window.closeUrlKeyboard = Ln;
  var In = {
    bigW: 898, bigH: 494, bigY: 20, smallW: 438, smallH: 220, smallY: 532, bigX: [48, 974], smallX: [48, 510, 972, 1434]
  };
  function An(e, t, n, r, o, l) {
    l = l || {};
    var s = a("div", "bento focusable");
    i(s, t, n, r, o);
    var d = e ? e.landscape || e.poster: "";
    if (d) {
      var c = a("img", "bento-img");
      c.setAttribute("data-poster-src", d), la(c, s, e, !1), s.appendChild(c)
    }
    return l.shade && s.appendChild(a("div", "bento-shade")), l.title && e && s.appendChild(a("div", "bento-title", e.title)), l.badge && s.appendChild(a("div", "bento-badge", l.badge)), s._item = e, e && (s._activate = function() {
      sr(e)
    }), aa(), s
  }
  function Nn(e, t, n, r) {
    var o = a("div", "bento-dots");
    i(o, e, t, 21+40*Math.max(0, n-1), 11);
    for (var l = 0;l < n;l++)o.appendChild(a("span", "bento-dot"+(l === r ? " is-active": "")));
    return o
  }
  function On(e, t, a) {
    a = a || {};
    var n = t.length ? t: u;
    if (n.length) {
      var r, i = null;
      for (r = 0;r < 2;r++) {
        var o = An(n[r%n.length], In.bigX[r], In.bigY, In.bigW, In.bigH, {
          shade: !1 !== a.shade, title: a.titles
        });
        0 === r && (i = o), e.appendChild(o)
      }
      for (r = 0;r < 4;r++)e.appendChild(An(n[(r+2)%n.length], In.smallX[r], In.smallY, In.smallW, In.smallH, {
        shade: !0, title: !0
      }));
      var l = a.dots ? Nn(848, 504, a.dots, 0): null;
      if (l && e.appendChild(l), a.dots && a.dots > 1 && i) {
        var s = function(e, t) {
          var a, n = {}, r = t || [];
          for (a = 0;a < r.length;a++) {
            var i = r[a];
            i && i.id && (n[String(i.id)] = !0)
          }
          var o = [], l = e || [];
          for (a = 0;a < l.length;a++) {
            var s = l[a];
            s && s.id && (n[String(s.id)] || o.push(s))
          }
          return o
        }(a.pool && a.pool.length >= a.dots ? a.pool: n, n);
        if (s.length < 2)return void (l && (l.style.display = "none"));
        var d = l ? l.querySelectorAll(".bento-dot"): [], c = 0, p = setInterval(function() {
          if (document.body.contains(e) && document.body.contains(i)) {
            c = (c+1)%a.dots;for (var t = 0;t < d.length;t++)d[t].classList.toggle("is-active", t === c);var n = s[c%s.length];if (n) {
              i._item = n, i._activate = function() {
                sr(n)
              };var r = i.querySelector(".bento-img"), o = n.landscape || n.poster || "";r && o && (r.src = o, r.style.display = "");var l = i.querySelector(".bento-title");l && n.title && (l.textContent = n.title)
            }
          } else clearInterval(p)
        }, 5e3)
      }
    }
  }
  function Pn(e) {
    if (!e)return!1;
    var t = d(e.row || ""), a = d(e.title || e.alias || ""), n = d((e.genres || []).join(" "));
    return-1 !== t.indexOf("novela") || -1 !== t.indexOf("telenovela") || -1 !== t.indexOf("turquia") || -1 !== t.indexOf("turca") || -1 !== t.indexOf("corean") || -1 !== t.indexOf("korea") || -1 !== t.indexOf("vida familiar") || -1 !== t.indexOf("romantico") || -1 !== n.indexOf("telenovela") || -1 !== n.indexOf("soap") || -1 !== a.indexOf("betty") || -1 !== a.indexOf("gavilanes") || -1 !== a.indexOf("senorita polvora") || -1 !== a.indexOf("la promesa") || -1 !== a.indexOf("valle salvaje") || -1 !== a.indexOf("diomedes")
  }
  var qn = /naruto|boruto|shippuden|dragon ball|one piece|bleach|shingeki|titan|kimetsu|demon slayer|jujutsu|kaisen|hero academia|boku no hero|death note|hunter x hunter|chainsaw|evangelion|evangerion|spy x family|solo leveling|frieren|dan da dan|dandadan|kaiju|pokemon|digimon|sailor moon|inuyasha|haikyuu|sword art|slime|doraemon|saint seiya|seinto seiya|caballeros del zodiaco|yu-gi-oh|fullmetal|kaguya|fairy tail|black clover|tokyo ghoul|tokyo revengers|re:zero|dr. stone|vinland|helluva|hasbin|gurren|kusuriya|kuroshitsuji|ao no hako|tensei|sasaki|hyouken|hotel inhumans|tsuihou|link click|overgeared|youjo senk|smiling friends|dinosaucers|jayce|centurions|gen: lock|shin seiki/i, Fn = /mickey|dasher|duggee|curious george|incredibles|tinker bell|hermanastras|gungo/i;
  function Vn(e) {
    if (!e)return!1;
    var t = d(e.title || e.alias || "");
    if (Fn.test(t))return!1;
    if (-1 !== t.indexOf("sirenita") || -1 !== t.indexOf("spider-man") || -1 !== t.indexOf("tadeo"))return!1;
    var a = d(e.category || ""), n = d(e.row || ""), r = d((e.genres || []).join(" "));
    return-1 !== a.indexOf("anime") || -1 !== n.indexOf("anime") || -1 !== n.indexOf("dragon ball") || -1 !== r.indexOf("anime") || !!qn.test(t)
  }
  var Rn = /bebefinn|cocomelon|dbillions|cancion|infantil|nursery|pocoyo|plim plim|masha|baby|diana and roma|blippi|chuchu|paw patrol|patrulla canina|bluey|dora la exploradora|cleo y cuquin|cantajuego|toy cantando|gallina pintadita|pj masks|heroes en pijamas|thomas|looney tunes|scooby|mickey|supergatinhos|supergatitos|puppy dog pals|star vs|bob esponja|duggee|ninjago|gumball|fresh beat|tiro loco|mision disfraz|pingu|ozzy|princesa valiente|capitan calzoncillos|hotel transilvania|paranorman|coraline|los invencibles|tadeo|spidey|peppa/i;
  function Bn(e) {
    if (!e)return!1;
    if (Vn(e))return!1;
    var t = d(e.category || ""), a = d(e.row || ""), n = d((e.genres || []).join(" ")), r = d(e.title || e.alias || "");
    return-1 !== t.indexOf("infantil") || -1 !== a.indexOf("kids") || -1 !== a.indexOf("mickey") || -1 !== a.indexOf("ninos") || -1 !== a.indexOf("animacion clasica") || -1 !== a.indexOf("pelicula de animacion") || -1 !== a.indexOf("serie de animacion") || -1 !== a.indexOf("en familia") || (-1 !== n.indexOf("cartoon") || (-1 !== n.indexOf("family") && -1 !== n.indexOf("animation") || !!Rn.test(r)))
  }
  function Hn(e) {
    if (!e)return!1;
    var t = d(e.category || ""), a = d(e.kind || ""), n = d(e.type || ""), r = d(e.row || ""), i = d(e.title || e.alias || "");
    if (!(-1 !== t.indexOf("serie") || "serie" === a || "teleplay" === n || Boolean(e.seasons && e.seasons.length)))return!1;
    if (Pn(e))return!1;
    if (Vn(e))return!1;
    if (-1 !== r.indexOf("disney") || -1 !== r.indexOf("netflix") || -1 !== r.indexOf("hbo") || -1 !== r.indexOf("prime") || -1 !== r.indexOf("apple") || -1 !== r.indexOf("paramount")) {
      if (/bebefinn|cocomelon|dbillions|cancion|nursery/i.test(i))return!1
    } else {
      if (Bn(e))return!1;
      var o = d((e.genres || []).join(" "));
      if (-1 !== o.indexOf("animation") || -1 !== o.indexOf("cartoon"))return!1
    }
    return!0
  }
  function Un(e) {
    var t, a = [], n = {};
    if (!e)return u;
    var r = d(e);
    if ("serie" === r || "series" === r) {
      for (t = 0;t < u.length;t++)u[t] && u[t].id && !n[u[t].id] && Hn(u[t]) && (n[u[t].id] = !0, a.push(u[t]));
      return a.length ? a: u
    }
    if ("infantil" === r || "kids" === r) {
      for (t = 0;t < u.length;t++)u[t] && u[t].id && !n[u[t].id] && Bn(u[t]) && (n[u[t].id] = !0, a.push(u[t]));
      return a.length ? a: u
    }
    if ("anime" === r) {
      for (t = 0;t < u.length;t++)u[t] && u[t].id && !n[u[t].id] && Vn(u[t]) && (n[u[t].id] = !0, a.push(u[t]));
      return a.length ? a: u
    }
    if ("novela" === r || "novelas" === r || "telenovela" === r) {
      for (t = 0;t < u.length;t++)u[t] && u[t].id && !n[u[t].id] && Pn(u[t]) && (n[u[t].id] = !0, a.push(u[t]));
      return a.length ? a: u
    }
    if ("pelicula" === r || "peliculas" === r || "movie" === r) {
      for (t = 0;t < u.length;t++)if (u[t] && u[t].id && !n[u[t].id]) {
        var i = d(u[t].category || ""), o = d(u[t].kind || ""), l = d(u[t].type || "");
        -1 === i.indexOf("pelicula") && "pelicula" !== o && "movie" !== l || Pn(u[t]) || (n[u[t].id] = !0, a.push(u[t]))
      }
      return a.length ? a: u
    }
    for (t = 0;t < u.length;t++)u[t] && u[t].id && !n[u[t].id] && (-1 !== d(u[t].category || "").split(",").indexOf(r) || u[t].kind && -1 !== d(u[t].kind).indexOf(r)) && (n[u[t].id] = !0, a.push(u[t]));
    return a.length ? a: u
  }
  function zn(e, t, n, r, o, l, s) {
    if (!t || !t.length)return n;
    var d = n || 772, c = a("div", "kids-subtitle", r || "Catálogo");
    i(c, 48, d, 1824, 40), e.appendChild(c), d += 54;
    var u, p, f = a("div", "catalog-rail scrollable");
    i(f, 48, d, 1824, 380), e.appendChild(f), f.style.width = "1824px", f.style.height = "380px", f.style.position = "absolute", f.style.overflowX = "auto", f.style.overflowY = "hidden", f.style.whiteSpace = "nowrap", f.style.scrollbarWidth = "none", f.style.webkitOverflowScrolling = "touch", f.classList.add("catalog-rail"), f.style.minWidth = "1824px", t.length <= 4 && f.classList.add("is-short-rail");
    var v = t.length > 10 || !(!o || !o.query), h = Math.min(t.length, 10)+(v ? 1: 0), g = function(e, t) {
      if (t) {
        var a = t.offsetLeft || 0, n = t.offsetWidth || 244, r = e.clientWidth || 1824, i = e.scrollLeft || 0, o = i;
        a < i+38 ? o = Math.max(0, a-38): a+n > i+r-38 && (o = Math.max(0, a+n-r+38)), o !== i && xt(e, o, null, 200)
      }
    }, m = function(e, t) {
      g(e, t), kt(t)
    }, y = function(e, t) {
      return function(a) {
        if ("right" === a) {
          if (t < h-1 && e.children[t+1])return m(e, e.children[t+1]), !0;
          if (e.children[0])return e.scrollLeft = 0, xt(e, 0, null, 240), m(e, e.children[0]), !0
        } else if ("left" === a) {
          if (t > 0 && e.children[t-1])return m(e, e.children[t-1]), !0;
          if (tt && tt[te.tab])return kt(tt[te.tab]), !0
        }
        return!1
      }
    };
    for (u = Math.min(t.length, 10), p = 0;p < u;p++) {
      var b = da(t[p], 264*p, 0, 244, 360, {
        gold: !0
      });
      b._onMove = y(f, p), b._onFocus = function(e, t) {
        return function() {
          g(e, t)
        }
      }(f, b), f.appendChild(b)
    }
    if (v) {
      var C = a("div", "poster gold focusable see-more");
      i(C, 264*u, 0, 244, 360), C.appendChild(a("div", "see-more-dots", "···")), C.appendChild(a("div", "see-more-label", "Ver más")), C.appendChild(a("div", "see-more-count", o && o.query ? "Explorar catálogo": t.length+" títulos")), C._activate = function() {
        rr(r, t, o, l, s)
      }, C._onMove = y(f, u), C._onFocus = function() {
        g(f, C)
      }, f.appendChild(C)
    }
    return d+360+35
  }
  function jn(e, t, n) {
    if (!t || !t.length)return n;
    for (var r = [], o = 0;o < t.length && r.length < 10;o++) {
      var l = t[o];
      l && l.id && (l.position >= 5 || l.duration > 0) && r.push(l)
    }
    if (!r.length)return n;
    var s = n || 772, d = a("div", "kids-subtitle", "Continuar viendo");
    i(d, 48, s, 1824, 40), e.appendChild(d), s += 54;
    var c = a("div", "catalog-rail scrollable");
    i(c, 48, s, 1824, 380), e.appendChild(c), c.style.width = "1824px", c.style.height = "380px", c.style.position = "absolute", c.style.overflowX = "auto", c.style.overflowY = "hidden", c.style.whiteSpace = "nowrap", c.style.scrollbarWidth = "none", c.style.webkitOverflowScrolling = "touch", c.classList.add("catalog-rail"), c.style.minWidth = "1824px", r.length <= 4 && c.classList.add("is-short-rail");
    for (var u = t.length > 10, p = r.length+(u ? 1: 0), f = function(e, t) {
      if (t) {
        var a = t.offsetLeft || 0, n = t.offsetWidth || 244, r = e.clientWidth || 1824, i = e.scrollLeft || 0, o = i;a < i+38 ? o = Math.max(0, a-38): a+n > i+r-38 && (o = Math.max(0, a+n-r+38)), o !== i && xt(e, o, null, 200)
      }
    }, v = function(e, t) {
      f(e, t), kt(t)
    }, h = function(e, t) {
      return function(a) {
        if ("right" === a) {
          if (t < p-1 && e.children[t+1])return v(e, e.children[t+1]), !0;if (e.children[0])return e.scrollLeft = 0, xt(e, 0, null, 240), v(e, e.children[0]), !0
        } else if ("left" === a) {
          if (t > 0 && e.children[t-1])return v(e, e.children[t-1]), !0;if (tt && tt[te.tab])return kt(tt[te.tab]), !0
        } return!1
      }
    }, g = 0;g < r.length;g++) {
      var m = r[g], y = a("div", "poster gold focusable history-rail-card");
      if (i(y, 264*g, 0, 244, 360), m.poster) {
        var b = a("img", "p-img");
        b.setAttribute("data-poster-src", m.poster), la(b, y, m, !1), y.appendChild(b)
      }
      y.appendChild(a("div", "p-shade"));
      var C = m.title || "Contenido";
      y.appendChild(a("div", "p-title", C));
      var w = 0;
      m.duration > 0 && m.position > 0 ? w = Math.min(100, Math.max(5, Math.round(m.position/m.duration*100))): m.position > 0 && (w = 25);
      var S = a("div", "history-rail-bar"), x = a("div", "history-rail-fill");
      x.style.width = (w || 10)+"%", S.appendChild(x), y.appendChild(S);
      var M = m.series ? (m.episodeNumber ? "Ep. "+m.episodeNumber: "Episodio")+(m.position ? " · "+Kr(m.position): ""): m.position ? Kr(m.position): "";
      M && y.appendChild(a("div", "history-rail-badge", M)), function(e) {
        y._activate = function() {
          lo(e)
        }
      }(m), y._onMove = h(c, g), y._onFocus = function(e, t) {
        return function() {
          f(e, t)
        }
      }(c, y), c.appendChild(y)
    }
    if (u) {
      var _ = a("div", "poster gold focusable see-more");
      i(_, 264*r.length, 0, 244, 360), _.appendChild(a("div", "see-more-dots", "···")), _.appendChild(a("div", "see-more-label", "Ver historial")), _.appendChild(a("div", "see-more-count", t.length+" títulos")), _._activate = function() {
        ot = "history", Or(), Pr(1, !0)
      }, _._onMove = h(c, r.length), _._onFocus = function() {
        f(c, _)
      }, c.appendChild(_)
    }
    return s+360+35
  }
  var Wn = null, Xn = null;
  function $n() {
    Xn && (clearInterval(Xn), Xn = null), Wn && Wn.parentNode && Wn.parentNode.removeChild(Wn), Wn = null
  }
  function Gn() {
    if (Wn)try {
      var e = te.playerItem && (te.playerItem.title || te.playerItem.name) || J && J[te.channel] && J[te.channel].name || te.playerTitle || "Emisión", t = te.playerEpisode && (te.playerEpisode.number || te.playerEpisode.title) ? " (Ep. "+(te.playerEpisode.number || te.playerEpisode.title)+")": "", a = "live" === te.playerMode ? "TV en Vivo (HLS)": "smooth" === te.streamMode || "relay" === te.streamMode ? "Modo Fluido ("+("ts" === Cs() ? "MPEG-TS": "fMP4")+" Relay 8787)": "Normal (Proxy Directo)", n = 0;
      if (Ve && Ve.buffered && Ve.buffered.length > 0) {
        var r = Number(Ve.currentTime) || 0, i = Number(Ve.buffered.end(Ve.buffered.length-1)) || 0;
        n = Math.max(0, i-r)
      }
      var o = xs();
      o < 0 && (o = 0);
      var l = Ve && Ve.videoWidth && Ve.videoHeight ? Ve.videoWidth+"x"+Ve.videoHeight: "Auto / En buffer", s = Ve ? ["0 (Vacío)", "1 (Metadata)", "2 (Cuadro actual)", "3 (Suficiente)", "4 (Buffer lleno)"][Ve.readyState] || Ve.readyState: "-", d = Ve ? ["0 (Vacío)", "1 (Inactivo/OK)", "2 (Cargando datos)", "3 (Sin señal)"][Ve.networkState] || Ve.networkState: "-", c = n >= 8 ? "#4ade80": n >= 3 ? "#facc15": "#f87171", u = '<div class="thud-header"><span class="thud-title">⚡ TELEMETRÍA JIXEN</span><span class="thud-close-hint">[Tecla Azul / Back: Cerrar]</span></div><div class="thud-body"><div class="thud-row"><span class="thud-label">Canal / Título:</span> <span class="thud-val thud-highlight">'+String(e+t).slice(0, 42)+'</span></div><div class="thud-row"><span class="thud-label">Modo reproducción:</span> <span class="thud-val">'+a+'</span></div><div class="thud-row"><span class="thud-label">Resolución video:</span> <span class="thud-val">'+l+'</span></div><div class="thud-row"><span class="thud-label">Buffer disponible:</span> <span class="thud-val" style="color:'+c+'; font-weight:bold;">'+n.toFixed(1)+' seg</span></div><div class="thud-row"><span class="thud-label">Frames descartados:</span> <span class="thud-val">'+o+'</span></div><div class="thud-row"><span class="thud-label">ReadyState:</span> <span class="thud-val">'+s+'</span></div><div class="thud-row"><span class="thud-label">NetworkState:</span> <span class="thud-val">'+d+'</span></div><div class="thud-row"><span class="thud-label">Anti-Censura DNS:</span> <span class="thud-val" style="color:#38bdf8;">DoH Anycast Activo</span></div></div>';
      Wn.innerHTML = u
    } catch (e) {}
  }
  function Qn() {
    if (Wn)$n();
    else {
      var e = n("screen-player");
      e && (Wn = a("div", "telemetry-hud"), e.appendChild(Wn), Gn(), Xn = setInterval(Gn, 800))
    }
  }
  var Jn = {}, Kn = {}, Yn = 0;
  function Zn(e, t) {
    var a = d(String(t || "")+" "+String(e || "")), n = /disney|netflix|hbo|prime|apple|paramount|hulu/.exec(a), r = /\b20[0-9][0-9]\b/.exec(a), i = /serie|series/.test(a) ? "series": /pelicula|peliculas|movie|movies/.test(a) ? "movies": "";
    return n ? {
      query: n[0], scope: i
    }
    : r ? {
      query: r[0], scope: i
    }
    : /marvel/.test(a) ? {
      query: "marvel", scope: i
    }
    : /dragon ball/.test(a) ? {
      query: "dragon ball", scope: i
    }
    : null
  }
  function er(e, t, a) {
    var n = [], r = {}, i = function(e) {
      for (var t = 0;e && t < e.length;t++) {
        var i = e[t];
        i && i.id && !r[i.id] && (("series" !== a || T(i)) && ("movies" === a && T(i) || (r[i.id] = !0, n.push(i))))
      }
    };
    return i(e), i(t), n
  }
  var tr = null, ar = "", nr = 0;
  function rr(e, t, a, r, i) {
    if (n("screen-section")) {
      if (te.sectionReturn = te.focus, !r || !r.categories || !r.categories.length) {
        var o = i || e || "Todos", l = {};
        l[o] = t || [], r = {
          sectionTitle: e || "Catálogo", categories: [o], categoryMap: l, categoryTitles: {}
        }
      }
      if (tr = r, ar = i || r.categories && r.categories[0] || e || "Todos", !r.categoryMap[ar] && r.categories.length && (ar = r.categories[0]), nr = 0, ir(), a && a.query) {
        var s = ++Yn;
        !function(e, t, a) {
          if (!e || !e.query)return a(t || []);
          var n = e.query+":"+(e.scope || "all"), r = Jn[n];
          if (r)return a(r);
          if (Kn[n])Kn[n].push(a);
          else {
            Kn[n] = [a];
            var i = [], o = 1, l = function() {
              var a = er(t || [], i, e.scope);
              Jn[n] = a;
              var r = Kn[n] || [];
              delete Kn[n];
              for (var o = 0;o < r.length;o++)r[o](a)
            }, s = function() {
              if (o > 2)return l();
              z("search", {
                value: e.query, pageNum: o++
              }, function(e, t) {
                for (var a = !e && t && t.items ? t.items: [], n = 0;n < a.length;n++)i.push(a[n]);a.length ? setTimeout(s, 30): l()
              })
            };
            s()
          }
        }(a, t || [], function(e) {
          "section" === te.screen && s === Yn && tr && tr.categoryMap[ar] && (tr.categoryMap[ar] = er(tr.categoryMap[ar], e, a.scope), ir())
        })
      }
    }
  }
  function ir() {
    var e = n("screen-section");
    if (e) {
      var t = tr;
      if (t) {
        var r = ar, o = t.categoryTitles && t.categoryTitles[r] || r, l = t.sectionTitle || "Catálogo", s = t.categoryMap && t.categoryMap[r] || [], d = Math.max(1, Math.ceil(s.length/10)), c = nr = Math.max(0, Math.min(d-1, nr || 0)), u = 10*c, p = Math.min(s.length, u+10), f = s.slice(u, p);
        e.innerHTML = "";
        var v = a("div", "section-breadcrumb", l+" › "+o);
        i(v, 410, 30, 680, 54), e.appendChild(v);
        var h = a("div", "section-page-info", c+1+"/"+d+" · "+s.length+" títulos");
        i(h, 1100, 34, 250, 48), e.appendChild(h);
        var g = null, m = null;
        c > 0 && (i(g = a("div", "section-page-btn focusable", "‹ Anterior"), 1365, 30, 165, 54), g._activate = function() {
          nr--, ir()
        }, e.appendChild(g)), c < d-1 && (i(m = a("div", "section-page-btn focusable", "Siguiente ›"), 1545, 30, 175, 54), m._activate = function() {
          nr++, ir()
        }, e.appendChild(m));
        var y = a("div", "section-back focusable", "‹ Volver");
        i(y, 1735, 30, 145, 54), y._activate = or, e.appendChild(y);
        var b = a("div", "section-sidebar");
        i(b, 40, 32, 340, 1010), e.appendChild(b);
        var C = a("div", "section-sidebar-btn focusable");
        C.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="14" cy="14" r="8.5" fill="none" stroke="currentColor" stroke-width="2.8"/><path d="M20.5 20.5L28 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Busca</span>', C._activate = function() {
          te.searchReturn = {
            screen: "section", focus: C
          }, Sr()
        }, b.appendChild(C);
        var w = a("div", "section-sidebar-btn focusable");
        w.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M4 8h24M8 16h16M12 24h8" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><circle cx="11" cy="8" r="3" fill="currentColor"/><circle cx="20" cy="16" r="3" fill="currentColor"/><circle cx="16" cy="24" r="3" fill="currentColor"/></svg><span>Filtrar</span>', w._activate = function() {
          wr(w)
        }, b.appendChild(w);
        var S = a("div", "section-sidebar-divider");
        b.appendChild(S);
        var x = a("div", "section-cat-list");
        x.style.height = "860px", b.appendChild(x);
        for (var M = function(e) {
          if (e)if (x) {
            var t = e.offsetTop || 0, a = x.clientHeight || 860;xt(x, null, Math.max(0, t-Math.floor(a/2)+29), 180)
          } else e.scrollIntoView && e.scrollIntoView(!1)
        }, _ = [], k = t.categories || [], T = 0, L = 0;L < k.length;L++) {
          var E = k[L], D = t.categoryTitles && t.categoryTitles[E] || E, I = E === r;
          I && (T = L);
          var A = a("div", "section-cat-item focusable"+(I ? " is-selected": ""), D);
          A._catKey = E, A._catIdx = L, _.push(A), x.appendChild(A)
        }
        var N = a("div", "section-grid");
        i(N, 410, 95, 1470, 950), e.appendChild(N);
        var O = [];
        if (f.length)for (var P = 0;P < f.length;P++) {
          var q = f[P], F = P%5, V = Math.floor(P/5), R = 300*F, B = 455*V, H = a("div", "section-explorer-card poster gold focusable");
          if (i(H, R, B, 270, 420), H._item = q, H._index = P, H._col = F, H._row = V, q.poster) {
            var U = a("img", "p-img");
            U.setAttribute("data-poster-src", q.poster), la(U, H, q, !1), H.appendChild(U)
          }
          if (H.appendChild(a("div", "p-shade")), q.score && parseFloat(q.score) > 0) {
            var z = parseFloat(q.score).toFixed(1);
            H.appendChild(a("div", "section-badge-score", z))
          }
          H.appendChild(a("div", "section-badge-cc", "CC"));
          var j = a("div", "section-card-title", q.title || q.name || "Sin título");
          H.appendChild(j), H._activate = function(e) {
            return function() {
              sr(e)
            }
          }(q), N.appendChild(H), O.push(H)
        } else {
          var W = a("div", "catalog-empty", "No hay títulos disponibles en esta categoría.");
          i(W, 0, 100, 1400, 60), N.appendChild(W)
        }
        C._onMove = function(e) {
          if ("down" === e)return kt(w), !0;
          if ("right" === e) {
            if (O[0])return kt(O[0]), !0;
            if (y)return kt(y), !0
          }
          return!1
        }, w._onMove = function(e) {
          if ("up" === e)return kt(C), !0;
          if ("down" === e && _[0])return kt(_[0]), M(_[0]), !0;
          if ("right" === e) {
            if (O[0])return kt(O[0]), !0;
            if (y)return kt(y), !0
          }
          return!1
        };
        for (var X = 0;X < _.length;X++)(function(e, t) {
          t._activate = function() {
            ar = t._catKey, nr = 0, ir()
          }, t._onMove = function(t) {
            return"up" === t ? e > 0 && _[e-1] ? (kt(_[e-1]), M(_[e-1]), !0): (kt(w), !0): "down" === t ? !(e < _.length-1 && _[e+1]) || (kt(_[e+1]), M(_[e+1]), !0): "right" === t && (O[0] ? (kt(O[0]), !0): (kt(y), !0))
          }
        })(X, _[X]);
        for (var $ = 0;$ < O.length;$++)(function(e, t) {
          t._onMove = function(a) {
            var n = t._col, r = t._row;if ("left" === a) {
              if (n > 0 && O[e-1])return kt(O[e-1]), !0;var i = _[T] || _[0];return i ? (kt(i), M(i), !0): (kt(C), !0)
            } return"right" === a ? !(n < 4 && e+1 < O.length) || (kt(O[e+1]), !0): "up" === a ? r > 0 && O[e-5] ? (kt(O[e-5]), !0): n >= 3 ? m ? (kt(m), !0): (kt(y), !0): g ? (kt(g), !0): m ? (kt(m), !0): (kt(y), !0): "down" === a && (0 !== r || !O[e+5] || (kt(O[e+5]), !0))
          }
        })($, O[$]);
        y._onMove = function(e) {
          if ("down" === e) {
            var t = O[4] || O[O.length-1] || O[0];
            return t ? (kt(t), !0): (kt(C), !0)
          }
          return"left" === e && (m ? (kt(m), !0): g ? (kt(g), !0): (kt(C), !0))
        }, g && (g._onMove = function(e) {
          if ("down" === e) {
            var t = O[2] || O[0];if (t)return kt(t), !0
          } return"right" === e ? m ? (kt(m), !0): (kt(y), !0): "left" === e && (kt(C), !0)
        }), m && (m._onMove = function(e) {
          if ("down" === e) {
            var t = O[3] || O[0];if (t)return kt(t), !0
          } return"right" === e ? (kt(y), !0): "left" === e && (g ? (kt(g), !0): (kt(C), !0))
        }), _[T] && setTimeout(function() {
          M(_[T])
        }, 50), qt("section"), kt(O[0] || _[T] || y), aa()
      }
    }
  }
  function or() {
    Yn++, qt("home");
    var e = te.sectionReturn;
    e && wt(e) ? kt(e): tt[te.tab] && kt(tt[te.tab])
  }
  function lr(e, t, a, n) {
    if (!t || !t.length)return a;
    var r, i, o, l, s, d = a || 860, c = {};
    if ((n = n || {}).bentoItems && n.bentoItems.length)for (r = 0;r < n.bentoItems.length;r++)n.bentoItems[r] && n.bentoItems[r].id && (c[String(n.bentoItems[r].id)] = !0);
    var u = [];
    if (n.popularTitle) {
      var p = t.slice().sort(function(e, t) {
        var a = parseFloat(e && e.score) || 0;return (parseFloat(t && t.score) || 0)-a
      }), f = [];
      for (i = 0;i < p.length && f.length < 40;i++) {
        var v = p[i];
        v && v.id && f.push(v)
      }
      u = f
    }
    var h = {}, g = [];
    for (o = 0;o < t.length;o++) {
      var m = t[o];
      if (m) {
        var y = m.row ? String(m.row).trim(): "";
        y && "all" !== y.toLowerCase() && "todas" !== y.toLowerCase() && "todos" !== y.toLowerCase() && (h[y] || (h[y] = [], g.push(y)), h[y].push(m))
      }
    }
    for (var b = [], C = [], w = 0;w < g.length;w++)/^2026$/i.test(String(g[w]).trim()) || /novedad/i.test(String(g[w])) ? b.push(g[w]): C.push(g[w]);
    b.length && C.length > 3 && (g = C.slice(0, 3).concat(b, C.slice(3)));
    var S = {
      "2026 Peliculas teatrales": "Estrenos en cartelera", 2026: "Novedades 2026", "Novedades 2025": "Novedades y estrenos 2025", "Estrenos en cartelera": "Estrenos en cartelera", "Máscara perfecta": "Máscara perfecta (Especial)", "Asesino en serie": "Suspense y asesinos en serie", "Películas TOP15 clasificadas": "Películas TOP 15", "Dramas clasificados TOP15": "Series y dramas TOP 15", "HBO Movie": "Películas HBO", "Prime Video Movie": "Películas Prime Video", "Apple TV+ Movie": "Películas Apple TV+", "Paramount + Movie": "Películas Paramount+", "Hulu Movie": "Películas Hulu", "Netflix Movie": "Películas Netflix", "Disney Movie": "Películas Disney", "Netflix Series": "Series Netflix", "Disney Series": "Series Disney", "HBO Series": "Series HBO", "Prime Video Series": "Series Prime Video", "Apple TV+ Series": "Series Apple TV+", "Paramount + Series": "Series Paramount+", "Hulu Series": "Series Hulu", "TV Series": "Series de televisión", "Series de televisión": "Series de televisión", "Serie Turquía": "Series turcas", "Drama Coreano": "Dramas coreanos (K-Drama)", Telenovelas: "Telenovelas populares", "Vida familiar famosa": "Familias famosas y dramas", "Acción": "Acción y aventura", Comedia: "Comedias destacadas", Horror: "Terror y horror", Drama: "Dramas y romance", Dramas: "Dramas destacados", Aventuras: "Aventura y acción", "Ciencia ficción": "Ciencia ficción y fantasía", Suspenso: "Suspense y misterio", Crimen: "Crimen y policíaco", Familia: "Películas en familia", Fantastico: "Fantasía épica", "Romántico": "Romance y drama", "Animación Clásica": "Animación clásica", "Película de Animación": "Películas de animación", "Serie de Animación": "Series animadas", "Dragon Ball Collection": "Colección Dragon Ball", "Colección de Marvel": "Colección Marvel", "Coalition for DC": "Universo DC", "Anime Asiático": "Anime asiático", "Anime Europeo y Americano": "Anime internacional", "Película de Anime": "Películas de anime", "Serie de Anime": "Series de anime"
    }, x = !1, M = n && n.sectionTitle || "Catálogo", _ = [], k = {}, T = {};
    for (var L in S)T[L] = S[L];
    for (var E = 0;E < g.length;E++) {
      var D = g[E];
      _.push(D), k[D] = h[D] || []
    }
    if (t && t.length) {
      var I = "All";
      -1 === _.indexOf(I) && _.push(I), k[I] = t, T[I] = "All"
    }
    var A = {
      sectionTitle: M, categories: _, categoryMap: k, categoryTitles: T
    };
    n && "Destacados" === n.sectionTitle && re && re.history && re.history.length && (d = jn(e, re.history, d)), u.length && (d = zn(e, u, d, n.popularTitle, Zn(n.popularTitle, ""), A, n.popularTitle));
    var N = 0, O = [];
    for (l = 0;l < g.length && N < 13;l++) {
      var P = g[l], q = h[P];
      if (q && q.length)if (q.length < 3)for (s = 0;s < q.length;s++)O.push(q[s]);
      else q.length && (d = zn(e, q, d, S[P] || P, Zn(S[P] || P, P), A, P), x = !0, N++)
    }
    if (O.length && N < 13) {
      var F = [];
      for (s = 0;s < O.length && F.length < 60;s++)F.push(O[s]);
      F.length && (d = zn(e, F, d, n.fallbackRow || "Más títulos del catálogo", null, A, n.fallbackRow || "Más títulos"), x = !0)
    }
    return x || (d = function(e, t, a, n) {
      return zn(e, t, a, n || "Catálogo")
    }(e, t, d, n.defaultTitle || "Catálogo")), d
  }

  /* === SECTION: DETAIL VIEW & EPISODES === */
  function sr(e) {
    if (gl(0, null), te.detail = e, te.detailReturn = {
      screen: te.screen, focus: te.focus
    }, te.detailRange = 0, te.detailSeason = 0, te.detailEpisode = null, e.seasons && e.seasons.length)for (var t = 0;t < e.seasons.length;t++)if (e.seasons[t].id === e.id) {
      te.detailSeason = t;
      break
    }
    e.episodes && e.episodes.length && (te.detailEpisode = e.episodes[0]), oo(e), qo(), Oo(e), Ro(e), pr(e), qt("detail"), Oe || Xl(), zs();
    var a = n("screen-player");
    a && (a.classList.remove("is-mini"), a.classList.remove("is-active"));
    var r = Se ? Se.querySelector(".focusable"): null;
    !r && xe && (r = xe.querySelector(".focusable")), r && kt(r), e._detailsLoaded || Q(e, function(e) {
      e && "detail" === te.screen && te.detail === e && (oo(e), pr(e))
    })
  }
  function dr(e) {
    return e ? e.replace(/\s*(?:T\d+|S\d+|Temporada\s*\d+|Season\s*\d+).*$/i, "").trim().toLowerCase(): ""
  }
  function cr(e) {
    var t = String(e || "").replace(/^\s+|\s+$/g, ""), a = d(t);
    return!(!t || "—" === t || "-" === t || "n/a" === a || "sin datos" === a)
  }
  function ur() {
    if ("detail" === te.screen) {
      var e = n("screen-detail");
      if (!(te.focus && e && e.contains(te.focus))) {
        var t = Se && Se.querySelector(".focusable") || null;
        !t && xe && (t = xe.querySelector(".focusable")), t && kt(t)
      }
    }
  }
  function pr(e) {
    (te.channelsOpen || qe && qe.classList.contains("is-active")) && Fd(), Ce = n("detail-left"), we = n("detail-player"), Se = n("detail-buttons"), xe = n("detail-bottom"), r(Ce), r(Se), r(xe), r(we);
    var i = e.landscape || e.poster || "", o = n("screen-detail");
    o && (i ? (o.style.backgroundImage = 'radial-gradient(circle at 75% 25%, rgba(15,15,15,0.45) 0%, rgba(10,10,10,0.92) 65%, #0a0a0a 100%), linear-gradient(180deg, rgba(10,10,10,0.85) 0%, #0a0a0a 100%), url("'+i+'")', o.style.backgroundSize = "cover", o.style.backgroundPosition = "center right"): (o.style.backgroundImage = "none", o.style.backgroundColor = "#0a0a0a"));
    var l = cr(e.director), s = cr(e.actors), d = a("div", "detail-titlewrap");
    if (d.appendChild(a("div", "detail-title", e.title)), e.score) {
      var c = a("div", "detail-score");
      c.innerHTML = '<span class="detail-score-star">'+t(!0)+"</span> "+_esc(e.score), d.appendChild(c)
    }
    Ce.appendChild(d);
    var p = a("div", "detail-meta"), f = e.year && "—" !== e.year ? e.year: e.releaseDate ? String(e.releaseDate).substring(0, 4): "";
    f && p.appendChild(a("span", "detail-badge detail-badge-year", f));
    var v = e.duration && "—" !== e.duration ? e.duration: "";
    if (v) {
      var h = a("span", "detail-badge detail-badge-duration");
      h.innerHTML = '<span class="detail-badge-icon"><svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 9v7l5 3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg></span> '+v, p.appendChild(h)
    }
    var g = a("span", "detail-badge detail-badge-quality", "4K UHD");
    if (p.appendChild(g), e.country && "—" !== e.country && p.appendChild(a("span", "detail-badge detail-badge-country", e.country)), Ce.appendChild(p), e.tagline && "—" !== e.tagline && e.tagline !== e.title && Ce.appendChild(a("div", "detail-tagline", e.tagline)), T(e)) {
      var m = 0, y = /S(\d+)/i.exec(e.alias || "") || /T(\d+)/i.exec(e.title || "");
      if (y && (m = parseInt(y[1], 10) || 0), !m && e.seasons && e.seasons.length) {
        var b = e.seasons[te.detailSeason] || e.seasons[0];
        m = b && b.number || 1
      }
      m || (m = 1);
      var C = e.updateCount || e.volumeCount || (e.episodes ? e.episodes.length: 0);
      C && p.appendChild(a("span", "detail-badge detail-update", "Temporada "+m+" · "+C+" eps"))
    }
    for (var w = a("div", "detail-genres"), S = 0;S < (e.genres || []).length;S++) {
      var x = a("div", "chip", e.genres[S]);
      w.appendChild(x)
    }
    Ce.appendChild(w);
    var M = a("div", "detail-synopsis"), _ = a("div", "text", e.synopsis || "Sin sinopsis disponible.");
    if (M.appendChild(_), e.synopsis && e.synopsis.length > 120) {
      var k = a("span", "detail-more focusable", "Más");
      k._activate = function() {
        var e = n("screen-detail");
        if (e) {
          var t = !e.classList.contains("is-synopsis-open");
          e.classList.toggle("is-synopsis-open", t), k.textContent = t ? "Menos": "Más"
        }
      }, M.appendChild(k)
    }
    if (Ce.appendChild(M), l || s) {
      var L = a("div", "detail-credits-block");
      if (l) {
        var E = a("div", "detail-row");
        E.appendChild(a("span", "label", "Director : ")), E.appendChild(a("span", "val", e.director)), L.appendChild(E)
      }
      if (s) {
        var D = a("div", "detail-row");
        D.appendChild(a("span", "label", "Reparto : ")), D.appendChild(a("span", "val", e.actors)), L.appendChild(D)
      }
      Ce.appendChild(L)
    }
    if (we) {
      r(we), we.style.display = "", we.className = "detail-player focusable";
      var I = i || e.poster || "";
      if (I) {
        var A = a("img", "detail-player-poster");
        A.decoding = "async", A.src = I, A.alt = e.title || "", we.appendChild(A)
      }
      var N = a("div", "detail-player-center-btn");
      N.innerHTML = '<span class="detail-player-icon"><svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M11 6.5l15 9.5-15 9.5z" fill="currentColor"/></svg></span><span class="detail-player-label">Ver en grande</span>', we.appendChild(N), we._activate = function() {
        Ys(e, te.detailEpisode)
      }, we._onMove = function(e) {
        if ("left" === e) {
          var t = Se ? Se.querySelector(".focusable.is-focused") || Se.querySelector(".focusable:last-child") || Se.querySelector(".focusable"): null;
          return!!t && (kt(t), !0)
        }
        if ("down" === e) {
          var a = xe ? xe.querySelector(".detail-season-btn.is-selected") || xe.querySelector(".detail-season-btn") || xe.querySelector(".detail-episode.is-playing") || xe.querySelector(".detail-episode") || xe.querySelector(".poster") || Tt(xe): null;
          return!!a && (kt(a), !0)
        }
        return!1
      }
    }
    var O = [{
      glyph: "play", label: "Reproducir", kind: "fullscreen"
    }, {
      glyph: "audio", label: "Idioma", kind: "language"
    }, {
      glyph: "star", label: "Favorito", kind: "favorite"
    }];
    T(e) && O.push({
      glyph: "bell", label: "Avisos", kind: "subscribe"
    });
    for (var P = function(e) {
      return"play" === e ? '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M11 6.5l15 9.5-15 9.5z" fill="currentColor"/></svg>': "audio" === e ? '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><rect x="3" y="6" width="26" height="20" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 19h6M18 19h6M8 14h4M16 14h8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>': "star" === e ? t(!0): "bell" === e ? '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M16 4a7 7 0 0 0-7 7v5l-2.5 4.5h19L23 16v-5a7 7 0 0 0-7-7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 24a3 3 0 0 0 6 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>': '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M5 23a12 12 0 1 1 22 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M16 23l6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23" r="2.2" fill="currentColor"/></svg>'
    }, q = 0;q < O.length;q++) {
      var F = a("div", "detail-btn focusable"), V = a("span", "detail-btn-icon");
      V.innerHTML = P(O[q].glyph), F.appendChild(V), F.appendChild(a("span", "detail-btn-label", O[q].label)), F._kind = O[q].kind, "favorite" === O[q].kind && te.favs[String(e.id)] && (F.classList.add("is-selected"), F.querySelector(".detail-btn-label").textContent = "En favoritos"), F._activate = function(e, t) {
        return function() {
          if ("fullscreen" === e)Ys(t, te.detailEpisode);
          else if ("language" === e)kl(t);
          else if ("favorite" === e) {
            var a = se(t);
            this.classList.toggle("is-selected", a);
            var n = this.querySelector(".detail-btn-label");
            n && (n.textContent = a ? "En favoritos": "Favorito")
          } else if ("subscribe" === e) {
            this.classList.toggle("is-selected");
            var r = this.querySelector(".detail-btn-label");
            r && (r.textContent = this.classList.contains("is-selected") ? "Avisos activos": "Avisos")
          }
        }
      }(O[q].kind, e), F._onMove = function(e) {
        if ("down" === e) {
          var t = xe ? xe.querySelector(".detail-season-btn.is-selected") || xe.querySelector(".detail-season-btn") || xe.querySelector(".detail-episode.is-playing") || xe.querySelector(".detail-episode") || xe.querySelector(".poster") || Tt(xe): null;
          return!!t && (kt(t), !0)
        }
        if ("right" === e) {
          var a = this.nextElementSibling;
          if (a && a.classList.contains("focusable"))return kt(a), !0;
          if (we && we.classList.contains("focusable"))return kt(we), !0
        }
        if ("left" === e) {
          var n = this.previousElementSibling;
          if (n && n.classList.contains("focusable"))return kt(n), !0
        }
        return!1
      }, Se.appendChild(F)
    }
    var R = a("div", "detail-btn detail-smooth-toggle focusable"), B = a("span", "detail-btn-icon");
    B.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M5 23a12 12 0 1 1 22 0" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M16 23l6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="23" r="2.2" fill="currentColor"/></svg>', R.appendChild(B);
    var H = a("span", "detail-btn-label", "smooth" === te.streamMode ? "Fluido: Sí": "Fluido: No");
    R.appendChild(H), R._activate = function() {
      Po(e, "smooth" !== te.streamMode), H.textContent = "smooth" === te.streamMode ? "Fluido: Sí": "Fluido: No"
    }, R._onMove = function(e) {
      if ("down" === e) {
        var t = xe ? xe.querySelector(".detail-season-btn.is-selected") || xe.querySelector(".detail-season-btn") || xe.querySelector(".detail-episode.is-playing") || xe.querySelector(".detail-episode") || xe.querySelector(".poster") || Tt(xe): null;
        return!!t && (kt(t), !0)
      }
      if ("right" === e)return!(!we || !we.classList.contains("focusable")) && (kt(we), !0);
      if ("left" === e) {
        var a = this.previousElementSibling;
        if (a && a.classList.contains("focusable"))return kt(a), !0
      }
      return!1
    }, Se.appendChild(R), function(e) {
      var t = e.seasons && e.seasons.length > 1 || e._catalogSeasons && e._catalogSeasons.length > 1, n = !t && (1 === te.tab || "movie" === e.type || "película" === e.kind || "pelicula" === e.category), r = t || !n && T(e) && (e.episodes && e.episodes.length > 1 || e.seasons && e.seasons.length > 1), i = r && e.episodes ? e.episodes: [], o = r && i.length > 1, l = fr(i.length);
      te.detailRange >= l.length && (te.detailRange = 0);
      var s = t || r && e.seasons && e.seasons.length > 1, d = !s && o && i.length > 20, c = null, p = null;
      if (s) {
        (!e.seasons || e.seasons.length < 2) && (e.seasons = e._catalogSeasons || e.seasons), p = a("div", "detail-seasons-rail scrollable");
        for (var f = 0;f < e.seasons.length;f++)(function(t) {
          var n = e.seasons[t], r = a("div", "detail-season-btn focusable"+(t === te.detailSeason ? " is-selected": ""), "Temporada "+(n.number || t+1));r._seasonIdx = t, r._onFocus = function() {
            if (p) {
              var e = p.scrollLeft, t = p.clientWidth, a = r.offsetLeft, n = r.offsetWidth;a < e+40 ? xt(p, Math.max(0, a-40), null, 180): a+n > e+t-40 && xt(p, a+n-t+40, null, 180)
            }
          }, r._activate = function() {
            te.detailSeason !== t && (te.detailSeason = t, te.detailRange = 0, te.detailEpisode = null, js("Cargando temporada…"), z("detail", {
              contentId: n.id
            }, function(a, r) {
              if (!a && r && !1 !== r.returnValue) {
                var i = e.seasons && e.seasons.length > 1 ? e.seasons: e._catalogSeasons, o = e._catalogSeasons;r.item && G(e, r.item), o && (e._catalogSeasons = o), i && i.length && (e.seasons = i, e.kind = "serie", e.type = "teleplay"), e.episodes = r.episodes || [], e.seasonId = n.id, n._episodes = e.episodes, te.detailEpisode = e.episodes[0] || null
              } pr(e);var l = xe ? xe.querySelector(".detail-seasons-rail"): null, s = l ? l.children[t]: null;s && kt(s)
            }))
          }, r._onMove = function(a) {
            if ("left" === a)return!(t > 0 && p.children[t-1]) || (kt(p.children[t-1]), !0);if ("right" === a)return!(t < e.seasons.length-1 && p.children[t+1]) || (kt(p.children[t+1]), !0);if ("down" === a) {
              var n = xe ? xe.querySelector(".detail-episode.is-playing") || xe.querySelector(".detail-episode"): null;return!n || (kt(n), !0)
            } if ("up" === a) {
              var r = Se ? Se.querySelector(".detail-btn"): null;return!r || (kt(r), !0)
            } return!1
          }, p.appendChild(r)
        })(f);
        xe.appendChild(p)
      }
      if (d) {
        c = a("div", "detail-ranges scrollable");
        for (var v = 0;v < l.length;v++)(function(t) {
          var n = a("div", "detail-range focusable"+(t === te.detailRange ? " is-selected": ""), l[t].start+1+"-"+l[t].end);n._onFocus = function() {
            if (c) {
              var e = c.scrollLeft, t = c.clientWidth, a = n.offsetLeft, r = n.offsetWidth;a < e+40 ? xt(c, Math.max(0, a-40), null, 180): a+r > e+t-40 && xt(c, a+r-t+40, null, 180)
            }
          }, n._activate = function() {
            vr(t, e)
          }, n._onMove = function(e) {
            if ("left" === e)return!(t > 0 && c.children[t-1]) || (kt(c.children[t-1]), !0);if ("right" === e)return!(t < l.length-1 && c.children[t+1]) || (kt(c.children[t+1]), !0);if ("up" === e) {
              var a = Se ? Se.querySelector(".detail-btn.is-focused") || Se.querySelector(".detail-btn"): null;return!a || (kt(a), !0)
            } if ("down" === e) {
              var n = xe ? xe.querySelector(".detail-episodes"): null, r = n ? n.querySelector(".detail-episode.is-playing") || n.children[0]: null;return!r || (kt(r), !0)
            } return!1
          }, c.appendChild(n)
        })(v);
        xe.appendChild(c)
      }
      if (o) {
        for (var h = d && l[te.detailRange] || {
          start: 0, end: i.length
        }, g = a("div", "detail-episodes scrollable"), m = h.start;m < h.end;m++)(function(t, n, r) {
          var i = a("div", "detail-episode focusable"+(te.detailEpisode && (te.detailEpisode.id === t.id || te.detailEpisode === t) ? " is-playing": "")), o = void 0 !== t.number && null !== t.number ? String(t.number): String(r+1);i.appendChild(a("span", "ep-num", o)), i._ep = t, i._activate = function() {
            Ys(e, t)
          }, i._onFocus = function() {
            if (g) {
              var e = g.scrollLeft, t = g.clientWidth, a = i.offsetLeft, n = i.offsetWidth;a < e+40 ? xt(g, Math.max(0, a-40), null, 180): a+n > e+t-40 && xt(g, a+n-t+40, null, 180)
            }
          }, i._onMove = function(t) {
            if ("left" === t) {
              if (n > 0 && g.children[n-1])return kt(g.children[n-1]), !0;if (d && te.detailRange > 0) {
                vr(te.detailRange-1, e);var a = xe ? xe.querySelector(".detail-episodes"): null, r = a ? a.children[a.children.length-1]: null;return r && kt(r), !0
              } return!0
            } if ("right" === t) {
              if (n < h.end-h.start-1 && g.children[n+1])return kt(g.children[n+1]), !0;if (d && te.detailRange+1 < l.length) {
                vr(te.detailRange+1, e);var i = xe ? xe.querySelector(".detail-episodes"): null, o = i ? i.children[0]: null;return o && kt(o), !0
              } return!0
            } if ("up" === t) {
              if (d) {
                var s = xe ? xe.querySelector(".detail-ranges"): null, c = s ? s.querySelector(".detail-range.is-selected") || s.children[te.detailRange] || s.children[0]: null;if (c)return kt(c), !0
              } var u = xe ? xe.querySelector(".detail-season-btn.is-selected") || xe.querySelector(".detail-season-btn") || xe.querySelector(".detail-range.is-selected") || xe.querySelector(".detail-range") || xe.querySelector(".detail-season"): null;if (u)return kt(u), !0;var p = Se ? Se.querySelector(".detail-btn.is-focused") || Se.querySelector(".detail-btn"): null;return!p || (kt(p), !0)
            } if ("down" === t) {
              var f = xe ? xe.querySelector(".detail-grid"): null, v = f ? f.querySelector(".poster") || Tt(f): null;return!v || (kt(v), !0)
            } return!1
          }, g.appendChild(i)
        })(i[m], m-h.start, m);
        xe.appendChild(g)
      }
      var y = o ? 210: 240, b = o ? 295: 345, C = o ? 370: 450, w = y <= 210, S = o ? s ? 136: 76: s ? 72: 10, x = S+42, M = a("div", "detail-related", "Quizás te guste");
      M.style.top = S+"px", M.style.fontSize = "30px", M.style.height = "36px", xe.appendChild(M);
      var _ = a("div", "detail-grid scrollable");
      _.style.top = x+"px", _.style.height = C+20+"px";
      for (var k = function(e, t, a) {
        if (a = a || 10, !e || !t || !t.length)return[];var n = dr(e.title || ""), r = [];if (e.genres && e.genres.length)for (var i = 0;i < e.genres.length;i++) {
          var o = String(e.genres[i] || "").toLowerCase().trim();o && r.push(o)
        } for (var l = String(e.category || "").toLowerCase(), s = String(e.country || "").toLowerCase().trim(), d = l.indexOf("anime") >= 0 || r.indexOf("anime") >= 0 || /jap[oó]n|japan|tokyo/i.test(s), c = T(e), u = [], p = 0;p < t.length;p++) {
          var f = t[p];if (f && f.id !== e.id && (!n || dr(f.title || "") !== n)) {
            var v = 0, h = String(f.category || "").toLowerCase(), g = [];if (f.genres && f.genres.length)for (var m = 0;m < f.genres.length;m++) {
              var y = String(f.genres[m] || "").toLowerCase().trim();y && g.push(y)
            } var b = String(f.country || "").toLowerCase().trim(), C = T(f), w = h.indexOf("anime") >= 0 || g.indexOf("anime") >= 0 || /jap[oó]n|japan|tokyo/i.test(b);d ? w ? v += 600: g.indexOf("animación") >= 0 || g.indexOf("animation") >= 0 ? v -= 100: v -= 800: w && (v -= 200), c === C ? v += 250: v -= 250, s && b && (s.indexOf(b) >= 0 || b.indexOf(s) >= 0) && (v += 150);for (var S = 0;S < g.length;S++)r.indexOf(g[S]) >= 0 && (v += 90); (v += 6*(parseFloat(f.score) || 0)) > 0 && u.push({
              item: f, score: v
            })
          }
        } u.sort(function(e, t) {
          return t.score-e.score
        });for (var x = [], M = {}, _ = 0;_ < u.length && x.length < a;_++) {
          var k = u[_].item;M[k.id] || (M[k.id] = !0, x.push(k))
        } return x
      }(e, u, 10), L = 0;L < k.length;L++) {
        var E = k[L];
        E && function(e, t) {
          var n = a("div", "cell");
          n.style.width = y+"px", n.style.height = C+"px";
          var r = da(e, 0, 0, y, b, {
            gold: !0
          });
          r._onFocus = function() {
            if (_) {
              var e = _.scrollLeft, t = _.clientWidth, a = n.offsetLeft, r = n.offsetWidth;
              a < e+40 ? xt(_, Math.max(0, a-40), null, 180): a+r > e+t-40 && xt(_, a+r-t+40, null, 180)
            }
          }, r._onMove = function(e) {
            if ("up" === e) {
              if (o) {
                var a = xe ? xe.querySelector(".detail-episode.is-playing") || xe.querySelector(".detail-episode"): null;
                if (a)return kt(a), !0
              } else {
                var n = Se ? Se.querySelector(".detail-btn.is-focused") || Se.querySelector(".detail-btn"): null;
                if (n)return kt(n), !0
              }
              return!0
            }
            if ("down" === e)return!0;
            if ("left" === e) {
              if (t > 0 && _.children[t-1]) {
                var r = _.children[t-1].querySelector(".poster");
                if (r)return kt(r), !0
              }
              return!0
            }
            if ("right" === e) {
              if (t < k.length-1 && _.children[t+1]) {
                var i = _.children[t+1].querySelector(".poster");
                if (i)return kt(i), !0
              }
              return!0
            }
            return!1
          }, n.appendChild(r);
          var i = a("div", "d-name", e.title);
          i.style.top = b+6+"px", i.style.height = w ? "50px": "64px", i.style.fontSize = w ? "22px": "23px", i.style.lineHeight = w ? "25px": "29px", n.appendChild(i), _.appendChild(n)
        }(E, L)
      }
      xe.appendChild(_)
    }(e)
  }
  function fr(e) {
    for (var t = [], a = 0;a < e;a += 20)t.push({
      start: a, end: Math.min(e, a+20)
    });
    return t
  }
  function vr(e, t) {
    te.detailRange = e, pr(t);
    var a = xe.querySelector(".detail-range.is-selected");
    a && kt(a)
  }
  window.openMovieDetail = sr;
  var hr = null;
  function gr() {
    if (Ot && Ot.isOpen("seasonPopup"))Ot.close("seasonPopup");
    else {
      hr && hr.parentNode && hr.parentNode.removeChild(hr), hr = null;
      var e = xe ? xe.querySelector(".season-arrow"): null;
      e && e.classList.remove("is-open")
    }
  }
  function mr() {
    Me = n("search-keyboard"), _e = n("search-hot"), ke = n("search-results"), Te = n("search-empty"), Le = n("search-hot-grid"), Ee = n("search-result-grid"), Ie = n("search-nav"), r(Me), r(Le), r(Ee), ke && ke.classList.add("scrollable"), (De = a("input", "kb-edit focusable")).type = "text", De.id = "kb-edit-input", De.placeholder = "Buscar películas, series, actores…", De.autocomplete = "off", De.spellcheck = !1, De.readOnly = !0, De.value = te.searchQuery || "", De.oninput = function() {
      kr(De.value)
    }, De.onchange = function() {
      kr(De.value)
    }, De.onkeydown = function(e) {
      if (13 === (e.keyCode || e.which)) {
        try {
          De.blur()
        } catch (e) {}
        Lr();
        var t = Tt(Ee) || n("search-suggestions") && Tt(n("search-suggestions"));
        t && kt(t), e.preventDefault && e.preventDefault()
      }
    }, De._activate = function() {
      if (kt(De), te.searchQuery && te.searchQuery.trim().length > 0) {
        Lr();
        var e = Tt(Ee) || n("search-suggestions") && Tt(n("search-suggestions"));
        e && kt(e)
      } else {
        var t = nt && nt[0] || Me && Me.querySelector(".kb-action.focusable");
        t && kt(t)
      }
    }, De.onclick = function() {
      return De._activate(), !0
    }, De._onMove = function(e) {
      if ("down" === e) {
        var t = Me ? Me.querySelector(".kb-action.focusable") || nt && nt[0]: null;
        if (t)return kt(t), !0
      }
      if ("right" === e) {
        var a = _e && _e.querySelector(".search-hot-refresh") || ke && Tt(ke) || _e && Tt(_e);
        if (a)return kt(a), !0
      }
      return!1
    }, Me.appendChild(De);
    for (var e = a("div", "kb-actions"), t = [{
      cls: "switch", w: 100.5
    }, {
      cls: "clear", w: 100.5
    }, {
      cls: "del", w: 100.5
    }, {
      cls: "go", w: 120
    }], i = 0;i < t.length;i++) {
      var o = a("div", "kb-action focusable "+t[i].cls);
      if ("go" === t[i].cls)o.textContent = "Busca";
      else {
        var l = a("div", "ico");
        "switch" === t[i].cls ? (l.className = "ico ico-switch", l.textContent = "123"): "clear" === t[i].cls ? l.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M11.5 11.5l9 9M20.5 11.5l-9 9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>': l.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M12 7h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H12L4.5 16.7a1 1 0 0 1 0-1.4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M15 12.5l6 7M21 12.5l-6 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>', o.appendChild(l)
      }
      o.style.width = t[i].w+"px", o._kind = t[i].cls, o._activate = function(e) {
        return function() {
          "switch" === e ? Ar(): "clear" === e ? kr(""): "del" === e ? kr(te.searchQuery.slice(0, -1)): Lr()
        }
      }(t[i].cls), e.appendChild(o)
    }
    Me.appendChild(e), nt = [];
    for (var s = [["A", "Á", "B", "C", "D", "E", "É"], ["F", "G", "H", "I", "Í", "J", "K"], ["L", "M", "N", "Ñ", "O", "Ó", "P"], ["Q", "R", "S", "T", "U", "Ú", "Ü"], ["V", "W", "X", "Y", "Z", " "]], d = 0;d < s.length;d++) {
      var c = a("div", "kb-row");
      c.style.top = 264+88.5*d+"px";
      for (var u = 0;u < s[d].length;u++) {
        var p = a("div", "kb-key focusable"+(" " === s[d][u] ? " space": ""), " " === s[d][u] ? "": s[d][u]);
        p._char = s[d][u], p._activate = function(e) {
          return function() {
            kr(te.searchQuery+e)
          }
        }(s[d][u]), Ht(p), c.appendChild(p), nt.push(p)
      }
      Me.appendChild(c)
    }
    var f = a("div", "kb-feedback focusable", "Feedback");
    f._activate = function() {}, Ht(f), Me.appendChild(f);
    var v = document.querySelector(".search-hot-refresh");
    v && (v.classList.add("focusable"), v._activate = function() {
      Mr(), en("Catálogo popular actualizado")
    }, Ht(v)), Mr(), ke.classList.remove("is-active"), Te.classList.remove("is-active"), _e.classList.remove("is-hidden"), _r()
  }
  function yr(e, t) {
    var n = a("div", "search-cell");
    return i(n, t%5*246, 437*Math.floor(t/5), 246, 437), n.appendChild(da(e, 0, 0, 222, 329, {
      gold: !0
    })), n.appendChild(a("div", "s-name", e.title)), n
  }
  function br(e) {
    if (window.DialogManager && window.DialogManager.isOpen("catalogFilter"))window.DialogManager.close("catalogFilter", !!e);
    else {
      var t = pt;
      pt = null, t && t.parentNode && t.parentNode.removeChild(t);
      var a = ft;
      if (ft = null, !e)if (a && wt(a))kt(a);
      else if (a)kt(a);
      else if ("section" === te.screen) {
        var r = n("screen-section");
        r && kt(r.querySelector(".section-sidebar-btn") || r)
      }
    }
  }
  function Cr(e) {
    var t = "", a = [], n = "";
    "string" == typeof e && 0 === e.indexOf("genre:") && (t = String(e.slice(6) || "").trim());
    for (var r = 0;r < u.length;r++) {
      var i = u[r];
      if (i)if (t) {
        for (var o = i.genres || [], l = !1, s = 0;s < o.length;s++)if (d(String(o[s] || "").trim()) === d(t)) {
          l = !0;
          break
        }
        l && a.push(i)
      } else {
        var c = d((i.kind || "")+" "+(i.category || "")+" "+(i.genres || []).join(" ")), p = T(i);
        ("movies" === e ? !p: "series" === e ? p: "anime" === e ? -1 !== c.indexOf("anime") || -1 !== c.indexOf("animacion"): "novels" !== e || (-1 !== c.indexOf("novela") || -1 !== c.indexOf("telenovela"))) && a.push(i)
      }
    }
    t ? n = "Género: "+t: "movies" === e ? n = "Películas": "series" === e ? n = "Series": "anime" === e ? n = "Anime": "novels" === e && (n = "Novelas"), br(!0);
    var f = t ? "Género: "+t: n || "Catálogo", v = t || n || "Filtrado", h = {};
    h[v] = a, rr(f, a, null, {
      sectionTitle: f, categories: [v], categoryMap: h, categoryTitles: {}, allContextItems: a, sourceTab: te.tab
    }, v), en(a.length ? a.length+" títulos en "+f: "No hay títulos en este filtro")
  }
  function wr(e) {
    if (pt)br();
    else {
      var t = a("div", "catalog-filter-dialog"), r = a("div", "catalog-filter-card"), i = a("div", "catalog-filter-title", "Filtrar catálogo"), o = a("div", "catalog-filter-sub", "Elige un tipo o un género"), l = a("div", "catalog-filter-section-label", "Tipo"), s = a("div", "catalog-filter-options"), c = a("div", "catalog-filter-section-label", "Géneros"), p = a("div", "catalog-filter-genres"), f = [], v = [], h = [{
        id: "all", label: "Todo"
      }, {
        id: "movies", label: "Películas"
      }, {
        id: "series", label: "Series"
      }, {
        id: "anime", label: "Anime"
      }, {
        id: "novels", label: "Novelas"
      }], g = {}, m = [];
      ft = e || te.focus, t.appendChild(r), r.appendChild(i), r.appendChild(o), r.appendChild(l), r.appendChild(s);
      for (var y = 0;y < u.length;y++) {
        var b = u[y];
        if (b)for (var C = b.genres || [], w = 0;w < C.length;w++) {
          var S = String(C[w] || "").trim(), x = d(S);
          S && "sin clasificar" !== x && !g[x] && (/^(19|20)\d{2}$/.test(S) || (g[x] = S, m.push(S)))
        }
      }
      m.sort(function(e, t) {
        return e < t ? -1: e > t ? 1: 0
      });
      for (var M = 0;M < h.length;M++)(function(e, t) {
        var n = a("button", "catalog-filter-option focusable", e.label);n._activate = function() {
          Cr(e.id)
        }, n._onMove = function(e) {
          return"left" === e && t > 0 ? (kt(f[t-1]), !0): "right" === e && t < f.length-1 ? (kt(f[t+1]), !0): "down" === e ? !!v[0] && (kt(v[0]), !0): "up" === e || "down" === e
        }, s.appendChild(n), f.push(n)
      })(h[M], M);
      r.appendChild(c), r.appendChild(p);
      for (var _ = function(e, t) {
        if (e && t) {
          var a = t.offsetTop, n = a+t.offsetHeight, r = e.scrollTop, i = r+e.clientHeight;a < r+12 ? xt(e, null, Math.max(0, a-12), 180): n > i-12 && xt(e, null, n-e.clientHeight+12, 180)
        }
      }, k = 0;k < m.length;k++)(function(e, t) {
        var n = a("button", "catalog-filter-option catalog-filter-genre focusable", e);n._activate = function() {
          Cr("genre:"+e)
        }, n._onFocus = function() {
          _(p, n)
        }, n._onMove = function(e) {
          return"left" === e && t%5 > 0 ? (kt(v[t-1]), !0): "right" === e && t%5 < 4 && v[t+1] ? (kt(v[t+1]), !0): "up" === e ? t-5 >= 0 ? (kt(v[t-5]), !0): !f[0] || (kt(f[0]), !0): "down" === e && t+5 < v.length && (kt(v[t+5]), !0)
        }, p.appendChild(n), v.push(n)
      })(m[k], k);
      m.length || p.appendChild(a("div", "catalog-filter-empty", "El catálogo aún no informa géneros.")), pt = t, (n("app") || document.body).appendChild(t), window.DialogManager ? window.DialogManager.open("catalogFilter", t, {
        returnFocus: ft, initialFocus: f[0], fallbackFocus: function() {
          if ("section" === te.screen) {
            var e = n("screen-section");if (e)return e.querySelector(".section-sidebar-btn") || e
          } return null
        }, onClose: function() {
          var e = pt || t;if (pt = null, e && e.parentNode)try {
            e.parentNode.removeChild(e)
          } catch (e) {} ft = null
        }
      }): f[0] && kt(f[0])
    }
  }

  /* === SECTION: SEARCH === */
  function Sr() {
    Me || mr(), qt("search"), te.searchQuery || Mr(), kt(De)
  }
  function xr(e) {
    var t = n("search-suggestions");
    if (t)if (r(t), !e || e.length < 2)t.classList.remove("is-active");
    else {
      for (var i = d(e.trim()), o = [], l = {}, s = 0;s < u.length;s++) {
        var c = u[s];
        if (c && c.title) {
          var p = d(c.title), f = p.indexOf(i);
          if (-1 !== f) {
            var v = p.replace(/[^a-z0-9]/g, "");
            if (!l[v]) {
              l[v] = !0;
              var h = (0 === f ? 100: 50)+10*(parseFloat(c.score) || 0);
              o.push({
                title: c.title, score: h
              })
            }
          }
        }
      }
      o.sort(function(e, t) {
        return t.score-e.score
      });
      var g = o.slice(0, 5);
      if (0 !== g.length) {
        t.classList.add("is-active");
        var m = a("span", "search-sug-label", "Sugerencias:");
        t.appendChild(m);
        for (var y = 0;y < g.length;y++)(function(e) {
          var n = a("button", "search-sug-chip focusable", e);n._activate = function() {
            kr(e)
          }, Ht(n), t.appendChild(n)
        })(g[y].title)
      } else t.classList.remove("is-active")
    }
  }
  function Mr() {
    if (Le && !te.searchQuery) {
      r(Le);
      for (var e = function() {
        for (var e = [], t = {}, a = 0;a < u.length;a++) {
          var n = u[a];if (n && n.title && !t[n.id]) {
            t[n.id] = !0;var r = 0, i = (String(n.category || "")+" "+String(n.kind || "")).toLowerCase();/top|clasificad|popular|ranking|destacad/i.test(i) && (r += 140), /estreno|teatral|cartelera|novedad/i.test(i) && (r += 120), (/2026/.test(i) || "2026" === String(n.year)) && (r += 90), (/2025/.test(i) || "2025" === String(n.year)) && (r += 60), /netflix|hbo|disney|prime|apple|paramount/i.test(i) && (r += 40), r += 15*(parseFloat(n.score) || 0);var o = parseInt(n.year, 10) || 0;o > 2e3 && (r += 2*(o-2e3)), e.push({
              item: n, score: r
            })
          }
        } e.sort(function(e, t) {
          return t.score-e.score
        });for (var l = [], s = {}, d = 0;d < e.length && l.length < 10;d++) {
          var c = e[d].item.title.toLowerCase().replace(/[^a-z0-9]/g, "");s[c] || (s[c] = !0, l.push(e[d].item))
        } return l.length ? l: u.slice(0, 10)
      }(), t = 0;t < e.length;t++)Le.appendChild(yr(e[t], t));
      aa()
    }
  }
  function _r() {
    De && ("INPUT" === De.tagName ? De.value !== (te.searchQuery || "") && (De.value = te.searchQuery || ""): te.searchQuery ? (De.textContent = te.searchQuery, De.classList.remove("is-placeholder")): (De.textContent = "Buscar películas, series…", De.classList.add("is-placeholder")))
  }
  function kr(e) {
    te.searchQuery = e, _r(), Lr()
  }
  function Tr() {
    try {
      De && De.blur && De.blur()
    } catch (e) {}
    try {
      document.activeElement && document.activeElement.blur && document.activeElement.blur()
    } catch (e) {}
    te.searchTimer && (clearTimeout(te.searchTimer), te.searchTimer = null), te.searchQuery = "", _r(), xr(""), Ee && r(Ee), te.searchMatches = [], te.searchPage = 0, Ie && (Ie.textContent = ""), ke && ke.classList.remove("is-active"), Te && Te.classList.remove("is-active"), _e && _e.classList.remove("is-hidden")
  }
  function Lr() {
    var e = te.searchQuery || "", t = d(e.trim());
    if (t) {
      xr(e.trim());
      for (var a = [], n = {}, r = 0;r < u.length;r++) {
        var i = u[r];
        if (i && i.id && !n[i.id]) {
          var o = d(i.title || ""), l = i.alias ? d(i.alias): "", s = 0;
          if (o === t)s += 2e3;
          else if (0 === o.indexOf(t))s += 1e3;
          else {
            -1 !== o.indexOf(" "+t) ? s += 500: -1 !== o.indexOf(t) ? s += 250: l && -1 !== l.indexOf(t) && (s += 150)
          }
          if (s > 0) {
            n[i.id] = !0, s += 15*(parseFloat(i.score) || 0);
            var c = parseInt(i.year, 10) || 0;
            c > 2e3 && (s += 2*(c-2e3));
            var p = (String(i.category || "")+" "+String(i.kind || "")).toLowerCase();
            /top|destacad|estreno|popular|cartelera/i.test(p) && (s += 100), /netflix|hbo|disney|prime|apple|paramount/i.test(p) && (s += 50), a.push({
              item: i, score: s
            })
          }
        }
      }
      a.sort(function(e, t) {
        return t.score-e.score
      });
      for (var f = [], h = 0;h < a.length;h++)f.push(a[h].item);
      if (Dr(f), te.searchTimer && clearTimeout(te.searchTimer), "portal" === v.mode && t.length >= 2) {
        var g = ++te.searchSeq;
        te.searchTimer = setTimeout(function() {
          z("search", {
            value: e.trim()
          }, function(e, t) {
            if (g === te.searchSeq && !e && t && !1 !== t.returnValue && t.items && t.items.length) {
              for (var a = f.slice(), n = {}, r = 0;r < a.length;r++)n[String(a[r].id)] = !0;for (var i = 0;i < t.items.length;i++) {
                var o = L(t.items[i], a.length+1);n[String(o.id)] || (n[String(o.id)] = !0, a.push(o))
              } Dr(a)
            }
          })
        }, 350)
      }
    } else xr(""), Tr()
  }
  window.toggleSeasonPopup = function(e, t) {
    if (Ot && Ot.isOpen("seasonPopup"))Ot.close("seasonPopup");
    else if (hr)gr();
    else if (t && t.seasons && !(t.seasons.length < 2)) {
      var n = e ? e.querySelector(".season-arrow"): null;
      n && n.classList.add("is-open"), hr = a("div", "season-popup");
      var r = Math.min(330, 54*t.seasons.length);
      hr.style.position = "absolute", hr.style.left = "80px", hr.style.top = "100px", hr.style.width = "280px", hr.style.maxHeight = "330px", hr.style.height = r+"px";
      for (var i = "number" == typeof te.detailSeason ? te.detailSeason: 0, o = null, l = 0;l < t.seasons.length;l++)(function(e) {
        var n = t.seasons[e], r = e === i, l = a("div", "season-popup-item focusable"+(r ? " is-selected": "")), s = "Temporada "+(n.number || e+1);l.appendChild(a("span", "season-item-text", s));var d = a("img", "season-item-check");d.decoding = "async", d.src = "assets/original/vod/icon_nation_selected.png", d.alt = "", l.appendChild(d), (r || !o && 0 === e) && (o = l), l._activate = function() {
          gr(), te.detailSeason !== e && (te.detailSeason = e, te.detailRange = 0, te.detailEpisode = null, js("Cargando temporada…"), z("detail", {
            contentId: n.id
          }, function(e, a) {
            if (!e && a && !1 !== a.returnValue) {
              var r = t.seasons && t.seasons.length > 1 ? t.seasons: t._catalogSeasons, i = t._catalogSeasons;a.item && G(t, a.item), i && (t._catalogSeasons = i), r && r.length && (t.seasons = r, t.kind = "serie", t.type = "teleplay"), t.episodes = a.episodes || [], t.seasonId = n.id, n._episodes = t.episodes, te.detailEpisode = t.episodes[0] || null
            } pr(t)
          }))
        }, l._onMove = function(a) {
          return"up" === a ? !(e > 0 && hr.children[e-1]) || (kt(hr.children[e-1]), !0): "down" === a ? !(e < t.seasons.length-1 && hr.children[e+1]) || (kt(hr.children[e+1]), !0): "left" === a || "right" === a
        }, hr.appendChild(l)
      })(l);
      xe ? xe.appendChild(hr): document.body.appendChild(hr);
      var s = e || te.focus;
      Ot.open("seasonPopup", hr, {
        returnFocus: s, initialFocus: o, onClose: function() {
          hr && hr.parentNode && hr.parentNode.removeChild(hr), hr = null;var e = xe ? xe.querySelector(".season-arrow"): null;e && e.classList.remove("is-open")
        }
      })
    }
  };
  var Er = 10;
  function Dr(e) {
    te.searchMatches = e || [], te.searchPage = 0, Ir(0, -1)
  }
  function Ir(e, t) {
    var a = te.searchMatches || [];
    if (_e.classList.add("is-hidden"), ke.classList.add("is-active"), r(Ee), 0 === a.length)return Te.classList.add("is-active"), void (Ie && (Ie.textContent = ""));
    Te.classList.remove("is-active");
    var n = Math.ceil(a.length/Er), i = Math.max(0, Math.min(n-1, e || 0));
    te.searchPage = i;
    var l = i*Er, s = Math.min(a.length, l+Er);
    Ie && (r(Ie), n > 1 ? function() {
      var prevBtn = document.createElement("button");
      prevBtn.type = "button", prevBtn.className = "search-nav-btn", prevBtn.textContent = "‹ Anterior", i <= 0 && (prevBtn.disabled = !0), prevBtn.onclick = function(ev) {
        ev && ev.stopPropagation && ev.stopPropagation(), i > 0 && Ir(i-1, -1)
      };
      var lbl = document.createElement("span");
      lbl.className = "search-nav-label", lbl.textContent = "Resultados "+(l+1)+"-"+s+" de "+a.length+"  ·  Página "+(i+1)+"/"+n;
      var nextBtn = document.createElement("button");
      nextBtn.type = "button", nextBtn.className = "search-nav-btn", nextBtn.textContent = "Siguiente ›", i >= n-1 && (nextBtn.disabled = !0), nextBtn.onclick = function(ev) {
        ev && ev.stopPropagation && ev.stopPropagation(), i < n-1 && Ir(i+1, -1)
      }, Ie.appendChild(prevBtn), Ie.appendChild(lbl), Ie.appendChild(nextBtn)
    }(): Ie.textContent = "Resultados "+(l+1)+"-"+s+" de "+a.length);
    for (var d = l;d < s;d++) {
      var c = d-l, u = yr(L(a[d], d+1), c), p = u.querySelector(".poster");
      p && function(e, t) {
        p._onMove = function(n) {
          return"down" === n && e >= 5 && s < a.length ? (Ir(i+1, t), !0): "up" === n && e < 5 && l > 0 && (Ir(i-1, 5+t), !0)
        }
      }(c, c%5), Ee.appendChild(u)
    }
    if (Ee.style.height = "874px", t >= 0) {
      var f = Ee.querySelectorAll(".poster.focusable")[t];
      f || (f = Tt(Ee)), f && kt(f)
    } else if ("search" === te.screen && (o(te.focus, ".search-hot") || o(te.focus, ".search-results"))) {
      var v = Tt(Ee);
      v && kt(v)
    }
    aa(20)
  }
  function Ar() {
    te.searchNumeric = !te.searchNumeric;
    var e = Me.querySelector(".kb-action.switch .ico");
    e && (e.className = "ico ico-switch", e.textContent = te.searchNumeric ? "ABC": "123");
    var t = Me.querySelectorAll(".kb-row:not(.kb-row-num)");
    if (te.searchNumeric) {
      for (var n = 0;n < t.length;n++)t[n].classList.add("hidden");
      if (!Me.querySelector(".kb-row-num"))for (var r = [["1", "2", "3", "4", "5", "6", "7"], ["8", "9", "0", " "]], i = 0;i < r.length;i++) {
        var o = a("div", "kb-row kb-row-num");
        o.style.top = 264+88.5*i+"px";
        for (var l = 0;l < r[i].length;l++) {
          var s = a("div", "kb-key focusable"+(" " === r[i][l] ? " space": ""), " " === r[i][l] ? "": r[i][l]);
          s._activate = function(e) {
            return function() {
              kr(te.searchQuery+e)
            }
          }(r[i][l]), o.appendChild(s)
        }
        Me.appendChild(o)
      }
      for (var d = Me.querySelectorAll(".kb-row-num"), c = 0;c < d.length;c++)d[c].classList.remove("hidden")
    } else {
      for (var u = 0;u < t.length;u++)t[u].classList.remove("hidden");
      nt.forEach(function(e) {
        e.classList.remove("hidden")
      });
      for (var p = Me.querySelectorAll(".kb-row-num"), f = 0;f < p.length;f++)p[f].classList.add("hidden")
    }
  }
  function Nr() {
    Ae = n("settings-menu"), Ne = n("settings-right"), r(Ae), r(Ne), it = [];
    for (var t = null, o = 0;o < Z.length;o++) {
      var l = Z[o];
      if (l.group && l.group !== t) {
        var s = a("div", "settings-group", t = l.group);
        Ae.appendChild(s)
      }
      var d = a("div", "settings-item focusable"), c = a("div", "settings-icon");
      c.innerHTML = ee[l.id] || "", d.appendChild(c);
      var u = a("div", "settings-text");
      u.appendChild(a("div", "settings-label", l.label)), l.desc && u.appendChild(a("div", "settings-desc", l.desc)), d.appendChild(u), d._index = o, d._activate = function(e) {
        return function() {
          "telegram" !== Z[e].id ? "donations" !== Z[e].id ? Pr(e, !0): pn(): ln()
        }
      }(o), d._onMove = function(e) {
        if ("right" === e) {
          var t = Tt(Ne.querySelector(".settings-panel.is-active"));
          return t && kt(t), !0
        }
        return!1
      }, Ae.appendChild(d), it.push(d)
    }
    for (var p in (rt = {}).profile = Vr(), rt.history = Rr(), rt.addons = Br(), rt.share = function() {
      var e = a("div", "settings-panel share-panel");e.appendChild(a("div", "share-head", "Compartir Jixen")), e.appendChild(a("div", "share-sub", "Jixen Media Player — experiencia fluida, interfaz OLED Dark y sincronización automática en segundo plano."));var t = a("div", "share-free");t.appendChild(a("div", "share-free-badge", "100% GRATIS")), t.appendChild(a("div", "share-free-text", "Jixen es una aplicación gratuita y abierta, diseñada para ofrecer una reproducción rápida y limpia.")), e.appendChild(t);var r = a("div", "share-qr-box"), i = a("img", "share-qr");i.loading = "lazy", i.decoding = "async", i.src = "images/icon.png", i.alt = "Jixen", r.appendChild(i);var o = a("div", "share-qr-text");return o.appendChild(a("div", "share-qr-title", "Jixen Media Player · by JeedX")), o.appendChild(a("div", "share-qr-line", "Versión instalada: v1.0.0. El catálogo y la configuración remota se mantienen actualizados automáticamente.")), r.appendChild(o), e.appendChild(r), e
    }(), rt.playback = function() {
      var e = qr("Configuración global de reproducción");e.appendChild(a("div", "sp-global-note", "Estas preferencias se aplican automáticamente a todas las películas y series nuevas.")), e.appendChild(i(a("div", "sp-hr"), 0, 168, 1478, 1)), Fr(e, 188, "Reproductor", ["Normal (directo)", "Modo fluido"], "streamMode", "smooth" === te.playback.streamMode ? 1: 0), Fr(e, 272, "Calidad preferida", ["Automática (hasta 4K)", "1080p (Recomendada)", "720p (Ahorro)"], "quality", "1080" === te.playback.quality ? 1: "720" === te.playback.quality ? 2: 0), Fr(e, 356, "Formato de pantalla", ["Pantalla completa", "Normal", "16:9", "4:3"], "screen", te.playback.screen), Fr(e, 440, "Audio preferido", ["Español", "Portugués", "Inglés"], "audio", te.playback.audio), e.appendChild(i(a("div", "sp-hr"), 0, 524, 1478, 1)), e.appendChild(a("div", "sp-subtitle-h", "Subtítulos"));var t = a("div", "sp-switch focusable "+(te.playback.subtitle ? "on": "off"));return t._activate = function() {
        te.playback.subtitle = !te.playback.subtitle, t.className = "sp-switch focusable "+(te.playback.subtitle ? "on": "off"), le(), kt(t)
      }, e.appendChild(t), Fr(e, 598, "Idioma", ["Español", "Portugués", "Inglés"], "subLang", te.playback.subLang), Fr(e, 682, "Tamaño", ["Normal", "Grande", "Pequeño"], "size", te.playback.size), function(e) {
        var t = a("div", "pb-row");t.style.top = "754px", t.appendChild(a("div", "pb-label", "Estilo"));var n = ["white", "yellow", "cyan"].indexOf(te.playback.style);n < 0 && (n = 0);for (var r = ["#ffffff", "#f6e33f", "#ffffff"], i = 0;i < 3;i++) {
          var o = a("div", "pb-opt focusable"+(i === n ? " is-checked": ""));o.style.marginLeft = (0 === i ? 0: 28)+"px", o.appendChild(a("div", "radio"));var l = a("span", null, "Aa");l.style.color = r[i], 2 === i && (l.style.background = "#000000", l.style.display = "inline-block", l.style.width = "94px", l.style.height = "50px", l.style.lineHeight = "50px", l.style.fontSize = "28px"), o.appendChild(l), o._group = "style", o._index = i, o._activate = function() {
            te.playback.style = ["white", "yellow", "cyan"][this._index] || "white", to(), le();for (var t = e.querySelectorAll(".pb-opt"), a = 0;a < t.length;a++)"style" === t[a]._group && t[a].classList.toggle("is-checked", t[a]._index === this._index)
          }, t.appendChild(o)
        } e.appendChild(t)
      }(e), Fr(e, 838, "Motor de vídeo", ["Reproductor Nativo (Hardware)", "HTML5 Estándar"], "videoEngine", window.JixenNativePlayer && "html5" === window.JixenNativePlayer.getMode() ? 1: 0), e
    }(), rt.netdiag = function() {
      var t = qr("Diagnóstico de red");t.appendChild(a("div", "dg-note", "Comprueba si tu operador de internet está bloqueando los servidores de Jixen. La app ya usa un DNS seguro (DNS-over-HTTPS) para evitarlo; esta prueba solo lo muestra.")), t.appendChild(i(a("div", "sp-hr"), 0, 168, 1478, 1));var n = a("div", "dg-btn focusable", "Analizar red");i(n, 52, 188, 232, 60);var o = a("div", "dg-btn dg-report-btn focusable", "Generar reporte");i(o, 296, 188, 268, 60);var l = a("div", "dg-btn dg-report-btn focusable", "Ver TV en vivo");i(l, 576, 188, 244, 60);var s = a("div", "dg-btn dg-report-btn focusable", "Ver Modo Fluido");i(s, 832, 188, 268, 60);var d = a("div", "dg-btn dg-report-btn focusable", "Nueva Identidad");i(d, 1112, 188, 268, 60);var c = a("div", "dg-summary", 'Pulsa "Analizar red" para empezar.');i(c, 52, 262, 1380, 64);var u = a("div", "dg-head");i(u, 52, 340, 1380, 44), u.appendChild(a("span", "dg-host", "Dominio")), u.appendChild(a("span", "dg-local", "DNS del televisor")), u.appendChild(a("span", "dg-state", "Estado")), u.appendChild(a("span", "dg-ip", "Dirección real (DNS seguro)"));var p = a("div", "dg-list");i(p, 52, 388, 1380, 420);var f = a("div", "dg-env", "");i(f, 52, 816, 1380, 30), Ur = f;var v = a("div", "dg-foot", 'Si el estado dice "Bloqueado", tu operador está interceptando el nombre del servidor, pero la app ya conecta por la dirección real. El reproductor Normal y el Modo Fluido usan este mismo DNS seguro. Si el vídeo sigue sin abrir con la conexión en verde, el bloqueo es por dirección: hace falta un túnel (VPN local).');return i(v, 52, 852, 1380, 110), n._activate = function() {
        Gr(n, c, p)
      }, l._activate = function() {
        z("liveLog", {
          events: []
        }, function(t, n) {
          var r = n && n.events || [], i = n && n.proxyStats, o = [];o.push("REPRODUCCION TV EN VIVO"), o.push("Version: "+e), o.push("Ahora: "+(te.playerMode || "sin reproduccion")+" | modo "+(te.streamMode || "normal")+(te.streamError ? " | error "+Xr(te.streamError): "")), o.push(""), t ? o.push("Servicio: "+Xr(t)): r.length || o.push("Sin eventos todavia. Abre un canal de TV, espera un rato y vuelve aqui.");for (var s = Math.max(0, r.length-16);s < r.length;s++) {
            var d = r[s] || {};o.push(Xr(d.ev || "?")+"  t="+(d.t || 0)+"s  rs="+(d.rs || 0)+"  err="+(d.err || 0)+"  buf="+(d.buf || 0)+(d.b0 ? "-"+d.b0: "")+(d.ns ? "  ns="+d.ns: "")+(d.ch ? "  "+Xr(d.ch): ""))
          } if (o.push(""), i && o.push("PROXY CDN: peticiones "+(i.reqs || 0)+" | errores "+(i.errors || 0)+" | timeouts "+(i.timeouts || 0)+" | HTTP>=400 "+(i.badStatus || 0)+(i.lastError ? " | ultimo: "+Xr(i.lastError): "")), i && i.hls && i.hls.length) {
            for (var u = [], f = Math.max(0, i.hls.length-4);f < i.hls.length;f++) {
              var v = i.hls[f] || {};u.push("segs="+(v.segs || 0)+"/"+(v.out || v.segs || 0)+(v.l247 ? " 247": "")+" tipo="+(v.type || "?")+(v.end ? " FIN": "")+" tgt="+(v.tgt || 0)+" ms="+(v.ms || "?")+"/"+(v.oms || v.ms || "?")+(v.st ? " start="+v.st: ""))
            } o.push("HLS: "+u.join(" | "))
          } if (i && i.seg && i.seg.length) {
            for (var h = [], g = Math.max(0, i.seg.length-4);g < i.seg.length;g++) {
              var m = i.seg[g] || {};h.push("hace "+Math.max(0, Math.round((Date.now()-(m.at || 0))/1e3))+"s c="+(m.code || 0)+" "+Math.round((m.len || 0)/1024)+"KB "+(m.ms || 0)+"ms"+(m.err ? " "+Xr(m.err): ""))
            } o.push("SEG: "+h.join(" | "))
          } var _ae = window.JixenDiag && window.JixenDiag.get ? window.JixenDiag.get(): [];if (_ae.length) {
            o.push(""), o.push("ERRORES APP ("+_ae.length+"):");for (var _i = Math.max(0, _ae.length-8);_i < _ae.length;_i++) {
              var _x = _ae[_i] || {};o.push("  -"+Math.max(0, Math.round((Date.now()-(_x.t || 0))/1e3))+"s ["+Xr(_x.src || "app")+"] "+Xr(_x.msg || ""))
            }
          } var _se = n && n.errorLog || [];if (_se.length) {
            o.push(""), o.push("ERRORES SERVICIO ("+_se.length+"):");for (var _j = Math.max(0, _se.length-8);_j < _se.length;_j++) {
              var _y = _se[_j] || {};o.push("  -"+Math.max(0, Math.round((Date.now()-(_y.at || 0))/1e3))+"s ["+Xr(_y.src || "svc")+"] "+Xr(_y.msg || ""))
            }
          } o.push("Foto de esta pantalla = lo que necesito para ver el corte.");for (var y = a("div", "dg-report", o.join("\n"));p.firstChild; )p.removeChild(p.firstChild);p.appendChild(y), c.className = "dg-summary ok", c.textContent = "Log listo. Toma una foto de esta pantalla.", kt(l)
        }, 8e3)
      }, s._activate = function() {
        var t = [];t.push("MODO FLUIDO (relay FFmpeg)"), t.push("Version: "+e), t.push("TV: Smart TV "+(Bl() || "9.0")+" | contenedor previsto: "+Cs()), t.push("Ahora: "+(te.playerMode || "sin reproduccion")+" | modo "+(te.streamMode || "normal")+(te.streamError ? " | error "+Xr(te.streamError): ""));try {
          t.push("Titulo: "+Xr(te.playerItem && (te.playerItem.title || te.playerItem.name || te.playerItem.id) || "ninguno"))
        } catch (e) {} t.push("Modo Fluido automatico en este titulo: "+(Ao() ? "permitido (solo si Normal no da imagen)": Lo() ? "bloqueado (quedo en Normal)": "desactivado en esta TV (solo manual)")), t.push("Motivo del modo actual: "+Io()), ys && t.push("Ultima salida de Modo Fluido: "+Xr(ys.reason)+" | contenedor: "+Xr(ys.container || "-")+" | videoWidth="+(ys.width || 0)+" cuadros="+(ys.frames < 0 ? "no informa": ys.frames)+" bytesVideo="+(ys.bytes < 0 ? "no informa": ys.bytes)+" | hace "+Math.max(0, Math.round((Date.now()-(ys.at || 0))/1e3))+" s");try {
          var n = No(te.playerItem);t.push("Modo guardado de este titulo: "+(n && Object.prototype.hasOwnProperty.call(Co, n) ? Co[n] ? "Fluido": "Normal": "sin preferencia (usa el ajuste global)"))
        } catch (e) {} t.push("Ajuste global de reproduccion: "+(te.playback && "smooth" === te.playback.streamMode ? "Fluido": "Normal")), t.push(""), t.push("Ultimo intento de abrir un titulo:"), _o ? (t.push("  modo pedido: "+Xr(_o.mode)+" | relay: "+(_o.relay ? "si": "no")+" | contenedor: "+Xr(_o.container || "-")+(_o.reason ? " | motivo: "+Io(): "")+(_o.retry ? " | reintento Normal": "")), t.push("  resultado: "+(_o.ok ? "resuelto": "FALLO")+(_o.url ? " | reproductor: "+Xr(_o.url): "")+" | hace "+Math.max(0, Math.round((Date.now()-(_o.at || 0))/1e3))+" s"), _o.error && t.push("  error: "+Xr(_o.error))): t.push("  (sin intentos en esta sesion)"), t.push(""), z("ping", {}, function(e, n) {
          if (e)t.push("Servicio: "+Xr(e));else if (n) {
            t.push("Servicio: v"+Xr(n.version || "?")+" | Node "+Xr(n.node || "?")+" | "+Xr(n.platform || "?")), t.push("ffmpeg: "+(n.relayAvailable ? "disponible": "NO ejecutable en esta TV")+(n.ffmpegPath ? " | "+Xr(n.ffmpegPath): ""));var r = n.loadErrors || [];if (r.length) {
              t.push("Modulos que no cargaron:");for (var i = 0;i < r.length && i < 8;i++) {
                var o = r[i] || {};t.push("  "+Xr(o.module || "?")+": "+Xr(o.message || "?"))
              }
            } var l = n.relayState;if (l) {
              t.push("Relay: "+Xr(l.state || "?")+(l.error ? " ("+Xr(l.error)+")": "")+(l.running ? " | activo": " | detenido")), l.tmp && t.push("Copia temporal: "+Xr(l.tmp));var d = l.log || [];t.push(""), t.push("Ultimos eventos del relay:"), d.length || t.push("  (vacio) Todavia no se pidio Modo Fluido en esta sesion.");for (var u = 0;u < d.length;u++)t.push("  "+Xr(d[u]))
            } else t.push("El servicio no informa estado del relay (modulo ffmpeg-relay sin cargar).");var _fe = n && n.errorLog || [];if (_fe.length) {
              t.push(""), t.push("Ultimos errores del servicio ("+_fe.length+"):");for (var _k = Math.max(0, _fe.length-6);_k < _fe.length;_k++) {
                var _z = _fe[_k] || {};t.push("  -"+Math.max(0, Math.round((Date.now()-(_z.at || 0))/1e3))+"s ["+Xr(_z.src || "svc")+"] "+Xr(_z.msg || ""))
              }
            }
          } else t.push("Servicio: sin respuesta");t.push(""), t.push("Foto de esta pantalla = lo que necesito para ver por que no arranca.");for (var f = a("div", "dg-report", t.join("\n"));p.firstChild; )p.removeChild(p.firstChild);p.appendChild(f), c.className = "dg-summary ok", c.textContent = "Diagnostico de Modo Fluido listo. Toma una foto de esta pantalla.", kt(s)
        }, 12e3)
      }, d._activate = function() {
        c.className = "dg-summary", c.textContent = "Restableciendo identidad y renovando sesión...", z("setSession", {
          action: "reset"
        }, function(e, t) {
          e ? (c.className = "dg-summary err", c.textContent = "Error al restablecer identidad: "+Xr(e && e.message || e), en("Error al restablecer identidad")): (c.className = "dg-summary ok", c.textContent = "Identidad restablecida con éxito. Nueva sesión activa.", en("Nueva identidad asignada")), kt(d)
        }, 15e3)
      }, o._activate = function() {
        !function(e, t) {
          if (!Hr.report) {
            Hr.runId++, Hr.running = !1;var n = window.__jixenViewport || {};Hr.report = {
              version: (document.querySelector(".welcome-version") || {}).textContent || "desconocida", verdict: "sin respuesta", partial: !0, pending: !0, screen: {
                w: n.w || 0, h: n.h || 0, scale: n.scale || 0, panelW: n.panelW || 0, panelH: n.panelH || 0
              }, layers: {}, hosts: []
            }
          } r(t);var i = a("div", "dg-report", function(e) {
            var t = [], a = e.screen || {}, n = e.layers || {}, r = e.hosts || [];t.push("REPORTE DE SOPORTE JIXEN"), t.push("Versión: "+(e.version || "desconocida")), t.push("Pantalla: "+(a.w && a.h ? a.w+"×"+a.h: "sin datos")+(a.panelW && a.panelH ? " | panel "+a.panelW+"×"+a.panelH: "")+(a.scale ? " | escala "+a.scale: "")), t.push("Red: "+(e.verdict || "sin resultado")+(e.partial ? " (parcial)": "")), e.pending && t.push("Diagnóstico: sin respuesta / detenido para generar este reporte"), e.serviceError && t.push("Servicio: "+Xr(e.serviceError)), t.push("Portal: "+$r(n.portal)), t.push("Sesión: "+$r(n.session)), t.push("TV en vivo: "+$r(n.live)), t.push("Películas/series: "+$r(n.vod)), t.push("Catálogo: "+function() {
              var e = b;return e && e.total ? (e.moviezone ? "respaldo MovieZone ("+e.moviezone+" de "+e.total+" títulos)": "portal Jixen ("+e.total+" títulos)")+" | actualizado hace "+Math.max(0, Math.round((Date.now()-(e.at || 0))/1e3))+" s": "sin datos en esta sesión"
            }()), t.push("Reproductor: "+(te.playerMode || "sin reproducción")+" | modo "+(te.streamMode || "normal")+(te.streamError ? " | error "+Xr(te.streamError): ""));var i = e && e.devMode || te.devMode;i && t.push("Auto-sync: "+(i.enabled ? i.registered ? "Renovación automática activa": i.message || "Activo": "Configuración remota en segundo plano"));var o = window.__jixenTiming || {};"number" == typeof o.resolveMs && o.resolveMs >= 0 && t.push("Tiempos: resolver "+Math.round(o.resolveMs)+" ms | primer cuadro "+("number" == typeof o.firstFrameMs && o.firstFrameMs >= 0 ? Math.round(o.firstFrameMs/100)/10+" s": "pendiente"));for (var l = 0;l < r.length && l < 5;l++)t.push("Host "+(l+1)+": "+Xr(r[l].host)+" — "+zr(r[l]));var s = e.liveLog || [];if (s.length) {
              t.push(""), t.push("TV EN VIVO (ultimos eventos):");for (var d = 0;d < s.length && d < 14;d++) {
                var c = s[d] || {};t.push("  "+Xr(c.ev || "?")+" t="+(c.t || 0)+"s rs="+(c.rs || 0)+" err="+(c.err || 0)+" buf="+(c.buf || 0)+(c.b0 ? "-"+c.b0: "")+(c.ns ? " ns="+c.ns: "")+(c.ch ? " "+Xr(c.ch): ""))
              }
            } var u = e.proxyStats;u && t.push("", "PROXY CDN: peticiones "+(u.reqs || 0)+" | errores "+(u.errors || 0)+" | timeouts "+(u.timeouts || 0)+" | HTTP>=400 "+(u.badStatus || 0)+(u.lastError ? " | ultimo: "+Xr(u.lastError): ""));var p = e.proxyStats && e.proxyStats.hls;if (p && p.length) {
              for (var f = [], v = Math.max(0, p.length-4);v < p.length;v++) {
                var h = p[v] || {};f.push("segs="+(h.segs || 0)+"/"+(h.out || h.segs || 0)+(h.l247 ? " 247": "")+" tipo="+(h.type || "?")+(h.end ? " FIN": "")+" tgt="+(h.tgt || 0)+" ms="+(h.ms || "?")+"/"+(h.oms || h.ms || "?")+(h.st ? " start="+h.st: ""))
              } t.push("HLS: "+f.join(" | "))
            } var g = e.proxyStats && e.proxyStats.seg;if (g && g.length) {
              for (var m = [], y = Math.max(0, g.length-4);y < g.length;y++) {
                var C = g[y] || {};m.push("hace "+Math.max(0, Math.round((Date.now()-(C.at || 0))/1e3))+"s c="+(C.code || 0)+" "+Math.round((C.len || 0)/1024)+"KB "+(C.ms || 0)+"ms"+(C.err ? " "+Xr(C.err): ""))
              } t.push("SEG: "+m.join(" | "))
            } var w = e.relay;if (w) {
              t.push("", "MODO FLUIDO: "+Xr(w.state || "?")+(w.error ? " ("+Xr(w.error)+")": "")+(w.running ? " | relay activo": " | relay detenido"));for (var S = w.log || [], x = 0;x < S.length;x++)t.push("  "+Xr(S[x]))
            } var _ra = window.JixenDiag && window.JixenDiag.get ? window.JixenDiag.get(): [];if (_ra.length) {
              t.push("", "ERRORES APP (ultimos):");for (var _ri = Math.max(0, _ra.length-10);_ri < _ra.length;_ri++) {
                var _rx = _ra[_ri] || {};t.push("  -"+Math.max(0, Math.round((Date.now()-(_rx.t || 0))/1e3))+"s ["+Xr(_rx.src || "app")+"] "+Xr(_rx.msg || ""))
              }
            } var _rs = e.errorLog || [];if (_rs.length) {
              t.push("", "ERRORES SERVICIO (ultimos):");for (var _rj = Math.max(0, _rs.length-10);_rj < _rs.length;_rj++) {
                var _ry = _rs[_rj] || {};t.push("  -"+Math.max(0, Math.round((Date.now()-(_ry.at || 0))/1e3))+"s ["+Xr(_ry.src || "svc")+"] "+Xr(_ry.msg || ""))
              }
            } return t.push(""), t.push("Privacidad: este reporte no incluye enlaces, tokens, cabeceras ni historial."), t.push("Toma una foto de esta pantalla y envíala al soporte."), t.join("\n")
          }(Hr.report));t.appendChild(i), e.className = "dg-summary ok", e.textContent = "Reporte listo. Toma una foto de esta pantalla y envíala al soporte."
        }(c, p)
      }, t._ensureDiag = function() {
        Hr.report ? Wr(c, p, Hr.report): Gr(n, c, p)
      }, t.appendChild(n), t.appendChild(o), t.appendChild(l), t.appendChild(s), t.appendChild(d), t.appendChild(c), t.appendChild(u), t.appendChild(p), t.appendChild(f), t.appendChild(v), t
    }(), rt.parent = function() {
      var e = a("div", "settings-panel");e.appendChild(a("div", "pl-title", "Contenido para adultos (+18)")), e.appendChild(a("div", "pl-tip", "Elige si deseas mostrar contenido y canales clasificados para mayores de edad en este televisor.")), e.appendChild(a("div", "pl-label", "Contenido +18"));var t = a("div", "sp-switch focusable "+(te.adultEnabled ? "on": "off")), n = a("div", "pl-note", te.adultEnabled ? "Activo: se mostrarán categorías y canales +18.": "Desactivado: se ocultarán categorías y canales +18.");return t._activate = function() {
        te.adultEnabled = !te.adultEnabled, re.adultEnabled = te.adultEnabled, oe(ae, re), t.className = "sp-switch focusable "+(te.adultEnabled ? "on": "off"), n.textContent = te.adultEnabled ? "Activo: se mostrarán categorías y canales +18.": "Desactivado: se ocultarán categorías y canales +18.", Ja(Pa), ns(te.channel), en(te.adultEnabled ? "Contenido +18 habilitado": "Contenido +18 oculto"), kt(t)
      }, e.appendChild(t), e.appendChild(n), e
    }(), rt.display = function() {
      var e = qr("Pantalla y compatibilidad"), t = a("div", "sp-global-note", "La compatibilidad 720p se aplica al instalar esta versión. Este ajuste no reduce ni modifica la superficie de vídeo."), n = a("div", "pb-row"), r = [{
        id: "auto", label: "Automático"
      }, {
        id: "hd", label: "Compatibilidad HD"
      }];e.appendChild(t), n.style.top = "210px";var i = a("div", "pb-label", "Tamaño de interfaz");i.style.width = "400px", i.style.minWidth = "400px", i.style.whiteSpace = "nowrap", n.appendChild(i);for (var o = 0;o < r.length;o++)(function(e) {
        var t = a("div", "pb-opt focusable"+(re.uiScaleMode === e.id ? " is-checked": ""));t.style.marginLeft = 0 === e.index ? 0: "28px", t.appendChild(a("div", "radio")), t.appendChild(a("span", null, e.label)), t._activate = function() {
          re.uiScaleMode = e.id, oe(ae, re), Vd(), en("hd" === e.id ? "Compatibilidad HD activada": "Tamaño automático restaurado");for (var a = n.querySelectorAll(".pb-opt"), r = 0;r < a.length;r++)a[r].classList.toggle("is-checked", a[r] === t);kt(t)
        }, n.appendChild(t)
      })({
        id: r[o].id, label: r[o].label, index: o
      });return e.appendChild(n), e
    }(), rt.feedback = function() {
      var e = a("div", "settings-panel");e.appendChild(a("div", "fb-title", "Ayuda y Diagnóstico")), e.appendChild(a("div", "fb-hr")), e.appendChild(a("div", "fb-contact", "Si detectas un corte o error de reproducción, abre la sección Diagnóstico para generar un reporte limpio con los registros recientes.")), e.appendChild(a("div", "fb-qr-note", "Jixen Media Player v1.0.0 · by JeedX"));var t = a("div", "fb-qr"), n = a("img", "fb-qr-img");n.loading = "lazy", n.decoding = "async", n.src = "images/icon.png", n.alt = "Jixen", t.appendChild(n), e.appendChild(t);var r = a("div", "fb-help focusable", "Abrir Diagnóstico");return r._activate = function() { Pr("netdiag", !0) }, e.appendChild(r), e
    }(), rt.about = function() {
      var t = a("div", "settings-panel");t.appendChild(a("div", "sp-title plain", "Sobre nosotros")), t.appendChild(i(a("div", "sp-hr soft"), 0, 165, 1498, 1)), t.appendChild(a("div", "sp-about-body", "Jixen Media Player ofrece películas, series, anime, novelas y canales en vivo con interfaz OLED Dark pensada para control remoto y sincronización automática."));var l = a("div", "sp-about-update-box");l.appendChild(a("div", "sp-about-update-title", "Sincronización de Jixen")), l.appendChild(a("div", "sp-about-update-desc", "Versión instalada: v"+e+". El catálogo, las semillas y el protocolo se sincronizan automáticamente en segundo plano."));var s = a("div", "sp-about-update-row"), d = a("button", "sp-about-update-btn focusable", "Sincronizar catálogo y config"), c = a("span", "sp-about-update-msg");return d._activate = function() {
        d.textContent = "Sincronizando...", c.textContent = "", z("refreshConfig", {}, function(err, res) {
          d.textContent = "Sincronizar catálogo y config", j(), err ? (c.textContent = "Catálogo recargado (config remota: "+(err && err.message || err)+")", c.style.color = "#f59e0b"): (c.textContent = "✓ Catálogo y protocolo actualizados (v"+e+").", c.style.color = "#22c55e")
        })
      }, s.appendChild(d), s.appendChild(c), l.appendChild(s), t.appendChild(l), t
    }(), rt)rt.hasOwnProperty(p) && Ne.appendChild(rt[p])
  }

  /* === SECTION: SETTINGS & DIAGNOSTICS === */
  function Or() {
    Ae || Nr(), qt("settings"), Pr(0, !1), kt(it[0])
  }
  function Pr(e, t) {
    if ("string" == typeof e)for (var a = 0;a < Z.length;a++)if (Z[a].id === e) {
      e = a;
      break
    }
    e = Number(e) || 0;
    var r = Z[e] && Z[e].id || "profile", i = n("screen-settings");
    if (i && i.classList.toggle("is-history-view", "history" === r), "profile" === r && rt.profile && Ne) {
      var o = Vr();
      Ne.replaceChild(o, rt.profile), rt.profile = o
    } else if ("history" === r && rt.history && Ne) {
      var l = Rr();
      Ne.replaceChild(l, rt.history), rt.history = l
    } else if ("addons" === r && rt.addons && Ne) {
      var s = Br();
      Ne.replaceChild(s, rt.addons), rt.addons = s
    } else"netdiag" === r && rt.netdiag && rt.netdiag._ensureDiag && rt.netdiag._ensureDiag();
    for (var d = 0;d < it.length;d++)it[d].classList.toggle("is-selected", d === e);
    for (var c in rt)rt.hasOwnProperty(c) && rt[c].classList.toggle("is-active", c === r);
    t && kt(Tt(rt[r]) || it[e])
  }
  function qr(e) {
    var t = a("div", "settings-panel");
    return t.appendChild(a("div", "sp-title", e)), t
  }
  function Fr(e, t, n, r, i, o) {
    var l = a("div", "pb-row");
    l.style.top = t+"px", l.appendChild(a("div", "pb-label", n));
    for (var s = 0;s < r.length;s++) {
      var d = a("div", "pb-opt focusable"+(s === o ? " is-checked": ""));
      d.style.marginLeft = (0 === s ? 0: 28)+"px", d.appendChild(a("div", "radio")), d.appendChild(a("span", null, r[s])), d._group = i, d._index = s, d._activate = function() {
        "videoEngine" === this._group ? window.JixenNativePlayer && window.JixenNativePlayer.setMode(1 === this._index ? "html5": "avplay"): "streamMode" === this._group ? (te.playback.streamMode = 1 === this._index ? "smooth": "normal", Co = {}, wo(), te.playerItem && Oo(te.playerItem)): "quality" === this._group ? te.playback.quality = 1 === this._index ? "1080": 2 === this._index ? "720": "auto": te.playback[this._group] = this._index, to(), le();
        for (var t = e.querySelectorAll(".pb-opt"), a = 0;a < t.length;a++)t[a]._group === this._group && t[a].classList.toggle("is-checked", t[a]._index === this._index)
      }, l.appendChild(d)
    }
    e.appendChild(l)
  }
  function Vr() {
    var e = a("div", "settings-panel account-panel"), t = a("div", "account-header-row"), n = a("div", "account-avatar");
    n.innerHTML = ee.profile, t.appendChild(n);
    var r = a("div", "account-profile-info");
    r.appendChild(a("div", "account-number", re.id || "JIXEN-TV"));
    var i = a("div", "account-badges-row");
    i.appendChild(a("span", "account-badge badge-vip", "CUENTA LOCAL")), i.appendChild(a("span", "account-badge badge-free", "AUTO-SYNC")), i.appendChild(a("span", "account-badge badge-device", "SMART TV TIZEN")), r.appendChild(i), t.appendChild(r), e.appendChild(t);
    var o = a("div", "account-metrics-grid"), l = a("div", "account-metric-card");
    l.appendChild(a("div", "am-label", "CATÁLOGO Y PORTAL")), l.appendChild(a("div", "am-val", "Acceso Ilimitado")), l.appendChild(a("div", "am-sub", "Actualización automática activa")), o.appendChild(l);
    var s = a("div", "account-metric-card");
    s.appendChild(a("div", "am-label", "MOTOR DE VIDEO")), s.appendChild(a("div", "am-val", "Reproducción Nativa")), s.appendChild(a("div", "am-sub", "Hardware Smart TV")), o.appendChild(s);
    var d = a("div", "account-metric-card");
    d.appendChild(a("div", "am-label", "SEGURIDAD Y RED")), d.appendChild(a("div", "am-val", "DoH Anycast Activo")), d.appendChild(a("div", "am-sub", "Camuflaje anti-bloqueo SNI")), o.appendChild(d), e.appendChild(o);
    var c = a("div", "account-actions-row"), u = a("div", "account-action-btn focusable"), p = a("div", "account-action-btn focusable"), f = a("div", "account-action-btn focusable");
    u.innerHTML = ee.history+"<span>Ver mi lista</span>", p.innerHTML = ee.addons+"<span>Administrar Addons</span>", f.innerHTML = ee.netdiag+"<span>Diagnóstico de red</span>", u._activate = function() {
      Pr("history", !0)
    }, u._onMove = function(e) {
      return"left" === e ? (kt(it[0]), !0): "right" === e && (kt(p), !0)
    }, p._activate = function() {
      wn()
    }, p._onMove = function(e) {
      return"left" === e ? (kt(u), !0): "right" === e && (kt(f), !0)
    }, f._activate = function() {
      Pr("netdiag", !0)
    }, f._onMove = function(e) {
      return"left" === e && (kt(p), !0)
    }, c.appendChild(u), c.appendChild(p), c.appendChild(f), e.appendChild(c);
    var v = a("div", "account-card");
    return v.appendChild(a("div", "account-card-title", "Almacenamiento Local Seguro")), v.appendChild(a("div", "account-card-text", "Tus canales favoritos, el progreso de películas, capítulos vistos y configuración se guardan exclusivamente en la memoria interna de tu televisor Smart TV. Esta app es 100% privada y no transmite datos a servidores externos.")), e.appendChild(v), e
  }
  function Rr() {
    var e = a("div", "settings-panel history-panel"), t = a("div", "history-tabs"), n = re.history || [], r = [];
    for (var o = 0;o < u.length;o++)te.favs && te.favs[u[o].id] && r.push({
      id: u[o].id, title: u[o].title, poster: u[o].poster || u[o].cover, series: T(u[o]), position: 0
    });
    var c = [{
      id: "history", label: "Historial ("+n.length+")"
    }, {
      id: "favs", label: "Favoritos ("+r.length+")"
    }], p = [];
    for (var f = 0;f < c.length;f++)(function(e, idx) {
      var n = a("div", "history-tab focusable"+(ot === e.id ? " is-selected": ""), e.label);n._activate = function() {
        ot = e.id, Pr("history", !1);var m = rt.history && rt.history.querySelector(".history-tab.is-selected");m && kt(m)
      }, n._onMove = function(dir) {
        if ("left" === dir)return idx > 0 ? (kt(p[idx-1]), !0): (kt(it[1] || it[0]), !0);if ("right" === dir)return idx < p.length-1 ? (kt(p[idx+1]), !0): !0;if ("down" === dir) {
          var firstCard = rt.history && rt.history.querySelector(".history-card");return firstCard ? (kt(firstCard), !0): !0
        } return!1
      }, t.appendChild(n), p.push(n)
    })(c[f], f);
    e.appendChild(t), e.appendChild(a("div", "history-rule"));
    var i = "history" === ot ? n: r, l = a("div", "history-total", ("history" === ot ? "Reproducidos recientemente: ": "Guardados en favoritos: "));
    l.appendChild(a("span", null, String(i.length))), e.appendChild(l);
    var s = a("div", "history-grid");
    if (i.length)for (var d = 0;d < i.length && d < 30;d++)(function(e) {
      var t = a("div", "history-card focusable"), n = document.createElement("img");n.className = "history-poster", n.loading = "lazy", n.decoding = "async", n.alt = "", n.src = e.poster || "assets/original/common/bg_placehoder_vertical.png", t.appendChild(n);var r = "favs" === ot ? "★ En favoritos": e.series ? "Continuar · "+(e.episodeNumber ? "Ep. "+e.episodeNumber: "Serie")+(e.position ? " · "+Kr(e.position): ""): "Continuar · "+Kr(e.position || 0);t.appendChild(a("div", "history-progress", r)), t.appendChild(a("div", "history-card-title", e.title || "Contenido")), t._activate = function() {
        lo(e)
      }, s.appendChild(t)
    })(i[d]);
    else {
      var emptyMsg = "history" === ot ? "Aún no tienes películas ni series reproducidas. Empieza a ver un título y aparecerá aquí para reanudarlo.": "Tu lista de favoritos está vacía. Abre cualquier película o serie y pulsa Favoritos para guardarla aquí.";
      s.appendChild(a("div", "history-grid-empty", emptyMsg))
    }
    return e.appendChild(s), e
  }
  function Br() {
    var e = a("div", "settings-panel addons-panel");
    e.appendChild(a("div", "sp-title", "Addons y Listas M3U")), e.appendChild(a("div", "sp-global-note", "Extiende tu catálogo con miles de canales en vivo: Anime 24/7, Telenovelas, Cine continuo, Pluto TV y señales de TV abierta de Latinoamérica y España."));
    var t = a("div", "account-card");
    t.appendChild(a("div", "account-card-title", "Canales en Vivo e IPTV Personalizado")), t.appendChild(a("div", "account-card-text", "Instala listas temáticas con un solo clic o añade tus propios enlaces M3U / M3U8 para disfrutar de televisión en vivo sin límites.")), e.appendChild(t);
    var n = a("button", "account-action-btn focusable");
    n.innerHTML = ee.addons+"<span>Abrir Administrador de Addons</span>", n._activate = function() {
      wn()
    }, n._onMove = function(e) {
      if ("left" === e) {
        for (var t = 2, a = 0;a < Z.length;a++)if ("addons" === Z[a].id) {
          t = a;
          break
        }
        if (it[t])return kt(it[t]), !0
      }
      return!1
    }, e.appendChild(n);
    var r = a("div", "sp-global-note addons-tip", 'Consejo: También puedes administrar tus listas directamente desde la sección En Vivo pulsando en la categoría "Addons M3U".');
    return e.appendChild(r), e
  }
  window.openSettingsCategory = Pr;
  var Hr = {
    running: !1, report: null, error: null, runId: 0
  }, Ur = null;
  function zr(e) {
    if (!e)return"Sin datos";
    switch (e.verdict) {
      case"ok": return"Correcto";
      case"dns-distinto": return"Esquivado (DNS)";
      case"dns-local-falla": return"Esquivado (DoH)";
      case"sin-tcp": return"Sin conexión";
      case"tls-falla": return"HTTPS falla";
      case"sin-tiempo": return"Sin respuesta";
      default: return"Sin datos"
    }
  }
  function jr(e) {
    return e ? "ok" === e.verdict ? "ok": "dns-distinto" === e.verdict || "dns-local-falla" === e.verdict || "sin-tiempo" === e.verdict || e.timeout ? "warn": "bad": ""
  }
  function Wr(e, t, n) {
    r(t);
    var i = function(e) {
      switch (e) {
        case"ok": return {
          cls: "ok", text: "La conexión está bien: el catálogo y los servidores de vídeo responden."
        };
        case"dns-distinto": return {
          cls: "warn", text: "Tu operador devuelve direcciones distintas a las reales (bloqueo por DNS). La app ya las esquiva sola."
        };
        case"dns-local-falla": return {
          cls: "warn", text: "Tu operador bloquea el DNS del televisor (no devuelve estos dominios). La app ya lo esquiva con su DNS seguro."
        };
        case"doh-sin-respuesta": return {
          cls: "bad", text: "El DNS seguro no devolvió respuesta. Revisa la conexión del televisor."
        };
        case"doh-bloqueado": return {
          cls: "bad", text: "La red bloquea el DNS seguro (Cloudflare y Google por HTTPS)."
        };
        case"sin-salida": return {
          cls: "bad", text: "Los servidores no aceptan la conexión desde esta red."
        };
        case"algun-servidor": return {
          cls: "warn", text: "Un servidor de vídeo no respondió (suele rotar). El resto del catálogo sí responde: vuelve a analizar."
        };
        case"incompleto": return {
          cls: "warn", text: "La prueba no terminó: la TV no recibió respuesta de ningún servidor a tiempo. Vuelve a analizar; si se repite, apaga y enciende la TV."
        };
        case"servicio-sin-respuesta": return {
          cls: "bad", text: "El servicio de fondo no respondió. El reporte indica si fue el servicio completo o solo el diagnóstico."
        };
        default: return {
          cls: "", text: "Sin resultado todavía."
        }
      }
    }(n.verdict);
    e.textContent = i.text, e.className = "dg-summary"+(i.cls ? " "+i.cls: "");
    for (var o = n.hosts || [], l = 0;l < o.length;l++) {
      var s = o[l], d = a("div", "dg-row "+jr(s)), c = s.doh && s.doh.ok && s.doh.ips.length ? s.doh.ips: s.system.ips || [], u = s.system && s.system.ok ? s.system.ips.join(", "): "sin respuesta";
      d.appendChild(a("span", "dg-host", s.host)), d.appendChild(a("span", "dg-local", u)), d.appendChild(a("span", "dg-state", zr(s))), d.appendChild(a("span", "dg-ip", c.join(", "))), t.appendChild(d)
    }
    for (var p = n.providers || [], f = [], v = [], h = 0;h < p.length;h++)p[h].reachable ? f.push(p[h].ip): v.push(p[h].ip);
    var g = p.length > 0, m = a("div", "dg-row dns");
    m.appendChild(a("span", "dg-host", "DNS seguro (DoH)")), m.appendChild(a("span", "dg-local", g ? f.length+"/"+p.length+" disponibles": "sin datos")), m.appendChild(a("span", "dg-state", g ? f.length ? "Correcto": "Bloqueado": "No evaluado")), m.appendChild(a("span", "dg-ip", f.join(", "))), g ? f.length ? m.className = "dg-row dns ok": m.className = "dg-row dns bad": m.className = "dg-row dns warn", t.appendChild(m);
    var y = n.codec || {}, b = !!(y.h264 || y.hevc || y.hls), C = a("div", "dg-row"+(b ? " ok": " warn")), w = ["H.264: "+(y.h264 || "no informado"), "HEVC: "+(y.hevc || "no informado"), "HLS: "+(y.hls || "no informado")].join("  ");
    C.appendChild(a("span", "dg-host", "Códec")), C.appendChild(a("span", "dg-local", "")), C.appendChild(a("span", "dg-state", b ? "Informado": "No confirmado")), C.appendChild(a("span", "dg-ip", w)), t.appendChild(C);
    for (var S = n.layers || {}, x = [{
      key: "portal", label: "Portal"
    }, {
      key: "session", label: "Sesión"
    }, {
      key: "live", label: "Live CDN"
    }, {
      key: "vod", label: "VOD CDN"
    }], M = !1, _ = !1, k = 0;k < x.length;k++) {
      var T = x[k], L = S[T.key];
      if (L) {
        "live" !== T.key || L.ok || L.timeout || (M = !0), "vod" !== T.key || L.ok || L.timeout || (_ = !0);
        var E = a("div", "dg-row "+(L.ok ? "ok": L.timeout ? "warn": "bad")), D = L.error || (L.status ? "HTTP "+L.status: L.ok ? "OK": "Error");
        "session" === T.key && (D = "userId "+(L.userId || "?")+"  token "+(L.token || "?"));
        var I = L.ms ? " "+L.ms+" ms": "";
        E.appendChild(a("span", "dg-host", T.label)), E.appendChild(a("span", "dg-local", "")), E.appendChild(a("span", "dg-state", L.ok ? "OK": L.timeout ? "Sin respuesta": "Error")), E.appendChild(a("span", "dg-ip", D+I)), t.appendChild(E)
      }
    }
    if ("ok" === i.cls && (M || _) && (i = {
      cls: "bad", text: "El DNS responde bien, pero "+(M && _ ? "los canales en vivo y las películas": M ? "los canales en vivo": "las películas")+" no se pueden abrir: tu operador bloquea las direcciones de vídeo (bloqueo por IP/SNI). Ese bloqueo no se arregla desde la app; hace falta una VPN en el router."
    }, e.textContent = i.text, e.className = "dg-summary "+i.cls), n.partial && "bad" !== i.cls && (e.textContent += " (La prueba no terminó a tiempo: vuelve a analizar.)"), Ur) {
      var A = n.screen || {}, N = [];
      A.w && A.h && N.push("Pantalla "+A.w+"×"+A.h), A.panelW && A.panelH && N.push("panel "+A.panelW+"×"+A.panelH), A.scale && N.push("escala "+Math.round(100*A.scale)/100), n.version && N.push("versión "+n.version);
      var O = document.querySelector(".welcome-version"), P = O ? String(O.textContent || "").replace(/[^\d.]/g, ""): "";
      n.version && P && n.version !== P && N.push("SERVICIO DESACTUALIZADO (app "+P+"): desenchufa la TV 30 s"), Ur.textContent = N.join(" · ")
    }
  }
  function Xr(e) {
    var t = String(null == e ? "": e);
    return (t = (t = (t = t.replace(/https?:\/\/[^\s"']+/gi, "[URL OCULTA]")).replace(/(token|signature|authorization|cookie|key)=?[^\s,&]*/gi, "$1=[OCULTO]")).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ")).slice(0, 150)
  }
  function $r(e) {
    return e ? e.ok ? e.status ? "OK (HTTP "+e.status+")": "OK": e.timeout ? "sin respuesta": "error"+(e.error ? ": "+Xr(e.error): ""): "sin datos"
  }
  function Gr(e, t, n) {
    var i = Hr.runId+1;
    function o(a) {
      var r;
      Hr.runId === i && Hr.running && (Hr.running = !1, Hr.runId++, Hr.report = {
        version: (document.querySelector(".welcome-version") || {}).textContent || "desconocida", verdict: "servicio-sin-respuesta", partial: !0, serviceError: a, screen: (r = window.__jixenViewport || {}, {
          w: r.w || 0, h: r.h || 0, scale: r.scale || 0, panelW: r.panelW || 0, panelH: r.panelH || 0
        }), layers: {}, hosts: [], providers: []
      }, e.textContent = "Analizar de nuevo", Wr(t, n, Hr.report))
    }
    Hr.runId = i, Hr.running = !0, Hr.error = null, e.textContent = "Analizando…", t.className = "dg-summary", t.textContent = "Consultando el DNS del televisor, el DNS seguro y los servidores…", r(n), n.appendChild(a("div", "dg-row", "Analizando…"));
    var l = !1, s = setTimeout(function() {
      l || (l = !0, o("ping no respondió en 25 segundos (el servicio no arrancó)"))
    }, 25e3);
    z("ping", {}, function(e, t) {
      !e && t && t.devMode && (te.devMode = t.devMode), l || (l = !0, clearTimeout(s), !e && t || o("ping falló: "+Xr(e || "sin respuesta")))
    }, 24e3);
    var d = setTimeout(function() {
      Hr.running && Hr.runId === i && (t.textContent = "Analizando… tu red está respondiendo lento, espera un momento.")
    }, 9e3), c = setTimeout(function() {
      Hr.running && Hr.runId === i && o("ping respondió, pero netdiag no devolvió resultado en 45 segundos")
    }, 45e3);
    z("netdiag", function() {
      var e = window.__jixenViewport || {}, t = Ve || document.querySelector("video");function a(e) {
        return t && t.canPlayType(e) || ""
      } return {
        screenW: e.w || 0, screenH: e.h || 0, screenScale: e.scale || 0, panelW: e.panelW || 0, panelH: e.panelH || 0, codecH264: a('video/mp4; codecs="avc1.42E01E, mp4a.40.2"'), codecHEVC: a('video/mp4; codecs="hvc1.1.6.L93.B0"'), codecHLS: a("application/x-mpegURL"), liveUrl: H.live && H.live.url || "", liveHeaders: H.live && H.live.headers || {}, vodUrl: H.vod && H.vod.url || "", vodHeaders: H.vod && H.vod.headers || {}
      }
    }(), function(a, r) {
      if (Hr.runId === i)if (clearTimeout(d), clearTimeout(c), Hr.running = !1, e.textContent = "Analizar de nuevo", e.parentNode && -1 !== e.parentNode.className.indexOf("is-active") && kt(e), !a && r)Hr.report = r, Wr(t, n, r);else {
        Hr.error = a || "sin respuesta", t.className = "dg-summary bad";var o = String(a || "");/denied|permission|not permitted|bloqueado el servicio/i.test(o) ? t.textContent = R: /exist|not found|no disponible/i.test(o) ? t.textContent = "El servicio de fondo no está instalado en la TV. Reinstala la app usando el instalador .bat": /timeout|tiempo|espera/i.test(o) ? t.textContent = "Tiempo de espera agotado. La conexión es muy lenta o el DNS de tu operador no responde.": t.textContent = "No se pudo ejecutar la prueba ("+(o || "el servicio no respondió")+")."
      }
    }, 45e3)
  }
  var Qr = 5e3, Jr = null;
  function Kr(e) {
    e = Math.max(0, Math.floor(e || 0));
    var t = Math.floor(e/3600), a = Math.floor(e%3600/60), n = e%60;
    return s(t)+":"+s(a)+":"+s(n)
  }
  function Yr(e) {
    if ("number" == typeof e && isFinite(e) && e > 0)return e;
    if ("string" != typeof e)return 0;
    var t = e.trim();
    if (!t || "—" === t || "-" === t)return 0;
    var a = t.match(/(\d+)\s*h(?:our|ora|s)?/i), n = t.match(/(\d+)\s*m(?:in|uto|s)?/i), r = t.match(/(\d+)\s*s(?:ec|eg)?/i);
    if (a || n || r)return 3600*(a ? parseInt(a[1], 10): 0)+60*(n ? parseInt(n[1], 10): 0)+(r ? parseInt(r[1], 10): 0);
    if (-1 !== t.indexOf(":")) {
      var i = t.split(":");
      if (2 === i.length) {
        var o = Number(i[0]), l = Number(i[1]);
        if (isFinite(o) && isFinite(l) && o >= 0 && l >= 0)return 60*o+l
      } else if (3 === i.length) {
        o = Number(i[0]), l = Number(i[1]);
        var s = Number(i[2]);
        if (isFinite(o) && isFinite(l) && isFinite(s) && o >= 0 && l >= 0 && s >= 0)return 3600*o+60*l+s
      }
    }
    var d = Number(t);
    return isFinite(d) && d > 0 ? d: 0
  }
  var Zr = null;
  function ei() {
    Zr && (clearInterval(Zr), Zr = null)
  }
  function ti(e, t) {
    if (Xe && $e && Qe) {
      mt && (e = yt);
      var a = Yr(t);
      if (!a && te.playerEpisode && te.playerEpisode.duration && (a = Yr(te.playerEpisode.duration)), !a && te.playerItem && te.playerItem.duration && (a = Yr(te.playerItem.duration)), !a && Ve && isFinite(Ve.duration) && Ve.duration > 0 && (a = Ve.duration), !a && so && so.length) {
        var n = so[so.length-1];
        n && n.end > 0 && (a = Math.round(n.end+60))
      }
      e = Number(e) || 0, Xe.textContent = Kr(e), (!a || a <= 0) && e > (a = T(te.playerItem) ? 2700: 6300) && (a = Math.round(1.15*e)), $e.textContent = Kr(a);
      var r = Math.min(100, Math.max(0, e/a*100));
      if (Qe.style.width = r.toFixed(2)+"%", Ke && (Ke.style.left = r.toFixed(2)+"%"), Ve && Ve.buffered && Ve.buffered.length > 0)try {
        var i = Ve.buffered.end(Ve.buffered.length-1);
        ls && (i += ss);
        var o = Math.min(100, Math.max(0, i/a*100));
        Je && (Je.style.width = o.toFixed(2)+"%")
      } catch (e) {}
    }
  }
  function ai(e) {
    Ye || (Ye = n("player-osd-icon")), Ye && (Jr && (clearTimeout(Jr), Jr = null), "pause" === e ? (Ye.style.backgroundImage = "url(assets/original/common/icon_status_pause.png)", Ye.classList.add("is-active")): "forward" === e ? (Ye.style.backgroundImage = "url(assets/original/common/icon_status_forward.png)", Ye.classList.add("is-active"), Jr = setTimeout(function() {
      Ye.classList.remove("is-active")
    }, 900)): "backward" === e ? (Ye.style.backgroundImage = "url(assets/original/common/icon_status_backward.png)", Ye.classList.add("is-active"), Jr = setTimeout(function() {
      Ye.classList.remove("is-active")
    }, 900)): Ye.classList.remove("is-active"))
  }
  function ni() {
    if (window.__jixenSeamlessLive && _a) {
      if (_a.paused) {
        dd = !1, "live" === te.playerMode && (sd = !1);
        try {
          var _pr = _a.play();
          _pr && _pr.catch && _pr.catch (function() {})
        } catch (e) {}
        ai("none"), ii()
      } else {
        dd = !0, "live" === te.playerMode && (sd = !0);
        try {
          _a.pause()
        } catch (e) {}
        ai("pause"), ii()
      }
      return
    }
    if (window.JixenNativePlayer && window.JixenNativePlayer.isActive()) {
      var _p = window.JixenNativePlayer.togglePause();
      return dd = window.JixenNativePlayer.isPaused(), "live" === te.playerMode && (sd = dd), ai(dd ? "pause": "none"), void ii()
    }
    if (Ve)if (Ve.paused)dd = !1, "live" === te.playerMode && (sd = !1), Ts(), ai("none"), ii();
    else {
      dd = !0, "live" === te.playerMode && (sd = !0);
      try {
        Ve.pause()
      } catch (e) {}
      ai("pause"), ii()
    }
  }
  function ri() {
    te.infoTimer && clearTimeout(te.infoTimer), te.infoTimer = setTimeout(function() {
      te.infoTimer = null, "player" !== te.screen || te.channelsOpen || oi()
    }, Qr)
  }
  function ii() {
    te.channelsOpen ? Pe && (Pe.classList.remove("is-active"), Pe.style.display = "none"): (Od(), te.infobar = !0, "vod" === te.playerMode ? (ze && ze.classList.add("is-active"), Pe && Pe.classList.remove("is-active")): (Pe && Pe.classList.add("is-active"), ze && ze.classList.remove("is-active")), ri())
  }
  function oi() {
    te.infoTimer && (clearTimeout(te.infoTimer), te.infoTimer = null), te.infobar = !1, Pe && Pe.classList.remove("is-active"), ze && ze.classList.remove("is-active")
  }
  function li() {
    ii()
  }
  function si() {
    oi()
  }
  var di = null, ci = null, ui = null, pi = null, fi = null, vi = null, hi = null, gi = null, mi = null, yi = null, bi = null, Ci = null, wi = null, Si = null, xi = null, Mi = null, _i = null, ki = null, Ti = null, Li = null, Ei = null, Di = null, Ii = null, Ai = null, Ni = null, Oi = null, Pi = null, qi = null, Fi = null, Vi = null, Ri = null, Bi = !1, Hi = !1, Ui = null, zi = 0, ji = !1, Wi = 0, Xi = null, $i = !1, Gi = !1, Qi = 0, Ji = "normal", Ki = "white", Yi = "outline", Zi = "contain", eo = 0;
  function to() {
    var e = te.playback.style;
    "number" == typeof e && (e = ["white", "yellow", "cyan"][Number(e) || 0] || "white"), Ki = ["white", "yellow", "cyan", "lime"].indexOf(e) >= 0 ? e: "white";
    var t = te.playback.subtitleBg;
    "number" == typeof t && (t = ["outline", "none", "box"][Number(t) || 0] || "outline"), Yi = ["outline", "none", "box"].indexOf(t) >= 0 ? t: "outline", Ji = ["normal", "big", "small"][Number(te.playback.size) || 0] || "normal", Gi || ($i = !!te.playback.subtitle), _l(["cover", "contain", "16-9", "4-3"][Number(te.playback.screen) || 0] || "contain"), go()
  }
  function ao() {
    return["es", "pt", "en"][Number(te.playback.subLang) || 0] || "es"
  }
  function no(e, t) {
    var a = String(e || t || "").toLowerCase(), n = t || "es";
    return"es" === n ? /^(es|spa|esp|lat|cast)|espa|latino|latin|castell/i.test(a): "pt" === n ? /^(pt|por)|portu/.test(a): "en" === n && /^(en|eng|ing)|ingl/.test(a)
  }
  function ro(e, t, a) {
    var n = te.playerItem;
    if (n && n.id && !(e < 3)) {
      var r = Date.now();
      if (a || !(r-eo < 15e3)) {
        eo = r;
        for (var i = te.playerEpisode, o = String(n.id), l = [{
          id: o, title: n.title || n.name || "Contenido", poster: n.poster || n.cover || "", series: !!T(n), episodeId: i && i.id ? String(i.id): "", episodeNumber: i && (i.number || i.seriesNumber) || "", position: Math.floor(e), duration: Math.floor(t || n.duration || 0), updatedAt: r
        }], s = re.history || [], d = 0;d < s.length && l.length < 30;d++)String(s[d].id) !== o && l.push(s[d]);
        re.history = l, oe(ae, re)
      }
    }
  }
  var io = null;
  function oo(e) {
    var t = io;
    if (!t || String(t.id) !== String(e && e.id))for (var a = re && re.history || [], n = 0;n < a.length;n++)if (String(a[n].id) === String(e && e.id)) {
      t = a[n];
      break
    }
    if (t && e && String(t.id) === String(e.id)) {
      if (gl(Math.max(0, Number(t.position) || 0), {
        id: t.episodeId
      }), !t.episodeId || !e.episodes)return;
      for (var r = 0;r < e.episodes.length;r++)if (String(e.episodes[r].id) === t.episodeId)return te.detailEpisode = e.episodes[r], void (te.playerEpisode = e.episodes[r])
    }
  }
  function lo(e) {
    if (e) {
      for (var t = 0;t < u.length;t++)if (String(u[t].id) === String(e.id))return io = e, void sr(u[t]);
      for (var a = d(e.title || ""), n = 0;n < u.length;n++) {
        for (var r = u[n], i = r._catalogSeasons || [], o = !1, l = 0;l < i.length;l++)if (String(i[l].id) === String(e.id)) {
          o = !0;
          break
        }
        if (o || a && d(r.title || "") === a)return io = e, void sr(r)
      }
      var s = L({
        id: e.id, title: e.title, poster: e.poster, type: e.series ? "teleplay": "movie", portal: !0
      }, 0);
      s._portal = !0, io = e, sr(s)
    }
  }
  var so = [], co = {}, uo = [], po = {}, fo = null;
  function vo(e) {
    if (!e)return 0;
    var t = e.replace(",", ".").split(":");
    return 3 === t.length ? 3600*parseFloat(t[0])+60*parseFloat(t[1])+parseFloat(t[2]): 0
  }
  function ho(e) {
    var t = ++Qi;
    if (!e || !e.url)return so = [], void (Ri && (Ri.innerHTML = ""));
    try {
      var a = new XMLHttpRequest;
      a.open("GET", e.url, !0), a.onload = function() {
        t === Qi && a.status >= 200 && a.status < 300 && (so = function(e) {
          var t = [];if (!e)return t;for (var a = e.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n\n"), n = 0;n < a.length;n++) {
            var r = a[n].trim().split("\n");if (r.length >= 2) {
              var i = -1 !== r[0].indexOf("--\x3e") ? r[0]: r[1], o = -1 !== r[0].indexOf("--\x3e") ? r.slice(1): r.slice(2);if (i && -1 !== i.indexOf("--\x3e")) {
                var l = i.split("--\x3e"), s = vo(l[0].trim()), d = vo(l[1].trim()), c = o.join("<br>").replace(/<font[^>]*>/gi, "").replace(/<\/font>/gi, "").trim();c && t.push({
                  start: s, end: d, text: c
                })
              }
            }
          } return t
        }(a.responseText))
      }, a.send()
    } catch (e) {}
  }
  function go() {
    Ri && (Ri.classList.remove("size-small", "size-normal", "size-big"), Ri.classList.add("size-"+Ji), Ri.classList.remove("color-white", "color-yellow", "color-cyan", "color-lime", "color-black"), Ri.classList.add("color-"+Ki), Ri.classList.remove("bg-outline", "bg-none", "bg-box"), Ri.classList.add("bg-"+Yi))
  }
  function mo(e) {
    if (Ri)if ("player" === te.screen && $i && so && so.length) {
      for (var t = null, a = 0;a < so.length;a++)if (e >= so[a].start && e <= so[a].end) {
        t = so[a];
        break
      }
      if (t) {
        var n = '<span class="player-subtitles-text">'+_esc(t.text).replace(/&lt;br\s*\/?&gt;|\r?\n/gi, "<br>")+"</span>";
        Ri.innerHTML !== n && (Ri.innerHTML = n)
      } else"" !== Ri.innerHTML && (Ri.innerHTML = "")
    } else"" !== Ri.innerHTML && (Ri.innerHTML = "")
  }
  function yo() {
    return"detail" === te.screen ? te.detail || null: te.playerItem || te.detail || null
  }
  var bo = "jixen_stream_modes_v1", Co = function() {
    try {
      var e = localStorage.getItem("jixen_stream_modes_v1"), t = e ? JSON.parse(e): {};
      return t && "object" == typeof t ? t: {}
    } catch (e) {
      return {}
    }
  }();
  function wo() {
    try {
      var e = Object.keys(Co);
      if (e.length > 500) {
        for (var t = {}, a = e.length-250;a < e.length;a++)t[e[a]] = Co[e[a]];
        Co = t
      }
      localStorage.setItem(bo, JSON.stringify(Co))
    } catch (e) {
      _diag("streamMode.save", e)
    }
  }
  function So(e, t) {
    te.streamMode = t ? "smooth": "normal", Do = t ? "manual": "", xo(e, t), ps = "", fs = "", vs = "", te.relayTs = !1, us = ""
  }
  function xo(e, t) {
    var a = No(e);
    a && (Co[a] = !!t, wo())
  }
  var Mo = "", _o = null, ko = {};
  function To() {
    return Vo(te.playerItem) || No(te.playerItem) || ""
  }
  function Lo() {
    var e = To();
    return!!e && !0 === ko[e]
  }
  function Eo() {
    var e = To();
    e && (ko[e] = !0)
  }
  var Do = "";
  function Io() {
    return"manual" === Do ? "elegido a mano": "auto_error" === Do ? "automático por error del reproductor": "auto_novideo" === Do ? "automático porque Normal no dio imagen": "auto_audio" === Do ? "automático por cambio de idioma": "sin registrar"
  }
  function Ao() {
    if (Lo())return!1;
    try {
      return Ms()
    } catch (e) {
      return!1
    }
  }
  function No(e) {
    if (!e)return"";
    if (T(e))return"series:"+(e.seriesContentId || e.seriesId || e.seasonId || e.id || "");
    var t = Fo(e);
    return t && t.id ? t.id: e.id || ""
  }
  function Oo(e) {
    var t = No(e);
    t && Co.hasOwnProperty(t) ? (te.streamMode = Co[t] ? "smooth": "normal", Do = Co[t] ? "manual": ""): (te.streamMode = "smooth" === te.playback.streamMode ? "smooth": "normal", Do = "smooth" === te.streamMode ? "manual": "")
  }
  function Po(e, t) {
    So(e, t)
  }
  function qo() {
    Mo = "", zi = 0, ji = !1, te.audioPreferenceCode = te.audioPreferenceCode || "es-lat", te.episodeBrowserPage = 0, Xi = null, $i = !1, Gi = !1, Qi++, te.trackIndex = 0, so = [], Ri && (Ri.innerHTML = "")
  }
  function Fo(e) {
    return e && T(e) ? "player" === te.screen && te.playerEpisode ? te.playerEpisode: te.detailEpisode ? te.detailEpisode: e.episodes && e.episodes[0] || null: null
  }
  function Vo(e) {
    if (!e)return"";
    var t = Fo(e);
    return t && t.id ? t.id: e.id || ""
  }
  function Ro(e, t) {
    if (t = t || function() {}, !e)return t(null);
    var a = Vo(e);
    if (!a)return t(null);
    if (co[a])return jo(co[a]), t(co[a]);
    if (po[a])po[a].push(t);
    else {
      po[a] = [t];
      var n = Fo(e), r = {
        contentId: a
      }, i = e.seasonId || e.id;
      n && n.id && i && n.id !== i && (r.seriesContentId = i), z("mediaInfo", r, function(e, t) {
        var n = po[a] || [];delete po[a];var r = !e && t && !1 !== t.returnValue ? t: null;r && (co[a] = r, jo(r));for (var i = 0;i < n.length;i++)try {
          n[i](r)
        } catch (e) {}
      })
    }
  }
  function Bo(e) {
    var t = String(e || "").split(/[,\/]/), a = [], n = 0;
    for (n = 0;n < t.length;n++)t[n].trim() && a.push(t[n].trim());
    return a
  }
  function Ho(e) {
    var t = String(e || "").toLowerCase().replace(/^\s+|\s+$/g, "");
    return /^(?:es|spa|esp)(?:[-_ ]?(?:419|lat|latam|la|mx|us|co|ar|cl|pe|ve|ec|uy|py|bo|do|pr))\b/.test(t) || /(?:latino|latam|américa latina|america latina)/.test(t) ? "es-lat": /^(?:es|spa|esp)(?:[-_ ]?(?:es|españa|espana|castellano))\b/.test(t) || /(?:españa|espana|castellano)/.test(t) ? "es-es": /^(?:es|spa|esp)\b/.test(t) ? "es": /^(?:pt|por)\b/.test(t) ? "pt": /^(?:en|eng|ing)\b/.test(t) ? "en": /^(?:ja|jpn|jap)\b/.test(t) ? "ja": t
  }
  function Uo(e) {
    var t = Bo(e), a = ["es", "pt", "en"][Number(te.playback.audio) || 0] || "es", n = 0, r = -1;
    if (!t.length)return 0;
    if (ji && te.audioPreferenceCode)for (n = 0;n < t.length;n++)if (Ho(t[n]) === te.audioPreferenceCode)return n;
    if ("es" === a) {
      for (n = 0;n < t.length;n++)if ("es-lat" === Ho(t[n]))return n;
      for (n = 0;n < t.length;n++)if ("es" === Ho(t[n]))return n;
      for (n = 0;n < t.length;n++)if ("es-es" === Ho(t[n]))return n
    }
    for (n = 0;n < t.length;n++)if (no(t[n], a)) {
      r = n;
      break
    }
    return r >= 0 ? r: 0
  }
  function zo(e) {
    for (var t = [], a = e && e.subtitles || [], n = 0;n < a.length;n++)t.push({
      lang: a[n].lang, url: a[n].url, format: a[n].format
    });
    return t.sort(function(e, t) {
      return (/^(es|spa|esp)$/i.test(e.lang || "") ? 0: 1)-(/^(es|spa|esp)$/i.test(t.lang || "") ? 0: 1)
    }), t
  }
  function jo(e) {
    var t = zo(e);
    if (Gi) {
      if ($i) {
        if (!t.length)return $i = !1, Xi = null, void ho(null);
        var a = !1;
        if (Xi)for (var n = 0;n < t.length;n++)if (t[n].url === Xi.url) {
          Xi = t[n], a = !0;
          break
        }
        a || ho(Xi = t[0])
      }
    } else {
      if (!te.playback.subtitle)return $i = !1, Xi = null, void ho(null);
      if (!t.length)return $i = !1, Xi = null, void ho(null);
      $i = !0, Xi = t[0];
      for (var r = 0;r < t.length;r++)if (no(t[r].lang, ao())) {
        Xi = t[r];
        break
      }
      ho(Xi)
    }
  }
  function Wo() {
    Ui && clearTimeout(Ui), Ui = setTimeout(function() {
      $o()
    }, 8e3)
  }
  function Xo() {
    if (di || Xl(), di) {
      Bi = !0, Hi = !1, oi(), Go(), di.classList.add("is-active"), Ri && Ri.classList.add("shift-up"), Ro(te.playerItem, function() {
        Bi && Go()
      }), Wo();
      var e = te.playerItem, t = null;
      if (T(e) && pi) {
        var a = pi.querySelector(".psv-ep-btn");
        a && (t = a)
      }
      t || (t = T(e) && bi ? bi: fi), window.DialogManager ? window.DialogManager.open("playSettingView", di, {
        returnFocus: Oe, initialFocus: t, fallbackFocus: function() {
          return"player" === te.screen && Oe && wt(Oe) ? Oe: null
        }, onClose: function() {
          Ui && (clearTimeout(Ui), Ui = null), Bi = !1, di && (di.classList.remove("is-active"), di.style.display = ""), Ri && Ri.classList.remove("shift-up")
        }
      }): t && kt(t)
    }
  }
  function $o(e) {
    window.DialogManager && window.DialogManager.isOpen("playSettingView") ? window.DialogManager.close("playSettingView", !!e): (Ui && (clearTimeout(Ui), Ui = null), Bi = !1, di && (di.classList.remove("is-active"), di.style.display = ""), Ri && Ri.classList.remove("shift-up"), !e && ("player" !== te.screen || Hi || kt(Oe)))
  }
  function Go() {
    var e = te.focus ? o(te.focus, ".psv-row"): null, t = e ? e.id: "", a = e && te.focus ? te.focus.textContent: "";
    if (Jo(), gi && gi.classList.remove("is-hidden"), Sl(), xl(), Qo(), Bi && t && di)for (var n = di.querySelectorAll(".psv-row"), r = 0;r < n.length;r++)if (n[r].id === t) {
      for (var i = n[r].querySelectorAll(".focusable"), l = null, s = 0;s < i.length;s++)if (i[s].textContent === a) {
        l = i[s];
        break
      }
      var d = l || Tt(n[r]);
      d && kt(d, !0);
      break
    }
  }
  function Qo() {
    if (di) {
      for (var e = di.querySelectorAll(".psv-row"), t = 0;t < e.length;t++)e[t].classList.remove("is-row-focused");
      var a = te.focus ? o(te.focus, ".psv-row"): null;
      a && a.classList.add("is-row-focused")
    }
  }
  function Jo() {
    if (ui) {
      var e = te.playerItem;
      if (e && T(e)) {
        if (ui.style.display = "block", pi) {
          r(pi);
          var t = Ko(e), n = t[te.playerSeasonIndex] || t[0], i = n && n.id === (e.seasonId || e.id) && e.episodes && e.episodes.length ? e.episodes: n && n._episodes || e.episodes || [];
          if (i.length) {
            for (var o = 0, l = 0;l < i.length;l++)if (te.playerEpisode && (i[l].id === te.playerEpisode.id || i[l].number === te.playerEpisode.number)) {
              o = l;
              break
            }
            var s = fr(i.length);
            (void 0 === te.playerEpisodeRange || te.playerEpisodeRange >= s.length) && (te.playerEpisodeRange = Math.floor(o/20));
            for (var d = s[te.playerEpisodeRange] || s[0], c = a("div", "psv-episode-numbers scrollable"), u = d.start;u < d.end;u++)(function(e, t) {
              var n = String(void 0 !== e.number && null !== e.number ? e.number: t+1), r = a("button", "psv-ep-btn focusable"+(t === o ? " is-selected": ""), n);r._activate = function() {
                ol(e)
              }, r._onMove = function(e) {
                if ("down" !== e)return!1;var t = document.getElementById("psv-player-row"), a = t ? t.querySelector(".psv-btn") || Tt(t): null;return!!a && (kt(a), !0)
              }, c.appendChild(r)
            })(i[u], u);
            pi.appendChild(c);
            for (var p = a("div", "psv-episode-ranges scrollable"), f = 0;f < s.length;f++)(function(e, t) {
              var n, r = a("button", "psv-range-btn focusable"+(e === te.playerEpisodeRange ? " is-selected": ""), t.start+1+"-"+t.end);r._activate = function() {
                te.playerEpisodeRange = e, Jo();var t = pi.querySelector(".psv-ep-btn");t && kt(t)
              }, r._onFocus = function() {
                Zl(p, r)
              }, r._onMove = (n = e, function(e) {
                if ("left" === e)return!(n > 0 && p.children[n-1] && (kt(p.children[n-1]), 0));if ("right" === e)return!(n+1 < p.children.length && p.children[n+1] && (kt(p.children[n+1]), 0));if ("up" === e) {
                  var t = pi.querySelector(".psv-ep-btn.is-selected") || pi.querySelector(".psv-ep-btn");return!t || (kt(t), !0)
                } if ("down" === e) {
                  var a = document.getElementById("psv-player-row"), r = a ? a.querySelector(".psv-btn") || Tt(a): null;return!!r && (kt(r), !0)
                } return!1
              }), p.appendChild(r)
            })(f, s[f]);
            pi.appendChild(p)
          } else pi.appendChild(a("div", "psv-selection-empty", "Temporadas y episodios"))
        }
      } else ui.style.display = "none"
    }
  }
  function Ko(e) {
    return e && e.seasons && e.seasons.length ? e.seasons: [{
      id: e ? e.id: "", number: 1
    }]
  }
  function Yo(e, t, a) {
    return a = a || function() {}, e && t ? t.id === (e.seasonId || e.id) && e.episodes && e.episodes.length ? (t._episodes = e.episodes, a(e.episodes)): t._episodes ? a(t._episodes): t._loading ? (t._wait = t._wait || [], void t._wait.push(a)): (t._loading = !0, t._wait = [a], void z("detail", {
      contentId: t.id
    }, function(e, a) {
      t._loading = !1;var n = !e && a && !1 !== a.returnValue && a.episodes ? a.episodes: [];n.length && (t._episodes = n);var r = t._wait || [];t._wait = [];for (var i = 0;i < r.length;i++)try {
        r[i](n)
      } catch (e) {}
    })): a([])
  }
  function Zo(e, t, a) {
    var n = t && void 0 !== t.number && null !== t.number ? t.number: a+1, r = String(t && (t.title || t.name) || "").trim(), i = String(e && e.title || "").trim().replace(/[\s\-–_]*[TtSs]\d+$/, "");
    return i && 0 === r.indexOf(i) && (r = r.substring(i.length)), (r = r.replace(/^[\s\-–_:.]+/, "").trim()) && !/^(?:[TtSs]?\d+[\s\-–_.:]*)+$/.test(r) || (r = "Episodio "+n), r
  }
  function el(e) {
    var t = String(e && e.duration || "").trim(), a = /^(\d+):(\d+)(?::(\d+))?$/.exec(t);
    return a ? a[3] ? (parseInt(a[1], 10) || 0)+" h "+(parseInt(a[2], 10) || 0)+" min": (parseInt(a[1], 10) || 0)+" min": t
  }
  function tl() {
    var e = te.playerItem;
    if (e && T(e) && (Bi && $o(), Ci || Xl(), Ci)) {
      if (!(e.episodes && e.episodes.length || e._detailsLoaded))return js("Cargando capítulos…"), void Q(e, function() {
        "player" === te.screen && (!te.playerEpisode && e.episodes && e.episodes.length && (te.playerEpisode = e.episodes[0], te.detailEpisode = e.episodes[0]), tl())
      });
      !te.playerEpisode && e.episodes && e.episodes.length && (te.playerEpisode = e.episodes[0], te.detailEpisode = e.episodes[0], te.playerSeasonIndex = te.detailSeason || 0), te.episodeBrowserOpen = !0, te.browserSeason = te.playerSeasonIndex || 0, Ci.classList.add("is-active"), si(), function() {
        var e = te.playerItem;
        if (e && Ci) {
          var t = Ko(e);
          te.browserSeason >= t.length && (te.browserSeason = 0), te.browserSeason < 0 && (te.browserSeason = 0);
          var n = t[te.browserSeason], i = t[te.playerSeasonIndex] || t[0], o = te.playerEpisode;
          if (wi && (wi.textContent = e.title || ""), Si)if (o) {
            var l = [];
            i && i.number && l.push("T"+i.number), o.number && l.push("E"+o.number), Si.textContent = "Reproduciendo "+l.join(" ")+" · "+Zo(e, o)
          } else Si.textContent = "Elige un episodio";
          ki && (ki.textContent = "Episodios · Temporada "+(n && n.number || te.browserSeason+1)), function(e, t) {
            if (xi && Mi) {
              r(xi), Mi.style.display = "flex";
              for (var n = 0;n < t.length;n++)(function(e) {
                var n = a("div", "pe-season focusable", "Temporada "+(t[e].number || e+1));e === te.browserSeason && n.classList.add("is-selected"), n._onFocus = function() {
                  if (xi) {
                    var t = n.offsetLeft-xi.clientWidth/2+n.clientWidth/2;xt(xi, Math.max(0, t), null, 180)
                  } te.browserSeason !== e && il(e, !1)
                }, n._onMove = function(a) {
                  if ("left" === a)return!(e > 0 && xi && xi.children[e-1]) || (kt(xi.children[e-1]), !0);if ("right" === a)return!(e < t.length-1 && xi && xi.children[e+1]) || (kt(xi.children[e+1]), !0);if ("down" === a) {
                    var n = _i && _i.querySelector(".pe-ep.is-current") || _i && Tt(_i);return!n || (kt(n), !0)
                  } return!1
                }, n._activate = function() {
                  il(e, !0)
                }, xi.appendChild(n)
              })(n)
            }
          }(0, t), rl(e, n)
        }
      }();
      var t = (_i ? _i.querySelector(".pe-ep.is-current"): null) || (_i ? Tt(_i): null) || (Mi && "none" !== Mi.style.display ? Tt(xi): null);
      window.DialogManager ? window.DialogManager.open("playerEpisodes", Ci, {
        returnFocus: Oe, initialFocus: t, fallbackFocus: function() {
          return"player" === te.screen && Oe && wt(Oe) ? Oe: null
        }, onClose: function() {
          te.episodeBrowserOpen = !1, Ci && Ci.classList.remove("is-active")
        }
      }): t && kt(t)
    }
  }
  function al(e) {
    window.DialogManager && window.DialogManager.isOpen("playerEpisodes") ? window.DialogManager.close("playerEpisodes", !!e): Ci && te.episodeBrowserOpen && (te.episodeBrowserOpen = !1, Ci.classList.remove("is-active"), !e && "player" === te.screen && Oe && kt(Oe))
  }
  function nl(e, t) {
    var a = te.playerItem;
    if (!a)return!1;
    var n = Ko(a)[te.browserSeason], r = n && n._episodes ? n._episodes: [];
    if (!n || !r.length)return!1;
    var i = Math.ceil(r.length/20), o = Math.max(0, Math.min(i-1, (te.episodeBrowserPage || 0)+e));
    return o !== te.episodeBrowserPage && (te.episodeBrowserPage = o, rl(a, n), setTimeout(function() {
      var e = _i && (_i.querySelectorAll(".pe-ep")[t || 0] || Tt(_i));e && kt(e)
    }, 0), !0)
  }
  function rl(e, t) {
    if (_i && t) {
      r(_i);
      var n = t.id === (e.seasonId || e.id) && e.episodes && e.episodes.length ? e.episodes: t._episodes || [];
      if (!n.length)return _i.appendChild(a("div", "pe-loading", "Cargando episodios…")), void Yo(e, t, function(a) {
        if (te.episodeBrowserOpen && Ko(e)[te.browserSeason] === t && (rl(e, t), o(te.focus, "#pe-episodes"))) {
          var n = _i.querySelector(".pe-ep.is-current") || Tt(_i);n && kt(n)
        }
      });
      var i = Math.max(0, Math.min(Math.ceil(n.length/20)-1, te.episodeBrowserPage || 0)), l = 20*i, s = Math.min(n.length, l+20);
      te.episodeBrowserPage = i;
      for (var d = l;d < s;d++)(function(t, n) {
        var r = a("div", "pe-ep focusable"), i = void 0 !== t.number && null !== t.number ? t.number: n+1;r.appendChild(a("div", "pe-num", String(i)));var o = a("div", "pe-thumb"), l = a("div", "pe-thumb-play");l.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M11 6.5l15 9.5-15 9.5z" fill="currentColor"/></svg>', o.appendChild(l), r.appendChild(o);var s = a("div", "pe-info");s.appendChild(a("div", "pe-name", Zo(e, t, n)));var d = [], c = el(t);c && d.push(c), t.quality && d.push(String(t.quality).split(",")[0].toUpperCase()), s.appendChild(a("div", "pe-meta", d.join("   ·   "))), t.description && s.appendChild(a("div", "pe-desc", t.description)), r.appendChild(s);var u = te.playerEpisode && (te.playerEpisode.id === t.id || void 0 !== te.playerEpisode.number && te.playerEpisode.number === t.number);r.appendChild(a("div", "pe-badge", "REPRODUCIENDO")), u && r.classList.add("is-current"), r._onMove = function(e) {
          var t = _i ? _i.querySelectorAll(".pe-ep"): [], a = 0;for (a = 0;a < t.length && t[a] !== r;a++);return"left" === e ? (xi && kt(xi.children[te.browserSeason] || Tt(xi)), !0): ("right" === e || "down" === e) && a === t.length-1 && l+1 < Math.ceil(i.length/o) ? nl(1, 0): "left" === e || "right" === e
        }, r._activate = function() {
          ol(t)
        }, _i.appendChild(r)
      })(n[d], d);
      n.length > 20 && _i.appendChild(a("div", "pe-loading", "Capítulos "+(l+1)+"-"+s+" de "+n.length+" · usa → para ver más"))
    }
  }
  function il(e, t) {
    var a = te.playerItem, n = Ko(a);
    if (n[e] && (te.browserSeason = e, te.episodeBrowserPage = 0, function() {
      if (xi)for (var e = xi.children, t = 0;t < e.length;t++)e[t].classList.toggle("is-selected", t === te.browserSeason)
    }(), ki && (ki.textContent = "Episodios · Temporada "+(n[e].number || e+1)), rl(a, n[e]), t)) {
      var r = _i ? _i.querySelector(".pe-ep.is-current") || Tt(_i): null;
      r && kt(r)
    }
  }
  function ol(e) {
    ul = "";
    var t = te.playerItem;
    if (t && e) {
      var a = Ko(t), n = a[te.playerSeasonIndex];
      n && n.id === (t.seasonId || t.id) && t.episodes && t.episodes.length && (n._episodes = t.episodes);
      var r = void 0 !== te.playerSeasonIndex && null !== te.playerSeasonIndex ? te.playerSeasonIndex: te.browserSeason || 0, i = a[r];
      i && (te.detailSeason !== r && (te.detailSeason = r, te.detailNeedsRebuild = !0), i.id && (t.seasonId = i.id), i._episodes && (t.episodes = i._episodes)), al(), Bi && $o(), ll(t, e)
    }
  }
  function ll(e, t) {
    if (e && t) {
      te.playerItem = e, te.playerEpisode = t, te.detailEpisode = t, te.playerSeasonIndex = te.detailSeason || 0, gl(0, null), Oe && Pe && Od(), wl(e), te.episodeSwitchTimer && clearTimeout(te.episodeSwitchTimer), te.episodeSwitchSeq = (te.episodeSwitchSeq || 0)+1;
      var a = te.episodeSwitchSeq;
      zs(), dl(e, "Cargando capítulo "+(t && (t.number || t.seriesNumber) || "")+"…"), js("Cambiando capítulo…"), te.episodeSwitchTimer = setTimeout(function() {
        te.episodeSwitchTimer = null, a === te.episodeSwitchSeq && ("player" === te.screen || "detail" === te.screen) && Ks(e, t)
      }, 600)
    }
  }
  var sl = null;
  function dl(e, t) {
    if (He || (He = n("next-episode-loading")), He) {
      var a = e && (e.backdrop || e.landscape || e.poster) || "";
      He.style.backgroundImage = a ? 'url("'+String(a).replace(/"/g, "%22")+'")': "";
      var r = He.querySelector(".next-episode-loading-text");
      r && (t ? r.textContent = t: e && e.title ? r.textContent = "Cargando "+e.title+"…": r.textContent = "Cargando…"), He.classList.add("is-active"), sl && clearTimeout(sl), sl = setTimeout(function() {
        sl = null, cl()
      }, 3500)
    }
  }
  function cl() {
    sl && (clearTimeout(sl), sl = null), He || (He = n("next-episode-loading")), He && (He.classList.remove("is-active"), He.style.backgroundImage = "")
  }
  var ul = "", pl = 0, fl = "", vl = "";
  function hl(e) {
    return e && null != e.id && "" !== e.id ? String(e.id): e && null != e.number && "" !== e.number ? "n"+String(e.number): ""
  }
  function gl(e, t) {
    te.resumePosition = e, vl = hl(t)
  }
  function ml(e) {
    return!vl || vl === hl(e)
  }
  function yl(e) {
    vl !== hl(e) && gl(0, null)
  }
  function bl(e, t) {
    return!e || !!t && (null != e.id && null != t.id && String(e.id) === String(t.id) || null != e.number && null != t.number && String(e.number) === String(t.number))
  }
  function Cl() {
    var e = te.playerItem;
    if (e && T(e) && "player" === te.screen) {
      var t = 0;
      Ve && (t = ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0);
      var a = te.playerEpisode, n = "";
      a && (null != a.id && "" !== a.id ? n = String(a.id): null != a.number && (n = "n"+String(a.number)));
      var r = String(e.id || "")+"|"+n;
      if (t > 0 && t < 60 && fl !== r)return fl = r, gl(Math.floor(t), te.playerEpisode), console.warn("[vod] onended prematuro a los "+Math.round(t)+"s. Reconectando capítulo actual..."), js("Reconectando vídeo…"), void jl();
      if (r && r === ul && Date.now()-pl < 9e4)return console.warn("[vod] Bloqueado salto repetido para capítulo "+r), void js("No se pudo avanzar al siguiente capítulo");
      var i = function(e) {
        var t = Ko(e), a = t[te.playerSeasonIndex] || t[0];
        return a ? a.id === (e.seasonId || e.id) && e.episodes && e.episodes.length ? e.episodes: a._episodes || []: []
      }(e);
      !i.length && e.episodes && e.episodes.length && (i = e.episodes);
      for (var o = te.playerEpisode, l = -1, s = 0;s < i.length;s++)if (bl(i[s], o)) {
        l = s;
        break
      }
      if (l < 0)return console.warn("[vod] capítulo actual fuera de la lista; no se puede avanzar"), void js("No se pudo identificar el siguiente capítulo");
      for (var d = -1, c = l+1;c < i.length;c++)if (!bl(i[c], o)) {
        d = c;
        break
      }
      if (ul = r, pl = Date.now(), d >= 0)return void _showNextEpCountdown(e, i[d], function() {
        dl(e, "El siguiente capítulo se está<br>cargando..."), ll(e, i[d])
      });
      var u = Ko(e), p = (te.playerSeasonIndex || 0)+1, f = u[p];
      if (!f)return js("No hay más capítulos"), void cl();
      dl(e, "El siguiente capítulo se está<br>cargando...");
      var v = o;
      Yo(e, f, function(t) {
        te.playerItem === e && te.playerEpisode === v && "player" === te.screen && (t && t.length ? function() {
          for (var a = 0;a < t.length && bl(t[a], v); )a++;if (a >= t.length)return js("No hay más capítulos"), void cl();cl(), _showNextEpCountdown(e, t[a], function() {
            te.detailSeason = p, te.playerSeasonIndex = p, e.seasonId = f.id || e.seasonId, e.episodes = t, f._episodes = t, dl(e, "El siguiente capítulo se está<br>cargando..."), ll(e, t[a])
          })
        }(): (js("No hay más capítulos"), cl()))
      })
    }
  }
  function wl(e) {
    if (xe)for (var t = xe.querySelectorAll(".detail-episode"), a = 0;a < t.length;a++) {
      var n = !(!t[a]._ep || !te.detailEpisode || t[a]._ep.id !== te.detailEpisode.id);
      t[a].classList.toggle("is-playing", n)
    }
  }
  function Sl() {
    var e = "relay" === te.streamMode || "smooth" === te.streamMode;
    if (vi) {
      vi.classList.toggle("is-selected", e);
      var t = vi.querySelector(".psv-check");
      t && (t.style.display = e ? "block": "none")
    }
    if (hi) {
      hi.classList.toggle("is-selected", !e);
      var a = hi.querySelector(".psv-check");
      a && (a.style.display = e ? "none": "block")
    }
    Nd()
  }
  function xl() {
    if (yi)for (var e = yi.querySelectorAll(".psv-btn"), t = 0;t < e.length;t++) {
      var a = e[t].getAttribute("data-aspect") === Zi;
      e[t].classList.toggle("is-selected", a);
      var n = e[t].querySelector(".psv-check");
      n && (n.style.display = a ? "block": "none")
    }
  }
  function Ml() {
    if (Ve) {
      var e = Ve.videoWidth || 0, t = Ve.videoHeight || 0;
      if ("contain" === Zi && e > 0 && t > 0) {
        var a = Math.min(1920/e, 1080/t), n = Math.round(e*a), r = Math.round(t*a);
        Ve.style.width = n+"px", Ve.style.height = r+"px", Ve.style.left = Math.round((1920-n)/2)+"px", Ve.style.top = Math.round((1080-r)/2)+"px"
      } else Ve.style.width = "", Ve.style.height = "", Ve.style.left = "", Ve.style.top = ""
    }
  }
  function _l(e, t) {
    if (Zi = e || "contain", Ve && (Ve.classList.remove("aspect-cover", "aspect-contain", "aspect-16-9", "aspect-4-3"), Ve.classList.add("aspect-"+Zi)), _a && (_a.classList.remove("aspect-cover", "aspect-contain", "aspect-16-9", "aspect-4-3"), _a.classList.add("aspect-"+Zi)), window.JixenNativePlayer && window.JixenNativePlayer.isActive())try {
      window.JixenNativePlayer.setAspect("cover" === Zi ? "full": "contain" === Zi ? "normal": Zi)
    } catch (r) {}
    if (Pe) {
      var n = Pe.querySelector(".pi-scale");
      n && (n.textContent = _aspectLabel(Zi), Pd())
    }
    if (t) {
      var a = ["cover", "contain", "16-9", "4-3"].indexOf(Zi);
      a >= 0 && (te.playback.screen = a, le())
    }
    Ml(), xl()
  }
  function kl(e) {
    if (ci || Xl(), ci) {
      Ui && (clearTimeout(Ui), Ui = null), Hi = !0, fo = te.focus;
      var t = e || yo();
      "detail" === te.screen && (t = te.detail || t), Ll(), El(), go(), ci.classList.add("is-active"), Ro(t, function() {
        Hi && (Ll(), El())
      });
      var a = Ti && Ti.querySelector(".focusable") || Li || Vi;
      Bi && di && (di.style.display = "none"), window.DialogManager ? window.DialogManager.open("playSettings", ci, {
        returnFocus: fo, initialFocus: a, fallbackFocus: function() {
          return Bi && fi && wt(fi) ? fi: "player" === te.screen && Oe && wt(Oe) ? Oe: null
        }, onClose: function() {
          Hi = !1, ci && ci.classList.remove("is-active"), Bi && (di && (di.style.display = ""), fi && kt(fi), Wo()), fo = null
        }
      }): a && kt(a)
    }
  }
  function Tl() {
    window.DialogManager && window.DialogManager.isOpen("playSettings") ? window.DialogManager.close("playSettings"): (Hi = !1, ci && ci.classList.remove("is-active"), Bi ? (di && (di.style.display = ""), fi && kt(fi), Wo()): fo && wt(fo) ? kt(fo): "player" === te.screen && kt(Oe), fo = null)
  }
  function Ll() {
    if (Ti) {
      r(Ti);
      var e = co[Vo(yo())];
      e && !ji && (zi = Uo(e.audio));
      var t = function(e) {
        for (var t = [], a = Bo(e && e.audio), n = 0;n < a.length;n++) {
          var r = a[n].trim();
          r && t.push({
            index: n, code: r, label: Dl(r)
          })
        }
        return t
      }(e);
      t.length || (t = [{
        index: zi || 0, label: "Español"
      }]);
      for (var n = 0;n < t.length;n++)(function(e) {
        var t = a("button", "dps-btn focusable");t.textContent = e.label, zi === e.index && t.classList.add("is-selected"), t._activate = function() {
          Al(e.index), Ll(), Wo()
        }, Ti.appendChild(t)
      })(t[n])
    }
  }
  function El() {
    var e = zo(co[Vo(yo())]);
    if (function() {
      if (Oi) {
        r(Oi);var e, t, n = window.__jixenStreamInfo || null, i = co[Vo(yo())], o = i && i.tracks || n && n.availableTracks || [], l = Ul(), s = [], d = {};for (e = 0;e < o.length;e++)(t = Number(o[e] && o[e].height) || 0) && (!l && t >= 2e3 || d[t] || (d[t] = !0, s.push(t)));d[1080] || (d[1080] = !0, s.push(1080)), d[720] || (d[720] = !0, s.push(720)), s.sort(function(e, t) {
          return t-e
        });var c = te.playback.quality || "auto", u = [{
          label: "Automática", value: "auto"
        }];for (e = 0;e < s.length;e++)u.push({
          label: s[e] >= 2e3 ? "4K": s[e]+"p", value: String(s[e])
        });var p = !1;for (e = 0;e < u.length;e++)u[e].value === c && (p = !0);for (p || u.push({
          label: /^\d+$/.test(c) ? /^(?:2160|2000)$/.test(c) ? "4K": c+"p": c, value: c
        }), e = 0;e < u.length;e++)(function(e) {
          var t = a("button", "dps-btn focusable", e.label);t.setAttribute("data-quality", e.value), e.value === c && t.classList.add("is-selected"), t._activate = function() {
            te.playback.quality = e.value, te.trackIndex = 0, le(), El(), "player" === te.screen && "vod" === te.playerMode && (js("Cambiando calidad a "+e.label+"…"), jl())
          }, Oi.appendChild(t)
        })(u[e])
      }
    }(), Li) {
      var t = Li.parentNode;
      t && t.classList.toggle("is-hidden", !e.length), Li.classList.toggle("is-on", $i);
      var n = Li.querySelector(".dps-switch-text");
      n && (n.textContent = $i ? "ON": "OFF")
    }
    if (Ei && Ei.classList.toggle("is-visible", $i && e.length > 0), Di && Di.classList.toggle("is-visible", $i && e.length > 0), Ii && Ii.classList.toggle("is-visible", $i && e.length > 0), Ai && Ai.classList.toggle("is-visible", $i && e.length > 0), $i) {
      if (Pi) {
        r(Pi);
        for (var i = 0;i < e.length;i++)(function(e) {
          var t = a("button", "dps-btn focusable");t.textContent = Dl(e.lang || "Sub"), Xi && Xi.url === e.url && t.classList.add("is-selected"), t._activate = function() {
            Xi = e, $i = !0, Gi = !0, ho(e), El(), Wo()
          }, Pi.appendChild(t)
        })(e[i])
      }
      if (qi)for (var o = qi.querySelectorAll(".dps-btn"), l = 0;l < o.length;l++) {
        var s = o[l].getAttribute("data-size");
        o[l].classList.toggle("is-selected", s === Ji)
      }
      if (Fi)for (var d = Fi.querySelectorAll(".dps-btn"), c = 0;c < d.length;c++) {
        var u = d[c].getAttribute("data-style");
        d[c].classList.toggle("is-selected", u === Ki)
      }
      if (Ni)for (var p = Ni.querySelectorAll(".dps-btn"), f = 0;f < p.length;f++) {
        var v = p[f].getAttribute("data-bg");
        p[f].classList.toggle("is-selected", v === Yi)
      }
    }
  }
  function Dl(e) {
    var t = String(e || "").toLowerCase().replace(/^\s+|\s+$/g, ""), a = t.split(/[-_]/)[0], n = Ho(t);
    return"es-lat" === n ? "Español latino": "es-es" === n ? "Español España": /^(spa|esp|es|castellano|latino|lat|latam)$/.test(a) ? "Español": /^(eng|ing|en)$/.test(a) ? "Inglés": /^(jpn|jap|ja)$/.test(a) ? "Japonés": /^(kor|cor|ko)$/.test(a) ? "Coreano": /^(por|pt)$/.test(a) ? "Portugués": /^(fra|fre|fr|franc)$/.test(a) ? "Francés": /^(ita|it)$/.test(a) ? "Italiano": /^(deu|ger|de)$/.test(a) ? "Alemán": /^(chi|zho|zh)$/.test(a) ? "Chino": a ? a.charAt(0).toUpperCase()+a.slice(1): "Pista"
  }
  function Il(e) {
    if (!Ve)return!1;
    var t;
    try {
      t = Ve.audioTracks
    } catch (e) {
      return!1
    }
    if (!t || !t.length || !(e >= 0 && e < t.length))return!1;
    try {
      for (var a = 0;a < t.length;a++)t[a].enabled = a === e;
      return!0
    } catch (e) {
      return!1
    }
  }
  function Al(e) {
    var t = co[Vo(yo())], a = Bo(t && t.audio), n = a[e] ? Ho(a[e]): "";
    if (te.audioPreferenceCode = n, zi = e, ji = !0, "player" === te.screen && Ve)if ("relay" === te.streamMode || "smooth" === te.streamMode)if (ls) {
      var r = ss+(Ve.currentTime || 0);
      Qs(ls+"?start="+Math.floor(r)+"&a="+e)
    } else jl();
    else Il(e) ? (Wi = Date.now()+5e3, js("Idioma cambiado")): Ao() ? (js("Activando Modo Fluido para idioma "+(Dl(n) || "seleccionado")+"…"), Do = "auto_audio", te.streamMode = "smooth", jl()): js("Esta TV no puede cambiar el idioma en este título")
  }
  var Nl = null, Ol = null, Pl = !1, ql = "", Fl = 0, Vl = null;
  function Rl() {
    try {
      return window.JixenDevice && window.JixenDevice.deviceInfo ? JSON.parse(window.JixenDevice.deviceInfo || "{}") || {}: {}
    } catch (e) {
      return {}
    }
  }
  function Bl() {
    if (null !== Vl)return Vl;
    var e = "";
    try {
      window.JixenDevice && window.JixenDevice.platformVersion && (e = String(window.JixenDevice.platformVersion))
    } catch (t) {
      e = ""
    }
    if (!e && window.JixenDevice && window.JixenDevice.deviceInfo)try {
      var t = window.JixenDevice.deviceInfo;
      "string" == typeof t && (t = JSON.parse(t)), t && (t.platformVersion ? e = String(t.platformVersion): t.version ? e = String(t.version): void 0 !== t.platformVersionMajor && null !== t.platformVersionMajor ? e = String(t.platformVersionMajor)+"."+String(t.platformVersionMinor || 0): t.sdkVersion && (e = String(t.sdkVersion)))
    } catch (t) {
      e = ""
    }
    if (!e && navigator && navigator.userAgent) {
      var a = /(?:Chrome)[ \/]([0-9]+(?:\.[0-9]+)?)/i.exec(navigator.userAgent);
      a && a[1] && (e = a[1])
    }
    if (!e && navigator && navigator.userAgent) {
      var n = String(navigator.userAgent);
      if (/Chrome\/38\./i.test(n))e = "3.0";
      else if (/Chrome\/53\./i.test(n))e = "3.5";
      else {
        var r = /Chrome\/(\d+)/i.exec(n), i = r ? parseInt(r[1], 10): 0;
        i >= 87 ? e = "7.0": i >= 79 ? e = "6.0": i >= 68 && (e = "4.0")
      }
    }
    var o = parseFloat(e);
    return Vl = isNaN(o) ? 0: o
  }
  function Hl() {
    if ("boolean" == typeof Nl)return Nl;
    var e = Rl(), t = Number(e.platformVersionMajor) || 0, a = String(e.modelName || "");
    if (/LJ55|LJ54|LJ50|LJ51|LJ52|LF59|LF63|LH57|LH59|LH60/i.test(a))return Nl = !1, !1;
    Nl = !t || t >= 4 || /OLED|^\d{2}(UB|UF|UH|UJ|SJ|EG|EF|EC9)/i.test(a);
    try {
      Nl || !window.JixenBridge || !window.JixenBridge.getDeviceInfo || window.JixenBridge.getDeviceInfo(function(e) {
        e && e.uhd && (Nl = !0)
      })
    } catch (e) {}
    return Nl
  }
  function Ul() {
    if ("boolean" != typeof Ol) {
      var e = Rl();
      Ol = (Number(e.screenWidth) || 0) >= 3800 || (Number(e.screenHeight) || 0) >= 2100
    }
    if (!Pl) {
      Pl = !0;
      try {
        window.JixenBridge && window.JixenBridge.getDeviceInfo && window.JixenBridge.getDeviceInfo(function(e) {
          e && "boolean" == typeof e.uhd && (Ol = e.uhd)
        })
      } catch (e) {}
    }
    return Ol
  }
  try {
    Hl(), Ul()
  } catch (a) {}
  function zl() {
    var e = te.playerItem;
    if (!e)return!1;
    var t = Vo(e)+"|"+(te.playerEpisode && te.playerEpisode.id || "");
    t !== ql && (ql = t, Fl = 0);
    var a = window.__jixenStreamInfo && window.__jixenStreamInfo.availableTracks || [], n = (te.trackIndex || 0)+1;
    if (Fl >= 2 || n >= a.length)return!1;
    Fl++, te.trackIndex = n;
    var r = a[n] || {};
    return js("Probando otra copia compatible"+(r.height ? " ("+r.height+"p "+(r.codec || "")+")": "")+"…"), setTimeout(function() {
      "vod" === te.playerMode && te.playerItem === e && jl()
    }, 0), !0
  }
  function jl() {
    if (Ve) {
      var e = ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, t = te.playerItem;
      hs = e > 3 ? Date.now(): 0, zs(), js("Cambiando reproductor…"), Js(t, function(t) {
        if (hs = 0, t) {
          if (-1 !== t.indexOf(":8787/s/"))Qs(bs(t, e, zi ? "a="+zi: ""));else if (Qs(t), e > 0)try {
            Ve.currentTime = e
          } catch (e) {}
        } else te.streamError || js("Sin fuente de reproducción")
      })
    }
  }
  function Wl(e) {
    if ("vod" === te.playerMode && Ve && Ge) {
      var t = Rs();
      if (t && !(t <= 0)) {
        var a = Ge.getBoundingClientRect();
        if (a && !(a.width <= 0)) {
          var n = e.clientX;
          if ("number" == typeof n && !isNaN(n)) {
            var r = Math.max(0, Math.min(1, (n-a.left)/a.width)), i = Math.max(0, Math.min(t-2, Math.floor(r*t))), o = i-Vs();
            Math.abs(o) >= 1 && (Fs(o), ti(i, t)), ii(), kt(Ge, !0)
          }
        }
      }
    }
  }
  function Xl() {
    if (Oe = n("player-stage"), Pe = n("player-infobar"), ze = n("player-vod-infobar"), qe = n("player-channels"), dt = n("player-categories"), ct = n("pcat-grid"), ut = n("pcat-sub"), (Ve = n("player-video")) && Ve.addEventListener("loadedmetadata", Ml), Be = n("player-status"), He = n("next-episode-loading"), Ue = n("player-mode-hint"), Ye = n("player-osd-icon"), Re = Oe ? Oe.querySelector(".player-frame"): null, je = n("vod-infobar-poster"), We = n("vod-infobar-title"), Xe = n("vod-time-current"), $e = n("vod-time-total"), Ge = n("vod-seekbar"), Qe = n("vod-seek-progress"), Je = n("vod-seek-buffered"), Ke = n("vod-seek-thumb"), Ge && (Ge.classList.add("focusable"), Ge._activate = function(e) {
      e && "number" == typeof e.clientX ? Wl(e): Bs(!0)
    }, Ge.addEventListener("click", function(e) {
      Wl(e), e.stopPropagation()
    }), Ge._onMove = function(e) {
      return"left" === e ? (Us(-1), !0): "right" === e ? (Us(1), !0): ("down" === e || "up" === e) && (Bs(!1), !0)
    }), Ge && Ge.parentNode && Ge.parentNode.addEventListener && Ge.parentNode.addEventListener("click", function(e) {
      (e.target === Ge || Ge && Ge.contains(e.target) || e.target === Ge.parentNode) && (Wl(e), e.stopPropagation())
    }), di = n("player-playsetting-view"), ui = n("psv-sec-selection"), pi = n("psv-episodes-row"), bi = n("psv-btn-episodes"), fi = n("psv-btn-config"), vi = n("psv-btn-p1"), hi = n("psv-btn-p2"), gi = n("psv-sec-audio"), n("psv-sec-quality"), n("psv-quality-row"), n("psv-sec-aspect"), n("psv-sec-player"), mi = n("psv-btn-feedback"), yi = n("psv-aspect-row"), Ci = n("player-episodes"), wi = n("pe-title"), Si = n("pe-sub"), xi = n("pe-seasons"), Mi = n("pe-seasons-col"), _i = n("pe-episodes"), ki = n("pe-season-label"), bi && (bi._activate = function() {
      tl()
    }), mi && (mi._activate = function() {
      Wo()
    }), fi && (fi._activate = function() {
      kl()
    }), vi && (vi._activate = function() {
      Po(yo(), !0), Sl(), Wo(), jl()
    }), hi && (hi._activate = function() {
      Po(yo(), !1), Sl(), Wo(), jl()
    }), yi)for (var e = yi.querySelectorAll(".psv-btn"), t = 0;t < e.length;t++)(function(e) {
      e._activate = function() {
        _l(e.getAttribute("data-aspect"), !0)
      }
    })(e[t]);
    if (ci = n("dialog-playsettings"), Ti = n("dps-audio-options"), Li = n("dps-sub-switch"), Ei = n("dps-row-lang"), Di = n("dps-row-size"), Ii = n("dps-row-style"), Ai = n("dps-row-bg"), Pi = n("dps-lang-options"), qi = n("dps-size-options"), Fi = n("dps-style-options"), Ni = n("dps-bg-options"), Oi = n("dps-quality-options"), Vi = n("dps-btn-exit"), Ri = n("player-subtitles"), Li && (Li._activate = function() {
      if (Gi = !0, $i = !$i) {
        var e = zo(co[Vo(yo())]); !Xi && e.length && (Xi = e[0]), Xi && ho(Xi)
      } else ho(null);te.playback.subtitle = $i, le(), El(), Wo()
    }), qi)for (var i = qi.querySelectorAll(".dps-btn"), o = 0;o < i.length;o++)(function(e) {
      e._activate = function() {
        Ji = e.getAttribute("data-size") || "normal", go(), El()
      }
    })(i[o]);
    if (Fi)for (var l = Fi.querySelectorAll(".dps-btn"), s = 0;s < l.length;s++)(function(e) {
      e._activate = function() {
        Ki = e.getAttribute("data-style") || "white", te.playback.style = Ki, le(), go(), El()
      }
    })(l[s]);
    if (Ni)for (var d = Ni.querySelectorAll(".dps-btn"), c = 0;c < d.length;c++)(function(e) {
      e._activate = function() {
        Yi = e.getAttribute("data-bg") || "outline", te.playback.subtitleBg = Yi, le(), go(), El()
      }
    })(d[c]);
    Vi && (Vi._activate = function() {
      Tl()
    }), go(), to(), setInterval(function() {
      Ve && !te.streamError && Be && Be.classList.contains("is-active") && (Ve.paused || Ve.readyState < 2 || (Ve.currentTime || 0) <= 0 || js(""))
    }, 2e3), r(Pe), r(qe), Oe.classList.add("focusable"), Oe._onMove = function(e) {
      return"vod" === te.playerMode ? "left" === e ? (Fs(-10), !0): "right" === e ? (Fs(10), !0): "down" === e ? (Xo(), !0): "up" === e && (Hs(), !0): "left" === e ? (qd(), !0): "right" === e ? (Fd(), !0): "up" === e ? (Ya(te.channel-1), !0): "down" === e && (Ya(te.channel+1), !0)
    }, Oe._activate = function() {
      "vod" !== te.playerMode ? te.infobar ? oi(): ii(): ni()
    }, Pe.appendChild(a("div", "pi-logo")), Pe.appendChild(a("div", "pi-index"));
    var u = a("div", "pi-namerow"), p = a("div", "pi-name");
    u.appendChild(p);
    var f = a("div", "pi-uhd");
    f.style.left = "20px", u.appendChild(f), Pe.appendChild(u), Pe.appendChild(a("div", "pi-date")), Pe.appendChild(a("div", "pi-range")), Pe.appendChild(a("div", "pi-now")), Pe.appendChild(a("div", "pi-next"));
    var v = a("div", "pi-seek");
    v.appendChild(a("div", "bar")), Pe.appendChild(v), Pe.appendChild(a("div", "pi-menu", "info")), Pe.appendChild(a("div", "pi-clock", "")), Pe.appendChild(a("div", "pi-quality", "HD")), Pe.appendChild(a("div", "pi-scale", "Normal")), Pe.appendChild(a("div", "pi-func", "Selección de función"));
    for (var h = a("div", "pi-actions"), g = [{
      label: "Anterior", right: 333, w: 67
    }, {
      label: "Formato", right: 249, w: 120
    }, {
      label: "Favorito", right: 219, w: 67
    }], m = 0;m < g.length;m++) {
      var y = g[m];
      if (!y.hidden) {
        var b = a("div", "pi-act focusable", y.label);
        b.style.width = 1.5*y.w+"px", b.style.left = 1920-1.5*y.right-1.5*y.w+"px", b._kind = y.label, b._activate = function(e) {
          return function() {
            if ("Anterior" === e)_liveRecall();
            else if ("Formato" === e)_cycleLiveAspect();
            else if ("Favorito" === e) {
              var a = J[te.channel];
              a && (pe(a), ns(te.channel), en(te.liveFavorites[de(a)] ? "Canal agregado a favoritos": "Canal quitado de favoritos"))
            }
          }
        }(y.label), h.appendChild(b)
      }
    }
    Pe.appendChild(h);
    var C = a("div", "pc-header"), w = a("div", "pc-title-row"), S = a("div", "pc-title", "Canales de TV"), x = a("span", "pc-cat-badge", ba ? ba.name: "Todos"), M = a("div", "pc-toolbar"), _ = a("button", "pc-toolbar-btn pc-btn-search focusable"), pcC = a("button", "pc-toolbar-btn pc-btn-country focusable"), L = a("button", "pc-toolbar-btn pc-btn-filter focusable"), k = a("button", "pc-toolbar-btn pc-btn-fav focusable"), T = a("button", "pc-toolbar-btn pc-btn-all focusable");
    w.appendChild(S), w.appendChild(x), C.appendChild(w);
    _.type = pcC.type = L.type = k.type = T.type = "button";
    _.setAttribute("aria-label", "Buscar canales"), _.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="3"/><path d="M19 19l8 8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg><span>Buscar</span>';
    pcC.setAttribute("aria-label", "Filtrar por país"), pcC.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M5.5 16h21M16 5c3.5 3.6 5.2 7.3 5.2 11S19.5 23.4 16 27c-3.5-3.6-5.2-7.3-5.2-11S12.5 8.6 16 5z" fill="none" stroke="currentColor" stroke-width="2.2"/></svg><span>Países</span>';
    L.setAttribute("aria-label", "Categorías de canales"), L.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 8h22M5 16h22M5 24h22" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="11" cy="8" r="3" fill="currentColor"/><circle cx="22" cy="16" r="3" fill="currentColor"/><circle cx="15" cy="24" r="3" fill="currentColor"/></svg><span>Cat.</span>';
    k.setAttribute("aria-label", "Canales favoritos"), k.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l4 8 9 1-6.5 6 1.7 9L16 22.5 7.8 27l1.7-9L3 12l9-1z" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/></svg><span>Fav.</span>', k.classList.toggle("is-active", Pa);
    T.setAttribute("aria-label", "Todos los canales"), T.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M7 16h18M16 7v18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2"/></svg><span>Todos</span>';
    _._activate = function() {
      openLiveSearch(_)
    }, pcC._activate = function() {
      Kl(pcC, "countries")
    }, L._activate = function() {
      Kl(L, "featured")
    }, k._activate = function() {
      Pa = !Pa, Ba(), _syncLiveFilterBar(), ns(te.channel), en(Pa ? "Mostrando canales favoritos": "Mostrando todos los canales"), kt(k)
    }, T._activate = function() {
      Ua(T)
    };
    var _pcBtns = [_, pcC, L, k, T];
    for (var _pi = 0;_pi < _pcBtns.length;_pi++)(function(btn, idx) {
      btn._onMove = function(dir) {
        if ("left" === dir)return idx > 0 ? (kt(_pcBtns[idx-1]), !0): !0;
        if ("right" === dir)return idx < _pcBtns.length-1 ? (kt(_pcBtns[idx+1]), !0): !0;
        if ("down" === dir)return as();
        return"up" === dir
      };
      Ht(btn);
      M.appendChild(btn)
    })(_pcBtns[_pi], _pi);
    C.appendChild(M), (Fe = a("div", "pc-recent")).id = "pc-recent", Fe.style.display = "none", C.appendChild(Fe), qe.appendChild(C);
    var E = a("div", "pc-categories scrollable");
    E.id = "pc-categories", qe.appendChild(E), qe.appendChild(a("div", "pc-div"));
    var D = a("div", "pc-list scrollable");
    qe.appendChild(D), Ql(), ns();
    var I = a("div", "pc-menu");
    I.appendChild(a("div", "ic")), I.appendChild(a("div", "l1", "[OK] Reproducir  •  [AMARILLO / →] Favorito")), I.appendChild(a("div", "l2", "[SALIR] Pantalla completa  •  ← Menú")), qe.appendChild(I)
  }
  var _lsReturn = null, _lsBound = !1, _lsDeb = null;
  var _LS_KEYS = [
    ["A", "B", "C", "D", "E", "F", "G"],
    ["H", "I", "J", "K", "L", "M", "N"],
    ["Ñ", "O", "P", "Q", "R", "S", "T"],
    ["U", "V", "W", "X", "Y", "Z", "0"],
    ["1", "2", "3", "4", "5", "6", "7"],
    ["8", "9", " ", "⌫", "LIMPIAR"]
  ];
  function _renderLiveSearchResults() {
    var box = n("ls-results"), head = n("ls-results-head"), sub = n("ls-sub"), scope = n("ls-scope");
    if (!box)return;
    r(box);
    var m = _liveCatMeta(ba);
    var isAll = Ha(ba);
    if (scope) {
      scope.textContent = isAll ? "Buscando en: Todos": "En "+m.icon+" "+m.name+" · Buscar en Todos";
      scope.classList.toggle("is-filtered", !isAll)
    }
    var qNorm = d(String(qa || "").replace(/^\s+|\s+$/g, ""));
    var hits = [];
    for (var i = 0;i < J.length;i++) {
      var ch = J[i];
      if (!ch || !te.adultEnabled && ce(ch))continue;
      if (qNorm) {
        var hay = d((ch.name || "")+" "+(ch.category || "")+" "+(ch.group || ""));
        if (hay.indexOf(qNorm) < 0)continue
      }
      hits.push(i);
      if (hits.length >= 60)break
    }
    if (head)head.textContent = qNorm ? hits.length+(1 === hits.length ? " resultado": " resultados"): "Canales ("+hits.length+(J.length > 60 ? " de "+J.length: "")+")";
    if (sub)sub.textContent = qNorm ? 'Mostrando coincidencias para "'+qa+'"': "Escribe el nombre del canal o usa el teclado";
    if (!hits.length) {
      var em = a("div", "ls-empty");
      em.appendChild(a("div", "ls-empty-title", qNorm ? 'No se encontraron canales para "'+qa+'"': "No hay canales cargados en esta lista"));
      var actRow = a("div", "ls-empty-actions");
      if (qNorm) {
        var clrBtn = a("button", "ls-empty-btn focusable", "Limpiar búsqueda");
        clrBtn.type = "button", clrBtn._activate = function() {
          qa = "", _syncLiveSearchUi()
        }, clrBtn._onMove = function(dir) {
          if ("left" === dir) {
            var k0 = document.querySelector("#ls-kbd .ls-key.focusable");
            return!k0 || (kt(k0), !0)
          }
          if ("up" === dir) {
            var c0 = n("ls-close");
            return!c0 || (kt(c0), !0)
          }
          return!0
        }, Ht(clrBtn), actRow.appendChild(clrBtn)
      }
      if (!isAll) {
        var allBtn = a("button", "ls-empty-btn focusable", "Buscar en Todos los canales");
        allBtn.type = "button", allBtn._activate = function() {
          var prevQ = qa;
          Wa({
            id: 76182, name: "Todos"
          }, function() {
            qa = prevQ, _syncLiveSearchUi()
          })
        }, allBtn._onMove = function(dir) {
          if ("left" === dir) {
            var b0 = actRow.querySelector(".ls-empty-btn");
            if (b0 && b0 !== allBtn)return kt(b0), !0;
            var k0 = document.querySelector("#ls-kbd .ls-key.focusable");
            return!k0 || (kt(k0), !0)
          }
          if ("up" === dir) {
            var s0 = n("ls-scope");
            return!s0 || (kt(s0), !0)
          }
          return!0
        }, Ht(allBtn), actRow.appendChild(allBtn)
      }
      em.appendChild(actRow), box.appendChild(em);
      return
    }
    var rowEls = [];
    for (var idx = 0;idx < hits.length;idx++)(function(chIdx, pos) {
      var ch = J[chIdx];
      var row = a("div", "ls-row focusable");
      row._channel = chIdx;
      var ico = a("div", "ls-row-ico");
      ch.logo && (ico.style.backgroundImage = "url("+ch.logo+")", ico.style.backgroundSize = "contain", ico.style.backgroundRepeat = "no-repeat", ico.style.backgroundPosition = "center");
      var num = a("div", "ls-row-num", s(ch.index || chIdx+1));
      var nm = a("div", "ls-row-nm", ch.name || "Canal");
      var isFav = !(!te.liveFavorites[de(ch)] && !ch.fav);
      var fav = a("button", "ls-fav focusable"+(isFav ? " is-favorite": ""));
      fav.type = "button", fav.innerHTML = t(isFav), fav.setAttribute("aria-label", isFav ? "Quitar de favoritos": "Agregar a favoritos");
      row.appendChild(ico), row.appendChild(num), row.appendChild(nm), row.appendChild(fav);
      chIdx === te.channel && row.classList.add("is-current");
      row._activate = function() {
        var keepCh = chIdx;
        closeLiveSearch(!0);
        if ("home" === te.screen) {
          te.channel = keepCh, Ja(Pa, keepCh), Ya(keepCh, !0), st[keepCh] ? kt(st[keepCh]): at[0] && kt(at[0]), Ka()
        } else if ("player" === te.screen) {
          Ya(keepCh, !0), Fd()
        }
      };
      row._onMove = function(dir) {
        if ("up" === dir) {
          if (pos > 0 && rowEls[pos-1])return kt(rowEls[pos-1]), !0;
          var sBtn = n("ls-scope") || n("ls-close");
          return!sBtn || (kt(sBtn), !0)
        }
        if ("down" === dir)return pos < rowEls.length-1 && rowEls[pos+1] ? (kt(rowEls[pos+1]), !0): !0;
        if ("right" === dir)return kt(fav), !0;
        if ("left" === dir) {
          var kEl = document.querySelector("#ls-kbd .ls-key.focusable");
          return!kEl || (kt(kEl), !0)
        }
        return!1
      };
      fav._activate = function() {
        Ra(chIdx, null), _renderLiveSearchResults();
        var nr = box.querySelectorAll(".ls-row")[pos];
        nr && kt(nr.querySelector(".ls-fav") || nr)
      };
      fav._onMove = function(dir) {
        if ("left" === dir)return kt(row), !0;
        if ("up" === dir && pos > 0 && rowEls[pos-1])return kt(rowEls[pos-1].querySelector(".ls-fav") || rowEls[pos-1]), !0;
        if ("down" === dir && pos < rowEls.length-1 && rowEls[pos+1])return kt(rowEls[pos+1].querySelector(".ls-fav") || rowEls[pos+1]), !0;
        return!0
      };
      Ht(row), Ht(fav), box.appendChild(row), rowEls.push(row)
    })(hits[idx], idx)
  }
  function _syncLiveSearchUi() {
    var inp = n("ls-input");
    inp && inp.value !== qa && (inp.value = qa || ""), _renderLiveSearchResults(), "home" === te.screen && Ja(Pa)
  }
  function _buildLiveSearchKbd() {
    var kbd = n("ls-kbd");
    if (!kbd)return;
    r(kbd);
    var grid = [];
    for (var ri = 0;ri < _LS_KEYS.length;ri++) {
      var rowWrap = a("div", "ls-kbd-row"), rowArr = [];
      for (var ci = 0;ci < _LS_KEYS[ri].length;ci++)(function(label, rIdx, cIdx) {
        var btn = a("button", "ls-key focusable"+(" " === label || "LIMPIAR" === label || "⌫" === label ? " is-wide": ""));
        btn.type = "button", btn.textContent = " " === label ? "Espacio": label;
        btn._activate = function() {
          if ("⌫" === label)qa = (qa || "").slice(0, -1);
          else if ("LIMPIAR" === label)qa = "";
          else qa = (qa || "")+label;
          _syncLiveSearchUi()
        };
        btn._onMove = function(dir) {
          if ("left" === dir)return cIdx > 0 && grid[rIdx][cIdx-1] ? (kt(grid[rIdx][cIdx-1]), !0): !0;
          if ("right" === dir) {
            if (cIdx < grid[rIdx].length-1 && grid[rIdx][cIdx+1])return kt(grid[rIdx][cIdx+1]), !0;
            var res = document.querySelector("#ls-results .ls-row.focusable") || document.querySelector("#ls-results .ls-empty-btn.focusable");
            return!res || (kt(res), !0)
          }
          if ("up" === dir) {
            if (rIdx > 0) {
              var tr = grid[rIdx-1];
              return kt(tr[Math.min(cIdx, tr.length-1)]), !0
            }
            var inp = n("ls-input");
            return!inp || (kt(inp), !0)
          }
          if ("down" === dir) {
            if (rIdx < grid.length-1) {
              var dr = grid[rIdx+1];
              return kt(dr[Math.min(cIdx, dr.length-1)]), !0
            }
            return!0
          }
          return!1
        };
        Ht(btn), rowWrap.appendChild(btn), rowArr.push(btn)
      })(_LS_KEYS[ri][ci], ri, ci);
      kbd.appendChild(rowWrap), grid.push(rowArr)
    }
  }
  function openLiveSearch(triggerEl) {
    var modal = n("live-search-modal");
    if (!modal)return;
    _lsReturn = triggerEl || te.focus;
    te.liveSearchOpen = !0, Fa = !0, modal.classList.add("is-active");
    var inp = n("ls-input"), clr = n("ls-clear"), closeBtn = n("ls-close"), scopeBtn = n("ls-scope");
    if (!_lsBound) {
      _lsBound = !0;
      inp && inp.addEventListener("input", function() {
        qa = inp.value || "", _lsDeb && clearTimeout(_lsDeb), _lsDeb = setTimeout(function() {
          _renderLiveSearchResults()
        }, 60)
      })
    }
    inp && (inp.value = qa || "", inp._onMove = function(dir) {
      if ("right" === dir)return clr && kt(clr), !0;
      if ("up" === dir)return scopeBtn && kt(scopeBtn), !0;
      if ("down" === dir) {
        var k0 = document.querySelector("#ls-kbd .ls-key.focusable");
        return!k0 || (kt(k0), !0)
      }
      return!1
    }, inp._activate = function() {
      try {
        inp.focus()
      } catch (e) {}
    });
    clr && (clr._activate = function() {
      qa = "", _syncLiveSearchUi(), inp && kt(inp)
    }, clr._onMove = function(dir) {
      if ("left" === dir)return inp && kt(inp), !0;
      if ("right" === dir) {
        var r0 = document.querySelector("#ls-results .ls-row.focusable");
        return!r0 || (kt(r0), !0)
      }
      if ("up" === dir)return closeBtn && kt(closeBtn), !0;
      if ("down" === dir) {
        var k0 = document.querySelector("#ls-kbd .ls-key.focusable");
        return!k0 || (kt(k0), !0)
      }
      return!1
    }, Ht(clr));
    scopeBtn && (scopeBtn._activate = function() {
      if (!Ha(ba)) {
        var prevQ = qa;
        Wa({
          id: 76182, name: "Todos"
        }, function() {
          qa = prevQ, _syncLiveSearchUi()
        })
      }
    }, scopeBtn._onMove = function(dir) {
      if ("right" === dir)return closeBtn && kt(closeBtn), !0;
      if ("down" === dir)return inp && kt(inp), !0;
      return!0
    }, Ht(scopeBtn));
    closeBtn && (closeBtn._activate = function() {
      closeLiveSearch()
    }, closeBtn._onMove = function(dir) {
      if ("left" === dir)return scopeBtn && kt(scopeBtn), !0;
      if ("down" === dir) {
        var r0 = document.querySelector("#ls-results .ls-row.focusable");
        return r0 ? (kt(r0), !0): (!clr || kt(clr), !0)
      }
      return!0
    }, Ht(closeBtn));
    _buildLiveSearchKbd(), _renderLiveSearchResults();
    var initEl = document.querySelector("#ls-kbd .ls-key.focusable") || inp;
    window.DialogManager ? window.DialogManager.open("liveSearch", modal, {
      returnFocus: _lsReturn, initialFocus: initEl, fallbackFocus: function() {
        return"home" === te.screen ? document.querySelector(".live-fast .f-srch"): qe && qe.querySelector(".pc-btn-search")
      }, onClose: function() {
        var m2 = n("live-search-modal");
        m2 && m2.classList.remove("is-active");
        try {
          var i2 = n("ls-input");
          i2 && i2.blur && i2.blur()
        } catch (e) {}
        te.liveSearchOpen = !1, Fa = !1, "home" === te.screen ? Ja(Pa): "player" === te.screen && ns(te.channel)
      }
    }): initEl && kt(initEl)
  }
  function closeLiveSearch(skipFocus) {
    if (window.DialogManager && window.DialogManager.isOpen("liveSearch")) {
      window.DialogManager.close("liveSearch", !!skipFocus);
      return
    }
    var modal = n("live-search-modal");
    modal && modal.classList.remove("is-active");
    try {
      var inp = n("ls-input");
      inp && inp.blur && inp.blur()
    } catch (e) {}
    te.liveSearchOpen = !1, Fa = !1, "home" === te.screen ? Ja(Pa): "player" === te.screen && ns(te.channel);
    if (!skipFocus) {
      if (_lsReturn && wt(_lsReturn))kt(_lsReturn);
      else {
        var fb = "home" === te.screen ? document.querySelector(".live-fast .f-srch"): qe && qe.querySelector(".pc-btn-search");
        fb && wt(fb) && kt(fb)
      }
    }
  }
  function $l(e) {
    closeLiveSearch(!e), e && kt(e)
  }
  function Gl(e) {
    openLiveSearch(e)
  }
  function Ql() {
    if (qe) {
      var e = qe.querySelector(".pc-categories");
      if (e) {
        var t = ya && ya.length ? ya: [{
          id: 76182, name: "Todos"
        }, {
          id: 76206, name: "Deportes"
        }, {
          id: 76205, name: "Cine y Series"
        }, {
          id: 76188, name: "Colombia"
        }, {
          id: 76191, name: "España"
        }, {
          id: 76197, name: "México"
        }, {
          id: "addons", name: "Addons M3U", isAddon: !0
        }];
        te.adultEnabled || (t = t.filter(function(e) {
          return!(!e || !e.isAddon && ce(e))
        }));
        t = t.slice().sort(function(x, y) {
          var mx = _liveCatMeta(x), my = _liveCatMeta(y);
          if (mx.priority !== my.priority)return mx.priority-my.priority;
          return String(mx.name || "").localeCompare(String(my.name || ""), "es")
        });
        for (var n = "", i = 0;i < t.length;i++)n += t[i].id+"|";
        var o = te.focus && te.focus._cat ? te.focus._cat: null;
        if (n !== ht) {
          r(e);
          for (var l = [], s = 0;s < t.length;s++) {
            var d = t[s], dm = _liveCatMeta(d), c = a("button", "pc-cat-pill focusable", dm.icon+" "+dm.name);
            c._cat = d, c._idx = s, c._activate = function(e) {
              return function() {
                var t = J[te.channel] ? de(J[te.channel]): "";
                Wa(e, function() {
                  var e, a = 0;if (t)for (e = 0;e < J.length;e++)if (de(J[e]) === t) {
                    a = e;break
                  } te.channel = Math.max(0, Math.min(J.length-1, a)), "player" === te.screen ? es(te.channel): "home" === te.screen && Ja(Pa)
                })
              }
            }(d), c._onMove = function(t) {
              return function(a) {
                if ("left" === a)return t > 0 && l[t-1] && (kt(l[t-1]), Zl(e, l[t-1])), !0;
                if ("right" === a)return t < l.length-1 && l[t+1] ? (kt(l[t+1]), Zl(e, l[t+1])): kt(Oe), !0;
                if ("up" === a)return!0;
                if ("down" === a) {
                  var n = qe.querySelector(".pc-row-addon-promo");
                  if (n)return kt(n), !0;
                  if (J.length)return es(te.channel), !0
                }
                return!1
              }
            }(s), Ht(c), e.appendChild(c), l.push(c)
          }
          e._pills = l, ht = n
        }
        for (var u = ba || t[0], p = e._pills || [], f = 0;f < p.length;f++) {
          var v = p[f];
          v._cat && u && v._cat.id === u.id ? v.classList.add("is-selected"): v.classList.remove("is-selected")
        }
        if (o) {
          for (var h = null, g = 0;g < p.length;g++)if (p[g]._cat && p[g]._cat.id === o.id) {
            h = p[g];
            break
          }
          h && (te.focus !== h && kt(h), Zl(e, h))
        }
      }
    }
  }
  var Jl = null, _pcatTab = "featured";
  function Kl(e, initialTab) {
    if (Jl = e || te.focus, dt || (dt = n("player-categories"), ct = n("pcat-grid"), ut = n("pcat-sub")), dt && ct) {
      var t = n("screen-player");
      t && t.classList.add("categories-open"), qe && qe.classList.remove("is-active"), Pe && (Pe.classList.remove("is-active"), Pe.style.display = "none"), te.categoryPickerOpen = !0, dt.classList.add("is-active"), oi();
      var tabsEl = n("pcat-tabs"), closeBtn = n("pcat-close"), resetBtn = n("pcat-reset");
      var hasActiveFilter = !!(Pa || qa || ba && !Ha(ba));
      if (resetBtn)resetBtn.style.display = hasActiveFilter ? "": "none";
      function _getLists() {
        var all = (ya && ya.length ? ya: ma.slice()).slice();
        te.adultEnabled || (all = all.filter(function(c) {
          return!(!c || !c.isAddon && ce(c))
        }));
        var countries = [], genres = [];
        for (var k = 0;k < all.length;k++) {
          var meta = _liveCatMeta(all[k]);
          "country" === meta.group ? countries.push(all[k]): genres.push(all[k])
        }
        countries.sort(function(x, y) {
          return String(_liveCatMeta(x).name || "").localeCompare(String(_liveCatMeta(y).name || ""), "es")
        });
        genres.sort(function(x, y) {
          var mx = _liveCatMeta(x), my = _liveCatMeta(y);
          if (mx.priority !== my.priority)return mx.priority-my.priority;
          return String(mx.name || "").localeCompare(String(my.name || ""), "es")
        });
        var orderedAll = genres.concat(countries);
        var todosCat = null;
        for (var ti = 0;ti < genres.length;ti++)if (Ha(genres[ti])) {
          todosCat = genres[ti];
          break
        }
        var favTile = {
          id: "__virtual_favorites__", isVirtualFav: !0, name: "Mis Favoritos"
        };
        var featured = [];
        todosCat && featured.push(todosCat);
        featured.push(favTile);
        var quick = _getLiveQuickCategories();
        for (var qi = 0;qi < quick.length;qi++)featured.push(quick[qi]);
        return {
          featured: featured, all: orderedAll, countries: countries, genres: genres
        }
      }
      var lists = _getLists();
      _pcatTab = "featured" === initialTab || "countries" === initialTab || "genres" === initialTab || "all" === initialTab ? initialTab: ba && "country" === _liveCatMeta(ba).group ? "countries": "featured";
      var _tabEls = [];
      function _renderGrid() {
        if (!ct)return;
        var items = "featured" === _pcatTab ? lists.featured: "countries" === _pcatTab ? lists.countries: "genres" === _pcatTab ? lists.genres: lists.all;
        r(ct);
        if (ut) {
          var subHint = "featured" === _pcatTab ? " categorías recomendadas · elige una para filtrar al instante": "countries" === _pcatTab ? " países y regiones · selecciona para filtrar canales": "genres" === _pcatTab ? " temáticas y géneros · selecciona para ver canales": " opciones en total · temáticas y países";
          ut.textContent = items.length ? items.length+subHint: "Cargando categorías…"
        }
        var tileEls = [];
        for (var idx = 0;idx < items.length;idx++)(function(cat, pos) {
          var meta = _liveCatMeta(cat);
          var tile = a("button", "pcat-tile focusable");
          tile.type = "button";
          var icoSpan = a("span", "pcat-ico", meta.icon);
          var copyWrap = a("span", "pcat-copy");
          var nmSpan = a("span", "pcat-name", meta.name);
          var descSpan = a("span", "pcat-desc", meta.desc || "Canales en vivo");
          copyWrap.appendChild(nmSpan), copyWrap.appendChild(descSpan);
          tile.appendChild(icoSpan), tile.appendChild(copyWrap);
          if (cat.isVirtualFav)Pa && tile.classList.add("is-selected");
          else if (!Pa && ba && String(ba.id) === String(cat.id))tile.classList.add("is-selected");
          tile._cat = cat;
          tile._activate = function() {
            if (cat.isVirtualFav) {
              Pa = !0, Ba(), Yl(!0), en("★ Mis Favoritos");
              if ("home" === te.screen) {
                Ja(!0);
                var fRow = at[0] || document.querySelector(".live-fast .f-fav");
                fRow && wt(fRow) && kt(fRow)
              } else if ("player" === te.screen) {
                _syncLiveFilterBar(), ns(te.channel), qe && qe.classList.add("is-active")
              }
              return
            }
            var chosen = cat;
            Yl(!0), en(meta.icon+" "+meta.name), "player" === te.screen && Oe && kt(Oe), Wa(chosen, function() {
              if (te.channel = 0, "player" === te.screen)J && J.length && J[0] && Ad(J[0], !0), qd();
              else if ("home" === te.screen)if (Ja(Pa), at[0] && wt(at[0]))kt(at[0]), ja(J[0]);
              else {
                var fb = document.querySelector("country" === meta.group ? ".live-fast .f-country": ".live-fast .f-cat") || document.querySelector(".live-fast .f-all");
                fb && wt(fb) && kt(fb)
              }
            })
          };
          tile._onMove = function(dir) {
            if ("left" === dir && pos%4 > 0 && tileEls[pos-1])return kt(tileEls[pos-1]), !0;
            if ("right" === dir && pos%4 < 3 && tileEls[pos+1])return kt(tileEls[pos+1]), !0;
            if ("up" === dir) {
              if (pos-4 >= 0 && tileEls[pos-4])return kt(tileEls[pos-4]), !0;
              var activeTab = tabsEl && (tabsEl.querySelector(".pcat-tab.is-active") || tabsEl.querySelector(".pcat-tab.focusable"));
              if (activeTab && wt(activeTab))return kt(activeTab), !0;
              return!closeBtn || !wt(closeBtn) || (kt(closeBtn), !0)
            }
            return"down" === dir && (!(pos+4 < tileEls.length && tileEls[pos+4]) || (kt(tileEls[pos+4]), !0))
          };
          Ht(tile), ct.appendChild(tile), tileEls.push(tile)
        })(items[idx], idx)
      }
      function _renderTabs() {
        if (!tabsEl)return;
        r(tabsEl), _tabEls = [];
        var defs = [{
          id: "featured", label: "⭐ Recomendados ("+lists.featured.length+")"
        }, {
          id: "genres", label: "📺 Temáticas ("+lists.genres.length+")"
        }, {
          id: "countries", label: "🌍 Países ("+lists.countries.length+")"
        }, {
          id: "all", label: "📋 Todo ("+lists.all.length+")"
        }];
        for (var ti = 0;ti < defs.length;ti++)(function(def, tIdx) {
          var tb = a("button", "pcat-tab focusable"+(_pcatTab === def.id ? " is-active": ""), def.label);
          tb.type = "button", tb.setAttribute("role", "tab"), tb.setAttribute("aria-selected", _pcatTab === def.id ? "true": "false");
          tb._tabId = def.id;
          tb._activate = function() {
            if (_pcatTab !== def.id) {
              _pcatTab = def.id;
              for (var z = 0;z < _tabEls.length;z++) {
                var isA = _tabEls[z]._tabId === _pcatTab;
                _tabEls[z].classList.toggle("is-active", isA), _tabEls[z].setAttribute("aria-selected", isA ? "true": "false")
              }
              _renderGrid()
            }
          };
          tb._onMove = function(dir) {
            if ("left" === dir && tIdx > 0 && _tabEls[tIdx-1])return kt(_tabEls[tIdx-1]), !0;
            if ("right" === dir && tIdx < _tabEls.length-1 && _tabEls[tIdx+1])return kt(_tabEls[tIdx+1]), !0;
            if ("up" === dir) {
              if (resetBtn && wt(resetBtn))return kt(resetBtn), !0;
              return!closeBtn || !wt(closeBtn) || (kt(closeBtn), !0)
            }
            if ("down" === dir) {
              var g0 = ct && (ct.querySelector(".pcat-tile.is-selected") || ct.querySelector(".pcat-tile.focusable"));
              return!g0 || (kt(g0), !0)
            }
            return!0
          };
          Ht(tb), tabsEl.appendChild(tb), _tabEls.push(tb)
        })(defs[ti], ti)
      }
      resetBtn && (resetBtn._activate = function() {
        Yl(!0), Ua("home" === te.screen ? document.querySelector(".live-fast .f-all"): qe && qe.querySelector(".pc-btn-all"))
      }, resetBtn._onMove = function(dir) {
        if ("right" === dir)return!closeBtn || !wt(closeBtn) || (kt(closeBtn), !0);
        if ("down" === dir) {
          var t0 = tabsEl && (tabsEl.querySelector(".pcat-tab.is-active") || tabsEl.querySelector(".pcat-tab.focusable")) || ct && ct.querySelector(".pcat-tile.focusable");
          return!t0 || (kt(t0), !0)
        }
        return!1
      }, Ht(resetBtn));
      closeBtn && (closeBtn._activate = function() {
        Yl()
      }, closeBtn._onMove = function(dir) {
        if ("left" === dir)return!resetBtn || !wt(resetBtn) || (kt(resetBtn), !0);
        if ("down" === dir) {
          var t0 = tabsEl && (tabsEl.querySelector(".pcat-tab.is-active") || tabsEl.querySelector(".pcat-tab.focusable")) || ct && ct.querySelector(".pcat-tile.focusable");
          return!t0 || (kt(t0), !0)
        }
        return!1
      }, Ht(closeBtn));
      _renderTabs(), _renderGrid();
      var o = ct.querySelector(".pcat-tile.is-selected") || tabsEl && tabsEl.querySelector(".pcat-tab.is-active") || Tt(ct);
      window.DialogManager ? window.DialogManager.open("playerCategories", dt, {
        returnFocus: Jl, initialFocus: o, fallbackFocus: function() {
          if ("home" === te.screen) {
            var e = document.querySelector(".live-fast .f-cat") || document.querySelector(".live-fast .f-country") || document.querySelector(".live-fast .f-all");
            if (e && wt(e))return e;
            if (at && at[0] && wt(at[0]))return at[0];
            if (tt && tt[0] && wt(tt[0]))return tt[0]
          } else if ("player" === te.screen) {
            var t = qe ? qe.querySelector(".pc-btn-filter") || qe.querySelector(".pc-filter"): null;
            if (t && wt(t))return t;
            if (lt && lt[te.channel] && wt(lt[te.channel]))return lt[te.channel];
            if (Oe && wt(Oe))return Oe
          }
          return null
        }, onClose: function() {
          var e = n("screen-player");
          e && e.classList.remove("categories-open"), dt && dt.classList.remove("is-active"), te.categoryPickerOpen = !1, "player" === te.screen && qe && (qe.classList.add("is-active"), te.channelsOpen = !0)
        }
      }): o && kt(o)
    }
  }
  function Yl(e) {
    if (!window.DialogManager || !window.DialogManager.isOpen("playerCategories") || (window.DialogManager.close("playerCategories", !!e), e)) {
      var t = n("screen-player");
      if (t && t.classList.remove("categories-open"), dt || (dt = n("player-categories")), dt && dt.classList.remove("is-active"), te.categoryPickerOpen = !1, "player" === te.screen && qe && (qe.classList.add("is-active"), te.channelsOpen = !0), !e)if (Jl && wt(Jl))kt(Jl);
      else if ("home" === te.screen) {
        var a = document.querySelector(".live-fast .f-cat") || document.querySelector(".live-fast .f-all");
        a && wt(a) ? kt(a): at[0] && wt(at[0]) ? kt(at[0]): tt[0] && kt(tt[0])
      } else if ("player" === te.screen) {
        var r = qe ? qe.querySelector(".pc-btn-filter") || qe.querySelector(".pc-filter"): null;
        r && wt(r) ? kt(r): lt && lt[te.channel] && wt(lt[te.channel]) ? kt(lt[te.channel]): Oe && wt(Oe) && kt(Oe)
      }
    }
  }
  function Zl(e, t) {
    if (e && t) {
      var a = t.offsetLeft, n = t.offsetWidth, r = e.scrollLeft, i = e.clientWidth;
      a < r ? xt(e, Math.max(0, a-20), null, 180): a+n > r+i && xt(e, a+n-i+20, null, 180)
    }
  }
  function es(e) {
    if (J.length) {
      var t = Za();
      if (!t.length)return;
      e = Math.max(0, Math.min(J.length-1, Number(e) || 0)), t.indexOf(e) < 0 && (e = t[0]), lt[e] || ns(e), lt[e] && kt(lt[e])
    }
  }
  function ts(e) {
    if (window.DialogManager && window.DialogManager.isOpen("liveFavoriteConfirm"))window.DialogManager.close("liveFavoriteConfirm");
    else {
      var t = vt;
      vt = null, t && t.parentNode && t.parentNode.removeChild(t), e && wt(e) && kt(e)
    }
  }
  function as() {
    if (Fe && "none" !== Fe.style.display) {
      var e = Fe.querySelector(".pc-recent-chip.focusable");
      if (e)return kt(e), !0
    }
    return J.length && es(te.channel), !0
  }
  function ns(e) {
    !function() {
      if (Fe) {
        r(Fe);
        var e, t, n, i, o = re && re.recentChannels || [], l = [], s = {};
        for (e = 0;e < o.length && l.length < 5;e++)if ((i = o[e]) && !s[i]) {
          for (n = -1, t = 0;t < J.length;t++)if (de(J[t]) === i) {
            n = t;
            break
          }
          n < 0 || !te.adultEnabled && ce(J[n]) || (s[i] = !0, l.push(n))
        }
        if (!l.length)return Fe.style.display = "none", void (qe && qe.classList.remove("has-recents"));
        Fe.style.display = "", qe && qe.classList.add("has-recents"), Fe.appendChild(a("div", "pc-recent-label", "Recientes"));
        var d = [];
        for (e = 0;e < l.length;e++)d.push(function(e, t) {
          var n = a("div", "pc-recent-chip focusable"), r = a("div", "rc-logo");return n._channel = e, J[e].logo && (r.style.backgroundImage = "url("+J[e].logo+")", r.style.backgroundSize = "contain", r.style.backgroundRepeat = "no-repeat", r.style.backgroundPosition = "center"), n.appendChild(r), n.appendChild(a("div", "rc-name", J[e].name || "")), n.classList.toggle("is-current", e === te.channel), n._activate = function() {
            Ya(e, !0), kt(n)
          }, n._onMove = function(a) {
            if ("left" === a)return t > 0 && d[t-1] && kt(d[t-1]), !0;if ("right" === a)return t < d.length-1 && d[t+1] && kt(d[t+1]), !0;if ("up" === a) {
              var n = qe && qe.querySelector(".pc-btn-search");return n && kt(n), !0
            } if ("down" === a) {
              var r = Za(), i = r.indexOf(e) >= 0 ? e: r[0];return void 0 !== i && es(i), !0
            } return!0
          }, Ht(n), Fe.appendChild(n), n
        }(l[e], e))
      }
    }();
    var n = te.focus, i = n && void 0 !== n._channel ? n._channel: -1, o = n && n.classList && n.classList.contains("pc-channel-fav");
    if (qe) {
      var l = qe.querySelector(".pc-list");
      if (l) {
        if (r(l), l._pcWin = null, lt = {}, ba && ba.isAddon) {
          var d = a("div", "pc-row-addon-promo focusable"), c = a("div", "promo-icon");
          c.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>', d.appendChild(c);
          var u = a("div", "promo-info");
          u.appendChild(a("div", "promo-text", "Administrar Addons y Listas M3U")), u.appendChild(a("div", "promo-sub", "Instala listas recomendadas o agrega tu enlace")), d.appendChild(u), d._activate = function() {
            wn()
          }, d._onMove = function(e) {
            if ("up" === e) {
              var t = qe.querySelector(".pc-cat-pill.is-selected") || qe.querySelector(".pc-cat-pill");
              return t && kt(t), !0
            }
            return"down" === e ? (J.length && es(0), !0): "right" === e && (kt(Oe), !0)
          }, Ht(d), l.appendChild(d)
        }
        var p = Za();
        if (!p.length) {
          var f = a("div", "pc-empty-channels", qa ? "No hay canales que coincidan con la búsqueda": Pa ? "Aún no tienes canales favoritos en esta categoría": "No hay canales disponibles en esta categoría");
          return f.style.padding = "30px", f.style.color = "#888", f.style.fontSize = "20px", void l.appendChild(f)
        }
        e = Number(e), isFinite(e) || (e = te.channel), e = Math.max(0, Math.min(J.length-1, e || 0));
        var v = p.indexOf(e);
        v < 0 && (v = 0);
        var h = Math.max(0, v-Math.floor(gt/2)), g = Math.min(p.length, h+gt);
        h = Math.max(0, g-gt), l._pcWin = {
          list: p, start: h, end: g
        };
        for (var m = h;m < g;m++) {
          var y = p[m], b = _createPcChannelRow(p, m);
          l.appendChild(b), lt[y] = b
        }
        "player" === te.screen && te.channelsOpen && i >= 0 && !wt(n) && lt[i] && kt(o && lt[i].querySelector(".pc-channel-fav") || lt[i])
      }
    }
  }
  function _createPcChannelRow(p, m) {
    var y = p[m], b = a("div", "pc-row focusable");
    b._channel = y;
    var C = a("div", "ic");
    J[y].logo && (C.style.backgroundImage = "url("+J[y].logo+")", C.style.backgroundSize = "contain", C.style.backgroundRepeat = "no-repeat", C.style.backgroundPosition = "center");
    var w = a("div", "num", s(J[y].index || y+1)), S = a("div", "nm", J[y].name), x = a("div", "epg", J[y].now || "En vivo"), M = a("button", "pc-channel-fav focusable"+(te.liveFavorites[de(J[y])] || J[y].fav ? " is-favorite": ""));
    return M.innerHTML = t(!(!te.liveFavorites[de(J[y])] && !J[y].fav)), b.appendChild(C), b.appendChild(w), b.appendChild(S), b.appendChild(x), b.appendChild(M), y === te.channel && b.classList.add("is-current"), b._activate = function(e) {
      return function() {
        if (Fa || !!qa)return qa = "", Fa && $l(), Ya(e, !0), void es(e);
        if (te.channel === e)return void Fd();
        Ya(e, !0), kt(this)
      }
    }(y), b._onMove = function(e, favBtn) {
      return function(dir) {
        if ("left" === dir)return (n = qe.querySelector(".pc-btn-search")) && kt(n), !0;
        if ("right" === dir)return kt(favBtn), !0;
        if ("up" === dir) {
          if (e > 0)es(p[e-1]);
          else if (0 === e) {
            var n;
            if (n = qe.querySelector(".pc-row-addon-promo"))kt(n);
            else {
              var r = qe.querySelector(".pc-btn-all");
              r && kt(r)
            }
          }
          return!0
        }
        return"down" === dir && (e < p.length-1 && es(p[e+1]), !0)
      }
    }(m, M), M._channel = y, M._activate = function(e, favEl) {
      return function() {
        Ra(e, null), (favEl = lt[e] && lt[e].querySelector(".pc-channel-fav")) && kt(favEl)
      }
    }(y, M), M._onMove = function(e, rowEl) {
      return function(dir) {
        if ("left" === dir)return kt(rowEl), !0;
        if ("right" === dir)return kt(Oe), !0;
        if ("up" === dir || "down" === dir) {
          var n = p.indexOf(e), r = "up" === dir ? n-1: n+1, i = r >= 0 && r < p.length ? lt[p[r]]: null, o = i && i.querySelector(".pc-channel-fav");
          return i || r >= 0 && r < p.length && (ns(p[r]), o = (i = lt[p[r]]) && i.querySelector(".pc-channel-fav")), o && kt(o), !0
        }
        return!1
      }
    }(y, b), Ht(b), Ht(M), b
  }
  function _expandPcListOnScroll(el) {
    if (!el || el._winBusy || !el._pcWin)return;
    var w = el._pcWin;
    if (w.end < w.list.length && el.scrollTop+el.clientHeight >= el.scrollHeight-360) {
      el._winBusy = !0;
      var nextEnd = Math.min(w.list.length, w.end+24), frag = document.createDocumentFragment();
      for (var m = w.end;m < nextEnd;m++) {
        var y = w.list[m];
        if (lt[y])continue;
        var row = _createPcChannelRow(w.list, m);
        frag.appendChild(row), lt[y] = row
      }
      el.appendChild(frag), w.end = nextEnd, el._winBusy = !1
    } else if (w.start > 0 && el.scrollTop <= 240) {
      el._winBusy = !0;
      var nextStart = Math.max(0, w.start-24), prevH = el.scrollHeight, pFrag = document.createDocumentFragment();
      for (var k = nextStart;k < w.start;k++) {
        var chIdx = w.list[k];
        if (lt[chIdx])continue;
        var pRow = _createPcChannelRow(w.list, k);
        pFrag.appendChild(pRow), lt[chIdx] = pRow
      }
      var anchor = el.querySelector(".pc-row") || el.firstChild;
      el.insertBefore(pFrag, anchor), w.start = nextStart;
      var deltaH = el.scrollHeight-prevH;
      deltaH > 0 && (el.scrollTop += deltaH), el._winBusy = !1
    }
  }
  var rs = "", is = "", os = 0, ls = "", ss = 0, ds = !1, cs = null, us = "", ps = "", fs = "", vs = "", hs = 0, gs = "", ms = 0, ys = null;
  function bs(e, t, a) {
    if (!/127\.0\.0\.1:8787\/[st]\//.test(String(e || "")))return e;
    var n = [];
    return t > 0 && n.push("start="+Math.floor(t)), Sd && n.push("aac=1"), a && n.push(a), n.length ? e+(e.indexOf("?") >= 0 ? "&": "?")+n.join("&"): e
  }
  function Cs() {
    var e = Bl();
    return te.relayTs || e >= 4 ? "ts": "mp4"
  }
  function ws() {
    if (!Ve)return-1;
    var e = -1, t = -1;
    try {
      if ("number" == typeof Ve.webkitDecodedFrameCount && (e = Ve.webkitDecodedFrameCount), Ve.getVideoPlaybackQuality) {
        var a = Ve.getVideoPlaybackQuality();
        a && "number" == typeof a.totalVideoFrames && (t = a.totalVideoFrames)
      }
    } catch (e) {}
    return e > t ? e: t
  }
  function Ss() {
    if (!Ve)return-1;
    try {
      if ("number" == typeof Ve.webkitVideoDecodedByteCount)return Ve.webkitVideoDecodedByteCount
    } catch (e) {}
    return-1
  }
  function xs() {
    if (!Ve)return-1;
    try {
      if ("number" == typeof Ve.webkitDroppedFrameCount)return Ve.webkitDroppedFrameCount;
      if (Ve.getVideoPlaybackQuality) {
        var e = Ve.getVideoPlaybackQuality();
        if (e && "number" == typeof e.droppedVideoFrames)return e.droppedVideoFrames
      }
    } catch (e) {}
    return-1
  }
  function Ms() {
    try {
      var e = Bl(), t = /^\d{2}(UB|UF|UG|LF)/i.test(String(Rl().modelName || ""));
      return e > 0 && e < 3 || t
    } catch (e) {
      return!1
    }
  }
  function _s(e) {
    return"string" == typeof e && (-1 !== e.indexOf(":8787/s/") || -1 !== e.indexOf(":8787/t/"))
  }
  function ks() {
    cs && (clearTimeout(cs), cs = null)
  }
  function Ts() {
    if (window.JixenNativePlayer && window.JixenNativePlayer.isActive())return void window.JixenNativePlayer.resume();
    if (Ve) {
      if (ds && ls && "vod" === te.playerMode) {
        var e = ls, t = Math.max(0, Math.floor(ss+(Ve.currentTime || 0)));
        ds = !1;
        var a = cd > 0 ? Date.now()-cd: 0;
        if (cd = 0, a > 6e3 || Ve.ended || Ve.readyState < 2) {
          var n = e+"?start="+t;
          return zi && (n += "&a="+zi), js("Reanudando vídeo…"), void Qs(n)
        }
        if (!Ve.ended && Ve.readyState > 0) {
          try {
            var r = Ve.play();
            r && r.catch && r.catch (function() {})
          } catch (e) {}
          var i = Ve.currentTime || 0, o = Date.now();
          return void setTimeout(function() {
            if (Ve && ls === e && "vod" === te.playerMode && !Ve.paused && !Ve.ended && !((Ve.currentTime || 0) > i+.2 || Ve.readyState >= 3 || Date.now()-o < 1200)) {
              var a = e+"?start="+t;zi && (a += "&a="+zi), js("Reanudando vídeo…"), Qs(a)
            }
          }, 1800)
        }
        n = e+"?start="+t;
        return zi && (n += "&a="+zi), js("Reanudando vídeo…"), void Qs(n)
      }
      try {
        var l = Ve.play();
        l && l.catch && l.catch (function() {})
      } catch (e) {}
    }
  }
  var Ls = 0, Es = null, Ds = null;
  function Is() {
    Ds && (clearTimeout(Ds), Ds = null)
  }
  function As(e) {
    if (!Ds && !te.streamError) {
      var t = Ve && Ve.currentTime || 0;
      Ds = setTimeout(function() {
        Ds = null, te.streamError || !Ve || Ve.paused || Ve.readyState >= 3 || (Ve.currentTime || 0) > t+.35 || js(e)
      }, 700)
    }
  }
  var Ns = !1, Os = null;
  function Ps() {
    Ns = !1, Os && (clearTimeout(Os), Os = null)
  }
  function qs() {
    if (window.JixenNativePlayer && window.JixenNativePlayer.isActive() && !ls && Ls) {
      var _dl = Ls;
      return Ls = 0, Es = null, void window.JixenNativePlayer.seekBy(_dl)
    }
    if (Es = null, Ve && Ls) {
      if (ls) {
        Ns && (Os && (clearTimeout(Os), Os = null), Ns = !1);
        var e = Ls, t = ss+(Ve.currentTime || 0), a = Math.max(0, t+Ls);
        Ls = 0;
        var n = Yr(te.playerItem && te.playerItem.duration || te.playerEpisode && te.playerEpisode.duration || 0);
        !n && Ve && isFinite(Ve.duration) && Ve.duration > 0 && (n = Ve.duration), n > 0 && a > n-2 && (a = Math.max(0, n-2));
        var r = Math.floor(a), i = ls+"?start="+r;
        return zi && (i += "&a="+zi), Qs(i), js("Buscando "+Kr(r)+"…"), ti(r, Rs()), ai(e > 0 ? "forward": "backward"), Ns = !0, void (Os = setTimeout(Ps, 12e3))
      }
      var o = (Ve.currentTime || 0)+Ls;
      Ls = 0;
      var l = Ve.duration || 0;
      o < 0 && (o = 0), l > 0 && o > l-1 && (o = l-1);
      try {
        Ve.currentTime = o
      } catch (t) {}
      js(""), ti(o, Rs())
    } else Ls = 0
  }
  function Fs(e) {
    if (Ve) {
      Ls += e;
      if ("vod" === te.playerMode) {
        var t = Math.max(0, Math.min(Rs() || 86400, Vs()+Ls));
        js((Ls >= 0 ? "+": "")+Ls+"s  •  "+Kr(t)), ti(t, Rs()), ii()
      }
      Es && clearTimeout(Es), Es = setTimeout(qs, ls ? 800: 450), ai(e > 0 ? "forward": "backward"), setTimeout(function() {
        ai("none")
      }, 600)
    }
  }
  function Vs() {
    return window.JixenNativePlayer && window.JixenNativePlayer.isActive() ? window.JixenNativePlayer.getCurrentTime(): Ve ? ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0: 0
  }
  function Rs() {
    var e = te.playerEpisode && te.playerEpisode.duration && Yr(te.playerEpisode.duration) || te.playerItem && te.playerItem.duration && Yr(te.playerItem.duration) || 0;
    if (window.JixenNativePlayer && window.JixenNativePlayer.isActive()) {
      var _d = window.JixenNativePlayer.getDuration();
      return _d > 0 ? _d: e || 0
    }
    if (ls && e > 0)return e;
    var t = Ve && isFinite(Ve.duration) && Ve.duration > 0 ? Ve.duration: 0;
    return e || t || 0
  }
  function Bs(e) {
    if (mt) {
      var t = yt, a = Vs();
      mt = !1, Ge && Ge.classList.remove("is-scrubbing"), e && Math.abs(t-a) >= 1 && Fs(t-a), ti(e ? t: Vs(), Rs()), kt(Oe), ri()
    }
  }
  function Hs() {
    var e = Rs();
    Ge && e ? (yt = Math.max(0, Math.min(e-1, Vs())), mt = !0, Ge.classList.add("is-scrubbing"), ii(), te.infoTimer && (clearTimeout(te.infoTimer), te.infoTimer = null), ti(yt, e), kt(Ge)): ii()
  }
  function Us(e) {
    var t = Rs();
    if (mt && t) {
      var a = Math.max(60, Math.min(300, Math.round(.05*t)));
      ti(yt = Math.max(0, Math.min(t-1, yt+e*a)), t)
    }
  }
  function zs(e) {
    if (window.__jixenSeamlessLive && !e)return;
    "live" !== te.playerMode && window.__jixenSeamlessLive && exitSeamlessLive(!0);
    try {
      window.JixenNativePlayer && window.JixenNativePlayer.stop()
    } catch (t) {
      _diag("avplay.stop", t)
    }
    ks(), "vod" === te.playerMode && Ve && ro(ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, Ve && isFinite(Ve.duration) && Ve.duration > 0 ? Ve.duration: Yr(te.playerEpisode && te.playerEpisode.duration || te.playerItem && te.playerItem.duration || 0), !0), _nextEpState && _cancelNextEpCountdown(), te.streamError = "", Ed(), Is(), js(""), ai("none"), ei(), Es && (clearTimeout(Es), Es = null, Ls = 0), Ps(), ds = !1, ls = "", ss = 0, os++;
    var t = rs;
    if (!t && is && -1 !== is.indexOf("127.0.0.1")) {
      var a = /^(http:\/\/127\.0\.0\.1:\d+)/.exec(is);
      a && (t = a[1])
    }
    if (!e) {
      if (t)try {
        var r = new XMLHttpRequest;
        r.open("GET", t+"/media/abort", !0), r.send()
      } catch (t) {}
      try {
        z("abortMedia", {}, function() {})
      } catch (t) {}
    }
    if (is = "", rs = "", Ve) {
      Ve.onerror = null, Ve.onwaiting = null, Ve.onstalled = null, Ve.onloadeddata = null, Ve.oncanplay = null, Ve.onloadedmetadata = null, Ve.ondurationchange = null, Ve.onplaying = null, Ve.onended = null, Ve.ontimeupdate = null, Ve.onpause = null, Ve.onplay = null;
      try {
        window.JixenHLS && window.JixenHLS.detach(Ve)
      } catch (t) {}
      try {
        Ve.pause()
      } catch (t) {}
      try {
        Ve.currentTime = 0
      } catch (t) {}
      Ve.removeAttribute("src");
      try {
        Ve.load()
      } catch (t) {}
      for (;Ve.firstChild; )Ve.removeChild(Ve.firstChild);
      Ve.classList.remove("is-active"), Re && (Re.style.display = "block"), Ws && (clearTimeout(Ws), Ws = null), Ue || (Ue = n("player-mode-hint")), Ue && (Ue.classList.remove("is-active"), Ue.textContent = "")
    }
  }
  function js(e) {
    Be || (Be = n("player-status")), Be && (e ? (Be.textContent = e, Be.classList.add("is-active")): (Be.textContent = "", Be.classList.remove("is-active")))
  }
  var Ws = null, Xs = "";
  function $s() {
    if ("vod" === te.playerMode && ("smooth" === te.streamMode || "relay" === te.streamMode) && "player" === te.screen && (Ue || (Ue = n("player-mode-hint")), Ue)) {
      var e = String(te.playerItem && te.playerItem.id || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");
      "|" !== e && e === Xs || (Xs = e, Ue.textContent = "", Ue.appendChild(a("span", "pmh-title", "Modo Fluido activado")), Ue.appendChild(a("span", "pmh-sub", "Úsalo cuando las películas van trabadas o se cortan. Si tu TV las reproduce bien en Normal, déjalo en Normal para ver mejor imagen.")), Ue.classList.add("is-active"), Ws && clearTimeout(Ws), Ws = setTimeout(function() {
        Ws = null, Ue && Ue.classList.remove("is-active")
      }, 9e3))
    }
  }
  function Gs() {
    try {
      if (!ys)return;
      if (Ue || (Ue = n("player-mode-hint")), !Ue)return;
      var e = Xr(ys.reason)+" · "+(ys.container || "-")+" · "+(ys.width || 0)+"px · cuadros "+(ys.frames < 0 ? "no informa": ys.frames)+" · video "+(ys.bytes < 0 ? "no informa": ys.bytes)+" B";
      Ue.textContent = "", Ue.appendChild(a("span", "pmh-title", "Modo Fluido se detuvo")), Ue.appendChild(a("span", "pmh-sub", e)), Ue.classList.add("is-active"), Ws && clearTimeout(Ws), Ws = setTimeout(function() {
        Ws = null, Ue && Ue.classList.remove("is-active")
      }, 15e3)
    } catch (e) {}
  }
  function Qs(e, t) {
    if (Ve && e) {
      var a = !!(t = t || {}).nativeHls;
      try {
        var n = window.__jixenTiming || (window.__jixenTiming = {});
        n.playT0 = Date.now(), n.firstFrameMs = -1, n.hadVideo = -1
      } catch (e) {}
      zs(!!_s(e) || !!(t && t.keepProxy)), ds = !1, is = e, "live" === te.playerMode && Dd();
      var r = /^(http:\/\/127\.0\.0\.1:\d+)/.exec(e);
      if (r && (rs = r[1]), _s(e)) {
        ls = e.split("?")[0];
        var i = /[?&]start=(\d+)/.exec(e);
        ss = i ? parseInt(i[1], 10): 0, function(e) {
          var t = String(te.playerItem && te.playerItem.id || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");
          t !== us && (us = t, te.forceAvc = !1, te.relayTs = !1, fs = "", vs = "", te.__xvManualQuiet = !1, ms = 0);
          var a = ss > 0 ? 3e4: 15e3, n = ss > 0 ? ss: 0;
          ks(), _s(e) && (cs = setTimeout(function() {
            if (cs = null, Ve && "player" === te.screen && is === e && !(Ve.readyState >= 2)) {
              if (n > 0 && Ms()) {
                var r = t+"|"+n;if (vs !== r)return vs = r, ys = {
                  reason: "timeout_seek_retry", container: te.relayTs ? "ts": "mp4", width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
                }, console.warn("[relay] Watchdog: el seek a "+n+" s no arrancó en "+a/1e3+" s; reintentando el relay en la misma posición..."), js("Reintentando en la posición pedida…"), void jl()
              } console.warn("[relay] Watchdog: Modo Fluido no arrancó en "+a/1e3+" s, volviendo a Modo Normal..."), ys = {
                reason: n > 0 ? "timeout_30s_seek": "timeout_15s", container: te.relayTs ? "ts": "mp4", width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
              }, "manual" !== Do && Eo(), te.streamMode = "normal", "manual" !== Do && xo(te.playerItem, !1), Mo = (Vo(te.playerItem) || No(te.playerItem) || "")+"|no_video", js("manual" === Do ? "Modo Fluido no respondió; volviendo a Normal (tu elección queda guardada).": "Modo Fluido no respondió, usando Modo Normal…"), Gs(), jl()
            }
          }, a))
        }(e)
      } else ls = "", ss = 0, ks();
      js("Conectando con el vídeo…"), te.streamError = "";
      var _wantAvplay = !!(window.JixenNativePlayer && (window.JixenNativePlayer.isEnabled() || window.JixenNativePlayer.isSupported() && "vod" === te.playerMode && (/\.ts($|[?#])/i.test(e) || /hevc|h\.?265|hev1|hvc1/i.test(String(te.playerItem && te.playerItem.streamCodec || "")))));
      if (!(t && t.forceHtml5) && "player" === te.screen && !_s(e) && _wantAvplay && !(document.getElementById("screen-player") && document.getElementById("screen-player").classList.contains("is-mini"))) {
        var _avStart = "vod" === te.playerMode && Number(te.resumePosition) > 3 && ml(te.playerEpisode) ? Math.floor(Number(te.resumePosition) || 0): 0;
        if (window.JixenNativePlayer.play(e, {
          forceAvplay: !0, mode: te.playerMode, startSec: _avStart, onBuffering: function(b) {
            b ? As("Cargando vídeo…"): (Is(), js(""), cl())
          }, onPlaying: function(dur) {
            dd = !1;try {
              var m = window.__jixenTiming;m && m.playT0 && !(m.firstFrameMs >= 0) && (m.firstFrameMs = Date.now()-m.playT0, m.hadVideo = 1)
            } catch (x) {} _avStart > 0 && gl(0, null), Ed(), "live" === te.playerMode && (Dd(), Ld("play")), ks(), cl(), Is(), js(""), "vod" === te.playerMode && ti(window.JixenNativePlayer.getCurrentTime(), dur || Rs())
          }, onTimeUpdate: function(cur, dur) {
            if ("vod" === te.playerMode) {
              var tot = dur || Rs();ti(cur, tot), mo(cur), ro(cur, tot)
            }
          }, onEnded: function() {
            "vod" === te.playerMode && Cl()
          }, onFallback: function() {
            if ("player" === te.screen && is === e) {
              var fo = {};if (t)for (var k in t)Object.prototype.hasOwnProperty.call(t, k) && (fo[k] = t[k]);fo.forceHtml5 = !0, fo.keepProxy = !0, Qs(e, fo)
            }
          }, onError: function() {
            if ("player" === te.screen && is === e) {
              var fo = {
                forceHtml5: !0, keepProxy: !0
              };Qs(e, fo)
            }
          }
        })) {
          return
        }
      }
      try {
        Ve.preload = "auto"
      } catch (e) {}
      var _isNativeHost = !!(window.JixenDevice && window.JixenDevice.isNativeMediaHost);
      !_isNativeHost && "vod" === te.playerMode && /\/media\/[a-f0-9]{24}\/stream\.ts($|[?#])/i.test(e) && (e = e.replace(/\/stream\.ts($|[?#])/i, "/stream.m3u8$1"), is = e);
      var o = te.playerItem && te.playerItem.streamMime || "", l = -1 !== e.indexOf(".m3u8") || -1 !== o.indexOf("mpegurl") || !(!te.playerItem || !te.playerItem.isHls), s = l ? "application/vnd.apple.mpegurl": -1 !== e.indexOf(".mp4") || -1 !== o.indexOf("mp4") ? "video/mp4": "video/mp2t";
      Ve.onerror = function() {
        cl(), Ps(), Ld("err");
        var t = Ve.error && Ve.error.code;
        if (2 !== t && 3 !== t || "live" !== te.playerMode || !function(e) {
          if ("live" !== te.playerMode || "player" !== te.screen)return!1;if (Date.now() < pd)return!1;if (ud >= 2)return!1;ud++, pd = Date.now()+4e3, rd = 0, te.streamError = "", Ld("recover"+(e || "")), js("Reconectando señal…"), Ed();try {
            Ve && Ve.pause()
          } catch (e) {} return td && (clearTimeout(td), td = null), setTimeout(function() {
            "live" === te.playerMode && "player" === te.screen && Ad(J[te.channel], !0, !0)
          }, 600), !0
        }(t)) {
          if (4 === t && "live" === te.playerMode && l && !a) {
            var n = ed;
            return js("Reintentando señal…"), void setTimeout(function() {
              "live" === te.playerMode && ed === n && Qs(e, {
                nativeHls: !0
              })
            }, 0)
          }
          if ((2 === t || 4 === t && "normal" === te.streamMode) && "vod" === te.playerMode && te.playerItem) {
            var r = (Vo(te.playerItem) || No(te.playerItem) || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");
            if (r !== Cd && (Cd = r, wd = 0), wd < 1)return wd++, console.warn("[jixen-vod] error "+t+"; reabriendo la misma fuente"), js("Reconectando vídeo…"), void setTimeout(function() {
              "vod" === te.playerMode && te.playerItem && jl()
            }, 0)
          }
          if (t && "vod" === te.playerMode && ("smooth" === te.streamMode || "relay" === te.streamMode) && te.playerItem) {
            var i = te.playerItem, o = (Vo(i) || No(i) || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");
            if (ss > 0 && Ms()) {
              var s = o+"|"+ss;
              if (vs !== s)return vs = s, ys = {
                reason: "error_"+t+" (reintento en la posición)", container: te.relayTs ? "ts": "mp4", width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
              }, ks(), js("Reintentando en la posición pedida…"), void setTimeout(function() {
                "vod" === te.playerMode && te.playerItem === i && ("smooth" === te.streamMode || "relay" === te.streamMode) && jl()
              }, 0)
            }
            if (fs !== o) {
              fs = o;
              var d = !!te.relayTs;
              return te.relayTs = !d, te.forceAvc = !1, te.__xvNoVideoClock = void 0, ys = {
                reason: "error_"+t+" (reintento contenedor)", container: d ? "ts": "mp4", width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
              }, ks(), js(d ? "Probando Modo Fluido en fMP4…": "Probando Modo Fluido en otro formato…"), void setTimeout(function() {
                "vod" === te.playerMode && te.playerItem === i && ("smooth" === te.streamMode || "relay" === te.streamMode) && jl()
              }, 0)
            }
            if (ps !== o)return ps = o, ys = {
              reason: "error_"+t, container: te.relayTs ? "ts": "mp4", width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
            }, Eo(), Mo = Vo(i) || No(i) || Mo, te.streamMode = "normal", xo(i, !1), ks(), Gs(), js("Modo Fluido no pudo abrir el vídeo; volviendo a Modo Normal…"), void setTimeout(function() {
              "vod" === te.playerMode && te.playerItem === i && "normal" === te.streamMode && jl()
            }, 0)
          }
          if (4 === t && "vod" === te.playerMode && "normal" === te.streamMode && Wi && Date.now() < Wi)return Wi = 0, te.streamError = "No fue posible cambiar el idioma en reproducción Normal", void js(te.streamError);
          if (!((2 === t || 3 === t || 4 === t || 6 === t) && "vod" === te.playerMode && "normal" === te.streamMode && te.playerItem && Fl < 1 && zl())) {
            if ((2 === t || 4 === t || 6 === t) && "vod" === te.playerMode && "normal" === te.streamMode && te.playerItem) {
              var c = te.playerItem, u = Vo(c) || No(c);
              if (Ao() && Mo !== u)return Mo = u, Do = "auto_error", te.streamMode = "smooth", js("Reintentando película en modo compatible…"), void setTimeout(function() {
                "vod" === te.playerMode && te.playerItem === c && "smooth" === te.streamMode && jl()
              }, 0)
            }(2 === t || 3 === t || 4 === t || 6 === t) && "vod" === te.playerMode && te.playerItem && zl() || (te.streamError = "No se pudo abrir el stream (código "+(t || "error")+")"+("vod" !== te.playerMode || "normal" !== te.streamMode || Ao() ? "": " — Prueba Modo Fluido"), Ve.classList.remove("is-active"), Re && (Re.style.display = "block"), js(te.streamError))
          }
        }
      }, Ve.onloadeddata = function() {
        cl(), v(), $s()
      }, Ve.oncanplay = function() {
        Ps(), cl(), v()
      }, Ve.onloadedmetadata = function() {
        if (cl(), v(), "vod" === te.playerMode && "normal" === te.streamMode) {
          var e = Uo(te.playerItem && te.playerItem.streamAudioInfo);
          Il(e) && (zi = e)
        }
        if ("vod" === te.playerMode && !ls && Number(te.resumePosition) > 3 && ml(te.playerEpisode)) {
          var t = Math.floor(Number(te.resumePosition) || 0);
          gl(0, null);
          try {
            Ve.currentTime = t, js("Reanudando desde "+Kr(t)+"…")
          } catch (e) {}
        }
        "vod" === te.playerMode && ti(ls ? ss: Ve.currentTime || 0, Rs())
      }, Ve.ondurationchange = function() {
        "vod" === te.playerMode && ti(ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, Rs())
      }, Ve.onplaying = function() {
        dd = !1;
        try {
          var e = window.__jixenTiming;
          e && e.playT0 && !(e.firstFrameMs >= 0) && (e.firstFrameMs = Date.now()-e.playT0)
        } catch (e) {}
        Ed(), "live" === te.playerMode && Ld("play"), "live" === te.playerMode && (Dd(), id = Number(Ve.currentTime) || 0), ks(), cl(), v(), "live" === te.playerMode && Id(2e4), "live" === te.playerMode && _syncLiveQualityBadge()
      }, Ve.onended = function() {
        "vod" === te.playerMode && Cl()
      }, Ve.ontimeupdate = function() {
        try {
          Ve.videoWidth > 0 && ((window.__jixenTiming || (window.__jixenTiming = {})).hadVideo = 1)
        } catch (e) {}
        if ("live" === te.playerMode && ((a = Number(Ve.currentTime) || 0) > id+.25 && (id = a, od || (od = Date.now()), Date.now()-od >= 3e4 && (rd || ud) && (rd = 0, ud = 0, pd = 0))), !te.streamError && (Ve.currentTime > 0 || Ve.readyState >= 2) && ("live" === te.playerMode ? (ad || Id(2e4), v()): (Ed(), cl(), v())), "vod" === te.playerMode) {
          var e = ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, t = Rs();
          ti(e, t), mo(e), ro(e, t)
        }
        var a
      }, Ve.onpause = function() {
        if (cd = Date.now(), "vod" === te.playerMode && ro(ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, Rs(), !0), "vod" !== te.playerMode || dd || "player" !== te.screen || te.streamError)ei(), ai("pause"), ls && (ds = !0);
        else {
          As("Cargando buffer…");
          try {
            var e = Ve.play();
            e && e.catch && e.catch (function() {
              setTimeout(function() {
                if (Ve && Ve.paused && !dd && "vod" === te.playerMode) {
                  var e = Ve.play();e && e.catch && e.catch (function() {})
                }
              }, 250)
            })
          } catch (e) {}
        }
      }, Ve.onplay = function() {
        dd = !1, "vod" === te.playerMode && (ai("none"), ei(), Zr = setInterval(function() {
          if ("player" === te.screen && "vod" === te.playerMode && Ve && !Ve.paused) {
            var e = ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0, t = Rs();if (ti(e, t), mo(e), ro(e, t), "player" === te.screen && "vod" === te.playerMode && "normal" === te.streamMode && Ve && !Ve.paused && (Ve.currentTime || 0) >= 3.5 && 0 === Ve.videoWidth && function() {
              try {
                var e = window.__jixenTiming;if (e && 1 === e.hadVideo)return!1;if (e && e.playT0 && Date.now()-e.playT0 < 7e3)return!1
              } catch (e) {
                return!0
              } return!0
            }() && te.playerItem) {
              var a = (Vo(te.playerItem) || No(te.playerItem))+"|no_video";if (Ao() && Mo !== a)return Mo = a, Do = "auto_novideo", te.streamMode = "smooth", ks(), js("Optimizando imagen con Modo Fluido…"), void setTimeout(function() {
                "vod" === te.playerMode && "smooth" === te.streamMode && jl()
              }, 0)
            } if ("player" === te.screen && "vod" === te.playerMode && ("smooth" === te.streamMode || "relay" === te.streamMode) && !te.episodeSwitchTimer && Ve && !Ve.paused && !Ve.ended && !te.streamError && (Ve.readyState || 0) >= 2 && function() {
              if (!Ve)return!1;var e = Ss();if (e > 0)return!1;if ((Ve.videoWidth || 0) > 0) {
                var t = ws();return t < 0 ? e >= 0 && 0 === e: 0 === t
              } return!0
            }() && (Ve.currentTime || 0) > 2) {
              var n = (Vo(te.playerItem) || No(te.playerItem) || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");n !== gs && (gs = n, ms = 0, te.forceAvc = !1, te.relayTs = !1, te.__xvManualQuiet = !1, te.__xvNoVideoClock = void 0);var r = Date.now(), i = Ve.currentTime || 0;if (void 0 === te.__xvNoVideoClock)te.__xvNoVideoClock = i, te.__xvNoVideoAt = r;else if (r > (te.__xvNoVideoAt || 0)+1e4 && i > te.__xvNoVideoClock+2) {
                if (te.__xvNoVideoAt = r, te.__xvNoVideoClock = i, "manual" === Do)return te.__xvNoVideoAt = r, te.__xvNoVideoClock = i, void (te.__xvManualQuiet || (te.__xvManualQuiet = !0, console.warn("[jixen-vod] contadores de video en 0 con Modo Fluido elegido a mano; se mantiene la reproduccion sin recargar")));if (0 === ms && Ms())return ms = 1, te.forceAvc = !0, te.__xvNoVideoClock = void 0, console.warn("[jixen-vod] Modo Fluido solo audio; reintentando en H.264"), js("Probando otra pista de vídeo…"), void jl();if (ms < 2)return ms = 2, te.relayTs = !te.relayTs, te.__xvNoVideoClock = void 0, console.warn("[jixen-vod] Modo Fluido solo audio; reintentando en "+(te.relayTs ? "MPEG-TS": "fMP4")), js("Probando otro formato de vídeo…"), void jl();ms = 3;var o = te.relayTs ? "ts": "mp4";return te.forceAvc = !1, ys = {
                  reason: "sin_imagen", container: o, width: Ve && Ve.videoWidth || 0, frames: ws(), bytes: Ss(), at: Date.now()
                }, te.relayTs = !1, te.streamMode = "normal", "manual" !== Do && Eo(), "manual" !== Do && xo(te.playerItem, !1), ks(), Gs(), js("Modo Fluido no mostró imagen; usando Modo Normal…"), void jl()
              }
            } if ("player" === te.screen && "vod" === te.playerMode && Ve && !Ve.paused && !te.streamError) {
              var l = (Vo(te.playerItem) || No(te.playerItem) || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");l !== hd && (hd = l, gd = -1, md = 0, yd = 0, bd = 0, Sd = !1);var s = xs(), d = Date.now();if (s >= 0)if (gd < 0 || s < gd)gd = s, md = d;else if (d-md >= 8e3) {
                var c = s-gd;if (gd = s, md = d, c >= 45 && (Ve.currentTime || 0) > 20 && d > bd && yd < 6)return yd++, bd = d+6e4, yd >= 2 && "smooth" === te.streamMode && (Sd = !0), console.warn("[jixen-vod] tirones: "+c+" cuadros descartados en 8 s; reabriendo en la posición actual"+(Sd ? " (audio recodificado)": "")), js("Recuperando fluidez…"), void jl()
              }
            } if ("player" === te.screen && "vod" === te.playerMode && !te.episodeSwitchTimer && Ve && !Ve.paused && !Ve.ended && !te.streamError) {
              var u = (Vo(te.playerItem) || No(te.playerItem) || "")+"|"+String(te.playerEpisode && te.playerEpisode.id || "");u !== xd && (xd = u, Md = -1, _d = 0, kd = 0, Td = 0);var p = Date.now(), f = Ve.currentTime || 0, v = 0;try {
                var h = Ve.buffered;if (h)for (var g = 0;g < h.length;g++)if (h.start(g) <= f+.5 && h.end(g) > f) {
                  v = h.end(g)-f;break
                }
              } catch (e) {} if ((Ve.readyState || 0) >= 2 && v > 1) {
                if (Md < 0 || Math.abs(f-Md) > .3)Md = f, _d = p;else if (p-_d >= 4e3 && p > Td && kd < 6)return kd++, Td = p+9e4, Md = -1, console.warn("[jixen-vod] congelamiento del decodificador en "+Math.floor(f)+"s (buffer "+v.toFixed(1)+"s); reabriendo"), js("Recuperando fluidez…"), void jl()
              } else Md = -1, _d = 0
            } if ("player" === te.screen && "vod" === te.playerMode && !te.episodeSwitchTimer && Ve && !Ve.paused) {
              var m = isFinite(Ve.duration) && Ve.duration > 0, y = Rs();if (!m && y > 60)if ((ls ? ss+(Ve.currentTime || 0): Ve.currentTime || 0) >= y-1.5)return console.log("[jixen-vod] fin de capítulo sin 'ended'; avanzando"), void Cl()
            }
          }
        }, 500))
      }, Ve.onwaiting = function() {
        As("Cargando vídeo…")
      }, Ve.onstalled = function() {
        As("Conectando…")
      };
      try {
        (Ve.currentSrc || Ve.getAttribute("src")) && (Ve.pause(), Ve.removeAttribute("src"), Ve.load())
      } catch (e) {}
      var _isHevc = /hevc|h\.?265|hev1|hvc1/i.test(String(te.playerItem && te.playerItem.streamCodec || "")+" "+String(o || "")), _hlsCanPlay = Ve.canPlayType ? (Ve.canPlayType("application/vnd.apple.mpegurl") || Ve.canPlayType("application/x-mpegurl")) : "", _nativeHlsStrong = "probably" === _hlsCanPlay;
      /* Chromium devuelve "maybe" para HLS aunque no sepa reproducirlo (p.ej. H.265 nativo).
         Solo preferimos el HLS nativo si lo declara "probably"; si no, hls.js/MSE. */
      if (!_isNativeHost && l && window.JixenHLS && window.JixenHLS.isSupported() && !a && !(_nativeHlsStrong && _isHevc)) {
        for (;Ve.firstChild; )Ve.removeChild(Ve.firstChild);
        return Ve.removeAttribute("src"), Ve.classList.add("is-active"), Re && (Re.style.display = "none"), void window.JixenHLS.attach(Ve, e, {
          isLive: "live" === te.playerMode,
          onError: function() {
            Ve.onerror && Ve.onerror()
          }
        })
      }
      var d = "live" === te.playerMode ? {
        mediaTransportType: l ? "HLS": "URI"
      }: {
        mediaTransportType: l ? "HLS": "URI", option: {
          transmission: {
            playTime: {
              start: 0
            }
          }
        }
      }, c = encodeURI(JSON.stringify(d)), u = a || !_isNativeHost ? s: s+";mediaOption="+c;
      for (;Ve.firstChild; )Ve.removeChild(Ve.firstChild);
      Ve.removeAttribute("src");
      try {
        Ve.mediaOption = a || !_isNativeHost ? null: d
      } catch (e) {}
      if (l && _isNativeHost)try {
        Ve.load()
      } catch (e) {}
      var p = document.createElement("source");
      p.setAttribute("src", e), p.setAttribute("type", u), Ve.appendChild(p);
      if (!l || !_isNativeHost)try {
        Ve.src = e
      } catch (e) {}
      "vod" === te.playerMode && function() {
        try {
          Ve.currentTime = 0
        } catch (e) {}
      }(), Ve.classList.add("is-active"), Re && (Re.style.display = "none");
      try {
        Ve.load();
        var f = Ve.play();
        f && f.catch && f.catch (function() {
          Ve.error || (te.streamError = "Pulsa OK para iniciar la reproducción", js(te.streamError))
        })
      } catch (e) {
        te.streamError = "Pulsa OK para iniciar la reproducción", js(te.streamError)
      }
    }
    function v() {
      Is(), js(""), cl()
    }
  }
  function Js(e, t) {
    var a = os;
    function n() {
      if (yl(te.playerEpisode), (!te.resumePosition || te.resumePosition <= 3) && e)for (var n = T(e), r = (te.playerEpisode && String(te.playerEpisode.id), re && re.history || []), i = 0;i < r.length;i++)if (String(r[i].id) === String(e.id)) {
        if (n) {
          var o = hl({
            id: r[i].episodeId, number: r[i].episodeNumber
          }), l = hl(te.playerEpisode);
          if (!o || !l || o !== l)break
        }
        var s = Math.floor(Number(r[i].position) || 0), d = Math.floor(Number(r[i].duration) || 0);
        d > 60 && s >= d-25 && (s = 0), s > 3 && gl(s, te.playerEpisode);
        break
      }
      var c = {
        contentId: e.id, title: e.title || e.name || ""
      }, u = Date.now();
      if (c.playbackMode = te.streamMode, c.forceRelay = "smooth" === te.streamMode || "relay" === te.streamMode, c.forceRelay) {
        var p = Cs();
        c.container = p
      }
      c.trackIndex = te.trackIndex || 0;
      var f = Ul(), v = te.playback && te.playback.quality || "auto", h = Bl(), g = /^\d{2}(UB|UF|UG|LF)/i.test(String(Rl().modelName || ""));
      (h > 0 && h < 3 || g) && "auto" === v && (f = !1), "1080" !== v && "720" !== v || (f = !1), c.quality = v, c.hevc = !te.forceAvc && Hl(), c.uhd = f;
      var m = te.playerEpisode, y = m && m.id || e && e.id || "", b = co[y] || co[Vo(e)], C = b && b.audio || m && m.streamAudioInfo || e.streamAudioInfo || "";
      if (zi = Uo(C), c.audioTrack = zi || 0, c.audioPreference = te.audioPreferenceCode || "", T(e)) {
        var w = te.playerEpisode, S = e.seasonId || e.id;
        if (w && w.id)c.contentId = w.id, c.seriesContentId = S;
        else {
          if (!e.episodes || !e.episodes.length)return t("");
          te.playerEpisode = e.episodes[0], c.contentId = e.episodes[0].id, c.seriesContentId = S
        }
      }
      var x = function(n, r) {
        if (a === os) {
          try {
            (window.__jixenTiming || (window.__jixenTiming = {})).resolveMs = Date.now()-u
          } catch (e) {}
          var i = String(r && !1 === r.returnValue && r.errorText || n && (n.message || n) || "");
          if (_o = {
            at: Date.now(), mode: String(c.playbackMode || "normal"), relay: !!c.forceRelay, container: String(c.container || ""), reason: String(Do || ""), retry: !!c._retryNormal, ok: !(n || !r || !1 === r.returnValue), error: i
          }, (n || !r || !1 === r.returnValue) && c.forceRelay && !c._retryNormal) {
            c._retryNormal = !0, c.forceRelay = !1, c.playbackMode = "normal";
            try {
              So(e, !1), Eo()
            } catch (e) {}
            return js("Modo Fluido no respondió, usando Modo Normal…"), void z("resolve", c, x)
          }
          if (n || !r || !1 === r.returnValue)return te.streamError = "No se pudo resolver el título"+(i ? ": "+i: ""), js(te.streamError), t("");
          if (U("vod", r), e.streamMime = r.mime || "", e.streamCodec = r.codec || "", r.duration > 0 ? (e.duration = r.duration, te.playerEpisode && (te.playerEpisode.duration = r.duration)): e.duration = e.duration || 0, e.subtitles = r.subtitles || [], e.streamAudioInfo = r.audio || e.streamAudioInfo || "", te.playerEpisode && (te.playerEpisode.streamAudioInfo = r.audio || ""), e.isHls = !!r.isHls, r.audio && (zi = Uo(r.audio)), "vod" === te.playerMode && "smooth" === te.streamMode && Ms() && !hs && !(Number(te.resumePosition) > 3) && !Object.prototype.hasOwnProperty.call(Co, No(e)) && /h264|avc/i.test(String(r.codec || r.mime || "")) && !/hevc|265/i.test(String(r.codec || r.mime || ""))) {
            var o = r.selectedTrack && Number(r.selectedTrack.height);
            if (o > 0 && o <= 720)return console.log("[jixen-vod] legacy + H.264 "+o+"p: usando Modo Normal"), So(e, !1), ks(), js("Usando Modo Normal para este título…"), void Js(e, t)
          }
          var l = {
            audio: r.audio || e.streamAudioInfo, subtitles: e.subtitles, tracks: r.availableTracks || [], selected: r.selectedTrack || {}, duration: r.duration || 0
          };
          (function(e, t) {
            if (e && (co[e] = t, uo.push(e), uo.length > 150)) {
              var a = uo.shift();a && a !== e && delete co[a]
            }
          })(Vo(e), l), jo(l);
          try {
            window.__jixenStreamInfo = {
              selectedTrack: r.selectedTrack || {}, availableTracks: r.availableTracks || []
            }
          } catch (e) {}
          var s = r.proxyPath || r.url || "", d = Math.floor(Number(te.resumePosition) || 0);
          if (ml(te.playerEpisode) || (d = 0), /127\.0\.0\.1:8787\/s\//.test(s))s = bs(s, d > 3 ? d: 0), d > 3 && (js("Reanudando desde "+Kr(d)+"…"), gl(0, null));
          _o && (_o.url = /127\.0\.0\.1:8787\/[st]\//.test(s) ? "relay": s ? "normal": "sin url"), t(s)
        }
      };
      z(c.forceRelay ? "resolveSmooth": "resolve", c, x)
    }
    if (T(e) && !te.playerEpisode && (!e.episodes || !e.episodes.length) && !e._detailsLoaded)return js("Cargando capítulos…"), void Q(e, function() {
      a === os && n()
    });
    n()
  }
  function Ks(e, t) {
    exitSeamlessLive(!0);
    if (Ve) {
      dd = !1, t && (te.playerEpisode = t, te.playerSeasonIndex = te.detailSeason || 0), e && (te.playerItem = e);
      var a = e || te.playerItem;
      if (a && Oo(a), zs(), a) {
        var n = t || te.playerEpisode, r = n && n.id || a && a.id || "", i = r ? co[r]: null, o = i && i.audio || n && n.streamAudioInfo || "";
        if (a._portal && !ji && !o) {
          var l = !1, s = os, d = function() {
            if (!l && s === os) {
              l = !0;
              var e = t && (t.number || t.seriesNumber) || "";
              js(e ? "Cargando capítulo "+e+"…": "Cargando capítulo…"), Js(a, function(e) {
                e ? Qs(e, {
                  keepProxy: !0
                }): te.streamError || js("Sin fuente de reproducción")
              })
            }
          };
          return setTimeout(d, 2500), void Ro(a, function(e) {
            d()
          })
        }
        if (a._portal) {
          var c = t && (t.number || t.seriesNumber) || "";
          return js(c ? "Cargando capítulo "+c+"…": "Cargando capítulo…"), void Js(a, function(e) {
            e ? Qs(e, {
              keepProxy: !0
            }): te.streamError || js("Sin fuente de reproducción")
          })
        }
        a.streamUrl && Qs(a.streamUrl)
      }
    }
  }
  function Ys(e, t) {
    exitSeamlessLive(!0), Oe || Xl(), (te.channelsOpen || qe && qe.classList.contains("is-active")) && Fd();
    var a = !t || !te.playerEpisode || te.playerEpisode === t || te.playerEpisode.id === t.id, r = "detail" === te.screen && Ve && !!Ve.src && te.playerItem === e && a;
    te.playerMode = "vod", dd = !1, e && te.playerItem !== e && qo(), e && (te.playerItem = e), t && (te.playerEpisode = t), e && Oo(e), te.playerReturn = {
      screen: "detail", focus: te.focus
    };
    var i = n("screen-player"), o = n("screen-detail");
    i && (i.classList.remove("is-mini"), i.classList.add("is-active")), o && o.classList.remove("is-active"), te.screen = "player", Oe.classList.add("is-vod"), Od(), kt(Oe), li(), r ? te.streamError || (Is(), js(""), $s()): (dl(te.playerItem, "Cargando "+(te.playerItem && te.playerItem.title || "")+"…"), Ks(te.playerItem, te.playerEpisode))
  }

  /* === SECTION: PLAYER & HUD === */
  function Zs(e, t, a) {
    yl(a);
    var n = document.getElementById("screen-player");
    n && n.classList.remove("is-mini"), Bi && $o();
    var r = document.getElementById("player-vod-infobar");
    r && r.classList.remove("is-active");
    if ("vod" !== e || "detail" !== te.screen) {
      if ("live" === e) {
        var _ch = J[te.channel], _chK = _ch && (_ch.channelCode || _ch.streamUrl) || "", _isPlaying = !!(_a && (_a.currentSrc || _a.__jixenHlsUrl) && (_a.readyState >= 2 || _a.videoWidth > 0) && !_a.paused), _keyMatch = !!(_chK && Ea && Ea === _chK);
        window.__jixenSeamlessDebug = {
          hasA: !!_a, src: !!(_a && _a.currentSrc), rs: _a ? _a.readyState: -1, paused: _a ? _a.paused: null, chK: _chK, Ea: Ea, prevCls: me ? me.className: ""
        };
        if (_isPlaying && _keyMatch) {
          Oe || Xl(), te.playerMode = "live", te.playerItem = null, te.playerEpisode = null, te.playerReturn = {
            screen: te.screen, focus: te.focus
          }, te.channelsOpen = !1, Pe.classList.remove("is-active"), qe.classList.remove("is-active"), Oe.classList.remove("is-vod"), window.__jixenSeamlessLive = !0;
          try {
            document.documentElement.classList.add("is-live-seamless-fs")
          } catch (x) {}
          try {
            _a.paused && _a.play && _a.play().catch (function() {})
          } catch (x) {}
          return dd = !1, sd = !1, te.streamError = "", js(""), Od(), qt("player"), kt(Oe), Od(), void ii()
        }
      }
      exitSeamlessLive(!0), (Oe || Xl(), "live" === e && za(), te.playerMode = e, t && te.playerItem !== t && qo(), te.playerItem = t || null, te.playerEpisode = a || null, "vod" === e && t && Oo(t), te.playerReturn = {
        screen: te.screen, focus: te.focus
      }, te.channelsOpen = !1, Pe.classList.remove("is-active"), qe.classList.remove("is-active"), Oe.classList.toggle("is-vod", "vod" === e), Od(), qt("player"), kt(Oe), Od(), "vod" === e ? (li(), dl(te.playerItem, "Cargando "+(te.playerItem && te.playerItem.title || "")+"…"), Ks(te.playerItem, te.playerEpisode)): (ii(), Ad(J[te.channel], !0)))
    } else Ys(t, a)
  }
  var ed = 0, td = null, ad = null, nd = -1, rd = 0, id = -1, od = 0, ld = 0, sd = !1, dd = !1, cd = 0, ud = 0, pd = 0, fd = [], vd = null, hd = "", gd = -1, md = 0, yd = 0, bd = 0, Cd = "", wd = 0, Sd = !1, xd = "", Md = -1, _d = 0, kd = 0, Td = 0;
  function Ld(e) {
    try {
      var t = Ve && Ve.buffered;
      fd.push({
        ev: e, t: Math.round(10*(Number(Ve && Ve.currentTime) || 0))/10, rs: Ve && Ve.readyState || 0, err: Ve && Ve.error && Ve.error.code || 0, buf: t && t.length ? Math.round(t.end(t.length-1)): 0, b0: t && t.length ? Math.round(t.start(t.length-1)): 0, ns: Ve && Ve.networkState || 0, ch: String(J[te.channel] && J[te.channel].name || "").slice(0, 40)
      }), fd.length > 60 && fd.shift(), vd || (vd = setTimeout(function() {
        vd = null;var e = fd;if (fd = [], e.length)try {
          z("liveLog", {
            events: e
          }, function() {}, 8e3)
        } catch (e) {}
      }, 1500))
    } catch (e) {}
  }
  function Ed() {
    ad && (clearTimeout(ad), ad = null)
  }
  function Dd() {
    ld = 0, sd = !1
  }
  function Id(e, t) {
    Ed(), "live" === te.playerMode && Ve && "player" === te.screen && (ld = Number(Ve.currentTime) || 0, ad = setTimeout(function() {
      if (ad = null, "live" === te.playerMode && Ve && "player" === te.screen && !te.streamError) {
        var t = Number(Ve.currentTime) || 0;if (Ve.paused) {
          if (!sd)try {
            var a = Ve.play();a && a.catch && a.catch (function() {}), Ld("resume")
          } catch (e) {} Id(e)
        } else if (t > ld+.8)Id(e);else {
          var n = 0;try {
            Ve.buffered && Ve.buffered.length > 0 && (n = Ve.buffered.end(Ve.buffered.length-1))
          } catch (e) {} if ("live" === te.playerMode && n > t+1.5 && Ve.readyState >= 3)Id(e);else {
            if (n > t+1 && "vod" === te.playerMode)try {
              return Ve.currentTime = Math.min(n-.5, t+5), Ld("nudge"), void Id(25e3)
            } catch (e) {} if (rd < 2)return rd++, Dd(), Ld("stall"+(Ve.readyState || 0)), Ld("reload"), void Ad(J[te.channel], !0, !0);Ld("freeze"+(Ve.readyState || 0)), Id(3e4)
          }
        }
      }
    }, e || 2e4))
  }
  function Ad(e, t, a) {
    window.__jixenSeamlessLive && exitSeamlessLive(!0);
    if (td && (clearTimeout(td), td = null), e || (e = J[te.channel]), e && (e.channelCode || e.streamUrl)) {
      if (J && J.length) {
        var n = J.indexOf(e);
        n >= 0 && (te.channel = n)
      }
      !function() {
        try {
          var e, t = J[te.channel], a = t ? de(t): "";
          if (!a)return;
          re.liveChannel = a;
          var n = re.recentChannels || [];
          for (e = n.length-1;e >= 0;e--)n[e] === a && n.splice(e, 1);
          n.unshift(a), n.length > 5 && (n.length = 5), re.recentChannels = n, oe(ae, re)
        } catch (e) {}
      }(), nd !== te.channel && (nd = te.channel, rd = 0, id = -1, od = 0, ud = 0, pd = 0), Ed(), Ld("zap");
      try {
        window.JixenHLS && window.JixenHLS.detach(Ve)
      } catch (e) {}
      try {
        Ve && (Ve.pause(), Ve.removeAttribute("src"), Ve.load())
      } catch (e) {}
      var r = function() {
        var chKey = e.channelCode || e.streamUrl || "";
        if (!a && chKey && _liveCache.key === chKey && _liveCache.url && Date.now()-_liveCache.at < 12e4) {
          _liveCache.raw && U("live", _liveCache.raw), js(""), ii();
          return void Qs(_liveCache.url, {
            keepProxy: !0
          })
        }
        var t = ++ed;
        js("Cargando señal "+(e.name || "")+"…"), z("resolveLive", e.streamUrl ? {
          streamUrl: e.streamUrl, channelCode: e.channelCode || "", force: a ? 1: 0, name: e.name || ""
        }: {
          channelCode: e.channelCode, force: a ? 1: 0, name: e.name || ""
        }, function(e, a) {
          if (t === ed) {
            if (e || !a || !1 === a.returnValue) {
              Ed();try {
                Ve && (Ve.pause(), Ve.removeAttribute("src"), Ve.load())
              } catch (e) {} var n = String(e || ""), i = /200001|版本已停止使用/i.test(n) || -1 !== n.indexOf("portal200001"), o = i ? "Señal temporalmente no disponible en el servidor. Reconectando…": "No se pudo conectar con la señal"+(e ? ": "+e: "");return te.streamError = o, js(te.streamError), void (i && "live" === te.playerMode && !window.__liveRetrying200001 && (window.__liveRetrying200001 = !0, td = setTimeout(function() {
                window.__liveRetrying200001 = !1, "live" === te.playerMode && t === ed && (console.log("[live] auto-reintentando conexión tras respuesta del servidor..."), r())
              }, 4e3)))
            } U("live", a);var l = a.proxyPath || a.url;if (!l) {
              Ed();try {
                Ve && (Ve.pause(), Ve.removeAttribute("src"), Ve.load())
              } catch (e) {} return te.streamError = "Señal no disponible", void js(te.streamError)
            } _liveCache = {
              key: chKey, url: l, raw: a, at: Date.now()
            }, js(""), ii(), Qs(l, {
              keepProxy: !0
            })
          }
        })
      };
      t ? r(): td = setTimeout(r, 180)
    }
  }
  function Nd() {
    var e = n("vod-mode-badge");
    if (e) {
      var t = "smooth" === te.streamMode;
      e.classList.toggle("is-on", t), e.textContent = t ? "Modo Fluido": ""
    }
  }
  function Od() {
    var e = "live" === te.playerMode, t = J[te.channel] || {}, a = Pe.querySelector(".pi-index"), n = Pe.querySelector(".pi-name"), r = Pe.querySelector(".pi-date"), i = Pe.querySelector(".pi-range"), o = Pe.querySelector(".pi-now"), l = Pe.querySelector(".pi-next"), d = Pe.querySelector(".pi-uhd"), c = Pe.querySelector(".pi-logo");
    if (e)ze && ze.classList.remove("is-active"), a.style.display = "block", a.textContent = s(t.index || te.channel+1), n.textContent = t.name || "", r.textContent = function() {
      try {
        var e = new Date;
        return["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][e.getDay()]+" "+e.getDate()+" "+["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][e.getMonth()]
      } catch (e) {
        return""
      }
    }(), i.style.display = t.time ? "block": "none", i.textContent = t.time || "", o.style.display = "block", o.textContent = function(e) {
      var t = String(e || "").replace(/^\s+|\s+$/g, "");
      return!t || /^en vivo$/i.test(t) ? "": t
    }(t.now), l.style.display = t.next ? "block": "none", t.next && (l.textContent = "Siguiente: "+t.next), d.style.display = t.uhd ? "block": "none", c.style.display = "block", c && (t.logo ? c.style.backgroundImage = "url("+t.logo+")": c.style.backgroundImage = "");
    else {
      Pe && (Pe.classList.remove("is-active"), Pe.style.display = "none"), Nd();
      var p = te.playerItem || u[0];
      if (We)if (T(p) && te.playerEpisode) {
        var f = te.playerEpisode.title || te.playerEpisode.name, v = te.playerEpisode.number || te.playerEpisode.seriesNumber, h = f || (v ? "Capítulo "+v: "");
        We.textContent = h ? p.title+" - "+h: p.title
      } else We.textContent = p.title;
      je && (je.src = p.poster || p.cover || "assets/original/common/bg_placehoder_vertical.png"), ti(Ve ? Ve.currentTime: 0, Ve ? Ve.duration: 0)
    }
    for (var g in lt)lt.hasOwnProperty(g) && lt[g].classList.toggle("is-current", lt[g]._channel === te.channel);
    var m = qe && qe.querySelectorAll(".pc-recent-chip");
    if (m)for (var y = 0;y < m.length;y++)m[y].classList.toggle("is-current", m[y]._channel === te.channel);
    _syncLiveQualityBadge(), Pd(), te.channelsOpen ? Pe && (Pe.classList.remove("is-active"), Pe.style.display = "none"): e && Pe && (Pe.style.display = "")
  }
  function Pd() {
    var e = Pe.querySelector(".pi-quality"), t = Pe.querySelector(".pi-scale"), a = Pe.querySelector(".pi-func");
    e && t && a && (e.style.left = "517.5px", t.style.left = e.offsetLeft+e.offsetWidth+30+"px", a.style.left = t.offsetLeft+t.offsetWidth+30+"px")
  }
  function qd() {
    if ("live" === te.playerMode) {
      Pe && Pe.classList.remove("is-active"), te.channelsOpen = !0, qe.classList.add("is-active"), Ql(), ns(te.channel), function() {
        if (qe) {
          var e = qe.querySelector(".pc-categories"), t = e ? e.querySelector(".pc-cat-pill.is-selected"): null;
          e && t && Zl(e, t)
        }
      }();
      var e = lt[te.channel];
      if (e) {
        kt(e);
        var t = e.parentNode, a = 111*te.channel;
        (a < t.scrollTop || a+109.5 > t.scrollTop+t.clientHeight) && xt(t, null, Math.max(0, a-120), 180)
      }
    }
  }
  function Fd() {
    Fa && $l(), qa = "", te.channelsOpen = !1, qe && qe.classList.remove("is-active"), "player" === te.screen && (Od(), ii(), kt(Oe))
  }
  function Vd() {
    var e, t, a, r, i = n("app");
    if (i) {
      var o = function() {
        var e = window.innerWidth || document.documentElement && document.documentElement.clientWidth || 0, t = window.innerHeight || document.documentElement && document.documentElement.clientHeight || 0;
        e && t || (e = 1920, t = 1080);
        var a = Math.floor(screen && screen.width || 0), n = Math.floor(screen && screen.height || 0);
        return {
          w: e, h: t, panel: a > 0 && n > 0 ? {
            w: a, h: n
          }
          : null
        }
      }(), l = o.w, s = o.h, d = (e = l, t = s, a = re && re.uiScaleMode, r = Math.min(e/1920, t/1080), "hd" === a && e > 1280 && (r *= 2/3), (!isFinite(r) || r <= 0) && (r = 1), Math.round(1e4*r)/1e4);
      i.classList.toggle("is-small-ui", d <= .7);
      var c = Math.max(0, Math.round((l-1920*d)/2)), u = Math.max(0, Math.round((s-1080*d)/2));
      i.style.left = c+"px", i.style.top = u+"px", i.style.webkitTransform = "scale("+d+")", i.style.transform = "scale("+d+")", window.__jixenViewport = {
        w: l, h: s, scale: d, uiScaleMode: re && re.uiScaleMode ? re.uiScaleMode: "auto", panelW: o.panel ? o.panel.w: 0, panelH: o.panel ? o.panel.h: 0
      }
    }
  }
  function Rd() {
    var t = n("screen-welcome");
    (t = t && t.querySelector(".welcome-version")) && (t.textContent = "v"+e), Vd(), window.addEventListener("resize", Vd, !1), window.addEventListener("orientationchange", Vd, !1), document.addEventListener("visibilitychange", Vd, !1), setTimeout(Vd, 250), setTimeout(Vd, 1200), setTimeout(Vd, 3e3), document.addEventListener("keydown", Ut, !1), document.addEventListener("keyup", function(e) {
      if (_isBackKey(e.keyCode || e.which, e.key || "", !1)) {
        if (Date.now()-Vt < 450)return e.preventDefault && e.preventDefault(), void (e.stopPropagation && e.stopPropagation());Ut(e)
      }
    }, !1), window.addEventListener("popstate", function() {
      Date.now()-Vt < 450 || Rt()
    }, !1);
    var a, r, i = 0;
    document.addEventListener("mouseover", function(e) {
      var t = Date.now();if (!(t-Vt < 500 || t-i < 80)) {
        i = t;var a = o(e.target, ".focusable");a && wt(a) && te.focus !== a && kt(a, !0)
      }
    }, !1), document.addEventListener("click", function(e) {
      var t = o(e.target, ".focusable");if (t) {
        if ("INPUT" === t.tagName || "TEXTAREA" === t.tagName)return kt(t, !0), void (t.focus && t.focus());
        return kt(t, !0), void (t._activate ? t._activate(e): t.click && t !== e.target && t.click())
      }
      if (Da) {
        if (!o(e.target, ".dialog-addons-box"))return void Sn()
      } else if (pt) {
        if (!o(e.target, ".catalog-filter-card"))return void br()
      } else if (vt) {
        if (!o(e.target, ".pc-favorite-box"))return void ts()
      } else if (hr || Ot && Ot.isOpen("seasonPopup")) {
        if (!o(e.target, ".season-popup"))return void gr()
      } else if (te.liveSearchOpen) {
        if (!o(e.target, ".ls-shell"))return void closeLiveSearch()
      } else if (te.categoryPickerOpen) {
        if (!o(e.target, ".player-categories") && !o(e.target, ".pcat-box"))return void Yl()
      } else if (te.episodeBrowserOpen) {
        if (!o(e.target, "#player-episodes"))return void al()
      } else"player" === te.screen && (o(e.target, ".player-channels") || o(e.target, ".player-infobar") || o(e.target, ".player-vod-infobar") || (te.channelsOpen ? qd(): te.infobar ? oi(): ii()))
    }, !1), window.addEventListener("wheel", function(e) {
      var t = e.deltaY || e.wheelDelta || 0;if (t) {
        var a = l(e.target, !1);if (a)return xt(a, null, a.scrollTop+(t > 0 ? 140: -140), 160), void (e.preventDefault && e.preventDefault());var n = l(e.target, !0);return n ? (xt(n, n.scrollLeft+(t > 0 ? 240: -240), null, 160), void (e.preventDefault && e.preventDefault())): void 0
      }
    }, !1), document.addEventListener("scroll", function(e) {
      var t = e && e.target;
      if (t === be)_expandLiveListOnScroll(be);
      else if (t && t.classList && t.classList.contains("pc-list"))_expandPcListOnScroll(t);
      _onScrollHydrate()
    }, !0);
    /* === POINTER INPUT: mouse/trackpad hover + touch swipe === */
    try {
      var _jxPointer = "", _jxTouchScroll = null, _jxSuppressClickUntil = 0;
      var _jxSetPointer = function(mode) {
        if (_jxPointer === mode) return;
        _jxPointer = mode;
        document.documentElement.classList.toggle("is-touch-input", "touch" === mode);
        document.documentElement.classList.toggle("is-mouse-input", "mouse" === mode);
      };
      try {
        if (window.matchMedia) {
          if (window.matchMedia("(pointer: coarse)").matches || window.matchMedia("(hover: none)").matches) _jxSetPointer("touch");
          else if (window.matchMedia("(pointer: fine)").matches) _jxSetPointer("mouse");
        }
      } catch (e) {}
      document.addEventListener("pointerdown", function(e) {
        var touch = "touch" === e.pointerType || "pen" === e.pointerType;
        _jxSetPointer(touch ? "touch" : "mouse");
        if (touch) {
          var f = o(e.target, ".focusable");
          if (f && "INPUT" !== f.tagName && "TEXTAREA" !== f.tagName && wt(f)) kt(f, true);
        }
      }, true);
      document.addEventListener("pointermove", function(e) {
        if ("mouse" === e.pointerType) _jxSetPointer("mouse");
      }, { passive: true });
      document.addEventListener("touchstart", function(e) {
        if (!e.touches || 1 !== e.touches.length) return;
        var tag = e.target && e.target.tagName;
        if ("INPUT" === tag || "TEXTAREA" === tag || "SELECT" === tag) return;
        var t = e.touches[0], v = l(e.target, false), h = l(e.target, true);
        _jxTouchScroll = (v || h) ? {
          x: t.clientX, y: t.clientY, v: v, h: h,
          sl: v ? v.scrollLeft : 0, st: v ? v.scrollTop : 0, moved: false
        } : null;
      }, { passive: true });
      document.addEventListener("touchmove", function(e) {
        var s = _jxTouchScroll;
        if (!s || !e.touches || 1 !== e.touches.length) return;
        var t = e.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
        if (Math.abs(dx) + Math.abs(dy) > 8) s.moved = true;
        if (!s.moved) return;
        if (s.v && Math.abs(dy) >= Math.abs(dx)) s.v.scrollTop = s.st - dy;
        else if (s.h && Math.abs(dx) > Math.abs(dy)) s.h.scrollLeft = s.sl - dx;
        else return;
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
      document.addEventListener("touchend", function() {
        var s = _jxTouchScroll;
        _jxTouchScroll = null;
        if (s && s.moved) _jxSuppressClickUntil = Date.now() + 400;
      }, { passive: true });
      document.addEventListener("click", function(e) {
        if (Date.now() < _jxSuppressClickUntil) {
          if (e.preventDefault) e.preventDefault();
          if (e.stopPropagation) e.stopPropagation();
        }
      }, true);
    } catch (e) {}
    try {
      mr()
    } catch (a) {
      console.error("buildSearch error:", a)
    }
    try {
      window.JixenBridge && "function" == typeof window.JixenBridge.getDeviceInfo && window.JixenBridge.getDeviceInfo(function(e) {
        if (e && (e.version || e.versionMajor || e.sdkVersion)) {
          var t = parseFloat(String(e.version || e.versionMajor || e.sdkVersion || "")); !isNaN(t) && t > 0 && (Vl = t)
        }
      })
    } catch (a) {}
    try {
      !function() {
        if (V()) {
          try {
            window.JixenBridge.request("keepAlive", { subscribe: !0 }, { onSuccess: function() {}, onFailure: function() {} })
          } catch (e) {}
          setInterval(function() {
            try {
              window.JixenBridge.request("heartbeat", {}, { onSuccess: function() {}, onFailure: function() {} })
            } catch (e) {}
          }, 15e3)
        }
      }()
    } catch (a) {}
    var _hasLiveCache = _loadLiveBootCache(), _bootT0 = Date.now(), _bootDone = !1, _bootLabel = document.querySelector(".welcome-loader-label");
    _bootLabel && (_bootLabel.textContent = _hasLiveCache ? "Conectando con el servicio…": "Cargando canales y catálogo…");

  /* === SECTION: BOOTSTRAP & PUBLIC API === */
    function _finishBoot() {
      if (!_bootDone && "welcome" === te.screen) {
        var e = Math.max(0, 650-(Date.now()-_bootT0));
        if (e > 0)return Ct && (clearTimeout(Ct), Ct = null), void (Ct = setTimeout(_finishBoot, e));
        _bootDone = !0, zt()
      }
    }
    try {
      z("prewarm", {}, function() {
        _hasLiveCache && _finishBoot()
      })
    } catch (a) {}
    bt && (clearInterval(bt), bt = null), Ct && (clearTimeout(Ct), Ct = null), Ct = setTimeout(function() {
      _finishBoot()
    }, _hasLiveCache ? 1600: 4500);
    try {
      X()
    } catch (a) {
      g.loading = !1, g.error = a && a.message ? a.message: "No se pudo iniciar la carga del catálogo", $(), console.error("loadVodCatalog error:", a)
    }
    try {
      Qa(null, function() {
        J.length && _finishBoot()
      })
    } catch (a) {
      console.error("loadLiveChannels error:", a)
    }
    setTimeout(function() {
      try {
        Cn(!0)
      } catch (e) {}
    }, 6e3), window.__jixen = {
      version: "4.34.4", state: te, vod: u, channels: J, api: g, portal: m, service: z, refreshPortal: j, reloadVod: X, skipWelcome: zt, show: function(e) {
        "home" === e ? zt(): "detail" === e ? sr(u[0]): "search" === e ? Sr(): "settings" === e ? Or(): "player" === e ? Zs("live"): qt(e)
      }, selectTab: function(e) {
        zt(), ea(e, !0)
      }, openDetail: function(e) {
        sr(u[e] || u[0])
      }, openSearch: Sr, openSettings: Or, openPlayer: function(e, t) {
        Zs(e || "live", u[t] || null)
      }, focus: function(e) {
        var t = "string" == typeof e ? document.querySelector(e): e;
        t && kt(t)
      }, key: function(e) {
        Ut({
          keyCode: e, preventDefault: function() {}
        })
      }, search: function(e) {
        Sr(), kr(e)
      }, settingsPanel: function(e) {
        Or(), Pr(e, !0)
      }
    }, function() {
      var e = String(location.search || "").replace(/^\?/, "");
      if (e) {
        for (var t = {}, a = e.split("&"), n = 0;n < a.length;n++)if (a[n]) {
          var r = a[n].split("=");
          t[decodeURIComponent(r[0])] = decodeURIComponent(r.slice(1).join("=") || "")
        }
        if (void 0 !== t.ch) {
          var i = parseInt(t.ch, 10) || 0;
          te.channel = Math.max(0, Math.min(J.length-1, i))
        }
        var o = t.screen || "home";
        if ("welcome" !== o && (zt(), void 0 !== t.tab ? ea(parseInt(t.tab, 10) || 0, !0): (ea(0, !1), void 0 !== tt && tt && tt[0] ? kt(tt[0]): ye && kt(ye)), "detail" === o ? sr(u[parseInt(t.vod, 10) || 0]): "search" === o ? (Sr(), t.q && kr(t.q)): "settings" === o ? (Or(), void 0 !== t.panel && Pr(parseInt(t.panel, 10) || 0, !0)): "player" === o && (Zs("vod" === t.mode ? "vod": "live", u[parseInt(t.vod, 10) || 0]), "1" === t.channels && qd()), t.focus)) {
          var l = document.querySelector(t.focus);
          l && kt(l)
        }
      }
    }()
  }
  function Bd() {
    zs(), Tr()
  }
  var Hd = null, Ud = null, zd = [];
  function jd(e) {
    if (e && e.src) {
      try {
        var t = e.style.display, a = e.style.visibility, n = e.style.opacity, r = e.style.transform, i = e.style.webkitTransform;
        e.style.display = "none", e.offsetHeight, e.style.display = t || "", e.style.visibility = "hidden", e.offsetHeight, e.style.visibility = a || "", e.style.opacity = "0.99", e.offsetHeight, e.style.opacity = n || "1", e.style.webkitTransform = i || "", e.style.transform = r || "", e.offsetHeight, r && (e.style.transform = r), i && (e.style.webkitTransform = i)
      } catch (e) {}
      try {
        if (e.paused && !sd) {
          var o = e.play();
          o && o.catch && o.catch (function() {})
        }
      } catch (e) {}
    }
  }
  function Wd() {
    if (!document.hidden) {
      var e = Hd || {};
      "player" === te.screen && Ve && Ve.getAttribute("src") && ("live" !== te.playerMode || e.live || e.vod) && jd(Ve), "home" === te.screen && 0 === te.tab && _a && _a.getAttribute("src") && (e.preview || !_a.paused) && jd(_a)
    }
  }
  function Xd() {
    Ud && clearTimeout(Ud);
    for (var e = 0;e < zd.length;e++)clearTimeout(zd[e]);
    zd = [], Ud = setTimeout(Wd, 150);
    for (var t = [600, 1400, 2600], a = 0;a < t.length;a++)zd.push(setTimeout(Wd, t[a]))
  }
  function $d() {
    if (document.hidden) {
      Hd = {
        live: !(!Ve || !Ve.src || Ve.paused), vod: !(!Ve || !Ve.src || Ve.paused), preview: !(!_a || !_a.src || _a.paused)
      };
      try {
        Tr()
      } catch (e) {}
    } else Xd()
  }
  window.addEventListener("beforeunload", Bd), window.addEventListener("unload", Bd), window.addEventListener("pagehide", function() {
    try {
      Tr()
    } catch (e) {}
  }), document.addEventListener("visibilitychange", $d), document.addEventListener("webkitvisibilitychange", $d), document.addEventListener("Smart TVLaunch", Xd), document.addEventListener("Smart TVRelaunch", Xd), window.addEventListener("focus", Xd), window.addEventListener("pageshow", Xd), window.onerror = function(e, t, a, n, r) {
    try {
      console.error("[Jixen error] "+e+" at "+t+":"+a+(n ? ":"+n: "")), te && "welcome" === te.screen && zt()
    } catch (e) {}
    return!1
  }, "loading" === document.readyState ? document.addEventListener("DOMContentLoaded", Rd): Rd()
}();
