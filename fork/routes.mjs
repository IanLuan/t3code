#!/usr/bin/env node
// Writes the web app's route tree, which otherwise only happens during a dev server or build.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";

const web = NodePath.resolve(import.meta.dirname, "../apps/web");
const plugin = NodeFS.realpathSync(
  NodeModule.createRequire(`${web}/`).resolve("@tanstack/router-plugin/vite"),
);
const { Generator, getConfig } = NodeModule.createRequire(plugin)("@tanstack/router-generator");
await new Generator({ config: getConfig({ autoCodeSplitting: true }, web), root: web }).run();
