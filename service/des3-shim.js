"use strict";

var crypto = require("crypto");
var _wasmBridge = null;
function getWasm() {
  if (_wasmBridge !== null) return _wasmBridge || null;
  try {
    _wasmBridge = require("./wasm-bridge");
  } catch (e) {
    _wasmBridge = false;
  }
  return _wasmBridge || null;
}

// Standard FIPS 46-3 DES tables (bit positions 1-based)
var IP = [
  58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
  62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
  57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
  61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7
];

var FP = [
  40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
  38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
  36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
  34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25
];

var E = [
  32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9,
  8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
  16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
  24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1
];

var P = [
  16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
  2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25
];

var PC1 = [
  57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
  10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
  63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
  14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4
];

var PC2 = [
  14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
  23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
  41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
  44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32
];

var SHIFTS = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

var SBOX = [
  [
    14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
    0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
    4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
    15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13
  ],
  [
    15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
    3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
    0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
    13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9
  ],
  [
    10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
    13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
    13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
    1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12
  ],
  [
    7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
    13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
    10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
    3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14
  ],
  [
    2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
    14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
    4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
    11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3
  ],
  [
    12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
    10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
    9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
    4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13
  ],
  [
    4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
    13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
    1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
    6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12
  ],
  [
    13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
    1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
    7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
    2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11
  ]
];

function getBit(buf, pos1) {
  var p = pos1 - 1;
  return (buf[p >> 3] >> (7 - (p & 7))) & 1;
}

function setBit(buf, pos1, bit) {
  var p = pos1 - 1;
  var idx = p >> 3;
  var mask = 1 << (7 - (p & 7));
  if (bit) buf[idx] |= mask;
  else buf[idx] &= (~mask & 0xff);
}

function permute(src, table, outBytes) {
  var dst = Buffer.alloc(outBytes);
  for (var i = 0; i < table.length; i++) {
    setBit(dst, i + 1, getBit(src, table[i]));
  }
  return dst;
}

function rotLeft28(bits, shift) {
  var out = new Array(28);
  for (var i = 0; i < 28; i++) out[i] = bits[(i + shift) % 28];
  return out;
}

function makeSubkeys(key8) {
  var cd = permute(key8, PC1, 7);
  var c = new Array(28), d = new Array(28);
  for (var i = 0; i < 28; i++) {
    c[i] = getBit(cd, i + 1);
    d[i] = getBit(cd, i + 29);
  }
  var subkeys = [];
  for (var r = 0; r < 16; r++) {
    c = rotLeft28(c, SHIFTS[r]);
    d = rotLeft28(d, SHIFTS[r]);
    var k48 = Buffer.alloc(6);
    for (var j = 0; j < 48; j++) {
      var pos = PC2[j];
      var bit = pos <= 28 ? c[pos - 1] : d[pos - 29];
      setBit(k48, j + 1, bit);
    }
    subkeys.push(k48);
  }
  return subkeys;
}

function feistel(r4, k6) {
  var exp = permute(r4, E, 6);
  for (var i = 0; i < 6; i++) exp[i] ^= k6[i];
  var sOut = Buffer.alloc(4);
  for (var box = 0; box < 8; box++) {
    var base = box * 6 + 1;
    var b0 = getBit(exp, base);
    var b1 = getBit(exp, base + 1);
    var b2 = getBit(exp, base + 2);
    var b3 = getBit(exp, base + 3);
    var b4 = getBit(exp, base + 4);
    var b5 = getBit(exp, base + 5);
    var row = (b0 << 1) | b5;
    var col = (b1 << 3) | (b2 << 2) | (b3 << 1) | b4;
    var val = SBOX[box][row * 16 + col];
    var outBase = box * 4 + 1;
    setBit(sOut, outBase, (val >> 3) & 1);
    setBit(sOut, outBase + 1, (val >> 2) & 1);
    setBit(sOut, outBase + 2, (val >> 1) & 1);
    setBit(sOut, outBase + 3, val & 1);
  }
  return permute(sOut, P, 4);
}

function desBlock(block8, subkeys, decrypt) {
  var ip = permute(block8, IP, 8);
  var L = Buffer.from(ip.slice(0, 4));
  var R = Buffer.from(ip.slice(4, 8));
  for (var r = 0; r < 16; r++) {
    var k = subkeys[decrypt ? 15 - r : r];
    var f = feistel(R, k);
    var nextR = Buffer.alloc(4);
    for (var i = 0; i < 4; i++) nextR[i] = L[i] ^ f[i];
    L = R;
    R = nextR;
  }
  var pre = Buffer.concat([R, L]);
  return permute(pre, FP, 8);
}

