# Waywatch

[English](README.md) | [中文](README.zh.md)

Waydroid 容器的本机资源监控：采样 cgroup v2，绘制 CPU、内存、I/O 与任务数曲线。
单文件 Zig 程序

![Waywatch dashboard](docs/img/dashboard.webp)

## 安装

下载最新 Linux x86_64 二进制：

```sh
wget -qO- https://github.com/ctxinf/waywatch/releases/latest/download/waywatch-linux-x86_64.tar.gz | tar xz
```

带版本号的包与校验和在 [Releases](https://github.com/ctxinf/waywatch/releases) 页。

或用 Docker 镜像 `ghcr.io/ctxinf/waywatch:latest`（见 [Docker](#docker)），
或从源码构建（见 [构建](#构建)）。

## 运行

```sh
./waywatch
./waywatch --interval 5 --history 21600 --port 28130
```

打开 http://localhost:28130/ 。默认每 15 秒采样，保留 86400 秒（1 天）；参数均为整数秒，
间隔 1 到 86400 秒，保留时长至少一个间隔，环形缓冲最多 86401 个点。
Ctrl+C 停止并清空历史，历史只在内存中。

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
      - /sys/fs/cgroup:/sys/fs/cgroup:ro
    command: ["--host", "0.0.0.0"]
    # command: ["--host", "0.0.0.0", "--interval", "5"]
```

cgroup 层级只读挂载，Waywatch 只读其中的 `/sys/fs/cgroup/lxc.payload.waydroid`。
不要直接 bind 挂这个子目录：Docker 会自动创建不存在的 bind 源目录，留下一个空的
`lxc.payload.waydroid` cgroup，导致 LXC 把 Waydroid 起成 `lxc.payload.waydroid-1`。
镜像内监听 0.0.0.0，端口映射只暴露到宿主机回环。

## 构建

Linux x86_64，Zig 0.16、Node 24：

```sh
npm ci && ./build.sh
```

产物是单个可执行文件，运行时无需 Node 或前端文件。

## 说明

- 默认只读 `/sys/fs/cgroup/lxc.payload.waydroid`，`--cgroup` 可指向其他 cgroup v2 目录。
- 目录消失或 `populated` 为 0 时标为未启动；文件缺失时对应值留空。
- 容器峰值来自 `memory.peak`，范围峰值来自所选时间窗口。
- CPU 和 I/O 速率按相邻样本的累计差计算，首次采样、容器切换或计数器回退时留空；
  I/O 汇总所有设备，含回环，可能重复计算底层磁盘流量。
- 每次请求 `/api` 返回全部保留样本，大窗口配合短间隔会增加浏览器和服务端负担。
- `python3 check.py` 用临时目录跑冒烟测试（本机端口 28131）。

## License

Apache-2.0
