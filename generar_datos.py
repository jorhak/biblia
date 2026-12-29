#!/usr/bin/env python3
"""Convierte biblia_rvr1960.csv en datos.js (estructura: libro -> capitulo -> versiculo -> texto)."""
import csv
import json

ENTRADA = "biblia_rvr1960.csv"
SALIDA = "datos.js"

datos = {}
with open(ENTRADA, encoding="utf-8-sig") as f:
    r = csv.DictReader(f)
    for fila in r:
        libro = fila["libro"].strip()
        cap = fila["capitulo"].strip()
        ver = fila["versiculo"].strip()
        texto = fila["texto"].strip()
        datos.setdefault(libro, {}).setdefault(cap, {})[ver] = texto

with open(SALIDA, "w", encoding="utf-8") as f:
    f.write("// Generado automaticamente desde biblia_rvr1960.csv (Reina-Valera 1960)\n")
    f.write("window.BIBLIA = ")
    json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print("OK ->", SALIDA)