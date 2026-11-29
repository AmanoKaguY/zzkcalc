"""Automated verification for ZZK Value Calculator backend, storage, and real WebView2 E2E."""
from __future__ import annotations

import json
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.config import AppConfig
from src.server import LocalAppServer
from src.storage import StateStorage
from src.updater import UpdateManager, sha256_file


def make_test_config(tmp_dir: Path, *, web_dir: Path | None = None) -> AppConfig:
    userdata = tmp_dir / "userdata"
    userdata.mkdir(parents=True, exist_ok=True)
    cache = userdata / "webview"
    cache.mkdir(parents=True, exist_ok=True)
    return AppConfig(
        app_root=tmp_dir,
        config_file=tmp_dir / "client-config.json",
        web_dir=web_dir or (ROOT / "web"),
        userdata_dir=userdata,
        state_file=userdata / "state.json",
        webview_cache_dir=cache,
        staging_dir=userdata / "update_staging",
        title="Test",
        width=1200,
        height=800,
        min_width=900,
        min_height=600,
        version="3.3.0-test",
        web_version="3.3.0-test",
        portable=True,
        debug=False,
        update_manifest_url="",
        update_mirror_urls=(),
        auto_check_update=False,
    )


def test_storage_and_http_server() -> None:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        cfg = make_test_config(Path(td))
        storage = StateStorage(cfg.state_file)
        assert storage.load() is None

        server = LocalAppServer(cfg, storage)
        url = server.start()
        try:
            with urllib.request.urlopen(url + "api/health") as resp:
                assert resp.status == 200
                data = json.loads(resp.read().decode("utf-8"))
                assert data["ok"] is True

            with urllib.request.urlopen(url) as resp:
                assert resp.status == 200
                assert "text/html" in resp.headers.get("Content-Type", "")
                html = resp.read().decode("utf-8")
                assert "./js/app.mjs" in html

            for js_file in [
                "js/app.mjs",
                "js/config.mjs",
                "js/utils.mjs",
                "js/storage.mjs",
                "js/state.mjs",
                "js/calculator.mjs",
                "js/render.mjs",
                "js/events.mjs",
            ]:
                with urllib.request.urlopen(url + js_file) as resp:
                    assert resp.status == 200
                    ct = resp.headers.get("Content-Type", "")
                    assert "application/javascript" in ct, f"{js_file} bad MIME: {ct}"

            sample_state = {"panel": {"attr": 48000, "dmg": 720}, "gain": {"dmg": 50}}
            req = urllib.request.Request(
                url + "api/storage",
                data=json.dumps({"state": sample_state}).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="PUT",
            )
            with urllib.request.urlopen(req) as resp:
                assert resp.status == 200

            with urllib.request.urlopen(url + "api/storage") as resp:
                loaded = json.loads(resp.read().decode("utf-8"))
                assert loaded["state"] == sample_state

            assert cfg.state_file.is_file()
            assert json.loads(cfg.state_file.read_text(encoding="utf-8")) == sample_state
        finally:
            server.stop()


