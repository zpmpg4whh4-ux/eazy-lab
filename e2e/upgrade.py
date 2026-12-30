"""Comprueba que un proyecto creado con la v0.1 se abre en la versión nueva.

Uso: python3 e2e/upgrade.py seed    (con la v0.1 sirviendo en :3000)
     python3 e2e/upgrade.py check   (con la versión nueva sirviendo en :3000)
"""
import subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

URL = "http://localhost:3000"
profile = Path(tempfile.gettempdir()) / "eazy-upgrade-profile"
wav = Path(tempfile.gettempdir()) / "eazy-upgrade.wav"

with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(str(profile), service_workers="block", accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    name = page.get_by_label("Nombre del proyecto")
    if sys.argv[1] == "seed":
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "sine=duration=2", str(wav)], check=True)
        name.fill("Hecho en v01")
        name.press("Enter")
        page.get_by_test_id("file-input").set_input_files([str(wav)])
        expect(page.get_by_test_id("clip")).to_have_count(1)
        expect(page.get_by_test_id("save-status")).to_have_text("Guardado")
        print("OK  proyecto v0.1 creado")
    else:
        expect(name).to_have_value("Hecho en v01")
        expect(page.get_by_test_id("clip")).to_have_count(1)
        assert page.get_by_text("Audio faltante").count() == 0
        page.get_by_role("button", name="Batería", exact=True).click()
        expect(page.get_by_test_id("note-clip")).to_have_count(1)
        with page.expect_download():
            page.get_by_role("button", name="WAV", exact=True).click()
        print("OK  el proyecto v0.1 se abre, conserva su audio y admite instrumentos")
    assert not errors, errors
    ctx.close()
