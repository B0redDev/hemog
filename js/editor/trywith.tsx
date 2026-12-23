// What the cards say here: the title, the photos, the brand and every name the template uses.
import { useState } from "preact/hooks";
import { insert, live } from "./actions.ts";
import { type Content, type Kind, type Name, asJson, fromJson, namesOf, write } from "./data.ts";
import { drawAll } from "./drawing.ts";
import { pieceOf } from "./model.ts";
import type { File as Piece } from "./design.ts";
import { SAMPLE } from "./samples.ts";
import { files, fresh, images, own, remember, state, update } from "./store.ts";

function put(content: Partial<Content>) {
  update({ content: { ...state.content, ...content } });
  if (!live) remember();
  drawAll();
}

function reset() {
  for (const all of [own, files, images] as Record<string, unknown>[]) for (const name of Object.keys(all)) delete all[name];
  fresh.clear();
  put(SAMPLE);
}

/** Gives a name a value, on every item when it is one of theirs. */
function give({ name, each }: Pick<Name, "name" | "each">, value: unknown) {
  const { data, items } = state.content;
  put(each ? { items: items.map((item) => write(item, name, value)) } : { data: write(data, name, value) });
}

const FONTS = ".ttf,.woff,.woff2";
const IMAGES = ".svg,.png,.jpg,.jpeg,.webp,.gif";
const bytesOf = async (files: FileList | null) => (files?.[0] ? new Uint8Array(await files[0].arrayBuffer()) : undefined);

const File = ({ label, name, accept }: { label: string; name: Piece; accept: string }) => (
  <label class="field">
    {label}
    <input
      id={`own-${name}`}
      type="file"
      accept={accept}
      onChange={async ({ currentTarget: { files: picked } }) => {
        const bytes = await bytesOf(picked);
        if (!bytes) return;
        own[name] = bytes;
        fresh.set(name, picked![0].name.split(".").at(-1)!.toLowerCase());
        put(name === "photo" ? { photo: "own" } : {});
      }}
    />
  </label>
);

function Value({ row }: { row: Name }) {
  const { name, each, kind, value } = row;
  const id = `value-${each ? "items." : ""}${name}`;
  if (kind === "image") {
    return (
      <input
        id={id}
        type="file"
        accept="image/*"
        onChange={async ({ currentTarget: { files } }) => {
          const bytes = await bytesOf(files);
          if (!bytes) return;
          images[each ? `items.${name}` : name] = bytes;
          put({});
        }}
      />
    );
  }
  if (kind === "list") return <Lines id={id} value={(value ?? []) as unknown[]} put={(lines) => give(row, lines)} />;
  if (kind === "json") return <p id={id} class="hint">{each ? "Different on each photo: change" : "Change"} it in the JSON below.</p>;
  return <input id={id} autocomplete="off" value={value === undefined ? "" : String(value)} placeholder="empty" onInput={({ currentTarget }) => give(row, currentTarget.value)} />;
}

function Lines({ id, value, put }: { id: string; value: unknown[]; put: (lines: string[]) => void }) {
  // an empty line is one being started, not one to show
  const [typed, setTyped] = useState<string>();
  return (
    <textarea
      id={id}
      rows={Math.max(2, value.length)}
      placeholder="one on each line"
      value={typed ?? value.join("\n")}
      onInput={({ currentTarget }) => {
        setTyped(currentTarget.value);
        put(currentTarget.value.split("\n").map((line) => line.trim()).filter(Boolean));
      }}
      onBlur={() => setTyped(undefined)}
    />
  );
}

const Row = ({ row }: { row: Name }) => (
  <div class="field">
    <span class="pair">
      <label for={`value-${row.each ? "items." : ""}${row.name}`}>{row.name}{row.each && " (each photo)"}</label>
      {!row.used && <button type="button" class="small" title={`Remove ${row.name}`} aria-label={`Remove ${row.name}`} onClick={() => give(row, undefined)}>×</button>}
    </span>
    <Value row={row} />
  </div>
);

