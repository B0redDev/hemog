import assert from "node:assert/strict";
import { test } from "node:test";

import { fromJson, toJson } from "../editor/design.ts";
import { namesOf } from "../editor/data.ts";
import { snippetsOf } from "../editor/snippets.ts";

const sample = { title: "T", photo: "wide" as const, background: "#000000", text: "#ffffff", accent: "#ff0000", data: { site: "S" }, items: [{ title: "One" }] };

test("a design comes back as it was saved, and the samples aren't in it", () => {
  assert.deepEqual(JSON.parse(toJson(sample, {}, sample)), { brand: { background: "#000000", text: "#ffffff", accent: "#ff0000" } });
  const content = { ...sample, accent: "#00ff00", title: "Mine", photo: "own" as const, data: { n: 0 } };
  const files = { logo: "../logo.svg", backdrop: "b.png", photo: "card.photo.jpg" };
  assert.deepEqual(fromJson(toJson(content, files, sample), sample), { content, files });
  // what isn't a design is left alone, and a wrong value gives way to the sample
  for (const other of ["", "{", "[]", '{"name": "card"}', '{"brand": "x"}']) assert.equal(fromJson(other, sample), undefined, other);
  assert.deepEqual(fromJson('{"brand": {"accent": "red", "logo": 3}, "items": [1], "title": 4}', sample), { content: sample, files: {} });
});

test("the code to paste has the names of the template, as each language writes them", () => {
  const data = { by: "O'Hara \\ \"Q\"", ok: true, votes: { staff: 9 }, tags: ["a"] };
  const names = namesOf('<p>{{by}} {{ok}} {{votes.staff}}</p>{{#tags}}{{.}}{{/tags}}<img src="{{face}}">{{#items}}{{topic}}{{/items}}', { data, items: [{ topic: "x" }, { topic: "y" }] });
  const code = Object.fromEntries(snippetsOf("my.card.html", names, "It's").map(({ label, code, note }) => [label, `${code}\n${note ?? ""}`]));
  assert.match(code.JavaScript, /data: \{ by: "O'Hara \\\\ \\"Q\\"", ok: true, votes: \{staff: 9\}, tags: \["a"\], face: readFileSync\("face.jpg"\) \}/);
  assert.match(code.JavaScript, /title: "A photo", topic: "x" \}\]/);
  assert.match(code.Python, /data=\{"by": "O'Hara \\\\ \\"Q\\"", "ok": True, "votes": \{"staff": 9\}, "tags": \["a"\], "face": Path\("face.jpg"\).read_bytes\(\)\}/);
  assert.match(code.PHP, /'It\\'s',/);
  assert.match(code.PHP, /'by' => 'O\\'Hara \\\\ "Q"', 'ok' => true, 'votes' => \['staff' => 9\], 'tags' => \['a'\], 'face' => new Image/);
  assert.match(code.Django, /by=post.by ok=post.ok %\}/);
  assert.match(code.Django, /only text: votes.staff, tags, face/);
  assert.match(code.WordPress, /my.card.html and my.card.json[^]*It has no by, ok, votes.staff, tags, face, items' topic/);
});
