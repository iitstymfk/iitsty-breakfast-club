/* Build 130: household header for per-household database rules (RLS).
   Adds "x-household: <code>" to every Supabase REST call so the database can check it.
   If the header is ever refused by the browser/gateway, it quietly retries without it
   (and remembers for an hour) so syncing never breaks. A tiny heartbeat row records which
   phone is on this build and whether the header works. */
/* When the phone's app storage is full a save fails without a word. Say so (at most once a minute). */
(function () {
  try {
    var set = Storage.prototype.setItem, last = 0; if (set.__bcFull) return;
    var w = function (k, v) {
      try { return set.call(this, k, v); } catch (e) {
        if (this === window.localStorage && e && /quota/i.test(e.name + e.message) && Date.now() - last > 60000 && String(k).indexOf("__") !== 0) {
          last = Date.now();
          setTimeout(function () {
            var d = document.createElement("div"); d.id = "bc-full"; d.setAttribute("role", "alert");
            d.style.cssText = "position:fixed;left:12px;right:12px;top:calc(12px + env(safe-area-inset-top,0px));z-index:2147483600;background:#b71c1c;color:#fff;border-radius:14px;padding:12px 16px;font:700 14px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.5)";
            d.textContent = "⚠ Your last change was NOT saved: this phone's app storage is full. In the Breakfast Club app open Settings, Data & Sync, make a backup file, then remove some big pictures. (Tap to close)";
            d.onclick = function () { d.remove(); }; (document.body || document.documentElement).appendChild(d); setTimeout(function () { d.remove(); }, 12000);
          }, 0);
        }
        throw e;
      }
    };
    w.__bcFull = 1; Storage.prototype.setItem = w;
  } catch (e) { }
})();
(function () {
  if (window.__bcHH || !window.fetch) return; window.__bcHH = 1;
  var of = window.fetch.bind(window);
  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function cfg() { try { var c = JSON.parse(ls("fx_sync_cfg") || "null"); return c && c.url && c.key && c.hh ? c : null; } catch (e) { return null; } }
  function heartbeat(ok, c) {
    try {
      var last = +ls("bc_hh_hb" + (ok ? "1" : "0")) || 0; if (Date.now() - last < 3600000) return; lset("bc_hh_hb" + (ok ? "1" : "0"), String(Date.now()));
      var me = ls("fx_me") === "p2" ? "p2" : "p1";
      var h = { apikey: c.key, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" }; if (/^eyJ/.test(c.key)) h.Authorization = "Bearer " + c.key; if (ok) h["x-household"] = c.hh;
      var body = JSON.stringify([{ household: c.hh, key: "hh_hdr_" + me, value: JSON.stringify({ ok: ok, ts: Date.now(), build: 130, ua: (navigator.userAgent || "").slice(0, 60) }), updated_at: Date.now(), updated_by: me }]);
      of(c.url.replace(/\/+$/, "") + "/rest/v1/club_kv?on_conflict=household,key", { method: "POST", headers: h, body: body }).catch(function () { });
    } catch (e) { }
  }
  window.fetch = function (input, init) {
    var c = null, url = "";
    try { c = cfg(); url = typeof input === "string" ? input : (input && input.url) || ""; } catch (e) { }
    if (!c || url.indexOf(c.url.replace(/\/+$/, "") + "/rest/v1/") !== 0 || ((+ls("bc_hh_off") || 0) > Date.now() - 3600000 && !ls("bc_hh_hb1"))) return of(input, init);
    var hd; try { hd = new Headers((init && init.headers) || (typeof input !== "string" && input && input.headers) || {}); hd.set("x-household", c.hh); } catch (e) { return of(input, init); }
    var i2 = {}; for (var k in (init || {})) i2[k] = init[k]; i2.headers = hd;
    return of(input, i2).then(function (r) { if (r && r.ok && url.indexOf("hh_hdr_") < 0) heartbeat(true, c); return r; }, function (err) {
      if (err && err.name === "TypeError") {
        /* the header already worked on this phone, so this was only a bad signal: try once more WITH it. The database
           refuses calls without it, so dropping it for an hour made every list and message look empty until then. */
        if (ls("bc_hh_hb1")) return of(input, i2);
        return of(input, init).then(function (r2) { lset("bc_hh_off", String(Date.now())); heartbeat(false, c); return r2; }, function () { throw err; });
      }
      throw err;
    });
  };
})();