/** A name that isn't in the template yet: it goes on the card, and shows as soon as it says something. */
function NewName() {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<Kind>("text");
  const clean = name.trim().replace(/^\{\{\s*|\s*\}\}$/g, "");
  // what the template's own names are, or would break the braces around it
  const { data } = state.content;
  const wrong = /[{}#^/!\s]|^\.|\.$/.test(clean) || clean in data || ["title", "items", "cover", "logo", "backdrop"].includes(clean);
  return (
    <form
      id="new-name"
      onSubmit={(event) => {
        event.preventDefault();
        if (!clean || wrong) return;
        insert(pieceOf(clean, kind === "list" ? [] : "", kind === "image"));
        setName("");
        requestAnimationFrame(() => document.getElementById(`value-${clean}`)?.focus());
      }}
    >
      <input aria-label="A new name" placeholder="platform" autocomplete="off" autocapitalize="off" value={name} onInput={({ currentTarget }) => setName(currentTarget.value)} />
      <select aria-label="What it is" value={kind} onChange={({ currentTarget }) => setKind(currentTarget.value as Kind)}>
        <option value="text">Text</option>
        <option value="list">List</option>
        <option value="image">Image</option>
      </select>
      <button disabled={!clean || wrong}>Add</button>
    </form>
  );
}

function Json() {
  const [typed, setTyped] = useState<string>();
  const [wrong, setWrong] = useState("");
  const send = (text: string) => {
    setTyped(text);
    try {
      put(fromJson(text));
      setWrong("");
    } catch (error) {
      setWrong((error as Error).message);
    }
  };
  return (
    <details>
      <summary>All of it as JSON</summary>
      <p class="hint">Paste what your site has, to see the card with real content. Pictures stay the ones above.</p>
      <textarea id="json" aria-label="All of it as JSON" rows={14} spellcheck={false} autocomplete="off" value={typed ?? asJson(state.content)} onInput={({ currentTarget }) => send(currentTarget.value)} onBlur={() => !wrong && setTyped(undefined)} />
      <p class="wrong" role="status">{wrong}</p>
    </details>
  );
}

export function TryWith() {
  const { content, model } = state;
  return (
    <div id="content">
      <p class="hint">What the card shows here. It isn't part of the template: your site sends its own.</p>
      <label class="field">Title <textarea id="title" rows={2} autocomplete="off" value={content.title} onInput={({ currentTarget }) => put({ title: currentTarget.value })} /></label>
      <fieldset>
        <legend>Your data</legend>
        {namesOf(model.text, content).map((row) => <Row key={`${row.each} ${row.name}`} row={row} />)}
        <NewName />
        <Json />
      </fieldset>
      <fieldset>
        <legend>First photo</legend>
        <div class="row">
          {([["Wide", "wide"], ["Tall", "tall"], ["Yours", "own"]] as const).map(([label, photo]) => (
            <label><input type="radio" name="photo" value={photo} disabled={photo === "own" && !own.photo} checked={content.photo === photo} onChange={() => put({ photo })} /> {label}</label>
          ))}
        </div>
        <File label="Your photo" name="photo" accept={IMAGES} />
      </fieldset>
      <fieldset>
        <legend>Your brand</legend>
        <div class="row">
          {([["Background", "background"], ["Text", "text"], ["Accent", "accent"]] as const).map(([label, id]) => (
            <label><input type="color" id={id} value={content[id]} onInput={({ currentTarget }) => put({ [id]: currentTarget.value })} /> {label}</label>
          ))}
        </div>
        <File label="Logo" name="logo" accept={IMAGES} />
        <File label="Bold font, or one with every weight" name="font" accept={FONTS} />
        <File label="Regular font" name="fontRegular" accept={FONTS} />
      </fieldset>
      <button type="button" id="samples" onClick={reset}>Back to the samples</button>
      <p class="hint">{live ? "All of this is saved beside the template, in the JSON file of the same name. " : ""}Your files stay on this computer: nothing is uploaded.</p>
    </div>
  );
}

/** Opens the field of a name. */
export function fill({ name, each }: Name) {
  update({ tab: "content" });
  document.getElementById(`value-${each ? "items." : ""}${name}`)?.focus();
}
