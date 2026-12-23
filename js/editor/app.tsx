import { useEffect, useRef, useState } from "preact/hooks";
import { STARTS, change, keepMine, live, openStarts, redo, save, startFrom, takeFile, undo } from "./actions.ts";
import { Card } from "./card.tsx";
import { Code, select } from "./code.tsx";
import { Controls } from "./controls.tsx";
import { drawAll, drawOne } from "./drawing.ts";
import { Layers } from "./layers.tsx";
import { lineOf, locate } from "./model.ts";
import { CASES, type Content, full, own, state, update } from "./store.ts";

function Header() {
  const [copied, setCopied] = useState("Copy");
  const copy = async () => {
    setCopied(await navigator.clipboard.writeText(state.model.text).then(() => "Copied", () => "Couldn't copy"));
    setTimeout(setCopied, 1500, "Copy");
  };
  const { name, trouble, model, stored } = state;
  return (
    <header>
      <h1><img src="logo.png" alt="hemog" width="96" height="32" /><span class="hidden"> template editor</span></h1>
      <p id="file"><span id="name">{name}</span> <span id="saved" class="hint" role="status">{trouble || (live && (model.text === stored ? "saved" : "not saved"))}</span></p>
      <div class="row">
        <button type="button" id="start" onClick={openStarts}>Start from…</button>
        <button type="button" id="undo" disabled={!state.undo} onClick={undo}>Undo</button>
        <button type="button" id="redo" disabled={!state.redo} onClick={redo}>Redo</button>
        <button type="button" id="copy" onClick={copy}>{copied}</button>
        <button type="button" id="save" class="main" onClick={save}>{live ? "Save" : "Download"}</button>
      </div>
    </header>
  );
}

