import { computeSummary } from './calculator.mjs';
import { bindEvents } from './events.mjs';
import { renderAll, renderResults, renderStaticShell, switchTab } from './render.mjs';
import { normalizeState } from './state.mjs';
import { installUnloadFlush, loadPersistedStateRaw, saveStateNow, scheduleSaveState } from './storage.mjs';
import { initUpdater } from './updater.mjs';

async function bootstrap() {
  renderStaticShell();

  const { state: raw, fromDisk } = await loadPersistedStateRaw();
  const state = normalizeState(raw);

  const recalc = () => {
    const summary = computeSummary(state);
    renderResults(state, summary);
    return summary;
  };

  const save = (immediate = false) => {
    if (immediate) saveStateNow(state);
    else scheduleSaveState(state);
  };

  installUnloadFlush();
  bindEvents({
    getState: () => state,
    recalc,
    save,
  });

  switchTab(state.activeTab || 'calc');
  renderAll(state);
  recalc();

  if (!fromDisk) {
    saveStateNow(state);
  }

  const updater = await initUpdater({
    flushBeforeRestart: () => saveStateNow(state),
  });

  window.__ZZK_CALC__ = { state, recalc, save, updater };
}

void bootstrap();