def test_webview2_e2e() -> None:
    """Run real DOM, calculation parity, reset-only-gain, and disk persistence tests inside Edge WebView2."""
    import webview

    errors: list[str] = []
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        cfg = make_test_config(Path(td))
        storage = StateStorage(cfg.state_file)
        server = LocalAppServer(cfg, storage)
        url = server.start()

        window = webview.create_window(
            "E2E Test",
            url=url,
            width=1200,
            height=800,
            hidden=True,
            background_color="#060a12",
        )

        def run_checks(win: webview.Window) -> None:
            try:
                # Wait for ES module bootstrap
                ready = False
                for _ in range(50):
                    if win.evaluate_js("Boolean(window.__ZZK_CALC__)"):
                        ready = True
                        break
                    time.sleep(0.1)
                if not ready:
                    raise AssertionError("window.__ZZK_CALC__ did not initialize within 5s")

                # 1. Verify initial state
                init_gain = win.evaluate_js("document.getElementById('gainValue').textContent")
                assert init_gain == "+0.00%", f"Unexpected initial gain: {init_gain}"

                # 2. Modify BASE settings + GAIN settings, then click #btnReset (重置提升)
                res = win.evaluate_js(
                    """
                    (() => {
                      const setVal = (el, val) => {
                        el.value = String(val);
                        el.dispatchEvent(new Event('input', { bubbles: true }));
                      };

                      // Modify BASE panel
                      setVal(document.querySelector('input[data-scope="panel"][data-key="attr"]'), 50000);
                      setVal(document.querySelector('input[data-scope="panel"][data-key="dmg"]'), 700);
                      setVal(document.querySelector('input[data-scope="panel"][data-key="armor"]'), 3000);

                      // Modify BASE build configs
                      document.querySelector('button[data-dmg-mode="sword"]').click();
                      document.getElementById('alchemyMode').click(); // false
                      setVal(document.getElementById('shareBody'), 70);
                      setVal(document.getElementById('crystalForcePM'), 4);
                      setVal(document.getElementById('crystalForcePMRate'), 3.0);
                      setVal(document.getElementById('skillPer'), 12);
                      setVal(document.querySelector('input[data-skill="q"][data-skill-field="share"]'), 40);
                      setVal(document.getElementById('procShareRate'), 3.2);
                      setVal(document.getElementById('procMult'), 15);
                      document.getElementById('procAdd').click();

                      // Modify GAIN / 提升率 inputs
                      document.querySelector('#quickChips button[data-key="dmg"]').click(); // +50%
                      document.querySelector('#quickChips button[data-key="global"]').click(); // +20%
                      const covCb = document.querySelector('input[data-cov="dmg"]');
                      covCb.checked = true;
                      covCb.dispatchEvent(new Event('change', { bubbles: true }));
                      setVal(document.getElementById('skillAll'), 2);
                      setVal(document.querySelector('input[data-skill="q"][data-skill-field="level"]'), 3);
                      setVal(document.getElementById('crystalEffect'), 25);

                      const gainBefore = document.getElementById('gainValue').textContent;
                      const soloCountBefore = document.querySelectorAll('#soloList .solo-row').length;

                      // Click 重置提升
                      document.getElementById('btnReset').click();

                      const gainAfter = document.getElementById('gainValue').textContent;
                      const stateAfter = JSON.parse(JSON.stringify(window.__ZZK_CALC__.state));

                      // Math parity check: 600 template + 50% dmg => (1+6.5)/(1+6.0)-1 = +7.14%
                      document.getElementById('btnTemplate').click();
                      document.querySelector('button[data-dmg-mode="enhance"]').click();
                      document.querySelector('#quickChips button[data-key="dmg"]').click();
                      const templateDmgGain = document.getElementById('gainValue').textContent;

                      // Reset again and check sword mode + 100% swordDamage => expected *(1+100/200) = +50.00%
                      document.getElementById('btnReset').click();
                      document.querySelector('button[data-dmg-mode="sword"]').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="swordDamage"]'), 100);
                      const swordGain = document.getElementById('gainValue').textContent;

                      // Regression check: skillLevel must NOT pollute other solo rows
                      document.getElementById('btnTemplate').click();
                      document.querySelector('button[data-dmg-mode="enhance"]').click();
                      setVal(document.getElementById('skillPer'), 10);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="attrPct"]'), 8);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="attr"]'), 864);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="extraLevel"]'), 4);
                      const readSolo = () => Object.fromEntries(
                        Array.from(document.querySelectorAll('#soloList .solo-row')).map(r => [
                          r.querySelector('span').textContent,
                          r.querySelector('b').textContent,
                        ])
                      );
                      const soloWithoutSkill = readSolo();
                      setVal(document.getElementById('skillAll'), 1);
                      const soloWithSkill = readSolo();

                      // Proc share checks (0.5/s = 3.0% default, with panel & gain effectDeepen / effectExtra)
                      document.getElementById('btnTemplate').click();
                      document.querySelector('button[data-dmg-mode="enhance"]').click();
                      setVal(document.getElementById('procShareRate'), 3.0);
                      setVal(document.getElementById('procCd'), 30);
                      setVal(document.getElementById('procMult'), 15);
                      const procPlainGain = document.getElementById('gainValue').textContent;
                      const procPlainSolo = readSolo();

                      // Stack 1st via procAdd (should not double-count), then type 2nd -> +6.00%
                      document.getElementById('procAdd').click();
                      const procAfterAddGain = document.getElementById('gainValue').textContent;
                      setVal(document.getElementById('procMult'), 15);
                      const procStackedGain = document.getElementById('gainValue').textContent;

                      // Panel effectDeepen=30% must NOT distort 60/40 share or 0.5/s proc base (3.00%),
                      // while properly diluting gain.effectDeepen (+16.9% => 40% * 16.9/130 = +5.20%)
                      // and keeping +10% timeSpeed strictly at 60% * 10% = +6.00%!
                      document.getElementById('procClear').click();
                      setVal(document.querySelector('input[data-scope="panel"][data-key="effectDeepen"]'), 30);
                      setVal(document.getElementById('procMult'), 15);
                      const procWithPanelEffectGain = document.getElementById('gainValue').textContent;
                      document.getElementById('procClear').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="effectDeepen"]'), 16.9);
                      const dilutedEdGain = document.getElementById('gainValue').textContent;
                      document.getElementById('btnReset').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="timeSpeed"]'), 10);
                      const tsWithPanelEdGain = document.getElementById('gainValue').textContent;

                      // Clean panel + 0.5/s proc + gain effectDeepen=100% + gain effectExtra=50% => 1.80 + 0.03*3 - 1 = +89.00%
                      document.getElementById('btnTemplate').click();
                      setVal(document.getElementById('procMult'), 15);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="effectDeepen"]'), 100);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="effectExtra"]'), 50);
                      const procWithGainEffectGain = document.getElementById('gainValue').textContent;

                      // CD reduce (default 35%, cap 50%) & timeSpeed (1 + min(1, ts)) checks — BODY ONLY (60% share)
                      document.getElementById('btnTemplate').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="cdReduce"]'), 10); // 60% * (0.65/0.55 - 1) = +10.91%
                      const cdPlus10Gain = document.getElementById('gainValue').textContent;
                      setVal(document.querySelector('input[data-scope="gain"][data-key="cdReduce"]'), 20); // capped at 50%: 60% * 30% = +18.00%
                      const cdCappedGain = document.getElementById('gainValue').textContent;
                      document.getElementById('btnReset').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="timeSpeed"]'), 20); // 60% * 20% = +12.00%
                      const tsPlus20Gain = document.getElementById('gainValue').textContent;
                      setVal(document.querySelector('input[data-scope="gain"][data-key="timeSpeed"]'), 120); // capped at 100%: 60% * 100% = +60.00%
                      const tsCappedGain = document.getElementById('gainValue').textContent;
                      // Combined +10% CD & +10% timeSpeed => body x1.30 => 60% * 30% = +18.00%
                      document.getElementById('btnReset').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="cdReduce"]'), 10);
                      setVal(document.querySelector('input[data-scope="gain"][data-key="timeSpeed"]'), 10);
                      const cdAndTsGain = document.getElementById('gainValue').textContent;

                      // Restore swordDamage=100 for persistence check below
                      document.getElementById('btnReset').click();
                      document.querySelector('button[data-dmg-mode="sword"]').click();
                      setVal(document.querySelector('input[data-scope="gain"][data-key="swordDamage"]'), 100);

                      return {
                        gainBefore,
                        soloCountBefore,
                        gainAfter,
                        stateAfter,
                        templateDmgGain,
                        swordGain,
                        soloWithoutSkill,
                        soloWithSkill,
                        procPlainGain,
                        procPlainSolo,
                        procAfterAddGain,
                        procStackedGain,
                        procWithPanelEffectGain,
                        dilutedEdGain,
                        tsWithPanelEdGain,
                        procWithGainEffectGain,
                        cdPlus10Gain,
                        cdCappedGain,
                        tsPlus20Gain,
                        tsCappedGain,
                        cdAndTsGain,
                      };
                    })()
                    """
                )

                assert res["gainBefore"] != "+0.00%", f"Expected gain before reset, got {res['gainBefore']}"
                assert res["soloCountBefore"] >= 4, f"Expected >=4 solo rows, got {res['soloCountBefore']}"
                assert res["gainAfter"] == "+0.00%", f"Expected +0.00% after reset, got {res['gainAfter']}"

                st = res["stateAfter"]
                # GAIN parts MUST be reset:
                assert st["gain"]["dmg"] == 0
                assert st["gain"]["global"] == 0
                assert st["gain"]["chaseProb"] == 100
                assert st["coverage"]["checks"] == {}
                assert st["skillLevel"]["all"] == 0
                assert all(s["level"] == 0 for s in st["skillLevel"]["skills"])
                assert st["crystal"]["effect"] == 0

                # BASE parts MUST be preserved:
                assert st["panel"]["attr"] == 50000
                assert st["panel"]["dmg"] == 700
                assert st["panel"]["armor"] == 3000
                assert st["damageMode"] == "sword"
                assert st["alchemy"] is False
                assert st["share"]["body"] == 70
                assert st["share"]["effect"] == 30
                assert st["crystal"]["counts"]["forcePM"] == 4
                assert st["crystal"]["values"]["forcePM"] == 3.0
                assert st["skillLevel"]["per"] == 12
                assert st["skillLevel"]["skills"][0]["share"] == 40
                assert st["proc"]["sharePerHalfSec"] == 3.2
                assert st["proc"]["effects"] == []
                assert st["proc"]["multiplier"] == 0

                # Math parity checks (550 template + 50% dmg => (1+6.0)/(1+5.5)-1 = +7.69%):
                assert res["templateDmgGain"] == "+7.69%", f"Bad 550 template +50% dmg: {res['templateDmgGain']}"
                assert res["swordGain"] == "+50.00%", f"Bad sword +100% swordDamage: {res['swordGain']}"

                # Proc share checks (including effectDeepen & effectExtra):
                assert res["procPlainGain"] == "+3.00%", res["procPlainGain"]
                assert res["procPlainSolo"]["特效伤害（等效 0.50/s）"] == "+3.00%", res["procPlainSolo"]
                assert res["procAfterAddGain"] == "+3.00%", res["procAfterAddGain"]
                assert res["procStackedGain"] == "+6.00%", res["procStackedGain"]
                # Panel effectDeepen=30%:
                # - 0.5/s proc scales with panel effectDeepen: 3.00% * 1.30 / (0.6 + 0.4*1.30) = +3.48%
                # - gain.effectDeepen (+16.9%) strictly diluted on 40% share: 40% * 16.9/130 = +5.20%
                # - +10% timeSpeed strictly on 60% body share: 60% * 10% = +6.00%
                assert res["procWithPanelEffectGain"] == "+3.48%", res["procWithPanelEffectGain"]
                assert res["dilutedEdGain"] == "+5.20%", res["dilutedEdGain"]
                assert res["tsWithPanelEdGain"] == "+6.00%", res["tsWithPanelEdGain"]
                assert res["procWithGainEffectGain"] == "+89.00%", res["procWithGainEffectGain"]

                # CD reduce & timeSpeed checks (body-only, 60% share):
                assert res["cdPlus10Gain"] == "+10.91%", res["cdPlus10Gain"]
                assert res["cdCappedGain"] == "+18.00%", res["cdCappedGain"]
                assert res["tsPlus20Gain"] == "+12.00%", res["tsPlus20Gain"]
                assert res["tsCappedGain"] == "+60.00%", res["tsCappedGain"]
                assert res["cdAndTsGain"] == "+18.00%", res["cdAndTsGain"]

                # Regression check: adding skillAll=1 must NOT change any other stat's solo gain
                assert res["soloWithoutSkill"]["+8% 属性增幅"] == "+2.35%", res["soloWithoutSkill"]
                assert res["soloWithoutSkill"]["+864 属性"] == "+2.47%", res["soloWithoutSkill"]
                assert res["soloWithoutSkill"]["+4 额外等级"] == "+5.11%", res["soloWithoutSkill"]
                assert res["soloWithSkill"]["+8% 属性增幅"] == "+2.35%", res["soloWithSkill"]
                assert res["soloWithSkill"]["+864 属性"] == "+2.47%", res["soloWithSkill"]
                assert res["soloWithSkill"]["+4 额外等级"] == "+5.11%", res["soloWithSkill"]
                assert res["soloWithSkill"]["技能等级"] == "+6.00%", res["soloWithSkill"]

                # Wait for debounced save to hit disk (hidden WebView2 may throttle setTimeout to ~1s)
                saved = None
                for _ in range(30):
                    saved = storage.load()
                    if saved is not None and saved.get("gain", {}).get("swordDamage") == 100:
                        break
                    time.sleep(0.1)
                assert saved is not None, "State was not persisted to userdata/state.json"
                assert saved["damageMode"] == "sword"
                assert saved["gain"]["swordDamage"] == 100

                # Reload page to verify previous session config restores from userdata/state.json
                win.load_url(url + "?reload=1")
                time.sleep(0.5)
                restored = None
                for _ in range(50):
                    try:
                        restored = win.evaluate_js(
                            "window.__ZZK_CALC__ && window.__ZZK_CALC__.state && window.__ZZK_CALC__.state.gain.swordDamage === 100 ? window.__ZZK_CALC__.state : null"
                        )
                    except Exception:
                        restored = None
                    if restored:
                        break
                    time.sleep(0.15)
                assert restored is not None, "State did not restore from userdata/state.json after reload"
                assert restored["damageMode"] == "sword"
                assert restored["gain"]["swordDamage"] == 100
                assert win.evaluate_js("document.getElementById('gainValue').textContent") == "+50.00%"
            except Exception as exc:
                errors.append(repr(exc))
            finally:
                win.destroy()

        try:
            webview.start(
                run_checks,
                window,
                gui="edgechromium",
                private_mode=False,
                storage_path=str(cfg.webview_cache_dir),
            )
        finally:
            server.stop()

    if errors:
        raise AssertionError("WebView2 E2E failed:\n" + "\n".join(errors))


