#!/usr/bin/env python3
"""Retire completed atlas rollbacks. Follow only the verified production chain."""
import argparse, fcntl, hashlib, os, re, shutil, stat, time
from pathlib import Path

def sha(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError(path)
    return hashlib.sha256(path.read_bytes()).hexdigest()

def candidates(root, now):
    if root.resolve() != root:
        raise ValueError(root)
    live = root / 'history-voronezh'
    if live.resolve() != live:
        raise ValueError(live)
    current = sha(live / 'index.html')
    links = {}
    for d in root.glob('.atlas-*'):
        if (not re.fullmatch(r'\.atlas-[a-f0-9]{7,40}', d.name)
                or d.resolve() != d or not d.is_dir()
                or {p.name for p in d.iterdir()} != {'verified', 'previous'}):
            continue
        prev = d / 'previous'
        if prev.resolve() != prev or (d/'verified').is_symlink():
            continue
        digest = (d/'verified').read_text().strip()
        links.setdefault(digest, []).append(d)
    chain = []
    while current in links:
        if len(links[current]) != 1 or links[current][0] in chain:
            return []
        d = links[current][0]
        prev = d / 'previous'
        if not (prev/'voronezh.gz').is_file():
            return []
        chain.append(d)
        current = sha(prev/'index.html')
    return [d for d in chain[1:] if d.stat().st_mtime < now-7*86400]

def safe(d):
    allowed = {'.pmtiles','.png','.css','.xml','.txt','.gz','.json','.html','.js','.jpg','.csv'}
    if not shutil.rmtree.avoids_symlink_attacks:
        return False
    for proc in Path('/proc').glob('[0-9]*/cwd'):
        try:
            cwd = proc.resolve(strict=True)
        except OSError:
            continue
        if d == cwd or d in cwd.parents:
            return False
    for path in [d, *d.rglob('*')]:
        st = path.lstat()
        if path.is_symlink() or (path.is_dir() and path.is_mount()) or (path.name.startswith('.') and path != d):
            return False
        if stat.S_ISDIR(st.st_mode):
            continue
        if not stat.S_ISREG(st.st_mode) or (path != d/'verified' and path.suffix not in allowed):
            return False
    return True

def rotate(root, apply):
    for d in reversed(candidates(root,time.time())):
        if not safe(d) or d not in candidates(root,time.time()):
            break
        print('retire' if apply else 'candidate', d)
        if apply:
            shutil.rmtree(d)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    with open('/run/history-publish.lock','a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        rotate(Path('/var/www'), args.apply)
