#!/usr/bin/env python3
"""Validate SEO V2 registries with a standards-compliant Draft 2020-12 engine."""

import json
from importlib.metadata import version
from pathlib import Path

try:
    from jsonschema import Draft202012Validator, FormatChecker
except ModuleNotFoundError as error:
    raise SystemExit(
        "Missing jsonschema. Create an isolated environment and install "
        "requirements-seo-v2.txt before running this validator."
    ) from error


ROOT = Path(__file__).resolve().parent.parent
PAIRS = (
    (
        ROOT / "references/seo-v2/research-claims.schema.json",
        ROOT / "references/seo-v2/research-claims.json",
    ),
    (
        ROOT / "references/seo-v2/rules.schema.json",
        ROOT / "references/seo-v2/rules.json",
    ),
    (
        ROOT / "references/seo-v2/research-source-verification.schema.json",
        ROOT / "references/seo-v2/research-source-verification.json",
    ),
)


def main() -> int:
    for schema_path, instance_path in PAIRS:
        schema = json.loads(schema_path.read_text(encoding="utf-8"))
        instance = json.loads(instance_path.read_text(encoding="utf-8"))
        Draft202012Validator.check_schema(schema)
        validator = Draft202012Validator(schema, format_checker=FormatChecker())
        errors = sorted(
            validator.iter_errors(instance),
            key=lambda item: tuple(str(part) for part in item.absolute_path),
        )
        if errors:
            print(f"FAIL {instance_path.relative_to(ROOT)}: {len(errors)} error(s)")
            for error in errors[:20]:
                location = "/".join(str(part) for part in error.absolute_path) or "<root>"
                print(f"  {location}: {error.message}")
            return 1
        print(
            f"PASS {instance_path.relative_to(ROOT)} against "
            f"{schema_path.relative_to(ROOT)}"
        )

    installed_version = version("jsonschema")
    print(
        f"JSON Schema Draft 2020-12: {len(PAIRS)}/{len(PAIRS)} PASS "
        f"(jsonschema {installed_version})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
