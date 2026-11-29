import { esc, showToast } from './utils.mjs';

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 KB';
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

async function apiJSON(url, options = {}) {
  const res = await fetch(url, {
    cache: 'no-store',
    headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (HTTP ${res.status})`);
  }
  return data;
}

export async function initUpdater({ flushBeforeRestart } = {}) {
  const detailsEl = document.getElementById('clientUpdateMenu');
  const dotEl = document.querySelector('#clientUpdateSummary .live-dot');
  const verEl = document.getElementById('clientVerText');
  const labelEl = document.getElementById('clientSyncLabel');
  const bodyEl = document.getElementById('clientUpdateBody');
  const headerBadge = document.getElementById('appVersionBadge');
  if (!detailsEl || !bodyEl) return null;

  let status;
  try {
    status = await apiJSON('/api/client/status');
  } catch {
    detailsEl.hidden = true;
    return null;
  }

  let pollTimer = null;
  let notifiedAvailable = false;

  const updatePill = () => {
    const up = status?.update || {};
    const check = up.lastCheck;
    const ver = status?.appVersion ? `v${status.appVersion}` : 'v3.3.0';
    if (verEl) verEl.textContent = ver;
    if (headerBadge) headerBadge.textContent = ver;
    if (!dotEl || !labelEl) return;

    dotEl.className = 'live-dot';
    if (up.restartRequired) {
      dotEl.classList.add('is-warn');
      labelEl.textContent = '待重启更新';
    } else if (up.phase === 'downloading' || up.phase === 'applying' || up.phase === 'checking') {
      dotEl.classList.add('is-busy');
      labelEl.textContent = up.phase === 'checking' ? '检查中…' : '更新中…';
    } else if (up.phase === 'available' || check?.available) {
      dotEl.classList.add('is-warn');
      labelEl.textContent = '发现新版本';
      if (!notifiedAvailable) {
        notifiedAvailable = true;
        showToast('发现新版本，点击右上角版本胶囊可一键更新');
      }
    } else if (up.phase === 'done' && up.hotReloaded) {
      dotEl.classList.add('is-ok');
      labelEl.textContent = '点此刷新生效';
    } else if (!status?.updateManifestUrl) {
      dotEl.classList.add('is-dim');
      labelEl.textContent = '未配更新源';
    } else {
      dotEl.classList.add('is-ok');
      labelEl.textContent = '已是最新';
    }
  };

  const renderPopover = () => {
    const up = status?.update || {};
    const check = up.lastCheck;
    const busy = up.phase === 'checking' || up.phase === 'downloading' || up.phase === 'applying';
    const pct = up.totalFiles > 0 ? Math.min(100, Math.round((up.completedFiles / up.totalFiles) * 100)) : 0;

    const deltaParts = [];
    if (check?.available) {
      if (check.needExe) deltaParts.push(`主程序 v${esc(check.remoteAppVersion)}`);
      if (check.needWeb) deltaParts.push(`界面/公式文件 ${check.changedWebCount} 个`);
    }

    bodyEl.innerHTML = `
      <div class="update-meta">
        <div><span>客户端版本</span><strong>v${esc(status?.appVersion || '3.3.0')}${status?.portable ? ' · 便携版' : ''}</strong></div>
        <div><span>资源版本</span><strong>${esc(status?.webVersion || '—')}</strong></div>
      </div>
      <label class="update-url-field">
        <span>更新清单地址（Gitee / GitHub 的 latest.json）</span>
        <div class="update-url-row">
          <input id="clientUpdateUrl" type="url" placeholder="https://gitee.com/用户名/仓库/raw/main/update/latest.json" value="${esc(status?.updateManifestUrl || '')}" ${busy ? 'disabled' : ''}>
          <button type="button" class="mini strong" data-upd-cmd="save-url" ${busy ? 'disabled' : ''}>保存</button>
        </div>
      </label>
      <label class="update-auto-row">
        <input id="clientAutoCheck" type="checkbox" ${status?.autoCheckUpdate ? 'checked' : ''} ${busy ? 'disabled' : ''}>
        <span>启动时自动检测更新</span>
      </label>
      ${up.error ? `<p class="update-alert is-error">${esc(up.error)}</p>` : ''}
      ${up.message ? `<p class="update-alert">${esc(up.message)}</p>` : ''}
      ${busy && up.totalFiles > 0 ? `<div class="update-progress"><i style="width:${pct}%"></i></div>` : ''}
      ${check?.available ? `
        <div class="update-delta-box">
          <strong>待增量同步（约 ${esc(formatBytes(check.downloadBytesEst))}）</strong>
          <p>${deltaParts.join(' ＋ ') || '增量文件更新'}</p>
          ${check.notes ? `<small>${esc(check.notes)}</small>` : ''}
        </div>
      ` : ''}
      <div class="update-actions">
        <button type="button" class="mini" data-upd-cmd="check" ${busy ? 'disabled' : ''}>${up.phase === 'checking' ? '检查中…' : '检查更新'}</button>
        ${check?.available ? `<button type="button" class="mini strong" data-upd-cmd="apply" ${busy ? 'disabled' : ''}>立即增量更新</button>` : ''}
        ${up.hotReloaded && !up.restartRequired ? `<button type="button" class="mini strong" data-upd-cmd="reload">刷新界面生效</button>` : ''}
        ${up.restartRequired ? `<button type="button" class="mini strong" data-upd-cmd="restart">立即重启客户端</button>` : ''}
      </div>
    `;
    updatePill();
  };

  const refreshStatus = async () => {
    status = await apiJSON('/api/client/status');
    renderPopover();
    const phase = status?.update?.phase;
    if (phase === 'downloading' || phase === 'applying' || phase === 'checking') {
      if (!pollTimer) {
        pollTimer = setInterval(() => {
          refreshStatus().catch(() => {});
        }, 450);
      }
    } else if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
      if (phase === 'done') {
        showToast(status.update.message || '更新完成');
      }
    }
  };

  bodyEl.addEventListener('change', async e => {
    const el = e.target;
    if (el && el.id === 'clientAutoCheck') {
      try {
        status = await apiJSON('/api/client/config', {
          method: 'POST',
          body: JSON.stringify({ autoCheckUpdate: !!el.checked }),
        });
        renderPopover();
        showToast(el.checked ? '已开启启动自动检测更新' : '已关闭启动自动检测更新');
      } catch (err) {
        showToast(err.message);
      }
    }
  });

  bodyEl.addEventListener('click', async e => {
    const btn = e.target.closest('[data-upd-cmd]');
    if (!btn) return;
    const cmd = btn.getAttribute('data-upd-cmd');
    try {
      if (cmd === 'save-url') {
        const input = document.getElementById('clientUpdateUrl');
        const url = input ? input.value.trim() : '';
        status = await apiJSON('/api/client/config', {
          method: 'POST',
          body: JSON.stringify({ updateManifestUrl: url }),
        });
        renderPopover();
        showToast(url ? '更新源地址已保存' : '已清空更新源地址');
      } else if (cmd === 'check') {
        const input = document.getElementById('clientUpdateUrl');
        const url = input ? input.value.trim() : '';
        if (url !== (status?.updateManifestUrl || '')) {
          status = await apiJSON('/api/client/config', {
            method: 'POST',
            body: JSON.stringify({ updateManifestUrl: url }),
          });
        }
        status = {
          ...status,
          update: { ...(status?.update || {}), phase: 'checking', message: '正在请求更新清单…', error: '' },
        };
        renderPopover();
        status = await apiJSON('/api/client/update/check', { method: 'POST' });
        renderPopover();
      } else if (cmd === 'apply') {
        status = await apiJSON('/api/client/update/apply', { method: 'POST' });
        renderPopover();
        await refreshStatus();
      } else if (cmd === 'reload') {
        window.location.reload();
      } else if (cmd === 'restart') {
        if (flushBeforeRestart) flushBeforeRestart();
        await apiJSON('/api/client/restart', { method: 'POST' });
        showToast('正在重启应用新版本…');
      }
    } catch (err) {
      status = {
        ...status,
        update: { ...(status?.update || {}), phase: 'error', error: err.message },
      };
      renderPopover();
    }
  });

  document.addEventListener('click', e => {
    if (detailsEl.open && !detailsEl.contains(e.target)) {
      detailsEl.open = false;
    }
  });

  renderPopover();

  // If background auto-check is enabled, poll once after 2.5s to reflect discovered updates in the topbar pill
  if (status?.autoCheckUpdate && status?.updateManifestUrl) {
    setTimeout(() => {
      refreshStatus().catch(() => {});
    }, 2500);
  }

  return { refreshStatus };
}
