/* Self-contained QR Code generator. Byte mode, versions 1 to 15, ECC M.
   No network calls, no third-party libraries. */
(function (root) {
  "use strict";

  var ECC_M = {
    1:  { ec: 10, g1: 1, d1: 16, g2: 0, d2: 0 },
    2:  { ec: 16, g1: 1, d1: 28, g2: 0, d2: 0 },
    3:  { ec: 26, g1: 1, d1: 44, g2: 0, d2: 0 },
    4:  { ec: 18, g1: 2, d1: 32, g2: 0, d2: 0 },
    5:  { ec: 24, g1: 2, d1: 43, g2: 0, d2: 0 },
    6:  { ec: 16, g1: 4, d1: 27, g2: 0, d2: 0 },
    7:  { ec: 18, g1: 4, d1: 31, g2: 0, d2: 0 },
    8:  { ec: 22, g1: 2, d1: 38, g2: 2, d2: 39 },
    9:  { ec: 22, g1: 3, d1: 36, g2: 2, d2: 37 },
    10: { ec: 26, g1: 4, d1: 43, g2: 1, d2: 44 },
    11: { ec: 30, g1: 1, d1: 50, g2: 4, d2: 51 },
    12: { ec: 22, g1: 6, d1: 36, g2: 2, d2: 37 },
    13: { ec: 22, g1: 8, d1: 37, g2: 1, d2: 38 },
    14: { ec: 24, g1: 4, d1: 40, g2: 5, d2: 41 },
    15: { ec: 24, g1: 5, d1: 41, g2: 5, d2: 42 }
  };

  var ALIGN = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
    11: [6, 30, 54],
    12: [6, 32, 58],
    13: [6, 34, 62],
    14: [6, 26, 46, 66],
    15: [6, 26, 48, 70]
  };

  var GF_EXP = new Array(512);
  var GF_LOG = new Array(256);
  (function initGf() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) GF_EXP[j] = GF_EXP[j - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(ecLen) {
    var poly = [1];
    for (var i = 0; i < ecLen; i++) {
      var next = new Array(poly.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecLen) {
    var gen = rsGenerator(ecLen);
    var res = data.slice();
    for (var i = 0; i < ecLen; i++) res.push(0);
    for (var i2 = 0; i2 < data.length; i2++) {
      var factor = res[i2];
      if (factor === 0) continue;
      for (var j = 0; j < gen.length; j++) {
        res[i2 + j] ^= gfMul(gen[j], factor);
      }
    }
    return res.slice(data.length);
  }

  function utf8Bytes(text) {
    var encoded = unescape(encodeURIComponent(String(text)));
    var out = [];
    for (var i = 0; i < encoded.length; i++) out.push(encoded.charCodeAt(i));
    return out;
  }

  function dataCapacity(ver) {
    var info = ECC_M[ver];
    return info.g1 * info.d1 + info.g2 * info.d2;
  }

  function chooseVersion(byteLen) {
    for (var v = 1; v <= 15; v++) {
      var bits = 4 + (v < 10 ? 8 : 16) + byteLen * 8;
      var need = Math.ceil(bits / 8);
      if (need <= dataCapacity(v)) return v;
    }
    throw new Error("Text is too long for this QR generator");
  }

  function buildDataCodewords(bytes, ver) {
    var capacity = dataCapacity(ver);
    var bits = [];
    function pushBits(value, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    }
    pushBits(0x4, 4);
    pushBits(bytes.length, ver < 10 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    var maxBits = capacity * 8;
    var remain = Math.min(4, maxBits - bits.length);
    for (var t = 0; t < remain; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      codewords.push(val);
    }
    var pad = [0xec, 0x11];
    var p = 0;
    while (codewords.length < capacity) {
      codewords.push(pad[p % 2]);
      p++;
    }
    return codewords;
  }

  function interleave(data, ver) {
    var info = ECC_M[ver];
    var blocks = [];
    var offset = 0;
    var i;
    for (i = 0; i < info.g1; i++) {
      var d1 = data.slice(offset, offset + info.d1);
      offset += info.d1;
      blocks.push({ data: d1, ec: rsEncode(d1, info.ec) });
    }
    for (i = 0; i < info.g2; i++) {
      var d2 = data.slice(offset, offset + info.d2);
      offset += info.d2;
      blocks.push({ data: d2, ec: rsEncode(d2, info.ec) });
    }
    var out = [];
    var maxData = Math.max(info.d1, info.d2);
    var b;
    for (i = 0; i < maxData; i++) {
      for (b = 0; b < blocks.length; b++) {
        if (i < blocks[b].data.length) out.push(blocks[b].data[i]);
      }
    }
    for (i = 0; i < info.ec; i++) {
      for (b = 0; b < blocks.length; b++) out.push(blocks[b].ec[i]);
    }
    return out;
  }

  function sizeOf(ver) {
    return 21 + (ver - 1) * 4;
  }

  function makeMatrix(n) {
    var m = [];
    for (var r = 0; r < n; r++) {
      m[r] = [];
      for (var c = 0; c < n; c++) m[r][c] = null;
    }
    return m;
  }

  function setFinder(mod, reserved, row, col) {
    for (var r = -1; r <= 7; r++) {
      for (var c = -1; c <= 7; c++) {
        var rr = row + r;
        var cc = col + c;
        if (rr < 0 || cc < 0 || rr >= mod.length || cc >= mod.length) continue;
        var on = r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        mod[rr][cc] = on ? 1 : 0;
        reserved[rr][cc] = true;
      }
    }
  }

  function setAlign(mod, reserved, row, col) {
    for (var r = -2; r <= 2; r++) {
      for (var c = -2; c <= 2; c++) {
        var on = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        mod[row + r][col + c] = on ? 1 : 0;
        reserved[row + r][col + c] = true;
      }
    }
  }

  function placeFunction(mod, reserved, ver) {
    var n = mod.length;
    setFinder(mod, reserved, 0, 0);
    setFinder(mod, reserved, 0, n - 7);
    setFinder(mod, reserved, n - 7, 0);
    var i;
    for (i = 8; i < n - 8; i++) {
      var bit = i % 2 === 0 ? 1 : 0;
      mod[6][i] = bit;
      reserved[6][i] = true;
      mod[i][6] = bit;
      reserved[i][6] = true;
    }
    var pos = ALIGN[ver];
    for (var a = 0; a < pos.length; a++) {
      for (var b = 0; b < pos.length; b++) {
        var r = pos[a];
        var c = pos[b];
        if (reserved[r][c]) continue;
        setAlign(mod, reserved, r, c);
      }
    }
    mod[n - 8][8] = 1;
    reserved[n - 8][8] = true;
    for (i = 0; i < 9; i++) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
    for (i = 0; i < 8; i++) {
      reserved[8][n - 1 - i] = true;
      reserved[n - 1 - i][8] = true;
    }
    reserved[8][8] = true;
    if (ver >= 7) {
      for (i = 0; i < 6; i++) {
        for (var j = 0; j < 3; j++) {
          reserved[i][n - 11 + j] = true;
          reserved[n - 11 + j][i] = true;
        }
      }
    }
  }

  function maskFn(id, r, c) {
    switch (id) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function placeData(mod, reserved, codewords, mask) {
    var n = mod.length;
    var bits = [];
    for (var i = 0; i < codewords.length; i++) {
      for (var b = 7; b >= 0; b--) bits.push((codewords[i] >>> b) & 1);
    }
    var bitIndex = 0;
    var upward = true;
    for (var col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var irow = 0; irow < n; irow++) {
        var row = upward ? n - 1 - irow : irow;
        for (var k = 0; k < 2; k++) {
          var c = col - k;
          if (reserved[row][c]) continue;
          var bit = bitIndex < bits.length ? bits[bitIndex] : 0;
          bitIndex++;
          if (maskFn(mask, row, c)) bit ^= 1;
          mod[row][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function bchFormat(data) {
    var d = data << 10;
    for (var i = 14; i >= 10; i--) {
      if ((d >>> i) & 1) d ^= 0x537 << (i - 10);
    }
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersion(ver) {
    var d = ver << 12;
    for (var i = 17; i >= 12; i--) {
      if ((d >>> i) & 1) d ^= 0x1f25 << (i - 12);
    }
    return (ver << 12) | d;
  }

  function placeFormat(mod, mask) {
    var n = mod.length;
    var bits = bchFormat((0x0 << 3) | mask);
    var i;
    var bit;
    for (i = 0; i < 15; i++) {
      bit = (bits >>> i) & 1;
      if (i < 6) mod[i][8] = bit;
      else if (i < 8) mod[i + 1][8] = bit;
      else mod[n - 15 + i][8] = bit;
    }
    for (i = 0; i < 15; i++) {
      bit = (bits >>> i) & 1;
      if (i < 8) mod[8][n - i - 1] = bit;
      else if (i < 9) mod[8][15 - i] = bit;
      else mod[8][14 - i] = bit;
    }
    mod[n - 8][8] = 1;
  }

  function placeVersion(mod, ver) {
    if (ver < 7) return;
    var n = mod.length;
    var bits = bchVersion(ver);
    for (var i = 0; i < 18; i++) {
      var bit = (bits >>> i) & 1;
      var a = Math.floor(i / 3);
      var b = (i % 3) + n - 11;
      mod[a][b] = bit;
      mod[b][a] = bit;
    }
  }

  function cloneMatrix(mod) {
    var out = [];
    for (var r = 0; r < mod.length; r++) out[r] = mod[r].slice();
    return out;
  }

  function penalty(mod) {
    var n = mod.length;
    var score = 0;
    var r, c, run, last;
    for (r = 0; r < n; r++) {
      run = 1;
      last = mod[r][0];
      for (c = 1; c < n; c++) {
        if (mod[r][c] === last) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
          last = mod[r][c];
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (c = 0; c < n; c++) {
      run = 1;
      last = mod[0][c];
      for (r = 1; r < n; r++) {
        if (mod[r][c] === last) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
          last = mod[r][c];
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (r = 0; r < n - 1; r++) {
      for (c = 0; c < n - 1; c++) {
        var v = mod[r][c];
        if (v === mod[r][c + 1] && v === mod[r + 1][c] && v === mod[r + 1][c + 1]) score += 3;
      }
    }
    var pattern = [1, 0, 1, 1, 1, 0, 1];
    function matchAt(get, len, start) {
      for (var i = 0; i < 7; i++) if (get(start + i) !== pattern[i]) return false;
      var before = true;
      var after = true;
      for (var b = 1; b <= 4; b++) {
        if (start - b >= 0 && get(start - b) !== 0) before = false;
        if (start + 6 + b < len && get(start + 6 + b) !== 0) after = false;
      }
      return before || after;
    }
    for (r = 0; r < n; r++) {
      for (c = 0; c <= n - 7; c++) {
        if (matchAt(function (i) { return mod[r][i]; }, n, c)) score += 40;
      }
    }
    for (c = 0; c < n; c++) {
      for (r = 0; r <= n - 7; r++) {
        if (matchAt(function (i) { return mod[i][c]; }, n, r)) score += 40;
      }
    }
    var dark = 0;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) if (mod[r][c]) dark++;
    var percent = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(percent - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    var bytes = utf8Bytes(text);
    var ver = chooseVersion(bytes.length);
    var data = buildDataCodewords(bytes, ver);
    var codewords = interleave(data, ver);
    var n = sizeOf(ver);
    var base = makeMatrix(n);
    var reserved = makeMatrix(n);
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) reserved[r][c] = false;
    placeFunction(base, reserved, ver);
    var best = null;
    var bestScore = Infinity;
    var bestMask = 0;
    for (var mask = 0; mask < 8; mask++) {
      var trial = cloneMatrix(base);
      placeData(trial, reserved, codewords, mask);
      placeFormat(trial, mask);
      placeVersion(trial, ver);
      var score = penalty(trial);
      if (score < bestScore) {
        bestScore = score;
        best = trial;
        bestMask = mask;
      }
    }
    return { size: n, modules: best, version: ver, mask: bestMask };
  }

  function draw(canvas, text, options) {
    var opts = options || {};
    var qr = encode(text);
    var quiet = opts.quiet == null ? 4 : opts.quiet;
    var scale = opts.scale == null ? 8 : opts.scale;
    var dim = (qr.size + quiet * 2) * scale;
    canvas.width = dim;
    canvas.height = dim;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = opts.light || "#ffffff";
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = opts.dark || "#0B1736";
    for (var r = 0; r < qr.size; r++) {
      for (var c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  function downloadPng(text, filename, options) {
    var canvas = document.createElement("canvas");
    draw(canvas, text, options || { scale: 10, quiet: 4 });
    var a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename || "qr-code.png";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  root.BQQR = { encode: encode, draw: draw, downloadPng: downloadPng };
})(typeof window !== "undefined" ? window : globalThis);
