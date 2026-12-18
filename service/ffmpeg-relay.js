"use strict";

var execState = "noexec";
var execError = "Modo Fluido (ffmpeg) no soportado por seguridad del kernel en este dispositivo";
var relayLog = [execError];

module.exports = {
  register: function () {
    return "";
  },
  stop: function () {},
  available: function () {
    return false;
  },
  state: function () {
    return {
      state: execState,
      error: execError,
      path: "",
      tmp: "",
      running: false,
      log: relayLog.slice()
    };
  },
  selfTest: function (cb) {
    if (typeof cb === "function") cb(false, execError);
  },
  path: function () {
    return "";
  },
  port: function () {
    return 0;
  }
};
