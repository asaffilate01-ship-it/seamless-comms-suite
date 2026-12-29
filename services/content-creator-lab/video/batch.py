"""Private workstation batch for authorised videos, never a network endpoint."""
import argparse
import json
import os
from pathlib import Path
import subprocess
from intake import media


def batch(sources, output, model, interval, extract=media):
    if not 1 <= len(sources) <= 12 or not (model or interval):
        raise ValueError("Choose 1–12 local recordings and speech or OCR")
    output.mkdir(mode=0o700, exist_ok=False)
    results = []
    for n, path in enumerate(sources, 1):
        name = f"track-{n:02}.json"
        row = {"source": path.name, "track": name}
        try:
            if path.is_symlink() or not path.is_file():
                raise ValueError("Use a regular local file")
            cues = extract(path, model, interval)
            data = json.dumps(cues, ensure_ascii=False).encode()
            if len(data) > 4000000 or len(cues) > 50000:
                row["status"] = "split recording"
            else:
                (output / name).write_bytes(data)
                row["status"] = "ready"
        except (ValueError, OSError, subprocess.SubprocessError, RuntimeError, ImportError):
            row["status"] = "check media and dependencies"
        results.append(row)
    (output / "staff-index.txt").write_text(json.dumps(results, indent=2), encoding="utf-8")
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--authorised", action="store_true", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model")
    parser.add_argument("--ocr-every", type=int, default=0)
    parser.add_argument("sources", type=Path, nargs="+")
    args = parser.parse_args()
    os.umask(0o077)
    report = batch(args.sources, args.output, args.model, args.ocr_every)
    print(sum(r["status"] == "ready" for r in report), "ready of", len(report))
    raise SystemExit(int(any(r["status"] != "ready" for r in report)))
