#!/usr/bin/env python3
"""Jeden commit przez Git Data API. Uzycie: push_one.py 'wiadomosc' plik1 plik2..."""
import base64
import json
import sys
import urllib.request

REPO = "Isithunzi000/arkadia-dargoth-arkbieg"
ROOT = "/mnt/agents/output/ref-arkbieg"

with open("/mnt/agents/upload/Arkadia Github API.txt", encoding="utf-8") as f:
    TOKEN = next(l for l in f.read().splitlines() if l.strip().startswith("github_pat_"))

msg = sys.argv[1]
files = sys.argv[2:]
if not msg.isascii():
    print("WIADOMOSC NIE-ASCII, przerywam")
    sys.exit(1)

def api(method, path, body=None):
    req = urllib.request.Request(
        f"https://api.github.com{path}",
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Accept": "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "arkbieg-push",
        },
        data=json.dumps(body).encode() if body is not None else None,
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())

ref = api("GET", f"/repos/{REPO}/git/ref/heads/main")
parent = ref["object"]["sha"]

entries = []
for rel in files:
    if rel.endswith(":DELETE"):
        entries.append({"path": rel[:-7], "mode": "100644", "type": "blob", "sha": None})
        continue
    with open(f"{ROOT}/{rel}", "rb") as f:
        raw = f.read()
    b = api("POST", f"/repos/{REPO}/git/blobs", {
        "content": base64.b64encode(raw).decode(),
        "encoding": "base64",
    })
    entries.append({"path": rel, "mode": "100644", "type": "blob", "sha": b["sha"]})

tree = api("POST", f"/repos/{REPO}/git/trees", {"base_tree": parent, "tree": entries})
commit = api("POST", f"/repos/{REPO}/git/commits", {
    "message": msg,
    "tree": tree["sha"],
    "parents": [parent],
})
api("PATCH", f"/repos/{REPO}/git/refs/heads/main", {"sha": commit["sha"]})
verify = api("GET", f"/repos/{REPO}/git/ref/heads/main")
ok = verify["object"]["sha"] == commit["sha"]
print(f"{'OK ' if ok else 'BLAD'} {commit['sha'][:10]} {msg}")
sys.exit(0 if ok else 1)
