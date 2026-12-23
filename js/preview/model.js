// What the editor knows about a template's text: its elements, its CSS, and how to change one thing and leave the rest
// as it was written. Everything takes the text and gives back a new one. The engine has the last word on what is right.

const NAME = /[\w-]*/y;
const INHERITED = new Set(["color", "font-size", "font-weight", "line-height", "text-align", "text-transform"]);
const SIDES = ["top", "right", "bottom", "left"];
const DEFAULTS = {
  "font-size": "32px", "line-height": "1.2", "text-align": "left", "text-transform": "none", "font-weight": "400", color: "var(--text)",
  background: "transparent", padding: "0", margin: "0", gap: "0", display: "block", "flex-direction": "row", "justify-content": "flex-start",
  "align-items": "stretch", position: "static", width: "auto", height: "auto", "border-radius": "0", overflow: "visible", flex: "0", "--dither": "none",
};
const PROPERTIES = [...Object.keys(DEFAULTS), ...SIDES, "inset", "background-color", "line-clamp", "--min-font-size"];
const ELEMENTS = ["body", "div", "section", "article", "header", "footer", "main", "p", "h1", "h2", "h3", "h4", "h5", "h6", "img", "style", "hemog-wall"];

const nameAt = (text, from) => {
  NAME.lastIndex = from;
  return NAME.exec(text)[0];
};
const find = (text, what, from) => {
  const at = text.indexOf(what, from);
  return at < 0 ? text.length : at;
};

/** The attributes of a tag, from the end of its name: where each one is, and where the tag ends. */
function attributes(text, from) {
  const found = {};
  let at = from;
  while (at < text.length && text[at] !== ">") {
    const name = nameAt(text, at).toLowerCase();
    if (!name) {
      at++;
      continue;
    }
    const start = at;
    at += name.length;
    const sign = /\s*=\s*/y;
    sign.lastIndex = at;
    if (!sign.test(text)) {
      found[name] = { start, from: at, to: at, value: "" };
      continue;
    }
    at = sign.lastIndex;
    const quote = `"'`.includes(text[at]) ? text[at] : "";
    const to = quote ? find(text, quote, at + 1) : at + /^[^\s>]*/.exec(text.slice(at))[0].length;
    found[name] = { start, from: at + quote.length, to, value: text.slice(at + quote.length, to), quote };
    at = to + quote.length;
  }
  return { found, end: Math.min(at + 1, text.length) };
}

