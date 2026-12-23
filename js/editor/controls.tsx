// What can change about the chosen element.
import type { ComponentChildren } from "preact";
import { useId, useState } from "preact/hooks";
import { apply, change, chosenNode, copy, drop, step } from "./actions.ts";
import { type Node, describe, isFree, lift, settle, valueOf } from "./model.ts";
import { boxes, state } from "./store.ts";

type Pairs = Record<string, string | null>;
const now = (name: string) => valueOf(state.model, chosenNode(), name);

const Section = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <fieldset>
    <legend>{title}</legend>
    {children}
  </fieldset>
);

function Group({ label, class: kind, children }: { label: string; class: string; children: ComponentChildren }) {
  const id = useId();
  return (
    <div class="field">
      <span id={id}>{label}</span>
      <div class={kind} role="group" aria-labelledby={id}>{children}</div>
    </div>
  );
}

interface RangeProps { label: string; name: string; min: number; max: number; step?: number; unit?: string; start?: number; empty?: string; here?: number }
function Range({ label, name, min, max, step = 1, unit = "px", start = min, empty = "", here }: RangeProps) {
  const value = parseFloat(now(name));
  const says = Number.isNaN(value) ? empty : `${+value.toFixed(2)}${unit}`;
  return (
    <label class="field">
      <span class="pair">
        {label}
        <b>{here && here < Math.round(value) ? `${says}, here ${here}px` : says}</b>
      </span>
      <input type="range" data-control={name} min={Math.min(min, value || min)} max={Math.max(max, value || max)} step={step} value={Number.isNaN(value) ? start : value} onInput={({ currentTarget }) => apply({ [name]: `${+currentTarget.value}${unit}` })} />
    </label>
  );
}

/** Buttons of which one is on: a label, the properties it sets or what it does, and whether it is the one. */
type Option = [label: string, does: Pairs | (() => void), on: boolean];
const Choice = ({ label, options }: { label: string; options: Option[] }) => (
  <Group label={label} class="seg">
    {options.map(([text, does, on]) => (
      <button type="button" data-control={`${label} ${text}`} aria-pressed={on} onClick={() => (typeof does === "function" ? does() : apply(does))}>{text}</button>
    ))}
  </Group>
);
const Pick = ({ label, name, options }: { label: string; name: string; options: [string, string][] }) => <Choice label={label} options={options.map(([text, value]) => [text, { [name]: value }, now(name) === value])} />;

/** A length to type: a number of pixels, a percentage where it can be one, or nothing for `auto`. */
function Size({ label, value, percent = false, put }: { label: string; value: string; percent?: boolean; put: (value: string) => void }) {
  // what is being typed isn't a length at every letter
  const [typed, setTyped] = useState<string>();
  const send = (text: string) => {
    setTyped(text);
    if (!text.trim()) return put("auto");
    const [, number, unit] = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*(px|%)?$/) ?? [];
    if (number && (unit !== "%" || percent)) put(`${number}${unit ?? "px"}`);
  };
  return (
    <label class="field">
      {label}
      <input
        data-control={label}
        inputMode="decimal"
        autocomplete="off"
        placeholder="auto"
        value={typed ?? (value === "auto" ? "" : value.replace(/px$/, ""))}
        onInput={({ currentTarget }) => send(currentTarget.value)}
        onBlur={() => setTyped(undefined)}
        onKeyDown={(event) => {
          const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
          if (!by) return;
          event.preventDefault();
          const text = event.currentTarget.value.trim() || "0";
          send(text.replace(/^-?\d+(\.\d+)?/, (number) => String(+(+number + by * (event.shiftKey ? 10 : 1)).toFixed(2))));
        }}
      />
    </label>
  );
}

