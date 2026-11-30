// A small parser for the Lua files WoW writes as SavedVariables. These files only assign data
// to global names (`NAME = value`), so this reads values and nothing else. It never runs code.

/** @typedef {null | boolean | number | string | LuaTable} LuaValue */
/** @typedef {{ [key: string]: LuaValue }} LuaTable */

/** Thrown when the text isn't valid SavedVariables data. The message is shown to the user. */
export class LuaParseError extends Error {
  /**
   * @param {number} line 1-based line number where the problem is
   * @param {string} reason short, plain description of the problem
   */
  constructor(line, reason) {
    super(`Couldn't read the file at line ${line}: ${reason}.`);
    this.name = "LuaParseError";
    this.line = line;
    this.reason = reason;
  }
}

/**
 * Reads the text of a SavedVariables file and returns each global name with its value.
 * @param {string} text the file's text, already decoded as UTF-8
 * @returns {LuaTable}
 */
export function parseLua(text) {
  return new Parser(text).parseChunk();
}

// Character codes the scanner compares against.
const TAB = 9;
const LF = 10;
const CR = 13;
const SPACE = 32;
const DOUBLE_QUOTE = 34;
const SINGLE_QUOTE = 39;
const COMMA = 44;
const MINUS = 45;
const SEMICOLON = 59;
const EQUALS = 61;
const OPEN_BRACKET = 91;
const BACKSLASH = 92;
const CLOSE_BRACKET = 93;
const OPEN_BRACE = 123;
const CLOSE_BRACE = 125;
const BYTE_ORDER_MARK = 0xFEFF;

const NAME = /[A-Za-z_][A-Za-z0-9_]*/y;
const NUMBER = /0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const NAME_CHAR = /[A-Za-z0-9_]/;
const HEX_BYTE = /[0-9a-fA-F]{2}/y;
const UNICODE_ESCAPE = /\{([0-9a-fA-F]+)\}/y;
const DECIMAL_ESCAPE = /\d{1,3}/y;

/** Escapes that stand for one fixed character, keyed by the letter after the backslash. */
const SIMPLE_ESCAPES = new Map([
  ["n", "\n"],
  ["t", "\t"],
  ["r", "\r"],
  ["a", "\u0007"],
  ["b", "\u0008"],
  ["f", "\u000C"],
  ["v", "\u000B"],
  ["\\", "\\"],
  ['"', '"'],
  ["'", "'"],
]);

// One decoder for all byte escapes. Not fatal: bad UTF-8 becomes U+FFFD instead of an error.
const decoder = new TextDecoder();

/** @param {number} c */
function isSpace(c) {
  return c === SPACE || (c >= TAB && c <= CR);
}

class Parser {
  /** @param {string} text */
  constructor(text) {
    this.text = text;
    this.pos = 0;
  }

  /** @returns {LuaTable} */
  parseChunk() {
    /** @type {LuaTable} */
    const globals = {};
    // Windows editors sometimes put a byte order mark at the start of the file.
    if (this.text.charCodeAt(0) === BYTE_ORDER_MARK) this.pos = 1;
    this.skipSpace();
    while (this.pos < this.text.length) {
      const name = this.readName();
      this.skipSpace();
      this.expect(EQUALS);
      this.skipSpace();
      // A later assignment to the same name replaces the earlier one, as it would in Lua.
      setKey(globals, name, this.parseValue());
      this.skipSpace();
      if (this.text.charCodeAt(this.pos) === SEMICOLON) {
        this.pos++;
        this.skipSpace();
      }
    }
    return globals;
  }

  /**
   * Reads a table into a plain object. String keys stay as they are, number keys become
   * `String(n)`, and positional values get "1", "2", … in order. Fields whose value is nil are
   * left out, but a positional nil still uses up its index.
   * @returns {LuaTable}
   */
  readTable() {
    const text = this.text;
    /** @type {LuaTable} */
    const table = {};
    let index = 0;
    this.pos++;
    this.skipSpace();
    while (text.charCodeAt(this.pos) !== CLOSE_BRACE) {
      /** @type {string | undefined} */
      let key;
      if (text.charCodeAt(this.pos) === OPEN_BRACKET && this.longBracketLevel(this.pos) < 0) {
        // [expression] = value
        const keyStart = this.pos;
        this.pos++;
        this.skipSpace();
        key = this.tableKey(this.parseValue(), keyStart);
        this.skipSpace();
        this.expect(CLOSE_BRACKET);
        this.skipSpace();
        this.expect(EQUALS);
        this.skipSpace();
      } else {
        // name = value. The only words that can start a positional value are true, false, nil.
        NAME.lastIndex = this.pos;
        const word = NAME.exec(text)?.[0];
        if (word !== undefined && word !== "true" && word !== "false" && word !== "nil") {
          key = word;
          this.pos += word.length;
          this.skipSpace();
          this.expect(EQUALS);
          this.skipSpace();
        }
      }
      const value = this.parseValue();
      if (key === undefined) {
        index++;
        key = String(index);
      }
      if (value !== null) setKey(table, key, value);
      this.skipSpace();
      const separator = text.charCodeAt(this.pos);
      if (separator === COMMA || separator === SEMICOLON) {
        this.pos++;
        this.skipSpace();
      } else if (separator !== CLOSE_BRACE) {
        this.unexpected();
      }
    }
    this.pos++;
    return table;
  }

