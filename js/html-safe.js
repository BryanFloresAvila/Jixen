(function () {
  "use strict";

  var MAP = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return MAP[ch];
    });
  }

  window.XuperSafe = {
    escapeHtml: escapeHtml
  };
})();
