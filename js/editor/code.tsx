// The template as text, with the lines of what is chosen.
import { useLayoutEffect, useRef } from "preact/hooks";
import { choose, chosenNode, type } from "./actions.ts";
import { lineOf, linesOf, locate, nodeAt } from "./model.ts";
import { state, update } from "./store.ts";

/** The text in pieces of one kind each. */
function* tokens(text: string): Generator<[kind: string, piece: string]> {
  const all = /(<!--[\s\S]*?(?:-->|$))|(\{\{[^}]*(?:\}\}|$))|(<style\b[^>]*>)([\s\S]*?)(?=<\/style|$)|(<\/?[\w-]+)|([^<{]+|[<{])/gi;
  const css = /(\/\*[\s\S]*?(?:\*\/|$))|([\w-]+)(\s*:)([^;}]*)|([^{}/;]+(?=\{))|([\s\S])/g;
  for (const [, note, slot, style, rules, tag, rest] of text.matchAll(all)) {
    if (note) yield ["note", note];
    if (slot) yield ["slot", slot];
    if (tag) yield ["tag", tag];
    if (rest) yield ["", rest];
    if (!style) continue;
    yield ["tag", style];
    for (const [, note, name, colon, value, selector, other] of rules.matchAll(css)) {
      if (note) yield ["note", note];
      if (selector) yield ["tag", selector];
      if (other) yield ["", other];
      if (name) {
        yield ["name", name];
        yield ["", colon];
        yield ["value", value];
      }
    }
  }
}

function Paint() {
  const { model, error, broken } = state;
  const lines: [string, string][][] = [[]];
  for (const [kind, text] of tokens(model.text)) {
    for (const [i, part] of text.split("\n").entries()) {
      if (i) lines.push([]);
      if (part) lines.at(-1)!.push([kind, part]);
    }
  }
  const on = linesOf(model, chosenNode());
  const place = broken ? locate(model, error) : undefined;
  const bad = place && lineOf(model.text, place.from);
  return (
    <pre id="paint" aria-hidden="true">
      {lines.map((line, i) => <div class={i + 1 === bad ? "bad" : on.has(i + 1) ? "on" : ""}>{line.map(([kind, part]) => (kind ? <i class={kind}>{part}</i> : part))}</div>)}
    </pre>
  );
}

/** Scrolls to a line, unless it is in sight. */
function toLine(line: number) {
  const sheet = document.getElementById("sheet");
  const at = document.getElementById("paint")?.children[line - 1] as HTMLElement | undefined;
  if (!sheet || !at) return;
  const top = at.offsetTop - sheet.offsetTop;
  if (top < sheet.scrollTop || top + at.offsetHeight > sheet.scrollTop + sheet.clientHeight) sheet.scrollTop = top - sheet.clientHeight / 3;
}

export function openCode(code: boolean) {
  sessionStorage.setItem("hemog-code", code ? "1" : "");
  update({ code, reveal: {} });
}

/** Opens the code on a part of it. */
export function select({ from, to }: { from: number; to: number }) {
  openCode(true);
  const field = document.querySelector<HTMLTextAreaElement>("#template")!;
  field.focus({ preventScroll: true });
  field.setSelectionRange(from, to);
  toLine(lineOf(state.model.text, from));
}

function Field() {
  const leaving = useRef(false);
  return (
    <textarea
      id="template"
      aria-label="Template, in HTML and CSS"
      aria-describedby="tab-hint"
      spellcheck={false}
      autocomplete="off"
      autocapitalize="off"
      value={state.model.text}
      onInput={({ currentTarget }) => type(currentTarget.value)}
      onClick={({ currentTarget: { selectionStart, selectionEnd } }) => {
        const node = selectionStart === selectionEnd && nodeAt(state.model, selectionStart);
        if (node) choose(state.model.nodes.indexOf(node), { reveal: false });
      }}
      onKeyDown={(event) => {
        const field = event.currentTarget;
        if (event.key === "Tab" && !leaving.current && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
          event.preventDefault();
          field.setRangeText("  ", field.selectionStart, field.selectionEnd, "end");
          type(field.value);
        }
        leaving.current = event.key === "Escape" || (leaving.current && event.key === "Shift");
      }}
      onBlur={() => (leaving.current = false)}
    />
  );
}

export function Code() {
  const { model, code, reveal } = state;
  const first = Math.min(...linesOf(model, chosenNode()));
  useLayoutEffect(() => toLine(first), [reveal]);
  return (
    <section id="code" aria-label="Code">
      <div id="bar">
        <button type="button" id="toggle" aria-expanded={code} aria-controls="sheet" onClick={() => openCode(!code)}>Code</button>
        <span id="brief" class="hint">{Number.isFinite(first) ? model.text.split("\n")[first - 1].trim() : ""}</span>
        <button type="button" id="help" onClick={() => document.querySelector<HTMLDialogElement>("#guide")!.showModal()}>What can I write?</button>
      </div>
      {code && (
        <div id="sheet">
          <div id="text-wrap">
            <Paint />
            <Field />
          </div>
        </div>
      )}
      <p id="tab-hint" class="hidden">Tab inserts two spaces. To leave the field, press Escape, then Tab.</p>
    </section>
  );
}