  /**
   * @param {LuaValue} value the value inside `[...]`
   * @param {number} at position of the `[`, for errors
   * @returns {string}
   */
  tableKey(value, at) {
    if (typeof value === "string") return value;
    // Booleans become "true" and "false". They could clash with string keys of the same name,
    // but rejecting them would block the whole import over a key the site never reads.
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    return this.fail("a table key must be a string, a number or true/false", at);
  }

  /** @returns {LuaValue} */
  parseValue() {
    const c = this.text.charCodeAt(this.pos);
    if (c === OPEN_BRACE) return this.readTable();
    if (c === DOUBLE_QUOTE || c === SINGLE_QUOTE) return this.readQuoted(c);
    if (c === OPEN_BRACKET) {
      const start = this.pos;
      const level = this.openLongBracket();
      if (level >= 0) return this.readLong(level, start, "long string");
    }
    if (c === MINUS) {
      this.pos++;
      return -this.readNumber();
    }
    NAME.lastIndex = this.pos;
    const word = NAME.exec(this.text)?.[0];
    if (word === "true" || word === "false" || word === "nil") {
      this.pos += word.length;
      return word === "nil" ? null : word === "true";
    }
    if (word !== undefined) this.fail(`unexpected word "${word}"`);
    return this.readNumber();
  }

  /** @returns {number} */
  readNumber() {
    const start = this.pos;
    NUMBER.lastIndex = start;
    const match = NUMBER.exec(this.text);
    if (!match) return this.unexpected();
    this.pos += match[0].length;
    const next = this.text[this.pos] ?? "";
    if (next === "." || NAME_CHAR.test(next)) this.fail("malformed number", start);
    return Number(match[0]);
  }

  /** @returns {string} */
  readName() {
    NAME.lastIndex = this.pos;
    const match = NAME.exec(this.text);
    if (!match) return this.unexpected();
    this.pos += match[0].length;
    return match[0];
  }

  /**
   * Reads a "..." or '...' string. Plain runs of text are copied with one slice each, so long
   * strings without escapes stay fast.
   * @param {number} quote
   * @returns {string}
   */
  readQuoted(quote) {
    const text = this.text;
    const start = this.pos;
    let pos = start + 1;
    let out = "";
    // Bytes from \ddd and \xXX escapes wait here until a non-byte piece follows, so several
    // escapes that together form one UTF-8 character are decoded together.
    /** @type {number[]} */
    const bytes = [];
    const flush = () => {
      if (bytes.length > 0) {
        out += decoder.decode(Uint8Array.from(bytes));
        bytes.length = 0;
      }
    };
    /** @param {string} piece */
    const take = (piece) => {
      if (piece === "") return;
      flush();
      out += piece;
    };

    let runStart = pos;
    for (;;) {
      const c = text.charCodeAt(pos);
      if (c === quote) break;
      if (Number.isNaN(c) || c === LF || c === CR) this.fail("string is not closed", start);
      if (c !== BACKSLASH) {
        pos++;
        continue;
      }
      take(text.slice(runStart, pos));
      const escapeStart = pos;
      const e = text[pos + 1] ?? "";
      pos += 2;
      const simple = SIMPLE_ESCAPES.get(e);
      if (simple !== undefined) {
        take(simple);
      } else if (e === "\n" || e === "\r") {
        // A backslash before a real line break stands for a line break. CRLF counts as one.
        const other = e === "\n" ? "\r" : "\n";
        if (text[pos] === other) pos++;
        take("\n");
      } else if (e === "x") {
        HEX_BYTE.lastIndex = pos;
        const hex = HEX_BYTE.exec(text)?.[0];
        if (hex === undefined) this.fail('"\\x" needs two hex digits', escapeStart);
        bytes.push(parseInt(hex, 16));
        pos += 2;
      } else if (e === "z") {
        while (isSpace(text.charCodeAt(pos))) pos++;
      } else if (e >= "0" && e <= "9") {
        DECIMAL_ESCAPE.lastIndex = pos - 1;
        const digits = /** @type {RegExpExecArray} */ (DECIMAL_ESCAPE.exec(text))[0];
        const value = Number(digits);
        if (value > 255) this.fail("decimal escape is too large", escapeStart);
        bytes.push(value);
        pos += digits.length - 1;
      } else if (e === "u") {
        UNICODE_ESCAPE.lastIndex = pos;
        const match = UNICODE_ESCAPE.exec(text);
        if (!match) this.fail('"\\u" needs hex digits in braces', escapeStart);
        const codePoint = parseInt(match[1], 16);
        if (codePoint > 0x10FFFF) this.fail("unicode escape is too large", escapeStart);
        take(String.fromCodePoint(codePoint));
        pos += match[0].length;
      } else if (e === "") {
        this.fail("string is not closed", start);
      } else {
        this.fail(`invalid escape "\\${e}"`, escapeStart);
      }
      runStart = pos;
    }
    take(text.slice(runStart, pos));
    flush();
    this.pos = pos + 1;
    return out;
  }

