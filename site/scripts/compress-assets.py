#!/usr/bin/env python3
"""Этап А сжатия изображений (docs/SEO_SPEC.md §6.6, вариант 2 — нативный sips macOS).

assets/ → assets-optimized/ с той же структурой и теми же именами файлов.
Исходники только читаются: скрипт отказывается писать внутрь assets/ и сверяет
SHA-256 всех исходников до и после работы.

Правила:
  * длинная сторона: ≤ 2560 px для полноэкранных фото, ≤ 1600 px для карточек,
    сторис, постов и постеров; меньшие картинки не увеличиваются;
  * JPEG: качество 84 для фото, 90 для макетов с мелким текстом (сторис, посты, PDF-страницы);
  * PNG остаётся PNG (прозрачность, мелкий текст) — только уменьшение;
  * WebP (5 постов под именем .jpg) копируется как есть: sips WebP не записывает, уже сжат;
  * формат определяется по содержимому, а не по расширению; имя файла не меняется;
  * если результат не меньше исходника — копируется исходник без изменений (action=keep,
    если сторона больше лимита: такие исходники уже компактны, превышение ≤ 20 %);
  * не изображения (json, txt, xlsx) копируются как есть.

Запуск (из корня репо):  python3 -I site/scripts/compress-assets.py [--dry-run]
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "assets"
DST = ROOT / "assets-optimized"

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}

FULL = 2560   # полноэкранные фото
CARD = 1600   # карточки, сторис, посты, постеры
Q_PHOTO = 84
Q_TEXT = 90

# Правила по пути (первое совпадение по префиксу относительного пути)
RULES: list[tuple[str, int, int]] = [
    ("figma/", FULL, Q_PHOTO),                       # картинки, выгруженные из Figma (imageHash → assets/figma/)
    ("visual/", FULL, Q_TEXT),                       # слайды «Визуала»: скриншоты лент, мудборды, PDF — мелкий текст
    ("shoots/", FULL, Q_PHOTO),                      # слайдер съёмок в модалке
    ("404/", FULL, Q_PHOTO),                         # фото на весь первый экран
    ("edits-1208/an-cta-bg", FULL, Q_PHOTO),         # фон CTA
    ("edits-1208/an-stories/", CARD, Q_TEXT),
    ("edits-1208/realtor/", CARD, Q_TEXT),
    ("edits-1208/", CARD, Q_PHOTO),
    ("stories/", CARD, Q_TEXT),
    ("design/", CARD, Q_TEXT),
    ("reels/", CARD, Q_PHOTO),
    ("video-portfolio/", CARD, Q_PHOTO),
    ("form/", CARD, Q_PHOTO),
]


def rule_for(rel: str) -> tuple[int, int]:
    for prefix, cap, quality in RULES:
        if rel.startswith(prefix):
            return cap, quality
    return CARD, Q_PHOTO


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def snapshot(root: Path) -> dict[str, str]:
    return {
        str(p.relative_to(root)): sha256(p)
        for p in sorted(root.rglob("*"))
        if p.is_file() and p.name != ".DS_Store"
    }


def sips_info(path: Path) -> tuple[str, int, int]:
    out = subprocess.run(
        ["sips", "-g", "format", "-g", "pixelWidth", "-g", "pixelHeight", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout
    info = {}
    for line in out.splitlines()[1:]:
        key, _, value = line.strip().partition(": ")
        info[key] = value
    return info["format"], int(info["pixelWidth"]), int(info["pixelHeight"])


def jpeg_orientation(path: Path) -> int:
    """EXIF Orientation из APP1 (1 — без поворота). Без внешних библиотек."""
    data = path.read_bytes()[:65536]
    if data[:2] != b"\xff\xd8":
        return 1
    i = 2
    while i + 4 <= len(data) and data[i] == 0xFF:
        marker, size = data[i + 1], int.from_bytes(data[i + 2:i + 4], "big")
        if marker == 0xE1 and data[i + 4:i + 10] == b"Exif\x00\x00":
            t = i + 10
            endian = "little" if data[t:t + 2] == b"II" else "big"
            ifd = t + int.from_bytes(data[t + 4:t + 8], endian)
            for n in range(int.from_bytes(data[ifd:ifd + 2], endian)):
                e = ifd + 2 + n * 12
                if int.from_bytes(data[e:e + 2], endian) == 0x0112:
                    return int.from_bytes(data[e + 8:e + 10], endian)
            return 1
        i += 2 + size
    return 1


def assert_outside_src(path: Path) -> None:
    resolved = path.resolve()
    if resolved == SRC.resolve() or SRC.resolve() in resolved.parents:
        sys.exit(f"ОТКАЗ: попытка записи внутрь исходников: {resolved}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="только план, без записи")
    parser.add_argument("--only", nargs="+", metavar="ПУТЬ", help="только эти файлы/папки (пути от assets/, напр. figma/), отчёт не перезаписывается")
    args = parser.parse_args()

    assert_outside_src(DST)
    print(f"Источник: {SRC}\nРезультат: {DST}")
    print("Контрольные суммы исходников (до)…")
    before = snapshot(SRC)
    print(f"  файлов: {len(before)}")

    rows = []
    files = sorted(p for p in SRC.rglob("*") if p.is_file() and p.name != ".DS_Store")
    if args.only:
        files = [p for p in files if any(str(p.relative_to(SRC)).startswith(o) for o in args.only)]
    tmpdir = Path(tempfile.mkdtemp(prefix="jr-compress-"))

    for n, src in enumerate(files, 1):
        rel = str(src.relative_to(SRC))
        dst = DST / rel
        assert_outside_src(dst)
        src_size = src.stat().st_size

        if src.suffix.lower() not in IMAGE_EXT:
            action, out_size, fmt, w, h, cap, quality, orient = "copy", src_size, "-", 0, 0, 0, 0, 1
            if not args.dry_run:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
        else:
            fmt, w, h = sips_info(src)
            cap, quality = rule_for(rel)
            orient = jpeg_orientation(src) if fmt == "jpeg" else 1
            # WebP sips читает, но не записывает (exit 13) — такие файлы копируются как есть
            resize = max(w, h) > cap and fmt != "webp"
            cmd = ["sips"]
            if fmt == "jpeg":
                cmd += ["-s", "format", "jpeg", "-s", "formatOptions", str(quality)]
            elif not resize:
                cmd = []  # PNG/WebP без уменьшения — пересжимать нечем, копируем
            if cmd and resize:
                cmd += ["-Z", str(cap)]

            action, out_size = "copy", src_size
            if cmd and not args.dry_run:
                tmp = tmpdir / f"{n}{src.suffix}"
                subprocess.run(cmd + [str(src), "--out", str(tmp)], check=True, capture_output=True)
                if tmp.stat().st_size < src_size:
                    dst.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(tmp), dst)
                    action, out_size = ("resize" if resize else "recompress"), dst.stat().st_size
                else:
                    # Исходник уже компактнее (напр. экспорт Instagram): берём его, даже если сторона
                    # чуть больше лимита — повторное сжатие дало бы больший вес и лишние артефакты
                    tmp.unlink()
                    action = "keep" if resize else "copy"
            elif cmd:
                action = "resize" if resize else "recompress"
            if action in ("copy", "keep") and not args.dry_run:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)

        rows.append([rel, fmt, w, h, cap, quality, orient, action, src_size, out_size])
        if n % 50 == 0:
            print(f"  {n}/{len(files)}")

    shutil.rmtree(tmpdir, ignore_errors=True)

    print("Контрольные суммы исходников (после)…")
    after = snapshot(SRC)
    changed = [k for k in before if before.get(k) != after.get(k)] + [k for k in after if k not in before]
    if changed:
        sys.exit(f"ОШИБКА: исходники изменились: {changed[:10]}")
    print(f"  исходники не изменены: {len(after)} файлов, SHA-256 совпадают")

    total_src = sum(r[8] for r in rows)
    total_out = sum(r[9] for r in rows)
    by_action: dict[str, int] = {}
    for r in rows:
        by_action[r[7]] = by_action.get(r[7], 0) + 1
    rotated = [r[0] for r in rows if r[6] not in (0, 1)]
    kept = [r for r in rows if r[7] == "keep"]
    if kept:
        worst = max(max(r[2], r[3]) / r[4] for r in kept)
        print(f"Оставлены исходники больше лимита (уже компактнее пересжатых): {len(kept)}, макс. превышение {worst - 1:.0%}")
    print(f"Действия: {by_action}")
    print(f"Объём: {total_src / 2**20:.1f} МБ → {total_out / 2**20:.1f} МБ")
    if rotated:
        print(f"JPEG с EXIF-поворотом ≠ 1 ({len(rotated)}): {rotated[:10]}")

    if args.only:
        for r in rows:
            print(f"  {r[0]}: {r[2]}x{r[3]} {r[7]} {r[8] // 1024} → {r[9] // 1024} КБ")
    elif not args.dry_run:
        report = DST / "_report.csv"
        with report.open("w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(["file", "format", "width", "height", "cap", "quality", "exif_orientation", "action", "src_bytes", "out_bytes"])
            w.writerows(rows)
        print(f"Отчёт: {report.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
