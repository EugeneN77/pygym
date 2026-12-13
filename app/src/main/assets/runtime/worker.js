// PyGym worker: loads Pyodide and runner.py, then executes exactly one request.
// The host terminates the worker after each run (or on timeout / stop).
'use strict';
importScripts('pyodide.js');

const base = self.location.href.replace(/[^/]*$/, '');
let pyodide = null;

const ready = (async () => {
  pyodide = await loadPyodide({ indexURL: base, stdout: () => {}, stderr: () => {} });
  const source = await (await fetch(base + 'runner.py')).text();
  pyodide.runPython(source);
  postMessage({ type: 'ready' });
})().catch((e) => {
  postMessage({ type: 'fatal', message: String(e && e.message || e) });
  throw e;
});

self.onmessage = async (event) => {
  const { id, payload } = event.data;
  try {
    await ready;
    pyodide.globals.set('_payload', payload);
    const json = pyodide.runPython('run_json(_payload)');
    postMessage({ type: 'result', id, json });
  } catch (e) {
    postMessage({ type: 'crash', id, message: String(e && e.message || e) });
  }
};
