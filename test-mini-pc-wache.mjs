// Prüft die Entscheidungen der Mini-PC-Wache: node test-mini-pc-wache.mjs
import assert from "node:assert/strict";
import { entscheide } from "./mini-pc-wache.mjs";
const J = 1000000, n = (title, vorMin) => ({ title, time: J - vorMin * 60 });
assert.equal(entscheide([n("lebt", 20)], J, 10), null);
assert.equal(entscheide([n("lebt", 100)], J, 10), "alarm");
assert.equal(entscheide([], J, 10), "alarm");
assert.equal(entscheide([n("lebt", 100)], J, 3), null);
assert.equal(entscheide([n("lebt", 200), n("alarm", 60)], J, 10), null);
assert.equal(entscheide([n("lebt", 200), n("alarm", 60), n("lebt", 5)], J, 10), "entwarnt");
assert.equal(entscheide([n("alarm", 60), n("entwarnt", 30), n("lebt", 5)], J, 10), null);
assert.equal(entscheide([n("alarm", 300), n("entwarnt", 200), n("lebt", 100)], J, 10), "alarm");
console.log("ok");
