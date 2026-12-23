// What can change about the chosen element.
import type { ComponentChildren } from "preact";
import { useId, useState } from "preact/hooks";
import { apply, change, chosenNode, copy, drop, step } from "./actions.ts";
import { type Node, describe, isFree, isInline, lift, settle, valueOf } from "./model.ts";
import { boxes, state } from "./store.ts";

type Pairs = Record<string, string | null>;
const now = (name: string) => valueOf(state.model, chosenNode(), name);

const Section = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <fieldset>
    <legend>{title}</legend>
    {/* Chrome rebuilds a fieldset that gets another child, and a slider being dragged is let go */}
    <div class="rows">{children}</div>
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

interface SliderProps { label: string; control: string; value: number; min: number; max: number; step?: number; says: string; put: (value: number) => void }
const Slider = ({ label, control, value, min, max, step = 1, says, put }: SliderProps) => (
  <label class="field">
    <span class="pair">
      {label}
      <b>{says}</b>
    </span>
    <input type="range" data-control={control} min={Math.min(min, value)} max={Math.max(max, value)} step={step} value={value} onInput={({ currentTarget }) => put(+currentTarget.value)} />
  </label>
);

interface RangeProps { label: string; name: string; min: number; max: number; step?: number; unit?: string; start?: number; empty?: string; here?: number }
function Range({ label, name, min, max, step = 1, unit = "px", start = min, empty = "", here }: RangeProps) {
  const value = parseFloat(now(name));
  const says = Number.isNaN(value) ? empty : `${+value.toFixed(2)}${unit}`;
  return <Slider label={label} control={name} min={min} max={max} step={step} value={Number.isNaN(value) ? start : value} says={here && here < Math.round(value) ? `${says}, here ${here}px` : says} put={(value) => apply({ [name]: `${value}${unit}` })} />;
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

interface ColorProps { label: string; name: string; none?: boolean; value?: string; put?: (value: string) => void }
function Color({ label, name, none = false, value = now(name), put: send = (value) => apply({ [name]: value }) }: ColorProps) {
  const swatches = [...BRAND.map((id) => [`Your ${id} color`, `var(--${id})`, state.content[id]]), ["White", "white", "#fff"], ["Black", "black", "#000"]];
  const swatch = (title: string, put: string, shade?: string) => <button type="button" title={title} aria-label={title} data-control={`${name} ${title}`} class={shade ? "" : "none"} style={shade && { background: shade }} aria-pressed={value === put} onClick={() => send(put)} />;
  return (
    <Group label={label} class="colors">
      {none && swatch("None", "transparent")}
      {swatches.map(([title, put, shade]) => swatch(title, put, shade))}
      <input type="color" title="Any color" aria-label="Any color" data-control={`${name} any`} value={hexOf(value)} onInput={({ currentTarget }) => send(currentTarget.value)} />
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

/** Which part of a picture stays when it doesn't fit its box. */
function Keep() {
  const words: Record<string, number> = { left: 0, top: 0, center: 50, right: 100, bottom: 100 };
  const [first = "50%", second] = now("object-position").split(/\s+/);
  // `top` alone is about the other direction
  const up = /^(top|bottom)$/.test(first);
  const part = (value = "50%") => words[value] ?? parseFloat(value);
  const [x, y] = up ? [part(second), part(first)] : [part(first), part(second)];
  const keep = (x: number, y: number) => apply({ "object-position": x === 50 && y === 50 ? null : `${x}% ${y}%` });
  const says = (n: number, low: string, high: string) => (n === 50 ? "the middle" : n === 0 ? low : n === 100 ? high : `${n}%`);
  return (
    <>
      <Slider label="Keeps, across" control="keep x" min={0} max={100} value={x} says={says(x, "the left", "the right")} put={(x) => keep(x, y)} />
      <Slider label="Keeps, up and down" control="keep y" min={0} max={100} value={y} says={says(y, "the top", "the bottom")} put={(y) => keep(x, y)} />
    </>
  );
}

/** A few words of a line that look different. */
function Words() {
  const heavy = ["700", "bold"].includes(now("font-weight"));
  return (
    <Section title="These words">
      <Color label="Color" name="color" />
      <Choice label="Weight" options={[["Regular", { "font-weight": "400" }, !heavy], ["Bold", { "font-weight": "700" }, heavy]]} />
      <Pick label="Letters" name="text-transform" options={[["As written", "none"], ["CAPITALS", "uppercase"]]} />
    </Section>
  );
}

function Text() {
  const spacing = now("letter-spacing");
  const apart = spacing.endsWith("em") ? parseFloat(spacing) : (parseFloat(spacing) || 0) / parseFloat(now("font-size"));
  const clamp = now("line-clamp");
  const size = parseFloat(now("font-size"));
  const heavy = ["700", "bold"].includes(now("font-weight"));
  return (
    <Section title="Text">
      <Range label="Size" name="font-size" min={12} max={160} here={state.places.find(({ mark }) => +mark === state.chosen)?.size} />
      <Choice label="Lines at most" options={[["Any", { "line-clamp": null }, !clamp], ...["1", "2", "3", "4"].map((n): Option => [n, { "line-clamp": n }, clamp === n])]} />
      <Range label="Shrinks down to" name="--min-font-size" min={12} max={160} start={size} empty="never" />
      <Range label="Line spacing" name="line-height" min={0.9} max={1.8} step={0.05} unit="" />
      <Slider label="Between letters" control="letter-spacing" min={-0.1} max={0.5} step={0.005} value={apart} says={apart ? `${+(apart * 100).toFixed(1)}%` : "as the font has it"} put={(n) => apply({ "letter-spacing": n ? `${+n.toFixed(3)}em` : null })} />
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

/** The words of a value; what is in parentheses stays with the name before it. */
const wordsOf = (value: string) => value.match(/[^\s(]+(\([^)]*\))?/g) ?? [];

function Motif() {
  const [motif = "none", apart = "", ...rest] = wordsOf(now("--pattern"));
  const color = rest.pop() ?? "var(--accent)";
  const size = parseFloat(apart) || 32;
  // what the engine takes when it isn't told
  const thick = parseFloat(rest[0] ?? "") || (motif === "dots" ? Math.max(2, Math.round(size / 6)) : 2);
  const print = (motif: string, size: number, thick: number | undefined, color: string) => apply({ "--pattern": [motif, `${size}px`, ...(thick && motif !== "checks" ? [`${thick}px`] : []), color].join(" ") });
  const none: Option = ["None", { "--pattern": null }, motif === "none"];
  return (
    <>
      <Choice label="Pattern" options={[none, ...["dots", "grid", "lines", "checks", "crosses"].map((name): Option => [name[0].toUpperCase() + name.slice(1), () => print(name, size, undefined, color), motif === name])]} />
      {motif !== "none" && (
        <>
          <Slider label="Apart" control="pattern size" min={8} max={160} value={size} says={`${size}px`} put={(size) => print(motif, size, rest.length ? thick : undefined, color)} />
          {motif !== "checks" && <Slider label="Thickness" control="pattern thick" min={1} max={40} value={thick} says={`${thick}px`} put={(thick) => print(motif, size, thick, color)} />}
          <Color label="Pattern color" name="--pattern" value={color} put={(color) => print(motif, size, rest.length ? thick : undefined, color)} />
        </>
      )}
    </>
  );
}

function Edges() {
  const [width, , edge = "var(--text)"] = wordsOf(now("border"));
  const thick = parseFloat(width ?? "") || 0;
  const border = (thick: number, color: string) => apply({ border: thick ? `${thick}px solid ${color}` : null });
  const shadow = wordsOf(now("box-shadow"));
  const color = shadow.pop() ?? "none";
  const [x = 0, y = 0, blur = 0, spread = 0] = shadow.map(parseFloat);
  const cast = (x: number, y: number, blur: number, color: string) => apply({ "box-shadow": [x, y, blur, ...(spread ? [spread] : [])].map((n) => (n ? `${n}px` : "0")).concat(color).join(" ") });
  const some = color !== "none";
  return (
    <Section title="Border and shadow">
      <Slider label="Border" control="border" min={0} max={40} value={thick} says={thick ? `${thick}px` : "none"} put={(n) => border(n, edge)} />
      {thick > 0 && <Color label="Border color" name="border" value={edge} put={(color) => border(thick, color)} />}
      <Choice label="Shadow" options={[["None", { "box-shadow": null }, !some], ["Soft", { "box-shadow": "0 20px 60px rgba(0, 0, 0, 0.5)" }, some && blur > 0], ["Hard", { "box-shadow": "12px 12px 0 var(--accent)" }, some && !blur]]} />
      {some && (
        <>
          <Slider label="Shadow to the right" control="shadow x" min={-60} max={60} value={x} says={`${x}px`} put={(x) => cast(x, y, blur, color)} />
          <Slider label="Shadow down" control="shadow y" min={-60} max={60} value={y} says={`${y}px`} put={(y) => cast(x, y, blur, color)} />
          <Slider label="Softness" control="shadow blur" min={0} max={120} value={blur} says={`${blur}px`} put={(blur) => cast(x, y, blur, color)} />
          <Color label="Shadow color" name="box-shadow" value={color} put={(color) => cast(x, y, blur, color)} />
        </>
      )}
    </Section>
  );
}

function Turn() {
  const value = now("transform");
  const read = (name: string) => parseFloat(value.match(new RegExp(`${name}\\(\\s*(-?[\\d.]+)`, "i"))?.[1] ?? "0");
  const [around, side, back, far] = [read("rotateZ?"), read("rotateY"), read("rotateX"), read("perspective") || 1000];
  const turn = (around: number, side: number, back: number, far: number) => {
    const steps = [side || back ? `perspective(${far}px)` : "", back ? `rotateX(${back}deg)` : "", side ? `rotateY(${side}deg)` : "", around ? `rotate(${around}deg)` : ""];
    apply({ transform: steps.filter(Boolean).join(" ") || null });
  };
  return (
    <Section title="Turn">
      <Slider label="Rotate" control="rotate" min={-180} max={180} value={around} says={`${around}°`} put={(n) => turn(n, side, back, far)} />
      <Slider label="Turn sideways" control="rotateY" min={-70} max={70} value={side} says={`${side}°`} put={(n) => turn(around, n, back, far)} />
      <Slider label="Lean back" control="rotateX" min={-70} max={70} value={back} says={`${back}°`} put={(n) => turn(around, side, n, far)} />
      {(side !== 0 || back !== 0) && <Slider label="Seen from" control="perspective" min={400} max={2400} step={50} value={far} says={`${far}px`} put={(n) => turn(around, side, back, n)} />}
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
            {!wall && !isInline(node) && [act("↑", "Move up", () => step(-1)), act("↓", "Move down", () => step(1)), act("Duplicate", "Duplicate", copy)]}
            {act("Remove", "Remove", drop)}
          </div>
        )}
      </div>
      {isInline(node) ? <Words /> : wall ? (
        <Wall node={node} />
      ) : (
        <>
          {image && <Section title="Picture"><Keep /><Dots /></Section>}
          {node.words && <Text />}
          {!node.words && !image && <Inside />}
          {!image && (
            <Section title="Background">
              <Color label="Color" name="background" none={node.tag !== "body"} />
              {gradient && [<p class="hint">Now a gradient: change its colors in the code.</p>, <Dots ink={false} />]}
              <Motif />
            </Section>
          )}
          {node.parent && <Placement node={node} />}
          <Edges />
          {node.parent && <Turn />}
        </>
      )}
    </div>
  );
}
