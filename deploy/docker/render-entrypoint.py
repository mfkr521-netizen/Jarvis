#!/usr/bin/env python3
"""Container entrypoint for hosted web deployments."""

from __future__ import annotations

import os
import sys


def _replace_port(args: list[str], port: str) -> list[str]:
    updated = list(args)
    if "--port" in updated:
        index = updated.index("--port")
        if index + 1 < len(updated):
            updated[index + 1] = port
    elif "serve" in updated:
        updated.extend(["--port", port])
    return updated


args = list(sys.argv[1:])
if not args:
    args = ["serve", "--host", "0.0.0.0", "--port", "10000"]

# Render may expose the Docker command with or without the CLI executable.
# Avoid producing "jarvis jarvis serve ..." when an older dashboard setting
# already includes the executable name.
if args and args[0] == "jarvis":
    args = args[1:]

port = os.environ.get("PORT", "10000").strip() or "10000"
args = _replace_port(args, port)

provider_keys = (
    "GEMINI_API_KEY",
    "GOOGLE_API_KEY",
    "ANTHROPIC_API_KEY",
    "OPENROUTER_API_KEY",
)
provider_key_set = any(os.environ.get(key) for key in provider_keys)
print(
    "OpenJarvis container startup: "
    f"PORT={port}, "
    f"GEMINI_API_KEY={'set' if os.environ.get('GEMINI_API_KEY') else 'missing'}, "
    f"GOOGLE_API_KEY={'set' if os.environ.get('GOOGLE_API_KEY') else 'missing'}, "
    "OPENJARVIS_API_KEY="
    f"{'set' if os.environ.get('OPENJARVIS_API_KEY') else 'missing'}",
    file=sys.stderr,
    flush=True,
)

if "serve" in args:
    if "--host" not in args:
        args.extend(["--host", "0.0.0.0"])

    cloud_requested = "--engine" in args and (
        args[args.index("--engine") + 1 : args.index("--engine") + 2] == ["cloud"]
    )
    if cloud_requested and not provider_key_set:
        print(
            "OpenJarvis startup: cloud inference is configured but no provider "
            "API key is set. Set GEMINI_API_KEY or another supported provider key.",
            file=sys.stderr,
            flush=True,
        )

os.execvp("jarvis", ["jarvis", *args])