/** One of the lengths of `margin`. */
function Margin({ label, side }: { label: string; side: number }) {
  const [top, right = top, bottom = top, left = right] = now("margin").split(/\s+/);
  const all = [top, right, bottom, left];
  return <Size label={label} value={all[side] === "0" ? "" : all[side]} put={(value) => apply({ margin: all.with(side, value === "auto" ? "0" : value).join(" ") })} />;
}

const BRAND = ["background", "text", "accent"] as const;
function hexOf(value: string) {
  const own = BRAND.find((name) => value === `var(--${name})`);
  if (own) return state.content[own];
  if (/^#[\da-f]{6}/i.test(value)) return value.slice(0, 7);
  if (/^#[\da-f]{3}$/i.test(value)) return value.replace(/[\da-f]/gi, "$&$&");
  return value === "white" ? "#ffffff" : "#000000";
}

function Color({ label, name, none = false }: { label: string; name: string; none?: boolean }) {
  const value = now(name);
  const swatches = [...BRAND.map((id) => [`Your ${id} color`, `var(--${id})`, state.content[id]]), ["White", "white", "#fff"], ["Black", "black", "#000"]];
  const swatch = (title: string, put: string, shade?: string) => <button type="button" title={title} aria-label={title} data-control={`${name} ${title}`} class={shade ? "" : "none"} style={shade && { background: shade }} aria-pressed={value === put} onClick={() => apply({ [name]: put })} />;
  return (
    <Group label={label} class="colors">
      {none && swatch("None", "transparent")}
      {swatches.map(([title, put, shade]) => swatch(title, put, shade))}
      <input type="color" title="Any color" aria-label="Any color" data-control={`${name} any`} value={hexOf(value)} onInput={({ currentTarget }) => apply({ [name]: currentTarget.value })} />
    </Group>
  );
}

/** How a picture is printed, and in what ink. */
function Dots({ ink = true }: { ink?: boolean }) {
  const size = now("--dither");
  const options = [["As it is", "none"], ["Fine", "2px"], ["Dots", "4px"], ["Large", "8px"]];
  return (
    <>
      <Choice label="Print" options={options.map(([label, value]) => [label, { "--dither": value }, size === value || (value === "none" && size === "0")])} />
      {ink && size !== "none" && <Color label="Ink" name="color" />}
    </>
  );
}

function Wall({ node }: { node: Node }) {
  const { shape } = node.attributes;
  const { text } = state.model;
  const at = node.at + 1 + node.tag.length;
  const put = (value: string) => change(shape ? text.slice(0, shape.from) + value + text.slice(shape.to) : `${text.slice(0, at)} shape="${value}"${text.slice(at)}`);
  const options = [["Tall photos", "portrait"], ["Wide photos", "landscape"]];
  return (
    <>
      <Choice label="Shape" options={options.map(([label, value]) => [label, () => put(value), (shape?.value ?? "portrait") === value])} />
      <Dots />
      <p class="hint">The photos of your latest items, always behind the rest.</p>
    </>
  );
}

function Text() {
  const clamp = now("line-clamp");
  const size = parseFloat(now("font-size"));
  const heavy = ["700", "bold"].includes(now("font-weight"));
  return (
    <Section title="Text">
      <Range label="Size" name="font-size" min={12} max={160} here={state.places.find(({ mark }) => +mark === state.chosen)?.size} />
      <Choice label="Lines at most" options={[["Any", { "line-clamp": null }, !clamp], ...["1", "2", "3", "4"].map((n): Option => [n, { "line-clamp": n }, clamp === n])]} />
      {/* only what has a limit of lines needs to shrink */}
      {clamp && <Range label="Shrinks down to" name="--min-font-size" min={12} max={160} start={size} empty="never" />}
      <Range label="Line spacing" name="line-height" min={0.9} max={1.8} step={0.05} unit="" />
      <Color label="Color" name="color" />
      <Choice label="Weight" options={[["Regular", { "font-weight": "400" }, !heavy], ["Bold", { "font-weight": "700" }, heavy]]} />
      <Pick label="Align" name="text-align" options={[["Left", "left"], ["Center", "center"], ["Right", "right"]]} />
      <Pick label="Letters" name="text-transform" options={[["As written", "none"], ["CAPITALS", "uppercase"]]} />
    </Section>
  );
}

function Inside() {
  const flex = now("display") === "flex";
  const column = now("flex-direction") === "column";
  return (
    <Section title="What is inside">
      <Choice label="Goes" options={[["Down", { display: "flex", "flex-direction": "column" }, flex && column], ["Across", { display: "flex", "flex-direction": "row" }, flex && !column], ["One by one", { display: "block" }, !flex]]} />
      {flex && (
        <>
          <Pick label={column ? "Up and down" : "Left and right"} name="justify-content" options={[["Start", "flex-start"], ["Middle", "center"], ["End", "flex-end"], ["Apart", "space-between"]]} />
          <Pick label={column ? "Left and right" : "Up and down"} name="align-items" options={[["Start", "flex-start"], ["Middle", "center"], ["End", "flex-end"], ["Fill", "stretch"]]} />
          <Range label="Space between" name="gap" min={0} max={120} />
        </>
      )}
      {!/\s/.test(now("padding")) && <Range label="Space around" name="padding" min={0} max={160} />}
    </Section>
  );
}

function Placement({ node }: { node: Node }) {
  const { model } = state;
  const loose = isFree(model, node);
  const all = boxes();
  const round = now("border-radius").endsWith("%");
  // without a place on the card there is nothing to keep where it is
  const place = (how: typeof lift, position: string) => () => (all.has(node) ? change(how(model, node, all)) : apply({ position }));
  return (
    <Section title="Size and place">
      <div class="sides">
        <Size label="Width" value={now("width")} percent put={(width) => apply({ width })} />
        <Size label="Height" value={now("height")} percent put={(height) => apply({ height })} />
      </div>
      {!node.words && <Range label="Round corners" name="border-radius" min={0} max={round ? 50 : 100} unit={round ? "%" : "px"} />}
      <Choice label="Place" options={[["Anywhere", place(lift, "absolute"), loose], ["In order", place(settle, "static"), !loose]]} />
      <div class="sides">
        {loose
          ? ["Top", "Right", "Bottom", "Left"].map((side) => <Size label={`From ${side.toLowerCase()}`} value={now(side.toLowerCase()) || "auto"} put={(value) => apply({ [side.toLowerCase()]: value })} />)
          : [<Margin label="Space above" side={0} />, <Margin label="Space below" side={2} />]}
      </div>
    </Section>
  );
}

export function Controls() {
  const node = chosenNode();
  const { label } = describe(node);
  const wall = node.tag === "hemog-wall";
  const image = node.tag === "img";
  const gradient = now("background").startsWith("linear-gradient");
  const act = (text: string, title: string, does: () => void) => <button type="button" title={title} aria-label={title} onClick={does}>{text}</button>;
  return (
    // another element has other fields, even when they look the same
    <div id="design" key={state.chosen}>
      <div class="what">
        <h2>{label}</h2>
        {node.parent && (
          <div class="acts">
            {!wall && [act("↑", "Move up", () => step(-1)), act("↓", "Move down", () => step(1)), act("Duplicate", "Duplicate", copy)]}
            {act("Remove", "Remove", drop)}
          </div>
        )}
      </div>
      {wall ? (
        <Wall node={node} />
      ) : (
        <>
          {image && <Section title="Picture"><Dots /></Section>}
          {node.words && <Text />}
          {!node.words && !image && <Inside />}
          {!image && (
            <Section title="Background">
              <Color label="Color" name="background" none={node.tag !== "body"} />
              {gradient && [<p class="hint">Now a gradient: change its colors in the code.</p>, <Dots ink={false} />]}
            </Section>
          )}
          {node.parent && <Placement node={node} />}
        </>
      )}
    </div>
  );
}