def test_incremental_updater_and_fallback() -> None:
    """Verify manifest check, mirror fallback, incremental web hot-update, and SHA-256 verification."""
    import functools
    import shutil
    import threading
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as td:
        tmp = Path(td)
        client_root = tmp / "client"
        shutil.copytree(ROOT / "web", client_root / "web")
        cfg = make_test_config(client_root, web_dir=client_root / "web")

        # Build a mock remote repo with 1 changed file (js/config.mjs)
        remote_root = tmp / "remote"
        remote_update = remote_root / "update"
        shutil.copytree(ROOT / "web", remote_update / "web")
        changed_file = remote_update / "web" / "js" / "config.mjs"
        updated_text = changed_file.read_text(encoding="utf-8").replace("v3.3.6", "v3.3.7")
        changed_file.write_text(updated_text, encoding="utf-8")

        web_files = {}
        for f in (remote_update / "web").rglob("*"):
            if f.is_file():
                rel = f.relative_to(remote_update / "web").as_posix()
                web_files[rel] = {
                    "sha256": sha256_file(f),
                    "size": f.stat().st_size,
                    "path": f"web/{rel}",
                }
        manifest = {
            "schemaVersion": 1,
            "appVersion": "3.3.6",
            "webVersion": "3.3.7",
            "notes": "测试增量热更新",
            "baseUrl": "./",
            "webFiles": web_files,
        }
        (remote_update / "latest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

        handler = functools.partial(SimpleHTTPRequestHandler, directory=str(remote_root))

        class QuietHandler(SimpleHTTPRequestHandler):
            def log_message(self, format, *args):
                return

        remote_srv = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            functools.partial(QuietHandler, directory=str(remote_root)),
        )
        remote_thread = threading.Thread(target=remote_srv.serve_forever, daemon=True)
        remote_thread.start()
        remote_port = remote_srv.server_address[1]
        remote_manifest_url = f"http://127.0.0.1:{remote_port}/update/latest.json"

        storage = StateStorage(cfg.state_file)
        updater = UpdateManager(cfg)
        app_srv = LocalAppServer(cfg, storage, updater)
        app_url = app_srv.start()

        try:
            # Configure broken primary URL + working mirror URL to verify automatic fallback
            req = urllib.request.Request(
                app_url + "api/client/config",
                data=json.dumps({
                    "updateManifestUrl": "http://127.0.0.1:1/dead/latest.json",
                    "updateMirrorUrls": [remote_manifest_url],
                    "autoCheckUpdate": True,
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req) as resp:
                assert resp.status == 200

            # Trigger check
            req = urllib.request.Request(app_url + "api/client/update/check", data=b"{}", method="POST")
            with urllib.request.urlopen(req) as resp:
                st = json.loads(resp.read().decode("utf-8"))
                check = st["update"]["lastCheck"]
                assert check["available"] is True
                assert check["changedWebFiles"] == ["js/config.mjs"], check
                assert check["notes"] == "测试增量热更新"

            # Apply incremental update
            req = urllib.request.Request(app_url + "api/client/update/apply", data=b"{}", method="POST")
            with urllib.request.urlopen(req) as resp:
                assert resp.status == 200

            final_st = None
            for _ in range(40):
                with urllib.request.urlopen(app_url + "api/client/status") as resp:
                    final_st = json.loads(resp.read().decode("utf-8"))
                if final_st["update"]["phase"] in ("done", "error"):
                    break
                time.sleep(0.1)

            assert final_st is not None and final_st["update"]["phase"] == "done", final_st
            assert final_st["update"]["hotReloaded"] is True
            assert final_st["webVersion"] == "3.3.7"
            assert "v3.3.7" in (client_root / "web" / "js" / "config.mjs").read_text(encoding="utf-8")

            # Re-check should now report up-to-date
            req = urllib.request.Request(app_url + "api/client/update/check", data=b"{}", method="POST")
            with urllib.request.urlopen(req) as resp:
                st2 = json.loads(resp.read().decode("utf-8"))
                assert st2["update"]["lastCheck"]["available"] is False
        finally:
            app_srv.stop()
            remote_srv.shutdown()
            remote_srv.server_close()


if __name__ == "__main__":
    test_storage_and_http_server()
    print("[PASS] test_storage_and_http_server")
    test_incremental_updater_and_fallback()
    print("[PASS] test_incremental_updater_and_fallback")
    test_webview2_e2e()
    print("[PASS] test_webview2_e2e")
