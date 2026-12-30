"""Loop, metrónomo, bloqueo y duplicar/eliminar pistas. Uso: con `pnpm start` activo, python3 e2e/extra.py"""
import subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
tmp = Path(tempfile.mkdtemp())
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=6", str(tmp / "largo.ogg")], check=True)
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(tmp / "largo.ogg"), str(tmp / "largo.flac")], check=True)

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page(viewport={"width": 1366, "height": 800})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    btn = lambda name: page.get_by_role("button", name=name, exact=True)
    page.goto(URL)
    page.get_by_test_id("file-input").set_input_files([str(tmp / "largo.ogg"), str(tmp / "largo.flac")])
    expect(page.get_by_test_id("clip")).to_have_count(2)
    print("OK  importar OGG y FLAC")

    btn("Configuración").click()
    page.get_by_label("Fin del loop").fill("2")
    page.get_by_label("Inicio del loop").click()
    btn("Cerrar").click()
    btn("Loop").click()
    btn("Metrónomo").click()
    btn("Reproducir").click()
    bars = []
    for _ in range(24):  # 6 s; un compás a 120 BPM dura 2 s
        page.wait_for_timeout(250)
        bars.append(page.get_by_test_id("clock").inner_text().split(".")[0])
    btn("Detener").click()
    assert set(bars) == {"1"}, bars
    print("OK  el loop repite el compás 1 (con metrónomo)")

    lock = btn("Bloquear edición").first
    lock.click()
    clip = page.get_by_test_id("clip").first
    x = clip.bounding_box()["x"]
    y = clip.bounding_box()["y"]
    page.mouse.move(x + 40, y + 30); page.mouse.down(); page.mouse.move(x + 140, y + 30, steps=5); page.mouse.up()
    assert clip.bounding_box()["x"] == x
    btn("Eliminar clip").click()
    expect(page.get_by_test_id("clip")).to_have_count(2)
    print("OK  la pista bloqueada no permite mover ni eliminar clips")
    lock.click()

    page.get_by_label("Opciones de pista").first.click()
    page.get_by_role("button", name="Duplicar", exact=True).click()
    expect(page.get_by_test_id("clip")).to_have_count(3)
    page.locator("details[open]").evaluate_all("els => els.forEach(e => e.open = false)")
    page.get_by_label("Opciones de pista").nth(1).click()
    page.locator("details[open]").get_by_role("button", name="Eliminar").click()
    expect(page.get_by_test_id("clip")).to_have_count(2)
    print("OK  duplicar y eliminar pista")
    assert not errors, errors
    browser.close()
