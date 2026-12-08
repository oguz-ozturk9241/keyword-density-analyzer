#!/usr/bin/env python3
"""
Builds languages/*.mo from languages/*.po (standard library only) and checks
that every translatable string in the PHP file has a translation.

Usage: python tools/build-translations.py
"""
import ast
import re
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOMAIN = "keyword-density-analyzer"


def parse_po(path):
    entries, msgid, msgstr, current = {}, None, None, None
    for line in path.read_text(encoding="utf-8").splitlines() + [""]:
        line = line.strip()
        if line.startswith("msgid "):
            if msgid is not None:
                entries[msgid] = msgstr
            msgid, msgstr, current = ast.literal_eval(line[6:]), "", "id"
        elif line.startswith("msgstr "):
            msgstr, current = ast.literal_eval(line[7:]), "str"
        elif line.startswith('"') and current:
            value = ast.literal_eval(line)
            if current == "id":
                msgid += value
            else:
                msgstr += value
        elif not line and msgid is not None:
            entries[msgid] = msgstr
            msgid, current = None, None
    return entries


def write_mo(entries, path):
    keys = sorted(entries)
    ids = [k.encode("utf-8") for k in keys]
    strs = [entries[k].encode("utf-8") for k in keys]
    n = len(keys)
    key_start = 7 * 4 + 16 * n
    value_start = key_start + sum(len(i) + 1 for i in ids)
    key_table, value_table, offset = [], [], key_start
    for i in ids:
        key_table += [len(i), offset]
        offset += len(i) + 1
    offset = value_start
    for s in strs:
        value_table += [len(s), offset]
        offset += len(s) + 1
    out = struct.pack("Iiiiiii", 0x950412DE, 0, n, 7 * 4, 7 * 4 + n * 8, 0, 0)
    out += struct.pack(f"{2 * n}i", *key_table) + struct.pack(f"{2 * n}i", *value_table)
    out += b"".join(i + b"\0" for i in ids) + b"".join(s + b"\0" for s in strs)
    path.write_bytes(out)


def php_strings():
    php = (ROOT / f"{DOMAIN}.php").read_text(encoding="utf-8")
    found = set(re.findall(r"(?:__|_e|esc_html__|esc_html_e|esc_attr__|esc_attr_e)\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'" + DOMAIN, php))
    header = re.search(r"Plugin Name:\s*(.+)", php).group(1).strip(), re.search(r"Description:\s*(.+)", php).group(1).strip()
    return {s.replace("\\'", "'") for s in found} | set(header)


def main():
    ok = True
    needed = php_strings()
    for po in sorted((ROOT / "languages").glob("*.po")):
        entries = parse_po(po)
        missing = sorted(s for s in needed if not entries.get(s))
        unused = sorted(k for k in entries if k and k not in needed)
        if missing:
            ok = False
            print(f"{po.name}: {len(missing)} missing translation(s):")
            for s in missing:
                print("   ", s)
        if unused:
            print(f"{po.name}: {len(unused)} unused entr(y/ies): {unused}")
        write_mo(entries, po.with_suffix(".mo"))
        print(f"{po.with_suffix('.mo').name}: {len([k for k in entries if k])} strings written")
    print(f"PHP file has {len(needed)} translatable strings")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
