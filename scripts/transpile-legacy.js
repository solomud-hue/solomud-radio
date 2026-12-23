#!/usr/bin/env node
"use strict";

// Transpile first-party JavaScript for the Chromium 46 WebView used by
// legacy Android 6 head units. External vendor bundles are left untouched.
const fs = require("fs");
const babel = require("@babel/core");
const presetEnv = require("@babel/preset-env");

const options = {
  presets: [[presetEnv, {
    targets: { chrome: "46" },
    bugfixes: false,
    modules: false,
    useBuiltIns: false,
    shippedProposals: false
  }]],
  sourceType: "script",
  comments: true,
  compact: false
};

function transpile(source, label) {
  try {
    const result = babel.transformSync(source, options);
    if (!result || typeof result.code !== "string") throw new Error("Babel returned no code");
    return result.code;
  } catch (error) {
    console.error("Legacy transpilation failed in " + label + ": " + error.message);
    process.exitCode = 1;
    throw error;
  }
}

const htmlPath = "index.html";
let html = fs.readFileSync(htmlPath, "utf8");
let inlineCount = 0;
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (whole, attrs, body) => {
  // Only transform inline first-party scripts. Leave src scripts (Firebase,
  // HLS.js and other vendor libraries) untouched.
  if (/\bsrc\s*=/.test(attrs) || !body.trim()) return whole;
  inlineCount++;
  return "<script" + attrs + ">\n" + transpile(body, "index.html inline script #" + inlineCount) + "\n</script>";
});
fs.writeFileSync(htmlPath, html, "utf8");

const localScript = "quality-refresh.js";
if (fs.existsSync(localScript)) {
  fs.writeFileSync(localScript, transpile(fs.readFileSync(localScript, "utf8"), localScript), "utf8");
}
console.log("Transpiled " + inlineCount + " inline scripts and local first-party scripts for Chrome 46.");
