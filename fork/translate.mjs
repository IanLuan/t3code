#!/usr/bin/env node
// `gt generate` adds this fork's copy to every catalog in English. Put its Portuguese in place.
import * as NodeFS from "node:fs";

const read = (path) => JSON.parse(NodeFS.readFileSync(new URL(path, import.meta.url), "utf8"));
const translations = read("./translations.pt-BR.json");
const used = new Set();
for (const app of ["mobile", "web"]) {
  const english = read(`../apps/${app}/src/i18n/translations/en.json`);
  const catalog = `../apps/${app}/src/i18n/translations/pt-BR.json`;
  const portuguese = read(catalog);
  for (const [key, source] of Object.entries(english)) {
    if (typeof source !== "string" || !Object.hasOwn(translations, source)) continue;
    used.add(source);
    // Anything else is upstream's own translation.
    if (portuguese[key] === source) portuguese[key] = translations[source];
  }
  NodeFS.writeFileSync(
    new URL(catalog, import.meta.url),
    `${JSON.stringify(portuguese, null, 2)}\n`,
  );
}
const unused = Object.keys(translations).filter((source) => !used.has(source));
if (unused.length > 0) {
  console.error(
    `No longer in the app, remove from fork/translations.pt-BR.json:\n${unused.join("\n")}`,
  );
  process.exitCode = 1;
}
