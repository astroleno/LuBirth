#!/usr/bin/env python3
"""Build 4K texture levels from the project's 8K maps (requires libwebp)."""
import argparse
from pathlib import Path
import shutil
import subprocess


def main():
    textures = Path(__file__).resolve().parents[1] / "public" / "textures"
    parser = argparse.ArgumentParser()
    parser.add_argument("--day", action="store_true", help="Build daylight and cloud levels instead of night lights")
    args = parser.parse_args()
    encoder = shutil.which("cwebp")
    if not encoder:
        raise SystemExit("Install libwebp or put its cwebp executable on PATH")
    for layer in (["daymap", "clouds"] if args.day else ["nightmap"]):
        source = textures / f"8k_earth_{layer}.webp"
        target = textures / f"4k_earth_{layer}.webp"
        subprocess.run([encoder, "-quiet", "-q", "84" if args.day else "90", "-resize", "4096", "2048",
                        str(source), "-o", str(target)], check=True)
        print(f"{target.name}: 4096 × 2048, {target.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