function createDes3Ecb(keyBuf, isDecrypt) {
  var k = Buffer.isBuffer(keyBuf) ? keyBuf : Buffer.from(keyBuf);
  if (k.length !== 24) throw new Error("des-ede3 requires 24-byte key");
  var sk1 = makeSubkeys(k.slice(0, 8));
  var sk2 = makeSubkeys(k.slice(8, 16));
  var sk3 = makeSubkeys(k.slice(16, 24));

  var pending = Buffer.alloc(0);

  function runBlock(b) {
    if (!isDecrypt) {
      return desBlock(desBlock(desBlock(b, sk1, false), sk2, true), sk3, false);
    }
    return desBlock(desBlock(desBlock(b, sk3, true), sk2, false), sk1, true);
  }

  return {
    update: function (data, inputEnc, outputEnc) {
      var chunk = Buffer.isBuffer(data) ? data : Buffer.from(String(data), inputEnc || "utf8");
      pending = Buffer.concat([pending, chunk]);
      var usable = isDecrypt
        ? (pending.length > 8 ? pending.length - (((pending.length - 1) % 8) + 1) : 0)
        : (pending.length - (pending.length % 8));
      var res;
      if (usable > 0) {
        var batch = pending.slice(0, usable);
        pending = pending.slice(usable);
        var wb = getWasm();
        var wOut = wb && wb.ready ? wb.des3EcbBlocks(k, batch, isDecrypt) : null;
        if (wOut) {
          res = wOut;
        } else {
          var out = [];
          for (var off = 0; off < batch.length; off += 8) {
            out.push(runBlock(batch.slice(off, off + 8)));
          }
          res = Buffer.concat(out);
        }
      } else {
        res = Buffer.alloc(0);
      }
      return outputEnc ? res.toString(outputEnc) : res;
    },
    final: function (outputEnc) {
      var res;
      if (!isDecrypt) {
        var padLen = 8 - (pending.length % 8);
        var pad = Buffer.alloc(padLen, padLen);
        res = runBlock(Buffer.concat([pending, pad]));
      } else {
        if (pending.length !== 8) throw new Error("bad decrypt block length");
        var plain = runBlock(pending);
        var padVal = plain[7];
        if (padVal < 1 || padVal > 8) throw new Error("bad decrypt padding");
        for (var i = 8 - padVal; i < 8; i++) {
          if (plain[i] !== padVal) throw new Error("bad decrypt padding");
        }
        res = plain.slice(0, 8 - padVal);
      }
      pending = Buffer.alloc(0);
      return outputEnc ? res.toString(outputEnc) : res;
    },
    _rawBlock: runBlock
  };
}

function patchCrypto() {
  try {
    var ciphers = crypto.getCiphers();
    if (ciphers.indexOf("des-ede3") !== -1) {
      // Test if OpenSSL actually supports it (OpenSSL 3 lists or rejects)
      try {
        crypto.createCipheriv("des-ede3", Buffer.alloc(24), Buffer.alloc(0));
        return;
      } catch (e) {}
    }
  } catch (e) {}

  var origCreateCipheriv = crypto.createCipheriv.bind(crypto);
  var origCreateDecipheriv = crypto.createDecipheriv.bind(crypto);

  crypto.createCipheriv = function (alg, key, iv, opts) {
    if (String(alg).toLowerCase() === "des-ede3" || String(alg).toLowerCase() === "des-ede3-ecb") {
      return createDes3Ecb(key, false);
    }
    return origCreateCipheriv(alg, key, iv, opts);
  };

  crypto.createDecipheriv = function (alg, key, iv, opts) {
    if (String(alg).toLowerCase() === "des-ede3" || String(alg).toLowerCase() === "des-ede3-ecb") {
      return createDes3Ecb(key, true);
    }
    return origCreateDecipheriv(alg, key, iv, opts);
  };
}

module.exports = {
  patchCrypto: patchCrypto,
  createDes3Ecb: createDes3Ecb,
  makeSubkeys: makeSubkeys,
  desBlock: desBlock
};
