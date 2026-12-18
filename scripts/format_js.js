#!/usr/bin/env node
"use strict";

/**
 * Token-verified JavaScript de-minifier / formatter (zero dependencies).
 * Formats 1-line minified JS with 2-space indentation while guaranteeing:
 *   1. 100% identical non-whitespace/non-comment token stream (original vs output).
 *   2. `node --check` syntax verification before overwriting the target file.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

const REGEX_PREV_KEYWORDS = new Set([
  "return", "throw", "case", "delete", "void", "typeof",
  "yield", "await", "in", "instanceof", "new", "else", "do", "of", "export", "default"
]);

const PAREN_STMT_KEYWORDS = new Set(["if", "while", "for", "with"]);

const TWO_CHAR_OPS = new Set([
  "==", "!=", "<=", ">=", "&&", "||", "??", "++", "--", "+=", "-=",
  "*=", "/=", "%=", "&=", "|=", "^=", "<<", ">>", "=>", "**", "?."
]);

const THREE_CHAR_OPS = new Set([
  "===", "!==", ">>>", "<<=", ">>=", "**=", "&&=", "||=", "??=", "..."
]);

const FOUR_CHAR_OPS = new Set([">>>="]);

function isIdentStart(ch) {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_" || ch === "$";
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

function isDigit(ch) {
  return ch >= "0" && ch <= "9";
}

function isHex(ch) {
  return isDigit(ch) || (ch >= "a" && ch <= "f") || (ch >= "A" && ch <= "F");
}

function isSpace(ch) {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f" || ch === "\v" || ch === "\uFEFF";
}

function canStartRegex(prev, parenStack, braceStack) {
  if (!prev) return true;
  if (prev.type === "word") {
    return REGEX_PREV_KEYWORDS.has(prev.value);
  }
  if (prev.type === "punct") {
    if (prev.value === "++") return false;
    if (prev.value === "--") return false;
    if (prev.value === "]") return false;
    if (prev.value === ")") {
      return !!prev.isCondEnd;
    }
    if (prev.value === "}") {
      return !prev.isExprEnd;
    }
    return true;
  }
  return false;
}

function tokenize(src) {
  const tokens = [];
  const n = src.length;
  let i = 0;
  let prevSig = null; // last non-ws/non-comment token
  const parenStack = []; // stores whether '(' belongs to if/while/for/with
  const braceStack = []; // stores whether '{' is a block (true) or object expr (false)

  while (i < n) {
    const ch = src[i];

    // Whitespace
    if (isSpace(ch)) {
      let j = i + 1;
      while (j < n && isSpace(src[j])) j++;
      tokens.push({ type: "ws", value: src.slice(i, j) });
      i = j;
      continue;
    }

    // Line comment
    if (ch === "/" && src[i + 1] === "/") {
      let j = i + 2;
      while (j < n && src[j] !== "\n" && src[j] !== "\r") j++;
      tokens.push({ type: "comment", value: src.slice(i, j) });
      i = j;
      continue;
    }

    // Block comment
    if (ch === "/" && src[i + 1] === "*") {
      let j = i + 2;
      while (j < n && !(src[j] === "*" && src[j + 1] === "/")) j++;
      j = Math.min(n, j + 2);
      tokens.push({ type: "comment", value: src.slice(i, j) });
      i = j;
      continue;
    }

    // String literal
    if (ch === '"' || ch === "'") {
      const q = ch;
      let j = i + 1;
      while (j < n) {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (src[j] === q) {
          j++;
          break;
        }
        j++;
      }
      const tok = { type: "string", value: src.slice(i, j) };
      tokens.push(tok);
      prevSig = tok;
      i = j;
      continue;
    }

    // Template literal (simple single-piece or preserves nested expressions cleanly)
    if (ch === "`") {
      let j = i + 1;
      let depth = 0;
      while (j < n) {
        if (src[j] === "\\") {
          j += 2;
          continue;
        }
        if (depth === 0 && src[j] === "`") {
          j++;
          break;
        }
        if (src[j] === "$" && src[j + 1] === "{") {
          depth++;
          j += 2;
          continue;
        }
        if (depth > 0 && src[j] === "{") {
          depth++;
          j++;
          continue;
        }
        if (depth > 0 && src[j] === "}") {
          depth--;
          j++;
          continue;
        }
        j++;
      }
      const tok = { type: "template", value: src.slice(i, j) };
      tokens.push(tok);
      prevSig = tok;
      i = j;
      continue;
    }

    // Regex literal vs '/'
    if (ch === "/" && canStartRegex(prevSig, parenStack, braceStack)) {
      let j = i + 1;
      let inClass = false;
      while (j < n) {
        const c = src[j];
        if (c === "\\") {
          j += 2;
          continue;
        }
        if (c === "[" && !inClass) {
          inClass = true;
          j++;
          continue;
        }
        if (c === "]" && inClass) {
          inClass = false;
          j++;
          continue;
        }
        if (c === "/" && !inClass) {
          j++;
          break;
        }
        if (c === "\n" || c === "\r") {
          break;
        }
        j++;
      }
      while (j < n && ((src[j] >= "a" && src[j] <= "z") || (src[j] >= "A" && src[j] <= "Z"))) j++;
      const tok = { type: "regex", value: src.slice(i, j) };
      tokens.push(tok);
      prevSig = tok;
      i = j;
      continue;
    }

    // Number literal
    if (isDigit(ch) || (ch === "." && isDigit(src[i + 1]))) {
      let j = i;
      if (src[j] === "0" && (src[j + 1] === "x" || src[j + 1] === "X")) {
        j += 2;
        while (j < n && isHex(src[j])) j++;
      } else if (src[j] === "0" && (src[j + 1] === "b" || src[j + 1] === "B")) {
        j += 2;
        while (j < n && (src[j] === "0" || src[j] === "1")) j++;
      } else if (src[j] === "0" && (src[j + 1] === "o" || src[j + 1] === "O")) {
        j += 2;
        while (j < n && src[j] >= "0" && src[j] <= "7") j++;
      } else {
        while (j < n && isDigit(src[j])) j++;
        if (src[j] === ".") {
          j++;
          while (j < n && isDigit(src[j])) j++;
        }
        if (src[j] === "e" || src[j] === "E") {
          j++;
          if (src[j] === "+" || src[j] === "-") j++;
          while (j < n && isDigit(src[j])) j++;
        }
      }
      const tok = { type: "number", value: src.slice(i, j) };
      tokens.push(tok);
      prevSig = tok;
      i = j;
      continue;
    }

    // Identifier / keyword
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < n && isIdentPart(src[j])) j++;
      const tok = { type: "word", value: src.slice(i, j) };
      tokens.push(tok);
      prevSig = tok;
      i = j;
      continue;
    }

    // Punctuator
    let val = ch;
    const s4 = src.slice(i, i + 4);
    const s3 = src.slice(i, i + 3);
    const s2 = src.slice(i, i + 2);
    if (FOUR_CHAR_OPS.has(s4)) val = s4;
    else if (THREE_CHAR_OPS.has(s3)) val = s3;
    else if (TWO_CHAR_OPS.has(s2)) val = s2;

    const tok = { type: "punct", value: val };
    if (val === "(") {
      const isCond = prevSig && prevSig.type === "word" && PAREN_STMT_KEYWORDS.has(prevSig.value);
      parenStack.push(!!isCond);
    } else if (val === ")") {
      tok.isCondEnd = parenStack.pop() || false;
    } else if (val === "{") {
      // Determine whether '{' opens a block/function body vs an object literal expression
      let isBlock = true;
      if (prevSig) {
        if (prevSig.type === "punct") {
          if (["=", "(", "[", ",", ":", "?", "&&", "||", "??", "!", "+", "-", "*", "/", "%", "&", "|", "^", "==", "!=", "===", "!==", "=>", "return"].includes(prevSig.value)) {
            // Arrow body `=> {` is a block!
            isBlock = prevSig.value === "=>";
          } else if (prevSig.value === ")" && prevSig.isCondEnd) {
            isBlock = true;
          } else if (prevSig.value === ")") {
            // function foo() { ... } -> block
            isBlock = true;
          }
        } else if (prevSig.type === "word") {
          if (["return", "throw", "case", "in", "of", "instanceof", "typeof", "void", "delete", "new", "yield", "await"].includes(prevSig.value)) {
            isBlock = false;
          } else {
            isBlock = true;
          }
        }
      }
      braceStack.push(isBlock);
    } else if (val === "}") {
      const wasBlock = braceStack.length ? braceStack.pop() : true;
      tok.isExprEnd = !wasBlock;
    }

    tokens.push(tok);
    prevSig = tok;
    i += val.length;
  }

  return tokens;
}

function significantTokens(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== "ws" && tokens[i].type !== "comment") {
      out.push(tokens[i]);
    }
  }
  return out;
}

function needsSpaceBetween(a, b) {
  if (!a || !b) return false;
  if (a.type === "word" && (b.type === "word" || b.type === "number")) return true;
  if (a.type === "number" && (b.type === "word" || b.type === "number")) return true;
  if (a.type === "word" && b.type === "regex") return true;
  if (a.type === "word" && b.value === "(" && ["if", "for", "while", "switch", "catch", "with", "return", "throw", "new", "typeof", "delete", "void", "in", "of", "else"].includes(a.value)) return true;
  if (a.type === "word" && b.value === "{" && ["else", "do", "try", "finally", "return", "throw"].includes(a.value)) return true;
  if (a.type === "word" && b.value === "{" ) return true;
  if (a.type === "punct" && b.type === "punct") {
    // Prevent token merging: + +, - -, / /, / *, < !, etc.
    const pair = a.value + b.value;
    if (TWO_CHAR_OPS.has(pair) || THREE_CHAR_OPS.has(pair) || FOUR_CHAR_OPS.has(pair)) return true;
    if (a.value[a.value.length - 1] === "+" && b.value[0] === "+") return true;
    if (a.value[a.value.length - 1] === "-" && b.value[0] === "-") return true;
    if (a.value[a.value.length - 1] === "/" && (b.value[0] === "/" || b.value[0] === "*")) return true;
    if (a.value === "," || a.value === ":" || a.value === ";") return true;
    if (b.value === "{" && a.value === ")") return true;
    if (["=", "==", "===", "!=", "!==", "<", "<=", ">", ">=", "&&", "||", "??", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "?"].includes(a.value)) return true;
    if (["=", "==", "===", "!=", "!==", "<", "<=", ">", ">=", "&&", "||", "??", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "?"].includes(b.value)) return true;
  }
  if (a.type === "punct" && b.type === "regex" && a.value === "/") return true;
  if (a.type === "punct" && (b.type === "word" || b.type === "number" || b.type === "string" || b.type === "template" || b.type === "regex")) {
    if ([",", ":", "=", "==", "===", "!=", "!==", "<", "<=", ">", ">=", "&&", "||", "??", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "?", "}"].includes(a.value)) {
      return true;
    }
  }
  if (b.type === "punct" && (a.type === "word" || a.type === "number" || a.type === "string" || a.type === "template" || a.type === "regex")) {
    if (["=", "==", "===", "!=", "!==", "<", "<=", ">", ">=", "&&", "||", "??", "=>", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "?"].includes(b.value)) {
      return true;
    }
  }
  if (a.type === "number" && b.value === ".") return true;
  return false;
}

function formatSource(src) {
  const tokens = tokenize(src);
  const sig = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== "ws") sig.push(tokens[i]);
  }

  let out = "";
  let indent = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let atLineStart = true;
  let lastWritten = null;

  function newline() {
    if (!atLineStart) {
      out += "\n";
      atLineStart = true;
    }
  }

  function emitIndent() {
    if (atLineStart) {
      out += "  ".repeat(Math.max(0, indent));
      atLineStart = false;
    }
  }

  for (let i = 0; i < sig.length; i++) {
    const tok = sig[i];
    const next = sig[i + 1] || null;
    const prev = lastWritten;

    if (tok.type === "comment") {
      if (tok.value.startsWith("//")) {
        if (!atLineStart) out += " ";
        else emitIndent();
        out += tok.value + "\n";
        atLineStart = true;
      } else {
        emitIndent();
        out += tok.value;
        if (tok.value.indexOf("\n") !== -1) newline();
      }
      continue;
    }

    if (tok.type === "punct" && tok.value === "}") {
      indent = Math.max(0, indent - 1);
      if (!(prev && prev.type === "punct" && prev.value === "{")) {
        newline();
      }
      emitIndent();
      out += "}";
      lastWritten = tok;

      const staySameLine = next && (
        (next.type === "word" && (next.value === "else" || next.value === "catch" || next.value === "finally" || next.value === "while")) ||
        (next.type === "punct" && (next.value === "," || next.value === ";" || next.value === ")" || next.value === "]" || next.value === "." || next.value === "}" || next.value === "("))
      );
      if (!staySameLine && parenDepth === 0 && bracketDepth === 0) {
        newline();
      }
      continue;
    }

    if (tok.type === "punct" && tok.value === "{") {
      if (prev && !atLineStart && needsSpaceBetween(prev, tok)) out += " ";
      emitIndent();
      out += "{";
      lastWritten = tok;
      indent++;
      const isEmpty = next && next.type === "punct" && next.value === "}";
      if (!isEmpty) {
        newline();
      }
      continue;
    }

    if (tok.type === "punct" && tok.value === "(") parenDepth++;
    if (tok.type === "punct" && tok.value === ")") parenDepth = Math.max(0, parenDepth - 1);
    if (tok.type === "punct" && tok.value === "[") bracketDepth++;
    if (tok.type === "punct" && tok.value === "]") bracketDepth = Math.max(0, bracketDepth - 1);

    if (prev && !atLineStart && needsSpaceBetween(prev, tok)) {
      out += " ";
    }
    emitIndent();
    out += tok.value;
    lastWritten = tok;

    if (tok.type === "punct" && tok.value === ";" && parenDepth === 0 && bracketDepth === 0) {
      newline();
    }
  }

  if (!out.endsWith("\n")) out += "\n";
  return out;
}

function verifyTokenParity(filePath, origSrc, fmtSrc) {
  const t1 = significantTokens(tokenize(origSrc));
  const t2 = significantTokens(tokenize(fmtSrc));
  if (t1.length !== t2.length) {
    const min = Math.min(t1.length, t2.length);
    for (let i = 0; i < min; i++) {
      if (t1[i].type !== t2[i].type || t1[i].value !== t2[i].value) {
        throw new Error(`${filePath}: token mismatch at #${i} (orig len=${t1.length}, fmt len=${t2.length}): orig=${JSON.stringify(t1[i])} vs fmt=${JSON.stringify(t2[i])}`);
      }
    }
    throw new Error(`${filePath}: token count mismatch orig=${t1.length} vs fmt=${t2.length}`);
  }
  for (let i = 0; i < t1.length; i++) {
    if (t1[i].type !== t2[i].type || t1[i].value !== t2[i].value) {
      throw new Error(`${filePath}: token mismatch at #${i}: orig=${JSON.stringify(t1[i])} vs fmt=${JSON.stringify(t2[i])}`);
    }
  }
  return t1.length;
}

function syntaxCheck(filePath, code) {
  const tmp = path.join(os.tmpdir(), "jixen_fmt_" + process.pid + "_" + path.basename(filePath));
  fs.writeFileSync(tmp, code, "utf8");
  try {
    execFileSync(process.execPath, ["--check", tmp], { stdio: "pipe" });
  } finally {
    try { fs.unlinkSync(tmp); } catch (_) {}
  }
}

function processFile(filePath) {
  const orig = fs.readFileSync(filePath, "utf8");
  const origLines = orig.split("\n").length;
  const fmt = formatSource(orig);
  const tokCount = verifyTokenParity(filePath, orig, fmt);
  syntaxCheck(filePath, fmt);
  fs.writeFileSync(filePath, fmt, "utf8");
  const newLines = fmt.split("\n").length;
  console.log(`[OK] ${path.relative(process.cwd(), filePath)}: ${origLines} -> ${newLines} lines | ${tokCount} tokens identical | node --check passed`);
}

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: node scripts/format_js.js <file1.js> [file2.js ...]");
  process.exit(1);
}

for (const f of files) {
  processFile(path.resolve(f));
}
