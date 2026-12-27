"""Compiles the engine into the wheel. Needs Blood (https://github.com/anomalyco/blood) and Clang."""

import os
import platform
import shutil
import subprocess
from pathlib import Path

from hatchling.builders.hooks.plugin.interface import BuildHookInterface

TAGS = {
    ("Linux", "x86_64"): "manylinux_2_34_x86_64",
    ("Linux", "aarch64"): "manylinux_2_34_aarch64",
    ("Darwin", "arm64"): "macosx_14_0_arm64",  # it needs 14.4, but pip only knows tags that end in 0
}


class CustomBuildHook(BuildHookInterface):
    def initialize(self, version, build_data):
        root = Path(self.root)
        engine = root / "python/hemog/bin/hemog"
        engine.parent.mkdir(exist_ok=True)
        blood = shutil.which("blood") or str(Path.home() / ".blood/bin/blood")
        # BLOOD_CPU=generic, a workaround for development builds, would drop AVX2 and slow the engine down
        env = {key: value for key, value in os.environ.items() if key != "BLOOD_CPU"}
        if (platform.system(), platform.machine()) == ("Linux", "x86_64"):
            # or Blood 0.0.25 makes it need glibc 2.42, until https://github.com/anomalyco/blood/pull/7326 is released
            env["BLOOD_CPU"] = "haswell"
        subprocess.run([blood, "pkg", "fetch"], cwd=root / "engine", env=env, check=True)
        subprocess.run([blood, "build", "hemog.main", "-o", str(engine)], cwd=root / "engine", env=env, check=True)
        build_data["pure_python"] = False
        build_data["tag"] = f"py3-none-{TAGS[platform.system(), platform.machine()]}"
