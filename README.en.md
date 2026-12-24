# Waywatch

[中文](README.md)

Local resource monitor for a Waydroid container: samples cgroup v2 and charts CPU, memory, I/O and task count in the browser.
Single-file Zig program, frontend embedded, listens on 127.0.0.1 only. UI in English and Chinese.

![Waywatch dashboard](docs/img/dashboard.webp)

## Run

```sh
./waywatch
./waywatch --interval 5 --history 21600 --port 28130
```

Open http://localhost:28130/ . Samples every 15 seconds by default, retains 86400 seconds (1 day);
all parameters are integer seconds, interval 1 to 86400, retention at least one interval,
ring buffer capped at 86401 points. Ctrl+C stops and clears history; history lives in memory only.

## Docker

```sh
docker run -d --name waywatch \
  -p 127.0.0.1:28130:28130 \
  -v /sys/fs/cgroup:/sys/fs/cgroup:ro \
  ghcr.io/ctxinf/waywatch:latest
```

The image listens on 0.0.0.0 inside the container; the port mapping above exposes it on the host loopback only.
Extra flags go after the image name, e.g. `--interval 5`.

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