/** `p.big#top > img` as steps, with how much it counts. */
function selector(source) {
  const steps = [];
  let rank = 0;
  let child = false;
  for (const word of source.replaceAll(">", " > ").split(/\s+/).filter(Boolean)) {
    if (word === ">") {
      child = true;
      continue;
    }
    const tag = nameAt(word, 0).toLowerCase();
    const classes = [...word.matchAll(/\.([\w-]+)/g)].map((match) => match[1]);
    const id = word.match(/#([\w-]+)/)?.[1] ?? "";
    rank += (tag ? 1 : 0) + classes.length * 100 + (id ? 10_000 : 0);
    steps.push({ tag, classes, id, child });
    child = false;
  }
  return { steps, rank };
}

/** `name: value` pairs, with their places in the whole text, where `css` starts at `base`. */
function declarations(css, base) {
  const out = [];
  let at = 0;
  for (const part of css.split(";")) {
    const colon = part.indexOf(":");
    if (colon > 0) {
      const lead = part.length - part.trimStart().length;
      const raw = part.slice(colon + 1);
      const from = base + at + colon + 1 + (raw.length - raw.trimStart().length);
      const value = raw.trim();
      out.push({ name: part.slice(0, colon).trim().toLowerCase(), value, at: base + at + lead, from, to: from + value.length });
    }
    at += part.length + 1;
  }
  return out;
}

function rulesOf(text, { from, to }) {
  // comments become spaces, so that every place stays the same
  const css = text.slice(from, to).replace(/\/\*[\s\S]*?(\*\/|$)/g, (comment) => comment.replace(/\S/g, " "));
  const out = [];
  let at = 0;
  while (at < css.length) {
    const open = css.indexOf("{", at);
    if (open < 0) break;
    const close = find(css, "}", open);
    const head = css.slice(at, open);
    out.push({
      at: from + at + (head.length - head.trimStart().length),
      open: from + open,
      close: from + close,
      selectors: head.split(",").map(selector),
      body: declarations(css.slice(open + 1, close), from + open + 1),
    });
    at = close + 1;
  }
  return out;
}

function suits(step, node) {
  return (!step.tag || step.tag === node.tag) && (!step.id || step.id === node.id) && step.classes.every((name) => node.classes.includes(name));
}

function leads(steps, n, node) {
  if (!suits(steps[n - 1], node)) return false;
  if (n === 1) return true;
  for (let up = node.parent; up; up = up.parent) {
    if (leads(steps, n - 1, up)) return true;
    if (steps[n - 1].child) return false;
  }
  return false;
}

/** How much a rule counts for a node, or -1 when it isn't about it. */
const weight = (rule, node) => Math.max(-1, ...rule.selectors.filter(({ steps }) => steps.length && leads(steps, steps.length, node)).map(({ rank }) => rank));

/** The elements and the CSS rules of a template. The first element is the body, whether it is written or not. */
export function parse(text) {
  const body = { tag: "body", id: "", classes: [], parent: null, depth: 0, words: "", attributes: {}, at: -1 };
  const nodes = [body];
  const styles = [];
  const open = [body];
  let at = 0;
  while (at < text.length) {
    if (text.startsWith("{{", at)) {
      const end = find(text, "}}", at) + 2;
      const tag = text.slice(at, end);
      if (!/^\{\{\s*[#^/!]/.test(tag)) open.at(-1).words += tag;
      at = end;
      continue;
    }
    if (text.startsWith("<!--", at)) {
      at = find(text, "-->", at) + 3;
      continue;
    }
    if (text[at] !== "<") {
      open.at(-1).words += text[at++];
      continue;
    }
    const closing = text[at + 1] === "/";
    const tag = nameAt(text, at + 1 + closing).toLowerCase();
    if (!tag) {
      at++;
      continue;
    }
    if (closing) {
      const end = Math.min(find(text, ">", at) + 1, text.length);
      const last = open.at(-1);
      if (last.tag === tag && last !== body) {
        Object.assign(last, { close: at, end });
        open.pop();
      }
      at = end;
      continue;
    }
    const { found, end } = attributes(text, at + 1 + tag.length);
    if (tag === "style") {
      const to = find(text, "</style", end);
      styles.push({ at, from: end, to });
      at = Math.min(find(text, ">", to) + 1, text.length);
      continue;
    }
    // what a section adds to a class counts as there
    const classes = (found.class?.value ?? "").replace(/\{\{[^}]*\}\}/g, " ").split(/\s+/).filter(Boolean);
    const node = tag === "body" ? body : { tag, parent: open.at(-1), depth: open.length, words: "" };
    Object.assign(node, { at, inner: end, close: end, end, attributes: found, id: found.id?.value.trim() ?? "", classes });
    if (tag !== "body") {
      nodes.push(node);
      if (tag !== "img") open.push(node);
    }
    at = end;
  }
  for (const node of nodes) node.words = node.words.replace(/\s+/g, " ").trim();
  return { text, nodes, styles, rules: styles.flatMap((style) => rulesOf(text, style)) };
}

/** The text with a number on each element, which is how the engine says where it drew it. */
export function marked({ text, nodes }) {
  let out = text;
  for (let i = nodes.length - 1; i > 0; i--) {
    const at = nodes[i].at + 1 + nodes[i].tag.length;
    out = `${out.slice(0, at)} data-at="${i}"${out.slice(at)}`;
  }
  return out;
}

const key = (name) => (name === "background-color" ? "background" : name);

/** The properties a node is given, each with the declaration that wins. `inset` counts as its four sides. */
function given({ rules }, node) {
  const all = rules
    .map((rule, order) => ({ rule, order, rank: weight(rule, node) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .flatMap(({ rule, order, rank }) => rule.body.map((declaration) => ({ ...declaration, rule, order, rank })));
  const style = node.attributes.style;
  if (style) all.push(...declarations(style.value, style.from).map((declaration) => ({ ...declaration, rank: Infinity, order: Infinity })));
  const out = {};
  for (const declaration of all) {
    if (declaration.name === "inset") {
      const [top, right = top, bottom = top, left = right] = declaration.value.split(/\s+/);
      [top, right, bottom, left].forEach((value, i) => (out[SIDES[i]] = { ...declaration, value, part: true }));
    } else out[key(declaration.name)] = declaration;
  }
  return out;
}

/** What a property comes to on a node: its own value, an inherited one, or the default. "" when there is none. */
export function valueOf(model, node, name) {
  for (let at = node; at; at = at.parent) {
    const own = given(model, at)[name];
    if (own) return own.value;
    if (name === "font-weight" && /^h[1-6]$/.test(at.tag)) return "700";
    if (!INHERITED.has(name)) break;
  }
  return DEFAULTS[name] ?? "";
}

const splice = (text, from, to, put) => text.slice(0, from) + put + text.slice(to);

/** Adds a declaration at the end of what is between `from` and `to`. */
function append(text, from, to, declaration) {
  const body = text.slice(from, to).trimEnd();
  // a comment at the end isn't a declaration that lacks its semicolon
  const last = body.replace(/\/\*[\s\S]*?\*\//g, "").trimEnd();
  const lead = last && !last.endsWith(";") ? ";" : "";
  return splice(text, from + body.length, from + body.length, `${lead} ${declaration}`);
}

/** Adds a rule at the end of the CSS. */
function addRule(text, { styles }, rule) {
  if (!styles.length) return `<style>\n  ${rule}\n</style>\n${text}`;
  const { from, to } = styles.at(-1);
  const end = from + text.slice(from, to).trimEnd().length;
  return splice(text, end, end, `\n  ${rule}`);
}

/** Sets a property of one node, where it is already written if nothing else would change, or else as near as it can. */
export function set(model, node, name, value) {
  const { text, rules, nodes } = model;
  const own = given(model, node)[name];
  const only = (rule) => nodes.every((other) => other === node || weight(rule, other) < 0);
  if (own && !own.part && (!own.rule || only(own.rule))) return splice(text, own.from, own.to, value);
  const declaration = `${name}: ${value}`;
  // a rule of this node alone, that wins over whoever sets it now
  const host = rules
    .map((rule, order) => ({ rule, order, rank: weight(rule, node) }))
    .filter(({ rule, order, rank }) => rank >= 0 && only(rule) && (!own || rank > own.rank || (rank === own.rank && order >= own.order)))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .at(-1);
  if (host) return append(text, host.rule.open + 1, host.rule.close, declaration);
  if (node.at < 0) return addRule(text, model, `body { ${declaration} }`);
  const style = node.attributes.style;
  if (style?.quote) return append(text, style.from, style.to, declaration);
  const at = node.at + 1 + node.tag.length;
  return splice(text, at, at, ` style="${declaration}"`);
}

/** Takes a property away from a node, unless other nodes would lose it too. */
export function unset(model, node, name) {
  const own = given(model, node)[name];
  if (!own || own.part || (own.rule && model.nodes.some((other) => other !== node && weight(own.rule, other) >= 0))) return model.text;
  let { at, to } = own;
  while (/[\s;]/.test(model.text[to] ?? "") && model.text[to] !== "\n") to++;
  return splice(model.text, at, to, "");
}

/** Removes a node with what is in it, the section that only wrapped it, and the CSS that nothing else uses. */
export function remove(model, node) {
  const { text, nodes, rules } = model;
  let { at, end } = node;
  for (;;) {
    const before = text.slice(0, at).match(/\{\{\s*[#^]\s*([\w.]+)\s*\}\}\s*$/);
    const after = text.slice(end).match(/^\s*\{\{\s*\/\s*([\w.]+)\s*\}\}/);
    if (!before || before[1] !== after?.[1]) break;
    at -= before[0].length;
    end += after[0].length;
  }
  const gone = (other) => other.at >= node.at && other.end <= node.end;
  const cuts = [[at, end]];
  for (const rule of rules) {
    const about = nodes.filter((other) => weight(rule, other) >= 0);
    if (about.length && about.every(gone)) cuts.push([rule.at, rule.close + 1]);
  }
  let out = text;
  for (let [from, to] of cuts.sort((a, b) => b[0] - a[0])) {
    // the whole line, when nothing else is on it
    const start = out.lastIndexOf("\n", from - 1) + 1;
    const stop = find(out, "\n", to);
    if (!out.slice(start, from).trim() && !out.slice(to, stop).trim()) [from, to] = [start, Math.min(stop + 1, out.length)];
    out = splice(out, from, to, "");
  }
  return out;
}

const named = (name) => ({ html: (as) => `{{#${name}}}<p class="${as}">{{${name}}}</p>{{/${name}}}`, css: "font-size: 32px" });

/** What can be added, by name. */
export const PIECES = {
  title: { label: "Title", html: (as) => `<h1 class="${as}">{{title}}</h1>`, css: "font-size: 64px; line-height: 1.1; line-clamp: 3; --min-font-size: 36px" },
  cover: { label: "Photo", as: "photo", html: (as) => `{{#cover}}<img class="${as}" src="{{cover}}">{{/cover}}`, css: "width: 400px; height: 300px; --dither: 4px" },
  logo: { label: "Logo", html: (as) => `{{#logo}}<img class="${as}" src="{{logo}}">{{/logo}}`, css: "height: 64px" },
  site: { label: "Site name", ...named("site") },
  author: { label: "Author", ...named("author") },
  avatar: { label: "Author's photo", html: (as) => `{{#avatar}}<img class="${as}" src="{{avatar}}">{{/avatar}}`, css: "width: 72px; height: 72px; border-radius: 50%" },
  date: { label: "Date", ...named("date") },
  category: { label: "Category", ...named("category") },
  excerpt: { label: "Excerpt", ...named("excerpt"), css: "font-size: 32px; line-clamp: 3" },
  box: { label: "Box", html: (as) => `<div class="${as}"></div>`, css: "width: 300px; height: 12px; background: var(--accent)" },
  fade: { label: "Fade", html: (as) => `<div class="${as}"></div>`, css: "position: absolute; inset: 0; background: linear-gradient(to top, var(--background), transparent); --dither: 4px" },
  wall: { label: "Photo wall", html: () => `<hemog-wall shape="portrait"></hemog-wall>` },
};

/** Adds a piece after `node`, or inside it when it is a box without words. */
export function add(model, kind, node) {
  const { text, nodes, styles } = model;
  const piece = PIECES[kind];
  const taken = new Set(nodes.flatMap(({ classes }) => classes).concat(model.rules.flatMap(({ selectors }) => selectors.flatMap(({ steps }) => steps.flatMap(({ classes }) => classes)))));
  let as = piece.as ?? kind;
  for (let n = 2; taken.has(as); n++) as = `${piece.as ?? kind}${n}`;
  const line = piece.html(as);
  let out;
  if (kind === "wall") {
    // behind everything, and nowhere but right inside the body
    const at = nodes[0].inner ?? (styles.length ? Math.min(find(text, ">", styles.at(-1).to) + 1, text.length) : 0);
    out = splice(text, at, at, `\n${line}`);
  } else if (!node || node.at < 0) {
    const close = text.search(/\s*<\/body\s*>/i);
    out = close < 0 ? `${text.trimEnd()}\n${line}\n` : splice(text, close, close, `\n${line}`);
  } else {
    const indent = text.slice(text.lastIndexOf("\n", node.at - 1) + 1).match(/^[ \t]*/)[0];
    const inside = !["img", "hemog-wall"].includes(node.tag) && !node.words;
    if (inside) {
      const end = node.inner + text.slice(node.inner, node.close).trimEnd().length;
      out = splice(text, end, node.close, `\n${indent}  ${line}\n${indent}`);
    } else {
      // past the end of the section it may be in
      const rest = text.slice(node.end).match(/^(\{\{\s*\/[^}]*\}\})*/)[0].length;
      out = splice(text, node.end + rest, node.end + rest, `\n${indent}${line}`);
    }
  }
  return piece.css ? addRule(out, parse(out), `.${as} { ${piece.css} }`) : out;
}

const NAMES = Object.fromEntries(Object.entries(PIECES).map(([name, { label }]) => [name, label]));

/** What to call a node, and what it shows. */
export function describe(node) {
  if (node.tag === "body") return { label: "Card", detail: "" };
  if (node.tag === "hemog-wall") return { label: "Photo wall", detail: "" };
  const shown = node.tag === "img" ? (node.attributes.src?.value ?? "") : node.words;
  const name = shown.match(/^\{\{\s*([\w.]+)\s*\}\}$/)?.[1];
  const own = node.classes[0] ?? node.id;
  if (name) return { label: NAMES[name] ?? name, detail: `{{${name}}}` };
  if (shown) return { label: node.tag === "img" ? "Image" : "Text", detail: shown };
  return { label: own ? own[0].toUpperCase() + own.slice(1) : "Box", detail: node.tag };
}

export const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** The lines a node is about: its own, and those of the rules that style it alone or with others. */
export function linesOf(model, node) {
  const out = new Set();
  const cover = (from, to) => {
    for (let line = lineOf(model.text, from); line <= lineOf(model.text, to); line++) out.add(line);
  };
  if (node.at >= 0) cover(node.at, node.inner - 1);
  for (const rule of model.rules) if (weight(rule, node) >= 0) cover(rule.at, rule.close);
  return out;
}

/** The node whose tag, or whose own rule, is at a place in the text. */
export function nodeAt(model, at) {
  const rule = model.rules.find((rule) => rule.at <= at && at <= rule.close + 1);
  if (rule) return model.nodes.find((node) => weight(rule, node) >= 0);
  return model.nodes.filter((node) => node.at >= 0 && node.at <= at && at <= node.end).at(-1);
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}

function nearest(word, words) {
  const [best] = words.map((other) => ({ other, far: distance(word, other) })).sort((a, b) => a.far - b.far);
  // two letters swapped are two changes; a word as short as <b> could mean anything
  return word.length > 2 && best.far <= 2 ? best.other : undefined;
}

/** Where an error of the engine is in the text, when it can be told, and what was probably meant. */
export function locate(model, message) {
  const { text, rules, nodes } = model;
  const all = [...rules.flatMap(({ body }) => body), ...nodes.flatMap(({ attributes: { style } = {} }) => (style ? declarations(style.value, style.from) : []))];
  const property = message.match(/unsupported CSS property: ([\w-]+)/)?.[1];
  if (property) {
    const found = all.find(({ name }) => name === property);
    return found && { from: found.at, to: found.at + property.length, meant: nearest(property, PROPERTIES) };
  }
  const element = message.match(/unsupported element: <([\w-]+)/)?.[1];
  if (element) {
    const from = text.search(new RegExp(`<${element}\\b`, "i"));
    return from < 0 ? undefined : { from: from + 1, to: from + 1 + element.length, meant: nearest(element, ELEMENTS) };
  }
  // the engine names the property, the tag or the placeholder it stopped at
  const pair = message.replace(/^unsupported value: /, "").match(/([\w-]+): (\S.*?)(?: (?:should|is not)\b|:|$)/);
  const found = pair && all.find(({ name, value }) => name === pair[1] && value.toLowerCase().replace(/\s+/g, " ").startsWith(pair[2].split(",")[0]));
  if (found) return { from: found.from, to: found.to };
  const named = message.match(/^([\w-]+)[: ]/)?.[1];
  const other = all.find(({ name, value }) => name === named || value.startsWith(`${named}(`));
  if (other) return { from: other.at, to: other.to };
  for (const [piece] of message.matchAll(/\{\{[^{}]+\}\}|<\/?[\w-]+|"[^"]+"/g)) {
    const from = text.lastIndexOf(piece.replaceAll('"', ""));
    if (from >= 0) return { from, to: from + piece.replaceAll('"', "").length };
  }
  return undefined;
}
