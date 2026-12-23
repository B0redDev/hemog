import assert from "node:assert/strict";
import { test } from "node:test";

import { render } from "hemog";
import { asJson, fromJson, namesOf, read, write } from "../editor/data.ts";
import { add, parse, pieceOf } from "../editor/model.ts";

const seen = (text: string, data = {}, items: Record<string, unknown>[] = [{ title: "One" }, { title: "Two" }]) => namesOf(text, { data, items }).map(({ name, each, kind, used }) => `${each ? "items." : ""}${name} ${kind}${used ? "" : " unused"}`);

test("the names of a template are found, with what kind of value they want", () => {
  assert.deepEqual(seen('<h1>{{title}}</h1>{{! note }}{{#platform}}<p>{{platform}}</p>{{/platform}}<img src="{{ face }}">{{#chips}}<p>{{.}}</p>{{/chips}}<img src="{{cover}}">{{votes.staff}}'), ["platform text", "face image", "chips list", "votes.staff text"]);
  // those of an item, those around it, and those of another list
  assert.deepEqual(seen("{{#items}}<p>{{topic}} {{title}} {{site}}</p><img src='{{by.face}}'>{{/items}}{{#news}}{{tag}}{{/news}}", { site: "S", news: [{ tag: "x" }] }), ["items.topic text", "site text", "items.by.face image", "news json"]);
  assert.deepEqual(seen("{{votes.staff}}", { votes: { staff: 9 }, chips: ["a"], n: 0, deep: { a: 1 } }), ["votes.staff text", "chips list unused", "n text unused", "deep json unused"]);
  assert.deepEqual(seen("{{#items}}{{topic}}{{/items}}", {}, [{ topic: "A" }, { topic: "B", extra: 1 }]), ["items.topic json", "items.extra json unused"]);
  for (const half of ["{{", "{{#", "{{#items}}{{", "{{/x}}{{.}}", "{{}}"]) seen(half);
});

test("a value goes in its place and leaves the rest", () => {
  const data = { votes: { staff: 9 }, a: 1 };
  assert.deepEqual(write(data, "votes.readers", 8), { votes: { staff: 9, readers: 8 }, a: 1 });
  assert.deepEqual(write(data, "a", undefined), { votes: { staff: 9 } });
  assert.deepEqual(write({ a: "text" }, "a.b", 1), { a: { b: 1 } });
  assert.equal(read(data, "votes.staff"), 9);
  assert.equal(read(data, "a.b.c"), undefined);
});

test("JSON comes back as it went, and is taken in the shapes people have", () => {
  const content = { title: "T", items: [{ title: "One", topic: "x" }], data: { platform: "PS5" } };
  assert.deepEqual(fromJson(asJson(content)), content);
  assert.deepEqual(fromJson('{"title":"T","data":{"platform":"PS5"},"items":[]}'), { title: "T", data: { platform: "PS5" }, items: [] });
  assert.deepEqual(fromJson('[{"title":"One"}]'), { items: [{ title: "One" }] });
  assert.deepEqual(fromJson('{"cover":"https://example.com/a.jpg","data":"text"}'), { data: { data: "text" } });
  for (const wrong of ["", "{", "3", "null", '{"items":[1]}', '{"items":{}}']) assert.throws(() => fromJson(wrong), wrong);
});

test("a name of your own can be put on the card, and the engine draws it", async () => {
  const photo = (await render("<p>x</p>", { brand: { background: "#cc3333" } })).jpeg;
  const values: [string, unknown, boolean][] = [["platform", "PS5", false], ["votes.staff", "9.0", false], ["chips", ["PC", "PS5"], false], ["news", [{ id: { a: 1 }, tag: "One" }], false], ["face", photo, true], ["2nd-name", "x", false]];
  for (const [name, value, image] of values) {
    const model = parse(add(parse("<h1>{{title}}</h1>"), pieceOf(name, value, image)));
    const data = write({}, name, value);
    assert.equal(namesOf(model.text, { data: image ? {} : data, items: [] })[0].name, name);
    assert.notDeepEqual((await render(model.text, { data })).jpeg, (await render(model.text)).jpeg, model.text);
  }
});
