# Waywatch

Linux x86_64 本机编译使用 Zig 0.16、libc、Node 24。执行 `npm ci && ./build.sh` 构建。
默认使用 `ReleaseSmall -fstrip` 优化文件大小并移除调试信息。
单独复制可执行文件即可运行，运行时无需 Node 或前端文件。

```sh
./waywatch
./waywatch --interval 5 --history 21600 --port 28130
```

访问 http://localhost:28130/ 。仅监听 IPv4 回环地址。Ctrl+C 停止并清空历史。
默认每 15 秒采样，保留 86400 秒（1 天）。参数均为整数秒，间隔为 1 到 86400 秒，
保留时长至少一个间隔，环形缓冲最多 86401 个点。每次请求 /api 返回全部保留样本。
大窗口配合短间隔会增加浏览器和服务端负担。

默认只读 /sys/fs/cgroup/lxc.payload.waydroid，可用 --cgroup 指向其他 cgroup v2 目录。
目录消失或 populated 为 0 时标为未启动。文件缺失时对应值为空。
容器峰值来自 memory.peak，范围峰值来自所选时间窗口。CPU 和 I/O 速率按相邻样本的累计差计算，
首次采样、容器切换或计数器回退时留空。I/O 含回环设备，可能重复计算底层磁盘流量。
内存图左上角可切换分类。悬停查看历史，图底部为最新数据。

运行 python3 check.py 可用临时目录测试状态变化和历史上限，使用本机端口 28131。
