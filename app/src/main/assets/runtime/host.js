// PyGym coordinator. Lives in index.html inside an off-screen WebView.
// Kotlin calls gym.run(id, payload), polls gym.take(id) and may call gym.stop().
'use strict';
(function () {
  const STARTUP_MS = 30000;   // request -> dispatch to a ready worker
  const EXECUTE_MS = 5000;    // dispatch -> result, sample plus all checks
  const MAX_REPLY = 600000;   // serialized worker message, JS string units

  let worker = null;
  let workerReady = false;
  let job = null;             // { id, payload, dispatched, timer }
  const results = new Map();  // id -> JSON string handed to Kotlin

  function spawn() {
    workerReady = false;
    worker = new Worker('worker.js');
    const self = worker;
    worker.onmessage = (event) => {
      if (self !== worker) return;
      const msg = event.data;
      if (msg.type === 'ready') {
        workerReady = true;
        dispatch();
      } else if (msg.type === 'fatal') {
        finish({ status: 'crash', message: 'Python failed to start: ' + msg.message }, true);
      } else if (job && msg.id === job.id) {
        if (msg.type === 'result') {
          if (typeof msg.json !== 'string' || msg.json.length >= MAX_REPLY) {
            finish({ status: 'crash', message: 'The result was too large to display.' }, true);
          } else {
            finish({ status: 'ok', report: JSON.parse(msg.json) }, true);
          }
        } else {
          finish({ status: 'crash', message: msg.message }, true);
        }
      }
    };
    worker.onerror = (event) => {
      if (self !== worker) return;
      event.preventDefault();
      finish({ status: 'crash', message: event.message || 'Worker error' }, true);
    };
  }

  function recycle() {
    if (worker) worker.terminate();
    worker = null;
    spawn();
  }

  function dispatch() {
    if (!job || job.dispatched || !workerReady) return;
    clearTimeout(job.timer);
    job.dispatched = true;
    job.timer = setTimeout(() => finish({ status: 'timeout' }, true), EXECUTE_MS);
    worker.postMessage({ id: job.id, payload: job.payload });
  }

  function finish(outcome, replaceWorker) {
    if (job) {
      clearTimeout(job.timer);
      results.set(job.id, JSON.stringify(outcome));
      job = null;
    }
    if (replaceWorker) recycle();
  }

  window.gym = {
    warm() { if (!worker) spawn(); return true; },
    run(id, payload) {
      if (job) finish({ status: 'stopped' }, job.dispatched);
      results.clear();
      if (!worker) spawn();
      job = { id, payload, dispatched: false, timer: 0 };
      job.timer = setTimeout(() => finish({ status: 'timeout', phase: 'startup' }, true), STARTUP_MS);
      dispatch();
      return true;
    },
    take(id) {
      const value = results.get(id);
      if (value === undefined) return null;
      results.delete(id);
      return value;
    },
    stop() {
      if (job) finish({ status: 'stopped' }, job.dispatched);
      return true;
    },
    state() { return { ready: workerReady, busy: !!job }; },
  };
  window.gym.warm();
})();
