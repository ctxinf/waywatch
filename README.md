# Waywatch

[English](README.md) | [中文](README.zh.md)

Local resource monitor for a Waydroid container: samples cgroup v2 and charts CPU, memory, I/O and task count.
Single-file Zig program

![Waywatch dashboard](docs/img/dashboard.webp)

## Installation

Download the latest Linux x86_64 binary:

```sh
wget -qO- https://github.com/ctxinf/waywatch/releases/latest/download/waywatch-linux-x86_64.tar.gz | tar xz
```

Versioned tarballs and checksums are on the [Releases](https://github.com/ctxinf/waywatch/releases) page.

Or use the Docker image `ghcr.io/ctxinf/waywatch:latest` (see [Docker](#docker)),
or build from source (see [Build](#build)).

## Run

```sh
./waywatch
./waywatch --interval 5 --history 21600 --port 28130
```

Open http://localhost:28130/ . Samples every 15 seconds by default, retains 86400 seconds (1 day);
all parameters are integer seconds, interval 1 to 86400, retention at least one interval,
ring buffer capped at 86401 points. Ctrl+C stops and clears history; history lives in memory only.

## Docker

```yaml
services:
  waywatch:
    image: ghcr.io/ctxinf/waywatch:latest
    container_name: waywatch
    restart: unless-stopped
    ports:
      - "127.0.0.1:28130:28130"
    volumes:
      - /sys/fs/cgroup/lxc.payload.waydroid:/waydroid-cgroup:ro
    command: ["--host", "0.0.0.0", "--cgroup", "/waydroid-cgroup"]
    # command: ["--host", "0.0.0.0", "--cgroup", "/waydroid-cgroup", "--interval", "5"]
```

Only the Waydroid cgroup is mounted, read-only, at `/waydroid-cgroup` inside the container
(mounting it under `/sys/fs/cgroup/` fails: that path is a read-only mount in the container,
so the mountpoint cannot be created). The image listens on 0.0.0.0 inside the
container; the port mapping exposes it on the host loopback only.
Start Waydroid once before the first `docker compose up` so the cgroup directory exists,
and restart the container after Waydroid restarts — the bind mount pins the old cgroup
inode, so a recreated container cgroup is not picked up on its own.

## Build

Linux x86_64, Zig 0.16, Node 24:

```sh
npm ci && ./build.sh
```

The result is a single executable; no Node or frontend files needed at runtime.

## Notes

- Reads `/sys/fs/cgroup/lxc.payload.waydroid` by default; `--cgroup` points it at another cgroup v2 directory.
- A missing directory or `populated` 0 means not started; missing files leave values blank.
- Container peak comes from `memory.peak`; range peak from the selected time window.
- CPU and I/O rates are diffs between adjacent samples, blank on first sample, container switch or counter rollback;
  I/O sums all devices including loopback, so it may double-count underlying disk traffic.
- Every `/api` request returns all retained samples; a large window with a short interval loads browser and server.
- `python3 check.py` runs a smoke test against a temporary directory (local port 28131).

## License

Apache-2.0
