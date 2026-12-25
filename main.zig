const std = @import("std");
const c = @cImport({
    @cInclude("unistd.h");
    @cInclude("sys/socket.h");
    @cInclude("netinet/in.h");
    @cInclude("sys/stat.h");
    @cInclude("fcntl.h");
    @cInclude("errno.h");
    @cInclude("time.h");
    @cInclude("pthread.h");
});
const alloc = std.heap.c_allocator;
const Num = ?u64;
const Sample = struct {
    t: i64,
    id: u64 = 0,
    state: enum { offline, unknown, frozen, running } = .unknown,
    mem: Num = null,
    peak: Num = null,
    swap: Num = null,
    anon: Num = null,
    file: Num = null,
    kernel: Num = null,
    cpu: Num = null,
    user: Num = null,
    system: Num = null,
    read: Num = null,
    write: Num = null,
    tasks: Num = null,
};
var path: [*:0]const u8 = "/sys/fs/cgroup/lxc.payload.waydroid";
var interval: u32 = 15;
var history: u32 = 86400;
var ring: []Sample = undefined;
var end: usize = 0;
var mutex: c.pthread_mutex_t = std.mem.zeroes(c.pthread_mutex_t);
fn number(s: []const u8) Num {
    return std.fmt.parseInt(u64, std.mem.trim(u8, s, " \n\t"), 10) catch null;
}
fn read(dir: c_int, name: [*:0]const u8, b: []u8) ?[]const u8 {
    const fd = c.openat(dir, name, c.O_RDONLY);
    if (fd < 0) return null;
    defer _ = c.close(fd);
    var n: usize = 0;
    while (n < b.len) {
        const got = c.read(fd, b[n..].ptr, b.len - n);
        if (got < 0) return null;
        if (got == 0) return b[0..n];
        n += @intCast(got);
    }
    return null;
}
fn field(data: []const u8, key: []const u8) Num {
    var lines = std.mem.tokenizeScalar(u8, data, '\n');
    while (lines.next()) |line| if (std.mem.startsWith(u8, line, key)) return number(line[key.len..]);
    return null;
}
fn total(data: []const u8, key: []const u8) Num {
    var tokens = std.mem.tokenizeAny(u8, data, " \n\t");
    var sum: u64 = 0;
    while (tokens.next()) |token| {
        if (std.mem.startsWith(u8, token, key)) sum +|= number(token[key.len..]) orelse return null;
    }
    return sum;
}
fn now(clock: c_int) i64 {
    var ts: c.timespec = undefined;
    _ = c.clock_gettime(clock, &ts);
    return ts.tv_sec * 1000 + @divTrunc(ts.tv_nsec, 1000000);
}
fn sample() Sample {
    var s = Sample{ .t = now(c.CLOCK_REALTIME) };
    const dir = c.open(path, c.O_DIRECTORY | c.O_RDONLY);
    if (dir < 0) {
        if (std.c.errno(-1) == .NOENT) s.state = .offline;
        return s;
    }
    defer _ = c.close(dir);
    var st: c.struct_stat = undefined;
    if (c.fstat(dir, &st) == 0) s.id = st.st_ino;
    var b: [65536]u8 = undefined;
    if (read(dir, "cgroup.events", &b)) |d| {
        if (field(d, "populated ") == 0) {
            s.state = .offline;
            return s;
        }
        if (field(d, "populated ") == 1) if (field(d, "frozen ")) |f| {
            s.state = if (f == 1) .frozen else .running;
        };
    }
    inline for (.{ "memory.current", "memory.peak", "memory.swap.current", "pids.current" }, .{ "mem", "peak", "swap", "tasks" }) |name, k| {
        if (read(dir, name, &b)) |d| @field(s, k) = number(d);
    }
    if (read(dir, "memory.stat", &b)) |d| {
        s.anon = field(d, "anon ");
        s.file = field(d, "file ");
        s.kernel = field(d, "kernel ");
    }
    if (read(dir, "cpu.stat", &b)) |d| {
        s.cpu = field(d, "usage_usec ");
        s.user = field(d, "user_usec ");
        s.system = field(d, "system_usec ");
    }
    if (read(dir, "io.stat", &b)) |d| {
        s.read = total(d, "rbytes=");
        s.write = total(d, "wbytes=");
    }
    return s;
}
fn collect(_: ?*anyopaque) callconv(.c) ?*anyopaque {
    while (true) {
        const start = now(c.CLOCK_MONOTONIC);
        const s = sample();
        _ = c.pthread_mutex_lock(&mutex);
        ring[end % ring.len] = s;
        end += 1;
        _ = c.pthread_mutex_unlock(&mutex);
        const delay = start + interval * 1000 - now(c.CLOCK_MONOTONIC);
        if (delay > 0) {
            var ts = c.timespec{ .tv_sec = @divTrunc(delay, 1000), .tv_nsec = @mod(delay, 1000) * 1000000 };
            _ = c.nanosleep(&ts, null);
        }
    }
}
fn snapshot() ![]u8 {
    _ = c.pthread_mutex_lock(&mutex);
    const len = @min(end, ring.len);
    const copy = alloc.alloc(Sample, len) catch |err| {
        _ = c.pthread_mutex_unlock(&mutex);
        return err;
    };
    for (copy, 0..) |*s, i| s.* = ring[(end - len + i) % ring.len];
    _ = c.pthread_mutex_unlock(&mutex);
    defer alloc.free(copy);
    var first: usize = 0;
    while (first < len and copy[first].t < now(c.CLOCK_REALTIME) - @as(i64, history) * 1000) first += 1;
    return std.json.Stringify.valueAlloc(alloc, .{ .cgroup = std.mem.span(path), .interval = interval, .history = history, .samples = copy[first..] }, .{});
}
fn send(fd: c_int, data: []const u8) bool {
    var rest = data;
    while (rest.len > 0) {
        const n = c.send(fd, rest.ptr, rest.len, c.MSG_NOSIGNAL);
        if (n <= 0) return false;
        rest = rest[@intCast(n)..];
    }
    return true;
}
fn handle(fd: c_int) !void {
    defer _ = c.close(fd);
    const timeout = c.timeval{ .tv_sec = 2, .tv_usec = 0 };
    for ([_]c_int{ c.SO_RCVTIMEO, c.SO_SNDTIMEO }) |opt| _ = c.setsockopt(fd, c.SOL_SOCKET, opt, &timeout, @sizeOf(c.timeval));
    var buf: [8192]u8 = undefined;
    var used: usize = 0;
    while (std.mem.indexOf(u8, buf[0..used], "\r\n\r\n") == null) {
        const n = c.recv(fd, buf[used..].ptr, buf.len - used, 0);
        if (n <= 0) return;
        used += @intCast(n);
    }
    const request = buf[0..used];
    const api = std.mem.startsWith(u8, request, "GET /api ");
    const js = std.mem.startsWith(u8, request, "GET /app.js ");
    const body: []const u8 = if (api) try snapshot() else if (js) @embedFile("dist/app.js") else if (std.mem.startsWith(u8, request, "GET / ")) @embedFile("index.html") else {
        _ = send(fd, "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
        return;
    };
    defer if (api) alloc.free(body);
    const mime: []const u8 = if (api) "application/json" else if (js) "text/javascript" else "text/html";
    if (send(fd, try std.fmt.bufPrint(&buf, "HTTP/1.1 200 OK\r\nContent-Type: {s}; charset=utf-8\r\nContent-Length: {d}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n", .{ mime, body.len }))) _ = send(fd, body);
}
fn parseHost(s: []const u8) !u32 {
    var addr: u32 = 0;
    var parts = std.mem.splitScalar(u8, s, '.');
    var n: u32 = 0;
    while (parts.next()) |part| {
        if (n == 4) return error.InvalidHost;
        addr = (addr << 8) | (std.fmt.parseInt(u8, part, 10) catch return error.InvalidHost);
        n += 1;
    }
    if (n != 4) return error.InvalidHost;
    return addr;
}
pub fn main(init: std.process.Init.Minimal) !void {
    var args = init.args.iterate();
    _ = args.skip();
    var port: u16 = 28130;
    var host: u32 = 0x7f000001;
    while (args.next()) |arg| {
        if (std.mem.eql(u8, arg, "--help")) {
            std.debug.print("waywatch [--interval seconds] [--history seconds] [--port port] [--host ipv4] [--cgroup directory]\n", .{});
            return;
        }
        const v = args.next() orelse return error.MissingValue;
        if (std.mem.eql(u8, arg, "--cgroup")) path = v.ptr else if (std.mem.eql(u8, arg, "--host")) host = try parseHost(v) else if (std.mem.eql(u8, arg, "--port")) port = try std.fmt.parseInt(u16, v, 10) else if (std.mem.eql(u8, arg, "--interval")) interval = try std.fmt.parseInt(u32, v, 10) else if (std.mem.eql(u8, arg, "--history")) history = try std.fmt.parseInt(u32, v, 10) else return error.UnknownOption;
    }
    if (port == 0 or interval == 0 or interval > 86400 or history < interval or history / interval > 86400) return error.InvalidRange;
    ring = try alloc.alloc(Sample, history / interval + 1);
    const server = c.socket(c.AF_INET, c.SOCK_STREAM, 0);
    if (server < 0) return error.Socket;
    const one: c_int = 1;
    _ = c.setsockopt(server, c.SOL_SOCKET, c.SO_REUSEADDR, &one, 4);
    var addr = std.mem.zeroes(c.sockaddr_in);
    addr.sin_family = c.AF_INET;
    addr.sin_port = std.mem.nativeToBig(u16, port);
    addr.sin_addr.s_addr = std.mem.nativeToBig(u32, host);
    if (c.bind(server, @ptrCast(&addr), @sizeOf(c.sockaddr_in)) != 0 or c.listen(server, 16) != 0) return error.Listen;
    var thread: c.pthread_t = undefined;
    if (c.pthread_create(&thread, null, collect, null) != 0) return error.Thread;
    std.debug.print("http://{d}.{d}.{d}.{d}:{d}/\n", .{ host >> 24, (host >> 16) & 0xff, (host >> 8) & 0xff, host & 0xff, port });
    while (true) {
        const fd = c.accept(server, null, null);
        if (fd >= 0) handle(fd) catch |err| std.log.warn("{}", .{err});
    }
}
