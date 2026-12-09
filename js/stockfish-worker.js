"use strict";

const ENGINE_BASE = "https://cdn.jsdelivr.net/npm/stockfish@19.0.1/bin/";
let engineLoaded = false;

self.onmessage = event => {
  const data = event.data;
  if (!data || data.command !== "init" || engineLoaded) return;

  engineLoaded = true;
  self.Module = self.Module || {};
  self.Module.locateFile = file => ENGINE_BASE + file.split("/").pop();
  self.onmessage = event => {
    if (typeof event.data === "string") self.postMessage(event.data);
  };
  try {
    importScripts(data.script);
  } catch (error) {
    self.postMessage("info string ERROR " + (error && error.message ? error.message : "Unable to load Stockfish"));
  }
};