  /**
   * If the text at the current position opens a long bracket (`[[`, `[==[`, …), moves past it
   * and returns its level (the number of `=`). Otherwise returns -1 and doesn't move.
   * @returns {number}
   */
  openLongBracket() {
    const level = this.longBracketLevel(this.pos);
    if (level >= 0) this.pos += level + 2;
    return level;
  }

  /**
   * The level of the long bracket that opens at `at`, or -1 if none opens there.
   * @param {number} at position of a `[`
   * @returns {number}
   */
  longBracketLevel(at) {
    let p = at + 1;
    while (this.text.charCodeAt(p) === EQUALS) p++;
    return this.text.charCodeAt(p) === OPEN_BRACKET ? p - at - 1 : -1;
  }

  /**
   * Reads up to the matching close bracket of a long string or long comment.
   * Like Lua, it drops a line break right after the opening bracket and turns every line break
   * (CRLF, LFCR, CR or LF) into LF.
   * @param {number} level
   * @param {number} start position of the opening bracket, for errors
   * @param {string} what "long string" or "comment", for errors
   * @returns {string}
   */
  readLong(level, start, what) {
    const close = "]" + "=".repeat(level) + "]";
    const end = this.text.indexOf(close, this.pos);
    if (end < 0) this.fail(`${what} is not closed`, start);
    let content = this.text.slice(this.pos, end);
    this.pos = end + close.length;
    content = content.replace(/^(?:\r\n|\n\r|\r|\n)/, "");
    return content.replace(/\r\n|\n\r|\r|\n/g, "\n");
  }

  /** Skips whitespace and comments. */
  skipSpace() {
    const text = this.text;
    for (;;) {
      const c = text.charCodeAt(this.pos);
      if (isSpace(c)) {
        this.pos++;
      } else if (c === MINUS && text.charCodeAt(this.pos + 1) === MINUS) {
        const start = this.pos;
        this.pos += 2;
        if (text.charCodeAt(this.pos) === OPEN_BRACKET) {
          const level = this.openLongBracket();
          if (level >= 0) {
            this.readLong(level, start, "comment");
            continue;
          }
        }
        const lineEnd = text.indexOf("\n", this.pos);
        this.pos = lineEnd < 0 ? text.length : lineEnd + 1;
      } else {
        return;
      }
    }
  }

  /** @param {number} code */
  expect(code) {
    if (this.text.charCodeAt(this.pos) !== code) this.unexpected();
    this.pos++;
  }

  /** @returns {never} */
  unexpected() {
    if (this.pos >= this.text.length) this.fail("unexpected end of file");
    this.fail(`unexpected character "${this.text[this.pos]}"`);
  }

  /**
   * @param {string} reason
   * @param {number} [at] position of the problem, defaults to the current position
   * @returns {never}
   */
  fail(reason, at = this.pos) {
    throw new LuaParseError(lineAt(this.text, at), reason);
  }
}

/**
 * Line number of a position. Only LF counts, so a CRLF line break counts once.
 * @param {string} text
 * @param {number} index
 */
function lineAt(text, index) {
  let line = 1;
  let i = text.indexOf("\n");
  while (i !== -1 && i < index) {
    line++;
    i = text.indexOf("\n", i + 1);
  }
  return line;
}

/**
 * Sets a key as an own property, so a key like `__proto__` stays an ordinary key and never
 * changes the object's prototype.
 * @param {LuaTable} table
 * @param {string} key
 * @param {LuaValue} value
 */
function setKey(table, key, value) {
  Object.defineProperty(table, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}