/** The names the template uses that have nothing to show, since a misspelt one is otherwise silent. */
function empties() {
  const { title, items, data, brand } = full();
  const names: Record<string, unknown> = { title, items, cover: items[0].photo, logo: brand.logo, ...data };
  const found = new Set<string>();
  const open: string[] = [];
  for (const [, mark, name] of state.model.text.matchAll(/\{\{\s*([#^/!]?)\s*([^{}]*?)\s*\}\}/g)) {
    if (mark === "!") continue;
    if (mark === "/") {
      open.pop();
      continue;
    }
    const ofItem = open.includes("items") && ["title", "badge", "photo"].includes(name);
    const value = name.split(".").reduce<unknown>((at, key) => (at != null && Object.hasOwn(at, key) ? (at as Record<string, unknown>)[key] : undefined), names);
    const nothing = value == null || value === false || value === "" || (Array.isArray(value) && !value.length);
    if (name !== "." && !ofItem && nothing) found.add(`{{${name}}}`);
    if (mark) open.push(mark === "#" ? name : "");
  }
  return [...found];
}

function Notes() {
  const { error, broken, model, ms } = state;
  const place = broken ? locate(model, error) : undefined;
  const nothing = empties();
  return (
    <div id="notes">
      <p id="error" role="status">{error}</p>
      {place && (
        <p id="fix">
          <button type="button" id="goto" onClick={() => select(place)}>Go to line {lineOf(model.text, place.from)}</button>{" "}
          {place.meant && <button type="button" id="mend" onClick={() => change(model.text.slice(0, place.from) + place.meant + model.text.slice(place.to))}>Use {place.meant}</button>}
        </p>
      )}
      {nothing.length > 0 && <p id="empty" class="hint">Empty in this card: {nothing.join(", ")}</p>}
      <p id="hint" class="hint"><span id="time">{ms === undefined ? "Loading the engine…" : `Drawn in ${Math.round(ms)} ms. Drag anything to move it; click again for what is underneath.`}</span></p>
    </div>
  );
}

const Cases = () => (
  <div id="cases" role="group" aria-label="Does it hold up?">
    {Object.entries(CASES).map(([name, { label }]) => (
      <button
        type="button"
        data-draw={name}
        aria-pressed={name === state.shown}
        onClick={() => {
          update({ shown: name });
          drawOne(name);
        }}
      >
        <img alt="" src={state.cards[name]} />
        {label}
      </button>
    ))}
  </div>
);

function put(content: Partial<Content>) {
  update({ content: { ...state.content, ...content } });
  drawAll();
}

const File = ({ label, name, accept }: { label: string; name: keyof typeof own; accept: string }) => (
  <label class="field">
    {label}
    <input
      id={`own-${name}`}
      type="file"
      accept={accept}
      onChange={async ({ currentTarget: { files } }) => {
        if (!files?.[0]) return;
        own[name] = new Uint8Array(await files[0].arrayBuffer());
        put(name === "photo" ? { photo: "own" } : {});
      }}
    />
  </label>
);

function TryWith() {
  const { content } = state;
  return (
    <div id="content">
      <p class="hint">What the card shows here. It isn't part of the template.</p>
      <label class="field">Title <textarea id="title" rows={2} autocomplete="off" value={content.title} onInput={({ currentTarget }) => put({ title: currentTarget.value })} /></label>
      <fieldset>
        <legend>First photo</legend>
        <div class="row">
          {([["Wide", "wide"], ["Tall", "tall"], ["Yours", "own"]] as const).map(([label, photo]) => (
            <label><input type="radio" name="photo" value={photo} disabled={photo === "own" && !own.photo} checked={content.photo === photo} onChange={() => put({ photo })} /> {label}</label>
          ))}
        </div>
        <File label="Your photo" name="photo" accept="image/*" />
      </fieldset>
      <fieldset>
        <legend>Your brand</legend>
        <div class="row">
          {([["Background", "background"], ["Text", "text"], ["Accent", "accent"]] as const).map(([label, id]) => (
            <label><input type="color" id={id} value={content[id]} onInput={({ currentTarget }) => put({ [id]: currentTarget.value })} /> {label}</label>
          ))}
        </div>
        <File label="Logo" name="logo" accept="image/*" />
        <File label="Bold font (.ttf)" name="font" accept=".ttf,font/ttf" />
      </fieldset>
      <p class="hint">Your files stay in this browser: nothing is uploaded.</p>
    </div>
  );
}

const Panel = () => (
  <aside id="panel" aria-label="Controls">
    <div class="seg" role="group" aria-label="What to change">
      {([["Design", "design"], ["Try with…", "content"]] as const).map(([label, tab]) => <button type="button" data-tab={tab} aria-pressed={state.tab === tab} onClick={() => update({ tab })}>{label}</button>)}
    </div>
    {state.tab === "design" ? <Controls /> : <TryWith />}
  </aside>
);

function Starts() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => (state.choosing ? dialog.current!.showModal() : dialog.current!.close()), [state.choosing]);
  const close = () => state.choosing && update({ choosing: false });
  return (
    <dialog id="starts" ref={dialog} aria-labelledby="starts-title" onClose={close} onClick={(event) => event.target === event.currentTarget && close()}>
      <div class="top"><h2 id="starts-title">Start from</h2><button type="button" onClick={close}>Close</button></div>
      <p class="hint">Each one replaces what is there now. Undo brings it back.</p>
      <div id="gallery">
        {Object.entries(STARTS).map(([name, label]) => name in state.starts && <button type="button" data-draw={`start:${name}`} onClick={() => startFrom(name)}><img alt="" src={state.cards[`start:${name}`]} />{label}</button>)}
      </div>
    </dialog>
  );
}

export const App = () => (
  <>
    <Header />
    {state.conflict && (
      <p id="conflict" role="alert">
        <span>The file changed on disk, and here too.</span>
        <button type="button" id="take" onClick={takeFile}>Load the file</button>
        <button type="button" id="keep" onClick={keepMine}>Keep mine</button>
      </p>
    )}
    <main class={state.broken ? "stale" : ""}>
      <section id="stage" aria-label="Card">
        <div id="fit">
          <Card />
          <Notes />
        </div>
        <Cases />
      </section>
      <Layers />
      <Panel />
      <Code />
    </main>
    <Starts />
  </>
);
