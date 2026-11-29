#!/usr/bin/env python3
"""Build the Foundry download ZIP and manifest for a GitHub version tag."""

import argparse
import json
import os
from pathlib import Path
import re
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile


def build_release(root: Path, output: Path, tag: str, repository: str) -> None:
    manifest = json.loads((root / "module.json").read_text(encoding="utf-8-sig"))
    if not re.fullmatch(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", tag):
        raise ValueError("Enter a release version in the form MAJOR.MINOR.PATCH in GitHub Actions (or pass --tag vMAJOR.MINOR.PATCH to this script).")
    if tag != f'v{manifest["version"]}':
        raise ValueError(f'The release version must match module.json ({manifest["version"]}).')
    if manifest["id"] != "nomina-dialects" or not re.fullmatch(
        r"[A-Za-z0-9-]+/nomina-dialects", repository, flags=re.IGNORECASE | re.ASCII
    ):
        raise ValueError("The repository and module ID must identify Nomina Dialects.")

    repository_url = f"https://github.com/{repository}"
    archive_name = f'{manifest["id"]}.zip'
    manifest.update(
        url=repository_url,
        manifest=f"{repository_url}/releases/latest/download/module.json",
        download=f"{repository_url}/releases/download/{tag}/{archive_name}",
    )

    runtime_files = []
    for name in ("data", "lang", "scripts", "styles", "templates"):
        directory = root / name
        if not directory.is_dir() or directory.is_symlink():
            raise ValueError(f"Expected runtime directory: {name}")
        for path in sorted(directory.rglob("*")):
            if path.is_symlink():
                raise ValueError(f"Runtime resources must not contain symlinks: {path.relative_to(root)}")
            if path.is_file():
                runtime_files.append(path)

    paths = {path.relative_to(root).as_posix() for path in runtime_files}
    manifest_paths = manifest["esmodules"] + manifest["styles"] + [language["path"] for language in manifest["languages"]]
    if missing := set(manifest_paths) - paths:
        raise ValueError(f"Missing manifest resources: {', '.join(sorted(missing))}")

    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as temporary:
        staging = Path(temporary)
        manifest_path = staging / "module.json"
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        archive_path = staging / archive_name
        with ZipFile(archive_path, "w", compression=ZIP_DEFLATED) as archive:
            archive.write(manifest_path, "module.json")
            for path in runtime_files:
                archive.write(path, path.relative_to(root).as_posix())
        with ZipFile(archive_path) as archive:
            if archive.testzip() is not None:
                raise ValueError("Release ZIP failed its integrity check.")
        archive_path.replace(output / archive_name)
        manifest_path.replace(output / "module.json")

    print(f"Built {archive_name} and module.json for {tag} ({len(paths) + 1} runtime files).")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", required=True)
    parser.add_argument("--repository", default=os.environ.get("GITHUB_REPOSITORY", ""))
    parser.add_argument("--output", type=Path, default=Path("release"))
    args = parser.parse_args()
    try:
        build_release(Path.cwd(), args.output, args.tag, args.repository)
    except (KeyError, OSError, TypeError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
