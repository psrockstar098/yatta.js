// Yatta native engine — Zig, compiled to a prebuilt shared library.
// Users never install Zig: the .so/.dll/.dylib ships with Yatta and Bun
// loads it through bun:ffi (dlopen). Tiny C ABI, batch APIs only — FFI
// overhead kills tiny per-call work, so every function takes big buffers.
//
// ABI v1. All lengths are explicit; null/short inputs return an error
// code instead of crashing. Native never allocates memory JS must free:
// outputs go into caller-provided buffers.

const std = @import("std");

pub export fn yatta_abi_version() u32 {
    return 1;
}

/// FFI overhead probe: cheapest possible call.
pub export fn yatta_noop(x: i64) i64 {
    return x + 1;
}

/// SHA-256 of `len` bytes at `input`, written to `out` (32 bytes).
/// Returns 0 on success, -1 on bad arguments.
pub export fn yatta_sha256(input: ?[*]const u8, len: usize, out: ?[*]u8) i32 {
    const o = out orelse return -1;
    if (len > 0 and input == null) return -1;
    const data: []const u8 = if (len == 0) &.{} else input.?[0..len];
    var digest: [32]u8 = undefined;
    std.crypto.hash.sha2.Sha256.hash(data, &digest, .{});
    @memcpy(o[0..32], &digest);
    return 0;
}

/// Batch SHA-256: `count` inputs concatenated in `data`, each length
/// in `lens` (u32 each), digests written back-to-back to `out`
/// (count*32 bytes). One FFI call for many small hashes — the case
/// where per-call overhead otherwise loses to JS.
pub export fn yatta_sha256_many(
    data: ?[*]const u8,
    lens: ?[*]const u32,
    count: usize,
    out: ?[*]u8,
) i32 {
    const o = out orelse return -1;
    if (count == 0) return 0;
    const d = data orelse return -1;
    const l = lens orelse return -1;
    if (count > std.math.maxInt(usize) / 32) return -1;
    var offset: usize = 0;
    for (0..count) |i| {
        const len = l[i];
        // Checked: malformed lens must not wrap offset into a
        // slice of unrelated memory.
        const end = std.math.add(usize, offset, len) catch return -1;
        var digest: [32]u8 = undefined;
        std.crypto.hash.sha2.Sha256.hash(d[offset..end], &digest, .{});
        @memcpy(o[i * 32 .. i * 32 + 32], &digest);
        offset = end;
    }
    return 0;
}

/// HMAC-SHA256, key + message -> out (32 bytes). JWT HS256 verify path.
pub export fn yatta_hmac_sha256(
    key: ?[*]const u8,
    key_len: usize,
    msg: ?[*]const u8,
    msg_len: usize,
    out: ?[*]u8,
) i32 {
    const o = out orelse return -1;
    if ((key_len > 0 and key == null) or (msg_len > 0 and msg == null)) return -1;
    const k: []const u8 = if (key_len == 0) &.{} else key.?[0..key_len];
    const m: []const u8 = if (msg_len == 0) &.{} else msg.?[0..msg_len];
    var mac: [32]u8 = undefined;
    std.crypto.auth.hmac.sha2.HmacSha256.create(&mac, m, k);
    @memcpy(o[0..32], &mac);
    return 0;
}

/// Validate JSON and count values (objects, arrays, strings, numbers,
/// bools, nulls). Returns count >= 0, or -1 if invalid JSON.
/// This is the schema-gate fast path: reject bad shape in native before
/// JS ever builds objects. Full parse stays in JS (Bun is fast at it).
pub export fn yatta_json_count(input: ?[*]const u8, len: usize) i64 {
    if (len > 0 and input == null) return -1;
    const data: []const u8 = if (len == 0) &.{} else input.?[0..len];
    var scanner = std.json.Scanner.initCompleteInput(std.heap.smp_allocator, data);
    defer scanner.deinit();
    // Duplicate object keys are rejected: JS JSON.parse keeps
    // the last value, so a schema gate that counts both would
    // bless a shape the handler never sees (smuggling between
    // the gate and the parser). Keys compare decoded, so
    // "a" and "\\u0061" collide. Arena frees every frame/map.
    var arena_state = std.heap.ArenaAllocator.init(std.heap.smp_allocator);
    defer arena_state.deinit();
    const arena = arena_state.allocator();
    const Frame = struct {
        is_object: bool,
        expect_key: bool = true,
        keys: std.StringHashMapUnmanaged(void) = .empty,
    };
    var stack: std.ArrayList(Frame) = .empty;
    var count: i64 = 0;
    while (true) {
        const tok = scanner.nextAlloc(arena, .alloc_if_needed) catch return -1;
        switch (tok) {
            .object_begin, .array_begin => {
                count += 1;
                stack.append(arena, .{ .is_object = tok == .object_begin }) catch return -1;
            },
            .object_end, .array_end => {
                if (stack.items.len == 0) return -1;
                const frame = stack.pop().?;
                if (frame.is_object != (tok == .object_end)) return -1;
                if (stack.items.len > 0 and stack.items[stack.items.len - 1].is_object)
                    stack.items[stack.items.len - 1].expect_key = true;
            },
            .string, .allocated_string => |str| {
                count += 1;
                if (stack.items.len > 0) {
                    const top = &stack.items[stack.items.len - 1];
                    if (top.is_object and top.expect_key) {
                        const key = arena.dupe(u8, str) catch return -1;
                        const gop = top.keys.getOrPut(arena, key) catch return -1;
                        if (gop.found_existing) return -1; // duplicate key
                        top.expect_key = false;
                    } else if (top.is_object) {
                        top.expect_key = true;
                    }
                }
            },
            .number, .allocated_number, .true, .false, .null => {
                count += 1;
                if (stack.items.len > 0 and stack.items[stack.items.len - 1].is_object)
                    stack.items[stack.items.len - 1].expect_key = true;
            },
            .end_of_document => break,
            else => return -1,
        }
    }
    if (stack.items.len != 0) return -1;
    return count;
}

/// Batch cosine scores: `query` (dim f32) against `count` vectors laid
/// out back-to-back in `vectors` (count*dim f32). Writes `count` f32
/// scores to `out`. Vectors are assumed normalized by the caller (Yatta
/// stores normalized copies); query is normalized here. Returns 0 or -1.
/// This is the vector-search hot loop: one FFI call per search, not per row.
pub export fn yatta_vector_scores(
    query: ?[*]const f32,
    vectors: ?[*]const f32,
    dim: usize,
    count: usize,
    out: ?[*]f32,
) i32 {
    const q = query orelse return -1;
    const v = vectors orelse return -1;
    const o = out orelse return -1;
    if (dim == 0) return -1;
    // Checked: row*dim below must not wrap on crafted count/dim.
    _ = std.math.mul(usize, count, dim) catch return -1;
    var qnorm: f64 = 0;
    for (q[0..dim]) |x| qnorm += @as(f64, x) * x;
    qnorm = @sqrt(qnorm);
    if (!(qnorm > 0) or !std.math.isFinite(qnorm)) return -1;
    const inv: f32 = @floatCast(1.0 / qnorm);
    const ctx = VecCtx{ .q = q[0..dim], .v = v, .dim = dim, .out = o, .inv = inv };
    // Parallelize big searches across cores; small ones stay inline
    // (thread spawn would eat the win). Each thread writes disjoint
    // output rows, inputs are read-only: no locks needed.
    const work = count * dim; // checked above
    const cpus = std.Thread.getCpuCount() catch 1;
    if (work >= 1 << 20 and cpus > 1 and count >= 8) {
        if (!vecPoolRun(ctx, count, @min(cpus, 8))) vecRange(ctx, 0, count);
    } else {
        vecRange(ctx, 0, count);
    }
    return 0;
}

// Persistent vector pool: spawn/join per search cost more than
// the math on medium batches. Workers park on a condition;
// concurrent big searches serialize on the pool (they would
// oversubscribe cores running side by side anyway).
const VecPool = struct {
    mutex: std.Io.Mutex = .init,
    work_cond: std.Io.Condition = .init,
    done_cond: std.Io.Condition = .init,
    generation: u64 = 0,
    ctx: VecCtx = undefined,
    count: usize = 0,
    chunk: usize = 0,
    remaining: usize = 0,
    workers: usize = 0,
    call_mutex: std.Io.Mutex = .init,
};
var vec_pool: VecPool = .{};
var vec_pool_state: std.atomic.Value(u32) = .init(0); // 0 new, 1 initing, 2 ready

fn vecPoolWorker(index: usize) void {
    const io = globalIo();
    var seen: u64 = 0;
    vec_pool.mutex.lockUncancelable(io);
    while (true) {
        while (vec_pool.generation == seen)
            vec_pool.work_cond.waitUncancelable(io, &vec_pool.mutex);
        seen = vec_pool.generation;
        const ctx = vec_pool.ctx;
        const start = (index + 1) * vec_pool.chunk;
        const end = @min(vec_pool.count, start + vec_pool.chunk);
        vec_pool.mutex.unlock(io);
        if (start < end) vecRange(ctx, start, end);
        vec_pool.mutex.lockUncancelable(io);
        vec_pool.remaining -= 1;
        if (vec_pool.remaining == 0) vec_pool.done_cond.signal(io);
    }
}

fn vecPoolEnsure(want_workers: usize) usize {
    if (vec_pool_state.cmpxchgStrong(0, 1, .acquire, .monotonic) == null) {
        var spawned: usize = 0;
        for (0..want_workers) |i| {
            if (std.Thread.spawn(.{}, vecPoolWorker, .{i})) |t| {
                t.detach();
                spawned += 1;
            } else |_| break;
        }
        vec_pool.workers = spawned;
        vec_pool_state.store(2, .release);
    } else {
        while (vec_pool_state.load(.acquire) != 2) std.Thread.yield() catch {};
    }
    return vec_pool.workers;
}

fn vecPoolRun(ctx: VecCtx, count: usize, nthreads: usize) bool {
    const workers = vecPoolEnsure(nthreads - 1);
    if (workers == 0) return false;
    const io = globalIo();
    vec_pool.call_mutex.lockUncancelable(io);
    defer vec_pool.call_mutex.unlock(io);
    const lanes = workers + 1;
    const chunk = (count + lanes - 1) / lanes;
    vec_pool.mutex.lockUncancelable(io);
    vec_pool.ctx = ctx;
    vec_pool.count = count;
    vec_pool.chunk = chunk;
    vec_pool.remaining = workers;
    vec_pool.generation += 1;
    vec_pool.work_cond.broadcast(io);
    vec_pool.mutex.unlock(io);
    vecRange(ctx, 0, @min(count, chunk));
    vec_pool.mutex.lockUncancelable(io);
    while (vec_pool.remaining > 0)
        vec_pool.done_cond.waitUncancelable(io, &vec_pool.mutex);
    vec_pool.mutex.unlock(io);
    return true;
}

const VecCtx = struct { q: []const f32, v: [*]const f32, dim: usize, out: [*]f32, inv: f32 };

fn vecRange(ctx: VecCtx, start: usize, end: usize) void {
    const dim = ctx.dim;
    for (start..end) |row| {
        const vec = ctx.v[row * dim .. row * dim + dim];
        // Two 8-wide accumulators break the FMA dependency chain.
        // 4 accumulators saturate dual FMA pipelines (AVX2/NEON).
        var acc0: @Vector(8, f32) = @splat(0);
        var acc1: @Vector(8, f32) = @splat(0);
        var acc2: @Vector(8, f32) = @splat(0);
        var acc3: @Vector(8, f32) = @splat(0);
        var i: usize = 0;
        while (i + 32 <= dim) : (i += 32) {
            acc0 += @as(@Vector(8, f32), ctx.q[i..][0..8].*) * @as(@Vector(8, f32), vec[i..][0..8].*);
            acc1 += @as(@Vector(8, f32), ctx.q[i + 8 ..][0..8].*) * @as(@Vector(8, f32), vec[i + 8 ..][0..8].*);
            acc2 += @as(@Vector(8, f32), ctx.q[i + 16 ..][0..8].*) * @as(@Vector(8, f32), vec[i + 16 ..][0..8].*);
            acc3 += @as(@Vector(8, f32), ctx.q[i + 24 ..][0..8].*) * @as(@Vector(8, f32), vec[i + 24 ..][0..8].*);
        }
        while (i + 16 <= dim) : (i += 16) {
            acc0 += @as(@Vector(8, f32), ctx.q[i..][0..8].*) * @as(@Vector(8, f32), vec[i..][0..8].*);
            acc1 += @as(@Vector(8, f32), ctx.q[i + 8 ..][0..8].*) * @as(@Vector(8, f32), vec[i + 8 ..][0..8].*);
        }
        while (i + 8 <= dim) : (i += 8) {
            acc0 += @as(@Vector(8, f32), ctx.q[i..][0..8].*) * @as(@Vector(8, f32), vec[i..][0..8].*);
        }
        var sum: f32 = @reduce(.Add, (acc0 + acc1) + (acc2 + acc3));
        while (i < dim) : (i += 1) sum += ctx.q[i] * vec[i];
        ctx.out[row] = sum * ctx.inv;
    }
}

/// FNV-1a 64 checksum of a buffer (cache keys, dedupe, integrity tags).
pub export fn yatta_checksum(input: ?[*]const u8, len: usize) u64 {
    if (len > 0 and input == null) return 0;
    const data: []const u8 = if (len == 0) &.{} else input.?[0..len];
    var hash: u64 = 14695981039346656037;
    for (data) |byte| {
        hash ^= byte;
        hash *%= 1099511628211;
    }
    return hash;
}

fn globalIo() std.Io {
    return std.Io.Threaded.global_single_threaded.io();
}

/// BEAT native client (v1 line protocol, same port as v2): connect,
/// send `cmds` (one or more \n-terminated commands, pipelined), read
/// exactly `reply_lines` reply lines into `out`. Returns bytes written,
/// or negative: -1 bad args, -2 connect failed, -3 io failed, -4 reply
/// bigger than out. One FFI call per pipeline — no beat-js needed.
/// Host may be an IP literal or a hostname (resolved in native).
pub export fn yatta_beat_pipeline(
    host: ?[*]const u8,
    host_len: usize,
    port: u16,
    cmds: ?[*]const u8,
    cmds_len: usize,
    reply_lines: usize,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    const h = host orelse return -1;
    const c = cmds orelse return -1;
    const o = out orelse return -1;
    if (host_len == 0 or cmds_len == 0 or out_cap == 0) return -1;
    const io = globalIo();
    const addr = std.Io.net.IpAddress.resolve(io, h[0..host_len], port) catch return -2;
    const stream = addr.connect(io, .{ .mode = .stream }) catch return -2;
    defer stream.close(io);
    // A silent peer must not hang the JS thread forever.
    // Windows takes a DWORD millisecond timeout, POSIX timeval.
    if (builtin.os.tag == .windows) {
        // std.c.setsockopt does not exist on Windows; the real
        // symbol lives in ws2_32 (build script passes no -l).
        const ws2 = struct {
            extern "ws2_32" fn setsockopt(s: usize, level: c_int, optname: c_int, optval: [*]const u8, optlen: c_int) c_int;
        };
        const ms: u32 = 10_000;
        _ = ws2.setsockopt(@intFromPtr(stream.socket.handle), 0xffff, 0x1006, @ptrCast(&ms), 4); // SOL_SOCKET/SO_RCVTIMEO
        _ = ws2.setsockopt(@intFromPtr(stream.socket.handle), 0xffff, 0x1005, @ptrCast(&ms), 4); // SO_SNDTIMEO
    } else {
        const tv = std.posix.timeval{ .sec = 10, .usec = 0 };
        std.posix.setsockopt(stream.socket.handle, std.posix.SOL.SOCKET, std.posix.SO.RCVTIMEO, std.mem.asBytes(&tv)) catch {};
        std.posix.setsockopt(stream.socket.handle, std.posix.SOL.SOCKET, std.posix.SO.SNDTIMEO, std.mem.asBytes(&tv)) catch {};
    }
    var write_buf: [8192]u8 = undefined;
    var writer = std.Io.net.Stream.Writer.init(stream, io, &write_buf);
    writer.interface.writeAll(c[0..cmds_len]) catch return -3;
    writer.interface.flush() catch return -3;
    var read_buf: [8192]u8 = undefined;
    var reader = std.Io.net.Stream.Reader.init(stream, io, &read_buf);
    var written: usize = 0;
    var lines: usize = 0;
    // Stream each reply line in pieces: a reply >8KiB used to fail
    // takeDelimiterInclusive against the fixed read buffer.
    while (lines < reply_lines) {
        while (true) {
            const chunk = reader.interface.takeDelimiterInclusive('\n') catch |err| {
                if (err == error.StreamTooLong) {
                    const part = reader.interface.buffered();
                    if (part.len == 0) return -3; // no progress: never spin
                    if (part.len > out_cap - written) return -4;
                    @memcpy(o[written .. written + part.len], part);
                    written += part.len;
                    reader.interface.toss(part.len);
                    continue;
                }
                return -3;
            };
            if (chunk.len > out_cap - written) return -4;
            @memcpy(o[written .. written + chunk.len], chunk);
            written += chunk.len;
            break;
        }
        lines += 1;
    }
    return @intCast(written);
}

/// HTTPS GET via Zig std.http + TLS 1.3, system CA bundle verified.
/// Writes response body to `out`, returns body length, or negative:
/// -1 bad args, -2 fetch/TLS failed, -3 body bigger than out.
/// HTTP status (any code) is written to status_out; body always written.
/// `ca_pem` optional: extra/private CA in PEM (len 0 = system only).
/// This is the native HTTPS lane: one FFI call, TLS in Zig, no JS
/// TLS stack, works on the user's machine with no Zig installed.
pub export fn yatta_https_get(
    url: ?[*]const u8,
    url_len: usize,
    ca_pem: ?[*]const u8,
    ca_len: usize,
    out: ?[*]u8,
    out_cap: usize,
    status_out: ?*u16,
) i64 {
    const u = url orelse return -1;
    const o = out orelse return -1;
    if (url_len == 0 or out_cap == 0) return -1;
    if (ca_len > 0 and ca_pem == null) return -1;
    // Arena over c_allocator: the client makes many small
    // allocations per fetch; page_allocator paid an mmap each.
    var arena_state = std.heap.ArenaAllocator.init(std.heap.c_allocator);
    defer arena_state.deinit();
    const alloc = arena_state.allocator();
    const io = globalIo();
    var client: std.http.Client = .{ .allocator = alloc, .io = io };
    defer client.deinit();
    // Seed from system roots: a caller PEM is an EXTRA root,
    // never a replacement (it used to wipe system roots, so
    // every public host failed verification whenever a
    // private CA was configured). Setting `now` stops the
    // client rescanning over our bundle; reset ca_bundle
    // before deinit so the client never frees a bundle it
    // does not own (cached copy / arena copy).
    var ca_lock_held = false;
    defer if (ca_lock_held) ca_cache_lock.unlockShared(io);
    if (ca_len > 0) {
        var bundle: std.crypto.Certificate.Bundle = .empty;
        bundle.rescan(alloc, io, std.Io.Clock.real.now(io)) catch {};
        const added = addPemCerts(&bundle, alloc, ca_pem.?[0..ca_len]) catch return -2;
        if (added == 0) return -2; // garbage PEM: fail, never silently ignore
        client.ca_bundle = bundle;
    } else {
        // Cached system bundle, shared-locked for the fetch:
        // rescanning + parsing every root per fetch cost more
        // than small fetches. The map context type is private
        // to std, so the bundle cannot be cloned; sharing it
        // under a read lock is the safe reuse.
        ensureCaCache(io) catch return -2;
        ca_cache_lock.lockSharedUncancelable(io);
        ca_lock_held = true;
        client.ca_bundle = ca_cache_bundle;
    }
    client.now = std.Io.Clock.real.now(io);
    defer client.ca_bundle = .empty;
    if (client.ca_bundle.bytes.items.len == 0) return -2; // no roots at all
    // Bounded writer straight into the caller's buffer: a huge
    // response must fail at out_cap, not allocate unbounded first.
    var fw: std.Io.Writer = .fixed(o[0..out_cap]);
    const result = client.fetch(.{
        .location = .{ .url = u[0..url_len] },
        .response_writer = &fw,
    }) catch |err| return if (err == error.WriteFailed) -3 else -2;
    const body = fw.buffered();
    if (status_out) |sp| sp.* = @intFromEnum(result.status);
    return @intCast(body.len);
}

// Cached system CA bundle, refreshed hourly under the write
// lock; fetches hold the read lock (see yatta_https_get).
var ca_cache_lock: std.Io.RwLock = .init;
var ca_cache_bundle: std.crypto.Certificate.Bundle = .empty;
var ca_cache_loaded_ms: i64 = 0;

fn ensureCaCache(io: std.Io) !void {
    const now_ms = std.Io.Clock.real.now(io).toMilliseconds();
    ca_cache_lock.lockSharedUncancelable(io);
    const fresh = ca_cache_bundle.bytes.items.len > 0 and
        now_ms - ca_cache_loaded_ms <= 3600_000;
    ca_cache_lock.unlockShared(io);
    if (fresh) return;
    ca_cache_lock.lockUncancelable(io);
    defer ca_cache_lock.unlock(io);
    if (ca_cache_bundle.bytes.items.len > 0 and
        now_ms - ca_cache_loaded_ms <= 3600_000) return;
    var bundle: std.crypto.Certificate.Bundle = .empty;
    bundle.rescan(std.heap.c_allocator, io, std.Io.Clock.real.now(io)) catch |err| {
        bundle.deinit(std.heap.c_allocator);
        if (ca_cache_bundle.bytes.items.len == 0) return err;
        return; // keep serving the stale cache
    };
    ca_cache_bundle.deinit(std.heap.c_allocator);
    ca_cache_bundle = bundle;
    ca_cache_loaded_ms = now_ms;
}

/// Add PEM certificates to a bundle; returns how many were
/// added. Malformed PEM (unterminated block, bad base64) is an
/// error, not a silent skip.
fn addPemCerts(bundle: *std.crypto.Certificate.Bundle, alloc: std.mem.Allocator, pem: []const u8) !usize {
    const now_sec = std.Io.Clock.real.now(globalIo()).toSeconds();
    var added: usize = 0;
    var rest = pem;
    while (std.mem.indexOf(u8, rest, "-----BEGIN CERTIFICATE-----")) |start| {
        rest = rest[start + "-----BEGIN CERTIFICATE-----".len ..];
        const end = std.mem.indexOf(u8, rest, "-----END CERTIFICATE-----") orelse
            return error.BadPem;
        const b64 = std.mem.trim(u8, rest[0..end], " \t\r\n");
        rest = rest[end..];
        const decoder = std.base64.standard.decoderWithIgnore(" \t\r\n");
        const der_len = std.math.add(usize, b64.len / 4 * 3, 3) catch return error.OutOfMemory;
        const decoded_start: u32 = @intCast(bundle.bytes.items.len);
        try bundle.bytes.resize(alloc, bundle.bytes.items.len + der_len);
        const written = try decoder.decode(bundle.bytes.items[decoded_start..], b64);
        bundle.bytes.items.len = decoded_start + written;
        try bundle.parseCert(alloc, decoded_start, now_sec);
        added += 1;
    }
    return added;
}

// ---------------------------------------------------------------------
// Full-lane stateful primitives. State lives in the native library
// (one process), guarded by one mutex. Every function has a JS twin in
// src/native with identical semantics. BEAT-backed variants in TS give
// the shared/multi-process version of cache/jobs/event/metrics.
// ---------------------------------------------------------------------

/// Cache-line padded: adjacent subsystem mutexes / hot atomics used
/// to share one 64B line, so every lock/unlock and counter bump
/// ping-ponged the line between cores (false sharing).
const SpinMutex = struct {
    locked: std.atomic.Value(bool) align(64) = .init(false),
    _pad: [63]u8 = @splat(0),
    fn lock(self: *SpinMutex) void {
        // Bounded spin, then yield: pure spinning starves the holder
        // on few-core boxes and burns CPU under contention.
        var spins: u32 = 0;
        // Test-and-test-and-set: spin on a plain load first so
        // waiters do not bounce the cache line with RFO swaps.
        while (self.locked.load(.monotonic) or self.locked.swap(true, .acquire)) {
            spins += 1;
            if (spins < 64) {
                std.atomic.spinLoopHint();
            } else {
                std.Thread.yield() catch {};
                spins = 0;
            }
        }
    }
    fn unlock(self: *SpinMutex) void {
        self.locked.store(false, .release);
    }
};
comptime {
    std.debug.assert(@sizeOf(SpinMutex) == 64);
}
/// Hot atomic on its own cache line (next_id/served/epochs).
fn PaddedAtomic(comptime T: type) type {
    return struct {
        v: std.atomic.Value(T) align(64),
        _pad: [64 - @sizeOf(T)]u8 = @splat(0),
        fn init(x: T) @This() { return .{ .v = .init(x) }; }
        fn load(self: *@This(), comptime o: std.builtin.AtomicOrder) T { return self.v.load(o); }
        fn store(self: *@This(), x: T, comptime o: std.builtin.AtomicOrder) void { self.v.store(x, o); }
        fn fetchAdd(self: *@This(), x: T, comptime o: std.builtin.AtomicOrder) T { return self.v.fetchAdd(x, o); }
        fn fetchSub(self: *@This(), x: T, comptime o: std.builtin.AtomicOrder) T { return self.v.fetchSub(x, o); }
        fn cmpxchgStrong(self: *@This(), expected: T, new: T, comptime succ: std.builtin.AtomicOrder, comptime fail: std.builtin.AtomicOrder) ?T { return self.v.cmpxchgStrong(expected, new, succ, fail); }
    };
}
/// Bounded-queue caps (backpressure): every queue in this file has
/// a hard bound and a defined overflow behavior, never grow-forever.
const max_cache_entries = 1_000_000;
const max_jobs = 1_000_000;
const max_named = 65_536; // buckets/breakers/counters/histograms
const max_pending_items = 8192;
const max_conn_queue = 65_536;
const max_idle_conns = 65_536;
const max_ws_pending_frames = 1024;
const max_ws_pending_bytes = 8 * 1024 * 1024;
const max_chunk_queue = 256;
const max_chunk_bytes = 16 * 1024 * 1024;
// One lock per subsystem: cache traffic no longer blocks jobs, events,
// metrics or reliability. (Was: a single global lock for everything.)
var jobs_mutex: SpinMutex = .{};
var events_mutex: SpinMutex = .{};
var metrics_mutex: SpinMutex = .{};
const galloc = std.heap.c_allocator;

/// Next power of two >= n (geometric buffer growth). Inputs are
/// bounded by max_body/config caps far below the shift limit.
fn pow2Ceil(n: usize) usize {
    if (n <= 1) return 1;
    if (n > (@as(usize, 1) << 62)) return n;
    return @as(usize, 1) << @intCast(64 - @clz(n - 1));
}

/// Idle-buffer trim tiers: huge buffers go at 500ms (RSS after a
/// burst), >=8KiB at 2s, everything after 10s idle. Small retained
/// buffers survive short keep-alive gaps without realloc churn.
fn idleTrimWanted(cap: usize, idle_for_ms: i64) bool {
    return idle_for_ms > 10_000 or
        (cap >= 8192 and idle_for_ms > 2000) or
        (cap > 65536 and idle_for_ms > 500);
}

fn slice(ptr: ?[*]const u8, len: usize) ?[]const u8 {
    if (len == 0) return &.{};
    const p = ptr orelse return null;
    return p[0..len];
}

/// Get existing value ptr, or insert with an owned key copy.
/// Single hash lookup. On OOM while duping the key, the just-inserted
/// borrowed-key entry is removed again (the original code left the
/// borrowed slice in the map, corrupting it when the caller freed it).
fn getOrInsert(comptime V: type, map: *std.StringHashMapUnmanaged(V), key: []const u8, init: V) ?*V {
    const gop = map.getOrPut(galloc, key) catch return null;
    if (!gop.found_existing) {
        gop.key_ptr.* = galloc.dupe(u8, key) catch {
            map.removeByPtr(gop.key_ptr);
            return null;
        };
        gop.value_ptr.* = init;
    }
    return gop.value_ptr;
}

fn writeOut(out: ?[*]u8, cap: usize, data: []const u8) i64 {
    const o = out orelse return -1;
    if (data.len > cap) return -4;
    @memcpy(o[0..data.len], data);
    return @intCast(data.len);
}

/// Routing: routes are \n-separated patterns like "/users/:id/posts/*".
/// Returns matched route index or -1. Params written as "name=value\n"
/// lines (wildcard captured as "*=rest"). First match wins.
pub export fn yatta_route_match(
    routes: ?[*]const u8,
    routes_len: usize,
    path: ?[*]const u8,
    path_len: usize,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    const routes_s = slice(routes, routes_len) orelse return -1;
    const path_s = slice(path, path_len) orelse return -1;
    var route_it = std.mem.splitScalar(u8, routes_s, '\n');
    var index: i64 = 0;
    while (route_it.next()) |pattern| : (index += 1) {
        var params_buf: [4096]u8 = undefined;
        var params_len: usize = 0;
        if (matchPattern(pattern, path_s, &params_buf, &params_len)) {
            // Params + NUL terminator so JS need not zero its buffer.
            if (params_len + 1 > out_cap or out == null) return -4;
            const rc = writeOut(out, out_cap, params_buf[0..params_len]);
            if (rc < 0) return rc;
            out.?[params_len] = 0;
            return index;
        }
    }
    return -1;
}

fn matchPattern(pattern: []const u8, path: []const u8, buf: []u8, len: *usize) bool {
    var p_it = std.mem.splitScalar(u8, pattern, '/');
    var s_it = std.mem.splitScalar(u8, path, '/');
    while (true) {
        const p = p_it.next();
        if (p == null) return s_it.next() == null;
        const seg = p.?;
        if (std.mem.eql(u8, seg, "*")) {
            // Capture the rest of the path.
            var rest: [2048]u8 = undefined;
            var rest_len: usize = 0;
            var first = true;
            while (s_it.next()) |part| {
                const sep: usize = if (first) 0 else 1;
                if (rest_len + sep + part.len > rest.len) return false;
                if (sep == 1) {
                    rest[rest_len] = '/';
                    rest_len += 1;
                }
                first = false;
                @memcpy(rest[rest_len .. rest_len + part.len], part);
                rest_len += part.len;
            }
            return appendParam(buf, len, "*", rest[0..rest_len]);
        }
        const s = s_it.next() orelse return false;
        if (seg.len > 0 and seg[0] == ':') {
            if (s.len == 0) return false;
            if (!appendParam(buf, len, seg[1..], s)) return false;
        } else if (!std.mem.eql(u8, seg, s)) {
            return false;
        }
    }
}

fn appendParam(buf: []u8, len: *usize, name: []const u8, value: []const u8) bool {
    const need = name.len + 1 + value.len + 1;
    if (len.* + need > buf.len) return false;
    @memcpy(buf[len.* .. len.* + name.len], name);
    len.* += name.len;
    buf[len.*] = '=';
    len.* += 1;
    @memcpy(buf[len.* .. len.* + value.len], value);
    len.* += value.len;
    buf[len.*] = '\n';
    len.* += 1;
    return true;
}

// --- Cache: TTL map with hit/miss counters (observability built in) ---
const CacheEntry = struct { value: []u8, expires_at_ms: i64 };
// 16 shards: one global spinlock serialized every cache op
// across handler workers / FFI callers.
const CacheShard = struct {
    mutex: SpinMutex = .{},
    map: std.StringHashMapUnmanaged(CacheEntry) = .empty,
};
var cache_shards: [16]CacheShard = @splat(.{});
fn cacheShard(key: []const u8) *CacheShard {
    return &cache_shards[std.hash.Wyhash.hash(0, key) & 15];
}
var cache_hits: std.atomic.Value(u64) = .init(0);
var cache_misses: std.atomic.Value(u64) = .init(0);
/// Last caller-supplied clock (set/get): stats sweeps on the same
/// clock the entries were written with, so synthetic/test
/// timestamps are not all evicted by the wall clock.
var cache_last_now_ms: std.atomic.Value(i64) = .init(0);
var cache_has_now: std.atomic.Value(bool) = .init(false); // 0 is valid
var cache_stats_cursor: std.atomic.Value(usize) = .init(0);
fn cacheNoteNow(now_ms: i64) void {
    // Monotonic: a backward caller clock must not regress the
    // stats sweep clock.
    var cur = cache_last_now_ms.load(.monotonic);
    while (now_ms > cur) {
        if (cache_last_now_ms.cmpxchgWeak(cur, now_ms, .monotonic, .monotonic)) |actual| {
            cur = actual;
        } else break;
    }
    cache_has_now.store(true, .monotonic);
}

pub export fn yatta_cache_set(
    key: ?[*]const u8,
    key_len: usize,
    value: ?[*]const u8,
    value_len: usize,
    ttl_ms: i64,
    now_ms: i64,
) i32 {
    const k = slice(key, key_len) orelse return -1;
    const v = slice(value, value_len) orelse return -1;
    cacheNoteNow(now_ms);
    const shard = cacheShard(k);
    shard.mutex.lock();
    defer shard.mutex.unlock();
    if (shard.map.get(k) == null and shard.map.count() >= max_cache_entries / 16) return -3;
    const val_copy = galloc.dupe(u8, v) catch return -2;
    const entry = getOrInsert(CacheEntry, &shard.map, k, .{ .value = val_copy, .expires_at_ms = 0 }) orelse {
        galloc.free(val_copy);
        return -2;
    };
    if (entry.value.ptr != val_copy.ptr) galloc.free(entry.value);
    entry.* = .{
        .value = val_copy,
        .expires_at_ms = if (ttl_ms <= 0) std.math.maxInt(i64) else now_ms +| ttl_ms,
    };
    return 0;
}

/// Returns value length, -1 miss/expired, -4 out too small.
pub export fn yatta_cache_get(
    key: ?[*]const u8,
    key_len: usize,
    now_ms: i64,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    const k = slice(key, key_len) orelse return -1;
    cacheNoteNow(now_ms);
    const shard = cacheShard(k);
    shard.mutex.lock();
    defer shard.mutex.unlock();
    const entry = shard.map.get(k) orelse {
        _ = cache_misses.fetchAdd(1, .monotonic);
        return -1;
    };
    if (now_ms >= entry.expires_at_ms) {
        // Evict on access: expired entries used to leak forever.
        if (shard.map.fetchRemove(k)) |kv| {
            galloc.free(kv.key);
            galloc.free(kv.value.value);
        }
        _ = cache_misses.fetchAdd(1, .monotonic);
        return -1;
    }
    if (entry.value.len > out_cap or out == null) return -4;
    _ = cache_hits.fetchAdd(1, .monotonic);
    return writeOut(out, out_cap, entry.value);
}

pub export fn yatta_cache_del(key: ?[*]const u8, key_len: usize) i32 {
    const k = slice(key, key_len) orelse return -1;
    const shard = cacheShard(k);
    shard.mutex.lock();
    defer shard.mutex.unlock();
    if (shard.map.fetchRemove(k)) |kv| {
        galloc.free(kv.key);
        galloc.free(kv.value.value);
        return 1;
    }
    return 0;
}

/// Writes "hits misses size" text. Observability snapshot.
pub export fn yatta_cache_stats(out: ?[*]u8, out_cap: usize) i64 {
    // Sweep expired so reported size is live entries, not corpses.
    const now_ms = if (cache_has_now.load(.monotonic))
        cache_last_now_ms.load(.monotonic)
    else
        std.Io.Clock.real.now(globalIo()).toMilliseconds();
    var total: usize = 0;
    // Per-shard sweep budget with a rotating start shard: one
    // global budget let the first shards eat every sweep, so
    // expired entries in later shards were never reclaimed.
    // (The old `defer unlock` inside the loop also held every
    // shard lock until stats returned.)
    const start_shard = cache_stats_cursor.fetchAdd(1, .monotonic) & 15;
    for (0..cache_shards.len) |off| {
        const shard = &cache_shards[(start_shard + off) & 15];
        shard.mutex.lock();
        var dead: [256][]const u8 = undefined;
        var dead_len: usize = 0;
        var scanned: usize = 0;
        var it = shard.map.iterator();
        while (it.next()) |e| {
            scanned += 1;
            if (scanned > 4096) break; // bounded per shard
            if (now_ms >= e.value_ptr.expires_at_ms and dead_len < dead.len) {
                dead[dead_len] = e.key_ptr.*;
                dead_len += 1;
            }
        }
        for (dead[0..dead_len]) |key| {
            if (shard.map.fetchRemove(key)) |kv| {
                galloc.free(kv.key);
                galloc.free(kv.value.value);
            }
        }
        total += shard.map.count();
        shard.mutex.unlock();
    }
    var buf: [128]u8 = undefined;
    const text = std.fmt.bufPrint(&buf, "{d} {d} {d}", .{
        cache_hits.load(.monotonic),
        cache_misses.load(.monotonic),
        total,
    }) catch return -2;
    return writeOut(out, out_cap, text);
}

// --- Jobs: binary min-heap by (run_at, id) ---
// Was: linear scan + orderedRemove per pop = O(n^2) drain.
// Heap push/pop are O(log n); ties break by id (FIFO among equals).
const Job = struct { id: u64, run_at_ms: i64, payload: []u8 };
var jobs: std.ArrayList(Job) = .empty;
var next_job_id: u64 = 1;

fn jobLess(a: Job, b: Job) bool {
    if (a.run_at_ms != b.run_at_ms) return a.run_at_ms < b.run_at_ms;
    return a.id < b.id;
}
fn jobSiftUp(idx_in: usize) void {
    var idx = idx_in;
    while (idx > 0) {
        const parent = (idx - 1) / 2;
        if (!jobLess(jobs.items[idx], jobs.items[parent])) break;
        std.mem.swap(Job, &jobs.items[idx], &jobs.items[parent]);
        idx = parent;
    }
}
fn jobSiftDown(idx_in: usize) void {
    var idx = idx_in;
    while (true) {
        var smallest = idx;
        const left = idx * 2 + 1;
        const right = left + 1;
        if (left < jobs.items.len and jobLess(jobs.items[left], jobs.items[smallest])) smallest = left;
        if (right < jobs.items.len and jobLess(jobs.items[right], jobs.items[smallest])) smallest = right;
        if (smallest == idx) break;
        std.mem.swap(Job, &jobs.items[idx], &jobs.items[smallest]);
        idx = smallest;
    }
}
fn jobPushLocked(run_at_ms: i64, payload: []const u8) i64 {
    if (jobs.items.len >= max_jobs) return -3;
    const copy = galloc.dupe(u8, payload) catch return -2;
    const id = next_job_id;
    jobs.append(galloc, .{ .id = id, .run_at_ms = run_at_ms, .payload = copy }) catch {
        galloc.free(copy);
        return -2;
    };
    next_job_id += 1;
    jobSiftUp(jobs.items.len - 1);
    return @intCast(id);
}

pub export fn yatta_job_push(run_at_ms: i64, payload: ?[*]const u8, payload_len: usize) i64 {
    const p = slice(payload, payload_len) orelse return -1;
    jobs_mutex.lock();
    defer jobs_mutex.unlock();
    return jobPushLocked(run_at_ms, p);
}

/// Pop the earliest due job (run_at <= now). Writes payload, returns
/// its length; -1 when nothing due, -4 when out is too small (the
/// job stays queued then — it used to be removed and lost).
/// Job id written to id_out.
pub export fn yatta_job_pop_due(now_ms: i64, out: ?[*]u8, out_cap: usize, id_out: ?*u64) i64 {
    jobs_mutex.lock();
    defer jobs_mutex.unlock();
    if (jobs.items.len == 0) return -1;
    const top = jobs.items[0];
    if (top.run_at_ms > now_ms) return -1;
    if (top.payload.len > out_cap or out == null) return -4;
    const last = jobs.pop().?;
    if (jobs.items.len > 0) {
        jobs.items[0] = last;
        jobSiftDown(0);
    }
    defer galloc.free(top.payload);
    if (id_out) |p| p.* = top.id;
    return writeOut(out, out_cap, top.payload);
}

pub export fn yatta_job_count() i64 {
    jobs_mutex.lock();
    defer jobs_mutex.unlock();
    return @intCast(jobs.items.len);
}

// --- Events: fixed ring buffer with sequence numbers ---
// Was: ArrayList + orderedRemove(0) per overflow = O(n) memmove on
// every emit once full. Ring emit/poll are O(1)/O(returned).
const Event = struct { seq: u64, topic: []u8, payload: []u8 };
const max_events = 1024;
var event_ring: [max_events]?Event = @splat(null);
var event_head: usize = 0; // next write slot
var event_len: usize = 0;
var next_seq: u64 = 1;

fn eventEmitLocked(topic: []const u8, payload: []const u8) i64 {
    const topic_copy = galloc.dupe(u8, topic) catch return -2;
    const payload_copy = galloc.dupe(u8, payload) catch {
        galloc.free(topic_copy);
        return -2;
    };
    if (event_ring[event_head]) |old| {
        galloc.free(old.topic);
        galloc.free(old.payload);
    }
    const seq = next_seq;
    next_seq += 1;
    event_ring[event_head] = .{ .seq = seq, .topic = topic_copy, .payload = payload_copy };
    event_head = (event_head + 1) % max_events;
    if (event_len < max_events) event_len += 1;
    return @intCast(seq);
}

pub export fn yatta_event_emit(
    topic: ?[*]const u8,
    topic_len: usize,
    payload: ?[*]const u8,
    payload_len: usize,
) i64 {
    const t = slice(topic, topic_len) orelse return -1;
    const p = slice(payload, payload_len) orelse return -1;
    events_mutex.lock();
    defer events_mutex.unlock();
    return eventEmitLocked(t, p);
}

/// Poll events with seq > since_seq, oldest first. Writes
/// "seq topic payload\n" lines, returns bytes written. Lines that
/// do not fit are left for the next poll (caller tracks last seq).
pub export fn yatta_event_poll(since_seq: u64, out: ?[*]u8, out_cap: usize) i64 {
    const o = out orelse return -1;
    events_mutex.lock();
    defer events_mutex.unlock();
    var written: usize = 0;
    const start = (event_head + max_events - event_len) % max_events;
    // Seq numbers are dense: jump straight past already-seen events
    // instead of scanning the whole ring on every poll.
    var skip: usize = 0;
    if (event_len > 0) {
        const oldest = event_ring[start].?.seq;
        if (since_seq >= oldest) {
            const diff = since_seq - oldest; // no +1: maxInt would overflow
            skip = if (diff >= event_len) event_len else @as(usize, @intCast(diff)) + 1;
        }
    }
    for (skip..event_len) |i| {
        const event = event_ring[(start + i) % max_events].?;
        // Write straight into out (no 8KiB line cap silently
        // dropping big events). First event that cannot fit
        // reports -needed so the caller grows and retries.
        var seq_buf: [24]u8 = undefined;
        const seq_text = std.fmt.bufPrint(&seq_buf, "{d}", .{event.seq}) catch unreachable;
        const need = seq_text.len + 1 + event.topic.len + 1 + event.payload.len + 1;
        if (written + need > out_cap) {
            if (written == 0) return -@as(i64, @intCast(need));
            break;
        }
        var p = o[written..];
        @memcpy(p[0..seq_text.len], seq_text);
        p[seq_text.len] = ' ';
        @memcpy(p[seq_text.len + 1 .. seq_text.len + 1 + event.topic.len], event.topic);
        p[seq_text.len + 1 + event.topic.len] = ' ';
        const payload_off = seq_text.len + 1 + event.topic.len + 1;
        @memcpy(p[payload_off .. payload_off + event.payload.len], event.payload);
        p[payload_off + event.payload.len] = '\n';
        written += need;
    }
    return @intCast(written);
}

// --- Reliability: token bucket + circuit breaker + backoff ---
const Bucket = struct {
    tokens: f64,
    updated_ms: i64,
    // Last-seen limits, so eviction can tell a fully-refilled
    // bucket (identical to a fresh one) from an active limit.
    capacity: f64 = 0,
    refill_per_sec: f64 = 0,
};
const Breaker = struct {
    failures: u32,
    opened_at_ms: i64,
    // Half-open single probe: exactly one caller tests the
    // downstream after cooldown; the rest keep failing fast.
    probe_in_flight: bool = false,
    probe_started_ms: i64 = 0,
};
// 16 shards each: rate/breaker checks no longer serialize.
const BucketShard = struct {
    mutex: SpinMutex = .{},
    map: std.StringHashMapUnmanaged(Bucket) = .empty,
};
const BreakerShard = struct {
    mutex: SpinMutex = .{},
    map: std.StringHashMapUnmanaged(Breaker) = .empty,
};
var bucket_shards: [16]BucketShard = @splat(.{});
var breaker_shards: [16]BreakerShard = @splat(.{});
fn shardIndex(key: []const u8) usize {
    return std.hash.Wyhash.hash(0, key) & 15;
}

/// Token-bucket core shared by yatta_rate_allow and the
/// fast-route rate limit: 1 = allowed (token spent), 0 = over
/// the limit, negative = bad options / map full / OOM.
fn rateAllow(k: []const u8, capacity: f64, refill_per_sec: f64, now_ms: i64) i32 {
    if (!std.math.isFinite(capacity) or !std.math.isFinite(refill_per_sec) or capacity < 0 or refill_per_sec < 0) return -1;
    const shard = &bucket_shards[shardIndex(k)];
    shard.mutex.lock();
    defer shard.mutex.unlock();
    if (shard.map.get(k) == null and shard.map.count() >= max_named / 16) {
        // Evict before failing closed: a full shard used to
        // 429 every new identity forever (buckets never left).
        // Fully-refilled/idle buckets go first (bounded sweep);
        // if none qualify, the least-recently-updated bucket
        // goes — resetting one stale limit beats a permanent
        // outage for every new key.
        var dead: [64][]const u8 = undefined;
        var dead_len: usize = 0;
        var oldest_key: ?[]const u8 = null;
        var oldest_ms: i64 = std.math.maxInt(i64);
        var it = shard.map.iterator();
        while (it.next()) |e| {
            const b = e.value_ptr;
            const idle_ms = now_ms -| b.updated_ms;
            const refilled = b.tokens +
                @as(f64, @floatFromInt(@max(idle_ms, 0))) / 1000.0 * b.refill_per_sec;
            if ((refilled >= b.capacity or idle_ms > 3600_000) and dead_len < dead.len) {
                dead[dead_len] = e.key_ptr.*;
                dead_len += 1;
            }
            if (b.updated_ms < oldest_ms) {
                oldest_ms = b.updated_ms;
                oldest_key = e.key_ptr.*;
            }
        }
        for (dead[0..dead_len]) |key| {
            if (shard.map.fetchRemove(key)) |kv| galloc.free(kv.key);
        }
        if (shard.map.count() >= max_named / 16) {
            if (oldest_key) |key| {
                if (shard.map.fetchRemove(key)) |kv| galloc.free(kv.key);
            }
        }
        if (shard.map.count() >= max_named / 16) return -3;
    }
    const bucket = getOrInsert(Bucket, &shard.map, k, .{
        .tokens = capacity,
        .updated_ms = now_ms,
        .capacity = capacity,
        .refill_per_sec = refill_per_sec,
    }) orelse return -2;
    bucket.capacity = capacity;
    bucket.refill_per_sec = refill_per_sec;
    const elapsed_sec = @as(f64, @floatFromInt(@max(now_ms -| bucket.updated_ms, 0))) / 1000.0;
    bucket.tokens = @min(capacity, bucket.tokens + elapsed_sec * refill_per_sec);
    // Monotonic: a backward clock must not rewind the bucket and
    // mint a second refill window when it recovers.
    if (now_ms > bucket.updated_ms) bucket.updated_ms = now_ms;
    if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return 1;
    }
    return 0;
}

pub export fn yatta_rate_allow(
    key: ?[*]const u8,
    key_len: usize,
    capacity: f64,
    refill_per_sec: f64,
    now_ms: i64,
) i32 {
    const k = slice(key, key_len) orelse return -1;
    return rateAllow(k, capacity, refill_per_sec, now_ms);
}

/// 1 = call allowed (closed or cooldown passed), 0 = open, reject fast.
pub export fn yatta_breaker_allow(
    name: ?[*]const u8,
    name_len: usize,
    threshold: u32,
    cooldown_ms: i64,
    now_ms: i64,
) i32 {
    const n = slice(name, name_len) orelse return -1;
    if (threshold == 0) return 1; // disabled breaker never opens
    const shard = &breaker_shards[shardIndex(n)];
    shard.mutex.lock();
    defer shard.mutex.unlock();
    const breaker = shard.map.getPtr(n) orelse return 1;
    if (breaker.failures < threshold) return 1;
    if (now_ms -| breaker.opened_at_ms < cooldown_ms) return 0;
    // Half-open: claim the single probe slot. A probe that
    // never records (caller died) frees the slot after the
    // longer of cooldown / 30s so the breaker cannot wedge.
    if (breaker.probe_in_flight and
        now_ms -| breaker.probe_started_ms < @max(cooldown_ms, 30_000))
        return 0;
    breaker.probe_in_flight = true;
    breaker.probe_started_ms = now_ms;
    return 1;
}

pub export fn yatta_breaker_record(
    name: ?[*]const u8,
    name_len: usize,
    success: i32,
    threshold: u32,
    now_ms: i64,
) i32 {
    const n = slice(name, name_len) orelse return -1;
    const shard = &breaker_shards[shardIndex(n)];
    shard.mutex.lock();
    defer shard.mutex.unlock();
    if (shard.map.get(n) == null and shard.map.count() >= max_named / 16) {
        // Same eviction as buckets: healthy (failures == 0) or
        // long-open breakers go first, else the oldest.
        var dead: [64][]const u8 = undefined;
        var dead_len: usize = 0;
        var oldest_key: ?[]const u8 = null;
        var oldest_ms: i64 = std.math.maxInt(i64);
        var it = shard.map.iterator();
        while (it.next()) |e| {
            const b = e.value_ptr;
            if ((b.failures == 0 or now_ms -| b.opened_at_ms > 3600_000) and
                dead_len < dead.len)
            {
                dead[dead_len] = e.key_ptr.*;
                dead_len += 1;
            }
            if (b.opened_at_ms < oldest_ms) {
                oldest_ms = b.opened_at_ms;
                oldest_key = e.key_ptr.*;
            }
        }
        for (dead[0..dead_len]) |key| {
            if (shard.map.fetchRemove(key)) |kv| galloc.free(kv.key);
        }
        if (shard.map.count() >= max_named / 16) {
            if (oldest_key) |key| {
                if (shard.map.fetchRemove(key)) |kv| galloc.free(kv.key);
            }
        }
        if (shard.map.count() >= max_named / 16) return -3;
    }
    const breaker = getOrInsert(Breaker, &shard.map, n, .{ .failures = 0, .opened_at_ms = 0 }) orelse return -2;
    breaker.probe_in_flight = false;
    if (success != 0) {
        breaker.failures = 0;
    } else {
        breaker.failures +|= 1;
        if (threshold > 0 and breaker.failures >= threshold)
            breaker.opened_at_ms = now_ms;
    }
    return @intCast(@min(breaker.failures, std.math.maxInt(i32)));
}

/// Exponential backoff with deterministic jitter (seeded, testable).
pub export fn yatta_backoff_ms(attempt: u32, base_ms: i64, cap_ms: i64, seed: u64) i64 {
    if (base_ms <= 0 or cap_ms <= 0) return 0;
    var delay: i64 = @min(base_ms, cap_ms);
    var i: u32 = 0;
    while (i < attempt and delay < cap_ms) : (i += 1) delay = @min(delay *| 2, cap_ms);
    var x = seed ^ (@as(u64, attempt) *% 0x9e3779b97f4a7c15);
    x ^= x >> 33;
    x *%= 0xff51afd7ed558ccd;
    x ^= x >> 33;
    const jitter_span: u64 = @intCast(@divTrunc(delay, 4) + 1);
    return delay +| @as(i64, @intCast(x % jitter_span));
}

// --- Observability: counters + histograms ---
// Counter cells are individually allocated atomics: after first
// sight of a name, increments need no lock at all. A thread-local
// one-entry cache (names repeat constantly in metrics code) skips
// even the hash lookup. Cells are never freed, so cached pointers
// stay valid for the life of the process.
const CounterCell = struct { v: std.atomic.Value(i64) align(64) = .init(0), _pad: [56]u8 = @splat(0) };
var counters: std.StringHashMapUnmanaged(*CounterCell) = .empty;
const Histogram = struct {
    mutex: SpinMutex = .{},
    count: u64 = 0,
    sum: f64 = 0,
    min: f64 = 0,
    max: f64 = 0,
};
var histograms: std.StringHashMapUnmanaged(*Histogram) = .empty;

// 8-slot thread-local caches: alternating metric names used to
// evict the single slot every call and re-hash under the lock.
const TlsCounterSlot = struct { name: [128]u8 = undefined, len: usize = 0, cell: ?*CounterCell = null };
const TlsHistSlot = struct { name: [128]u8 = undefined, len: usize = 0, cell: ?*Histogram = null };
threadlocal var tls_counters: [8]TlsCounterSlot = @splat(.{});
threadlocal var tls_hists: [8]TlsHistSlot = @splat(.{});
threadlocal var tls_counter_next: usize = 0;
threadlocal var tls_hist_next: usize = 0;

fn tlsCounter(name: []const u8) ?*CounterCell {
    for (&tls_counters) |*slot| {
        if (slot.cell) |c| {
            if (name.len == slot.len and std.mem.eql(u8, name, slot.name[0..slot.len])) return c;
        }
    }
    return null;
}
fn tlsHist(name: []const u8) ?*Histogram {
    for (&tls_hists) |*slot| {
        if (slot.cell) |h| {
            if (name.len == slot.len and std.mem.eql(u8, name, slot.name[0..slot.len])) return h;
        }
    }
    return null;
}

fn counterCell(name: []const u8) ?*CounterCell {
    if (tlsCounter(name)) |c| return c;
    metrics_mutex.lock();
    defer metrics_mutex.unlock();
    if (counters.get(name)) |c| {
        cacheTlsCounter(name, c);
        return c;
    }
    if (counters.count() >= max_named) return null;
    const cell = galloc.create(CounterCell) catch return null;
    cell.* = .{};
    const key_copy = galloc.dupe(u8, name) catch {
        galloc.destroy(cell);
        return null;
    };
    counters.put(galloc, key_copy, cell) catch {
        galloc.free(key_copy);
        galloc.destroy(cell);
        return null;
    };
    cacheTlsCounter(name, cell);
    return cell;
}
fn cacheTlsCounter(name: []const u8, c: *CounterCell) void {
    if (name.len > 128) return;
    const slot = &tls_counters[tls_counter_next & 7];
    tls_counter_next +%= 1;
    @memcpy(slot.name[0..name.len], name);
    slot.len = name.len;
    slot.cell = c;
}
fn histogramCell(name: []const u8, first_value: f64) ?*Histogram {
    if (tlsHist(name)) |h| return h;
    metrics_mutex.lock();
    defer metrics_mutex.unlock();
    if (histograms.get(name)) |h| {
        cacheTlsHist(name, h);
        return h;
    }
    if (histograms.count() >= max_named) return null;
    const h = galloc.create(Histogram) catch return null;
    h.* = .{ .min = first_value, .max = first_value };
    const key_copy = galloc.dupe(u8, name) catch {
        galloc.destroy(h);
        return null;
    };
    histograms.put(galloc, key_copy, h) catch {
        galloc.free(key_copy);
        galloc.destroy(h);
        return null;
    };
    cacheTlsHist(name, h);
    return h;
}
fn cacheTlsHist(name: []const u8, h: *Histogram) void {
    if (name.len > 128) return;
    const slot = &tls_hists[tls_hist_next & 7];
    tls_hist_next +%= 1;
    @memcpy(slot.name[0..name.len], name);
    slot.len = name.len;
    slot.cell = h;
}

fn counterAdd(cell: *CounterCell, delta: i64) i64 {
    var cur = cell.v.load(.monotonic);
    while (true) {
        const next = cur +| delta; // saturate, never wrap
        if (cell.v.cmpxchgWeak(cur, next, .monotonic, .monotonic)) |actual| {
            cur = actual;
        } else return next;
    }
}

pub export fn yatta_metric_inc(name: ?[*]const u8, name_len: usize, delta: i64) i64 {
    const n = slice(name, name_len) orelse return -1;
    const cell = counterCell(n) orelse return -2;
    return counterAdd(cell, delta);
}

pub export fn yatta_metric_get(name: ?[*]const u8, name_len: usize) i64 {
    const n = slice(name, name_len) orelse return 0;
    if (tlsCounter(n)) |c| return c.v.load(.monotonic);
    metrics_mutex.lock();
    defer metrics_mutex.unlock();
    const cell = counters.get(n) orelse return 0;
    return cell.v.load(.monotonic);
}

pub export fn yatta_histogram_observe(name: ?[*]const u8, name_len: usize, value: f64) i32 {
    const n = slice(name, name_len) orelse return -1;
    if (!std.math.isFinite(value)) return -1;
    const h = histogramCell(n, value) orelse return -2;
    // Per-histogram lock only: observing one histogram no longer
    // blocks every counter and histogram in the process.
    h.mutex.lock();
    defer h.mutex.unlock();
    if (h.count == 0) {
        h.min = value;
        h.max = value;
    }
    h.count += 1;
    h.sum = if (std.math.isFinite(h.sum + value))
        h.sum + value
    else if (value > 0)
        std.math.floatMax(f64)
    else
        -std.math.floatMax(f64);
    h.min = @min(h.min, value);
    h.max = @max(h.max, value);
    return 0;
}

/// Writes "count sum min max avg" text.
pub export fn yatta_histogram_snapshot(
    name: ?[*]const u8,
    name_len: usize,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    const n = slice(name, name_len) orelse return -1;
    metrics_mutex.lock();
    const h = histograms.get(n) orelse {
        metrics_mutex.unlock();
        return -1;
    };
    metrics_mutex.unlock();
    h.mutex.lock();
    defer h.mutex.unlock();
    var buf: [1600]u8 = undefined; // 1e300 at {d:.3} needs >300 chars
    const avg = if (h.count > 0) h.sum / @as(f64, @floatFromInt(h.count)) else 0;
    const text = std.fmt.bufPrint(&buf, "{d} {d:.3} {d:.3} {d:.3} {d:.3}", .{ h.count, h.sum, h.min, h.max, avg }) catch return -2;
    return writeOut(out, out_cap, text);
}


/// RFC 9110 token characters (method / header names).
fn isTchar(c: u8) bool {
    return switch (c) {
        '!', '#', '$', '%', '&', '\'', '*', '+', '-', '.', '^', '_', '`', '|', '~' => true,
        else => std.ascii.isAlphanumeric(c),
    };
}
fn isToken(s: []const u8) bool {
    if (s.len == 0) return false;
    for (s) |c| if (!isTchar(c)) return false;
    return true;
}
/// Header field value bytes: HTAB / SP / VCHAR / obs-text only.
/// Bare CTLs (incl. NUL, CR, LF) are a smuggling shape.
fn validFieldValue(s: []const u8) bool {
    for (s) |c| {
        if (c == '\t') continue;
        if (c < 0x20 or c == 0x7f) return false;
    }
    return true;
}
/// Every LF must be part of CRLF and every CR must be followed
/// by LF. Bare CR/LF line endings are where front/back parsers
/// disagree about where a request ends (smuggling).
fn validCrlfFraming(head: []const u8) bool {
    for (head, 0..) |c, i| {
        if (c == '\n' and (i == 0 or head[i - 1] != '\r')) return false;
        if (c == '\r' and (i + 1 >= head.len or head[i + 1] != '\n')) return false;
    }
    return true;
}

// --- HTTP: request-head parse (server hot path) ---
/// Parse "METHOD /path HTTP/1.1\r\nHeaders...\r\n\r\n".
/// Writes "METHOD\nPATH\nheader_count\ncontent_length\n" to out.
/// Returns bytes written or -1 malformed.
pub export fn yatta_http_parse(
    head: ?[*]const u8,
    head_len: usize,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    const h = slice(head, head_len) orelse return -1;
    const o = out orelse return -1;
    // CRLF framing only: bare CR/LF anywhere is rejected, not
    // reinterpreted as a line ending.
    if (!validCrlfFraming(h)) return -1;
    const nl_end = std.mem.indexOfScalar(u8, h, '\n') orelse return -1;
    const line_end = nl_end;
    const request_line = if (nl_end > 0 and h[nl_end - 1] == '\r') h[0 .. nl_end - 1] else h[0..nl_end];
    var parts = std.mem.splitScalar(u8, request_line, ' ');
    const method = parts.next() orelse return -1;
    const path = parts.next() orelse return -1;
    const version = parts.next() orelse return -1;
    if (!isToken(method) or path.len == 0) return -1;
    for (path) |c| if (c <= 0x20 or c == 0x7f) return -1;
    if (parts.next() != null) return -1; // extra request-line tokens
    if (version.len != 8 or !std.mem.startsWith(u8, version, "HTTP/1.") or
        version[7] < '0' or version[7] > '9') return -1;
    var header_count: usize = 0;
    var content_length: ?i64 = null;
    var chunked = false;
    var saw_te = false;
    var rest = h[line_end..];
    while (std.mem.indexOf(u8, rest, "\n")) |nl| {
        rest = rest[nl + 1 ..];
        const end = std.mem.indexOfScalar(u8, rest, '\n') orelse rest.len;
        var line = rest[0..end];
        if (line.len > 0 and line[line.len - 1] == '\r') line = line[0 .. line.len - 1];
        if (line.len == 0) break;
        const colon = std.mem.indexOfScalar(u8, line, ':') orelse return -1;
        if (!isToken(line[0..colon])) return -1;
        if (!validFieldValue(line[colon + 1 ..])) return -1;
        header_count += 1;
        if (std.ascii.eqlIgnoreCase(line[0..colon], "content-length")) {
            const value = std.mem.trim(u8, line[colon + 1 ..], " \t");
            if (value.len == 0) return -1;
            for (value) |ch| if (ch < '0' or ch > '9') return -1;
            const parsed = std.fmt.parseInt(i64, value, 10) catch return -1;
            // Optional, not 0-sentinel: CL 0 then CL 5 is smuggling.
            if (content_length != null and parsed != content_length.?) return -1;
            content_length = parsed;
        } else if (std.ascii.eqlIgnoreCase(line[0..colon], "transfer-encoding")) {
            // Unsupported codings (gzip etc.) are rejected, not
            // ignored: ignoring TE while honoring CL is the
            // classic CL.TE smuggling split.
            saw_te = true;
            var tit = std.mem.splitScalar(u8, line[colon + 1 ..], ',');
            var saw_any = false;
            while (tit.next()) |tok| {
                const t = std.mem.trim(u8, tok, " \t");
                if (t.len == 0) continue;
                saw_any = true;
                if (std.ascii.eqlIgnoreCase(t, "chunked")) {
                    chunked = true;
                } else if (!std.ascii.eqlIgnoreCase(t, "identity")) {
                    return -1;
                }
            }
            if (!saw_any) return -1;
        }
        if (end >= rest.len) break;
    }
    // Any TE + CL is ambiguous framing: reject outright.
    if ((saw_te or chunked) and content_length != null) return -1;
    // Write straight to out: a 4096 stack buf rejected long paths.
    var tail: [48]u8 = undefined;
    const tail_text = std.fmt.bufPrint(&tail, "{d}\n{d}\n", .{ header_count, content_length orelse 0 }) catch return -4;
    const total = method.len + 1 + path.len + 1 + tail_text.len;
    if (total > out_cap) return -4;
    @memcpy(o[0..method.len], method);
    o[method.len] = '\n';
    @memcpy(o[method.len + 1 .. method.len + 1 + path.len], path);
    o[method.len + 1 + path.len] = '\n';
    @memcpy(o[method.len + 1 + path.len + 1 .. total], tail_text);
    return @intCast(total);
}

// --- Batch APIs: one FFI call for many ops (where native wins big) ---

/// Keys \n-separated; writes values \n-separated, empty line = miss.
/// Returns bytes written or negative.
pub export fn yatta_cache_get_many(
    keys: ?[*]const u8,
    keys_len: usize,
    now_ms: i64,
    out: ?[*]u8,
    out_cap: usize,
) i64 {
    // Length-prefixed wire (u32le len + bytes per key; output
    // u32le len + bytes, 0xffffffff = miss): empty keys/values
    // and embedded newlines survive, indices never shift.
    const ks = slice(keys, keys_len) orelse return -1;
    const o = out orelse return -1;
    cacheNoteNow(now_ms);
    var written: usize = 0;
    var off: usize = 0;
    while (off < ks.len) {
        if (ks.len - off < 4) return -1;
        const key_len = std.mem.readInt(u32, ks[off..][0..4], .little);
        off += 4;
        if (key_len > ks.len - off) return -1;
        const key = ks[off .. off + key_len];
        off += key_len;
        const shard = cacheShard(key);
        shard.mutex.lock();
        const entry = shard.map.get(key);
        const value: ?[]const u8 = if (entry != null and now_ms < entry.?.expires_at_ms) blk: {
            _ = cache_hits.fetchAdd(1, .monotonic);
            break :blk entry.?.value;
        } else blk: {
            if (entry != null) {
                if (shard.map.fetchRemove(key)) |kv| {
                    galloc.free(kv.key);
                    galloc.free(kv.value.value);
                }
            }
            _ = cache_misses.fetchAdd(1, .monotonic);
            break :blk null;
        };
        const need = 4 + (if (value) |v| v.len else 0);
        if (need > out_cap - written) {
            shard.mutex.unlock();
            return -4;
        }
        if (value) |v| {
            std.mem.writeInt(u32, o[written..][0..4], @intCast(v.len), .little);
            @memcpy(o[written + 4 .. written + 4 + v.len], v);
        } else {
            std.mem.writeInt(u32, o[written..][0..4], 0xffffffff, .little);
        }
        shard.mutex.unlock();
        written += need;
    }
    return @intCast(written);
}

/// Length-prefixed pairs (u32le klen, key, u32le vlen, value),
/// one TTL for all. Returns count set.
pub export fn yatta_cache_set_many(
    pairs: ?[*]const u8,
    pairs_len: usize,
    ttl_ms: i64,
    now_ms: i64,
) i64 {
    const ps = slice(pairs, pairs_len) orelse return -1;
    cacheNoteNow(now_ms);
    var count: i64 = 0;
    var off: usize = 0;
    while (off < ps.len) {
        if (ps.len - off < 4) return -1;
        const key_len = std.mem.readInt(u32, ps[off..][0..4], .little);
        off += 4;
        if (key_len > ps.len - off) return -1;
        const key = ps[off .. off + key_len];
        off += key_len;
        if (ps.len - off < 4) return -1;
        const value_len = std.mem.readInt(u32, ps[off..][0..4], .little);
        off += 4;
        if (value_len > ps.len - off) return -1;
        const value = ps[off .. off + value_len];
        off += value_len;
        const shard = cacheShard(key);
        shard.mutex.lock();
        if (shard.map.get(key) == null and shard.map.count() >= max_cache_entries / 16) {
            shard.mutex.unlock();
            return -3;
        }
        const val_copy = galloc.dupe(u8, value) catch {
            shard.mutex.unlock();
            return -2;
        };
        const entry = getOrInsert(CacheEntry, &shard.map, key, .{ .value = val_copy, .expires_at_ms = 0 }) orelse {
            galloc.free(val_copy);
            shard.mutex.unlock();
            return -2;
        };
        if (entry.value.ptr != val_copy.ptr) galloc.free(entry.value);
        entry.* = .{
            .value = val_copy,
            .expires_at_ms = if (ttl_ms <= 0) std.math.maxInt(i64) else now_ms +| ttl_ms,
        };
        shard.mutex.unlock();
        count += 1;
    }
    return count;
}

/// Names \n-separated, each incremented by delta. Returns count.
pub export fn yatta_metric_inc_many(
    names: ?[*]const u8,
    names_len: usize,
    delta: i64,
) i64 {
    const ns = slice(names, names_len) orelse return -1;
    var count: i64 = 0;
    var it = std.mem.splitScalar(u8, ns, '\n');
    while (it.next()) |name| {
        if (name.len == 0) continue;
        const cell = counterCell(name) orelse return -2;
        _ = counterAdd(cell, delta);
        count += 1;
    }
    return count;
}

/// Payloads \n-separated, all due at run_at_ms. Returns count pushed.
pub export fn yatta_job_push_many(
    run_at_ms: i64,
    payloads: ?[*]const u8,
    payloads_len: usize,
) i64 {
    const ps = slice(payloads, payloads_len) orelse return -1;
    jobs_mutex.lock();
    defer jobs_mutex.unlock();
    // Reserve once, capped at the queue bound: a payload full of
    // newlines must not pre-allocate past max_jobs.
    const room = max_jobs -| jobs.items.len;
    jobs.ensureUnusedCapacity(galloc, @min(std.mem.count(u8, ps, "\n") + 1, room)) catch return -2;
    var count: i64 = 0;
    var it = std.mem.splitScalar(u8, ps, '\n');
    while (it.next()) |payload| {
        if (payload.len == 0) continue;
        const rc = jobPushLocked(run_at_ms, payload);
        if (rc < 0) return rc;
        count += 1;
    }
    return count;
}

/// Lines "topic\tpayload" \n-separated. Returns last seq.
pub export fn yatta_event_emit_many(
    lines: ?[*]const u8,
    lines_len: usize,
) i64 {
    const ls = slice(lines, lines_len) orelse return -1;
    events_mutex.lock();
    defer events_mutex.unlock();
    var last: i64 = -1;
    var it = std.mem.splitScalar(u8, ls, '\n');
    while (it.next()) |line| {
        if (line.len == 0) continue;
        const tab = std.mem.indexOfScalar(u8, line, '\t') orelse continue;
        const seq = eventEmitLocked(line[0..tab], line[tab + 1 ..]);
        if (seq < 0) return seq;
        last = seq;
    }
    return last;
}

// ---------------------------------------------------------------------
// Native HTTP/HTTPS server (Zig). Worker threads accept, parse and
// write; JS handlers stay exactly as they are. Requests are batched
// to JS through yatta_server_poll, responses come back through
// yatta_server_respond — one FFI call per batch, never per byte.
// TLS 1.3 is implemented here (std has a TLS client only): X25519,
// AES-128-GCM / ChaCha20-Poly1305, Ed25519 / ECDSA-P256 certs.
// RSA certs return an honest error so TS falls back to Bun.serve.
// ---------------------------------------------------------------------

const builtin = @import("builtin");
const is_windows = builtin.os.tag == .windows;

const TlsKeyKind = enum { ed25519, ecdsa_p256 };
const TlsConfig = struct {
    certs_der: [][]u8,
    kind: TlsKeyKind,
    secret: [32]u8,
    // Precomputed once in parseTlsConfig: deriving the keypair
    // per handshake repeated scalar multiplication every conn.
    ed_kp: ?std.crypto.sign.Ed25519.KeyPair = null,
    ec_kp: ?std.crypto.sign.ecdsa.EcdsaP256Sha256.KeyPair = null,
};

const ItemKind = enum(u8) { http = 1, ws_msg = 2, ws_close = 3, ws_ping = 4, ws_pong = 5 };

const Item = struct {
    kind: ItemKind,
    flags: u8 = 0, // http: bit0 tls, bit1 upgrade; ws_msg: opcode
    id: u64,
    a: []u8 = &.{}, // method
    b: []u8 = &.{}, // target
    c: []u8 = &.{}, // peer ip
    head: []u8 = &.{}, // raw headers block
    body: []u8 = &.{},
    // response slot (http only)
    resp_state: std.atomic.Value(u32) = .init(0), // 0 wait 1 ready 2 abort
    resp_status: u16 = 0,
    resp_flags: u8 = 0, // bit0 stream, bit1 close
    resp_head: []u8 = &.{},
    resp_body: []u8 = &.{},
    resp_owned: bool = true, // false: slices JS respBuf (single-thread inline write)
    chunk_mutex: SpinMutex = .{},
    chunks: std.ArrayList([]u8) = .empty,
    chunk_head: usize = 0, // pop index: orderedRemove(0) was O(n)
    chunk_bytes: usize = 0,
    chunk_final: bool = false,
    chunk_epoch: std.atomic.Value(u32) = .init(0),
    // a/b slice into head and c is per-connection storage on the HTTP
    // path: not separately owned there.
    abc_owned: bool = true,
    head_owned: bool = true,
    body_owned: bool = true, // false: body slices the conn rbuf
    // Direct-write lane: respond() writes small plain-HTTP replies
    // itself (nonblocking) instead of waking the worker to copy+write.
    conn_stream: ?std.Io.net.Stream = null,
    conn_tls: bool = false,
    keep_alive: bool = true,
    is_head: bool = false,
    upgrade_ws: bool = false,
    enqueued_ms: i64 = 0,
    slot: u32 = 0, // inflight slot index (id = gen<<32 | slot)
    gen: u32 = 0,
    slot_owned: bool = false,
    loop_conn: ?*Conn = null, // epoll-loop lane owner (ref held)
    cache_route: ?*FastRoute = null, // opt-in response-cache route (miss)
    cache_key: []u8 = &.{}, // owned
    // Retained copy buffers (pool reuse): steady-state dynamic
    // requests do zero malloc for head/body/response copies.
    head_buf: []u8 = &.{},
    body_buf: []u8 = &.{},
    resp_head_buf: []u8 = &.{},
    resp_body_buf: []u8 = &.{},
    // Ownership: refs = request owner (1) + inflightGet holders
    // (respond/chunk/stop). Recycling (reset/reuse) happens only
    // when refs reach 0 after the owner drops, so a holder can
    // never touch a recycled item. Structs are never destroyed
    // while a stale slot pointer could be dereferenced: overflow
    // structs go to the server graveyard with buffers freed.
    refs: std.atomic.Value(u32) = .init(1),
    owner_done: std.atomic.Value(bool) = .init(false),

    /// Retain only if still alive (refs > 0): a stale slot pointer
    /// to an already-recycled item must not resurrect it.
    fn tryRetain(self: *Item) bool {
        var cur = self.refs.load(.acquire);
        while (cur > 0) {
            if (self.refs.cmpxchgWeak(cur, cur + 1, .acq_rel, .acquire)) |actual| {
                cur = actual;
                continue;
            }
            return true;
        }
        return false;
    }
    /// Drop a getter ref; last drop after owner_done recycles.
    fn dropRef(self: *Item, server: *Server) void {
        if (self.refs.fetchSub(1, .acq_rel) == 1 and
            self.owner_done.load(.acquire))
        {
            server.recycleItemActual(self);
        }
    }
    /// Field-wise init for a fresh request. Never overwrites
    /// refs/owner_done/chunk_mutex/slot/gen/buffers: a stale
    /// getter may be touching refs concurrently.
    fn initRequest(self: *Item, kind: ItemKind, id: u64) void {
        self.kind = kind;
        self.flags = 0;
        self.id = id;
        self.a = &.{};
        self.b = &.{};
        self.c = &.{};
        self.head = &.{};
        self.body = &.{};
        self.resp_state.store(0, .release);
        self.resp_status = 0;
        self.resp_flags = 0;
        self.resp_head = &.{};
        self.resp_body = &.{};
        self.resp_owned = true;
        self.chunk_head = 0;
        self.chunk_bytes = 0;
        self.chunk_final = false;
        self.chunk_epoch.store(0, .release);
        self.abc_owned = true;
        self.head_owned = true;
        self.body_owned = true;
        self.conn_stream = null;
        self.conn_tls = false;
        self.keep_alive = true;
        self.is_head = false;
        self.upgrade_ws = false;
        self.enqueued_ms = 0;
        self.loop_conn = null;
        self.cache_route = null;
        self.cache_key = &.{};
        self.chunks.clearRetainingCapacity();
    }

    /// Free owned slices and reset for the pool. The struct and its
    /// chunk-list capacity survive: per-request Item alloc/free was
    /// pure heap churn on the JS lane.
    fn reset(self: *Item) void {
        if (self.abc_owned) {
            if (self.a.len > 0) galloc.free(self.a);
            if (self.b.len > 0) galloc.free(self.b);
            if (self.c.len > 0) galloc.free(self.c);
        }
        if (self.head_owned and self.head.len > 0) galloc.free(self.head);
        if (self.body_owned and self.body.len > 0) galloc.free(self.body);
        if (self.resp_owned and self.resp_head.len > 0 and self.resp_head.ptr != self.resp_head_buf.ptr) galloc.free(self.resp_head);
        if (self.resp_owned and self.resp_body.len > 0 and self.resp_body.ptr != self.resp_body_buf.ptr) galloc.free(self.resp_body);
        // Chunk list freed under its mutex: a chunk caller that
        // retained the item may be appending concurrently (it
        // validates state under the same mutex).
        self.chunk_mutex.lock();
        for (self.chunks.items[self.chunk_head..]) |ch| galloc.free(ch);
        self.chunks.clearRetainingCapacity();
        self.chunk_head = 0;
        self.chunk_bytes = 0;
        self.chunk_mutex.unlock();
        if (self.loop_conn) |c| c.releaseRef();
        if (self.cache_key.len > 0) galloc.free(self.cache_key);
        // Shrink retained copy buffers past 64KiB: one huge
        // response must not pin megabytes in every pooled item.
        shrinkRetained(&self.head_buf);
        shrinkRetained(&self.body_buf);
        shrinkRetained(&self.resp_head_buf);
        shrinkRetained(&self.resp_body_buf);
        // Field-wise: refs/owner_done/slot/gen/buffers/chunks and
        // chunk_mutex survive (stale getters touch refs).
        self.initRequest(.http, 0);
    }
    fn shrinkRetained(buf: *[]u8) void {
        if (buf.len <= 65536) return;
        if (galloc.realloc(buf.*, 65536)) |nb| {
            buf.* = nb;
        } else |_| {
            galloc.free(buf.*);
            buf.* = &.{};
        }
    }
    /// Free retained buffers for graveyard parking. The struct
    /// itself is never destroyed (stale slot pointers).
    fn freeBuffers(self: *Item) void {
        if (self.head_buf.len > 0) galloc.free(self.head_buf);
        if (self.body_buf.len > 0) galloc.free(self.body_buf);
        if (self.resp_head_buf.len > 0) galloc.free(self.resp_head_buf);
        if (self.resp_body_buf.len > 0) galloc.free(self.resp_body_buf);
        self.head_buf = &.{};
        self.body_buf = &.{};
        self.resp_head_buf = &.{};
        self.resp_body_buf = &.{};
        self.chunks.deinit(galloc);
        self.chunks = .empty;
    }
    fn serializedLen(self: *const Item) usize {
        return (32 + self.a.len + self.b.len + self.c.len + self.head.len + self.body.len + 3) & ~@as(usize, 3);
    }
};

const WsConn = struct {
    server: *Server,
    id: u64,
    stream: std.Io.net.Stream,
    tls: ?*TlsConn,
    write_mutex: std.Io.Mutex = .init,
    closed: std.atomic.Value(bool) = .init(false),
    // Owner (processConn/wsLoop) + in-flight send/close callers.
    // Teardown marks closed under write_mutex before the conn/TLS
    // is destroyed, so a retained sender either finishes its
    // write first or bails on closed; struct freed at refs 0.
    refs: std.atomic.Value(u32) = .init(1),
    // Frames sent by JS before the 101 response is on the wire (the
    // welcome message from open()) queue here and flush in order when
    // wsLoop starts. Without this they raced registration and vanished.
    ready: bool = false,
    pending: std.ArrayList(PendingFrame) = .empty,
    pending_bytes: usize = 0,
    const PendingFrame = struct { opcode: u8, data: []u8 };
    fn retain(self: *WsConn) void {
        _ = self.refs.fetchAdd(1, .acq_rel);
    }
    fn releaseRef(self: *WsConn) void {
        if (self.refs.fetchSub(1, .acq_rel) == 1) {
            for (self.pending.items) |frame| galloc.free(frame.data);
            self.pending.deinit(galloc);
            galloc.destroy(self);
        }
    }
};

const RespCacheEntry = struct {
    full_keep: []u8,
    full_close: []u8,
    head_keep_len: usize, // HEAD serves only the head part
    head_close_len: usize,
    bytes: usize, // key + both full responses (budget accounting)
    expires_ms: i64,
};

/// Shared response-cache state for one route pattern. Refcounted
/// and carried across table reinstalls (auto-promotion reinstalls
/// the whole table): explicit cache entries + counters survive,
/// and an in-flight miss holding the OLD route stores into the
/// same map the NEW route reads — no orphaned store.
const RespCache = struct {
    mutex: SpinMutex = .{},
    map: std.StringHashMapUnmanaged(*RespCacheEntry) = .empty,
    bytes: usize = 0, // under mutex; byte budget
    hits: std.atomic.Value(u64) = .init(0),
    misses: std.atomic.Value(u64) = .init(0),
    refs: std.atomic.Value(u32) = .init(1),
    fn retain(self: *RespCache) void {
        _ = self.refs.fetchAdd(1, .acq_rel);
    }
    fn release(self: *RespCache) void {
        if (self.refs.fetchSub(1, .acq_rel) != 1) return;
        var it = self.map.iterator();
        while (it.next()) |e| {
            galloc.free(e.key_ptr.*);
            galloc.free(e.value_ptr.*.full_keep);
            galloc.free(e.value_ptr.*.full_close);
            galloc.destroy(e.value_ptr.*);
        }
        self.map.deinit(galloc);
        galloc.destroy(self);
    }
};

const FastRoute = struct {
    head_keep: []u8,
    head_close: []u8,
    body: []u8,
    // Contiguous head+body for one plain write() on the loop lane
    // (writev iov processing per hit was measurable kernel time).
    full_keep: []u8 = &.{},
    full_close: []u8 = &.{},
    // Echo route: reflect the request body (webhook/echo/health
    // endpoints) entirely in Zig. head_keep/head_close hold the
    // prefix up to content-length; the length is printed per hit.
    echo: bool = false,
    // Template route: body is a template rendered in Zig per hit
    // ({{params.id}} {{query.q}} {{headers.x}} {{body}}; prefix
    // json: for JSON-string escaping). Pattern keys use :param
    // segments and a trailing * wildcard.
    template: bool = false,
    pattern: []u8 = &.{}, // full "METHOD /path/:id" key
    // Response-cache route: first hit runs the JS handler, the
    // 200 response is stored here and served from Zig until TTL.
    cache_ttl_ms: u32 = 0,
    vary: []u8 = &.{}, // comma-separated header names in cache key
    vary_auth: bool = false, // precomputed at install
    vary_cookie: bool = false,
    // Validation spec (flag 8): lines of
    // source.name|type|required|min|max|enumCsv, checked in Zig
    // before cache/template/echo/static; failure is a 400. A
    // rate.limit|capacity|refillPerSec|keySource line in the
    // same payload is parsed out at install into the fields
    // below (capacity 0 = no rate limit).
    validate: []u8 = &.{},
    rate_capacity: f64 = 0,
    rate_refill_per_sec: f64 = 0,
    rate_key: []u8 = &.{}, // "ip" or lowercased header name
    cache: *RespCache,
};

/// Per-route response-cache byte budget (approx eviction: whole
/// generation drops, same as the 4096-entry cap).
const max_resp_cache_bytes = 16 * 1024 * 1024;

const FastTable = struct {
    map: std.StringHashMapUnmanaged(*FastRoute) = .empty,
    patterns: std.ArrayList(*FastRoute) = .empty,
};

const FastMatch = struct {
    route: *FastRoute,
    names: [8][]const u8 = @splat(&.{}),
    vals: [8][]const u8 = @splat(&.{}),
    n: usize = 0,
    fn param(self: *const FastMatch, name: []const u8) []const u8 {
        return self.paramOpt(name) orelse &.{};
    }
    fn paramOpt(self: *const FastMatch, name: []const u8) ?[]const u8 {
        for (self.names[0..self.n], self.vals[0..self.n]) |nm, v| {
            if (std.mem.eql(u8, nm, name)) return v;
        }
        return null;
    }
};

fn matchFastPattern(route: *FastRoute, method: []const u8, path: []const u8) ?FastMatch {
    const pat = route.pattern;
    const sp = std.mem.indexOfScalar(u8, pat, ' ') orelse return null;
    if (!std.mem.eql(u8, pat[0..sp], method)) return null;
    var m = FastMatch{ .route = route };
    var pit = std.mem.splitScalar(u8, pat[sp + 1 ..], '/');
    var ait = std.mem.splitScalar(u8, path, '/');
    while (pit.next()) |seg| {
        if (std.mem.eql(u8, seg, "*")) {
            // Only a trailing wildcard matches; a mid-path * would
            // silently swallow the rest of the pattern.
            if (pit.peek() != null) return null;
            // Wildcard consumes the rest (possibly empty).
            const rest_start = if (ait.peek()) |nx| @intFromPtr(nx.ptr) - @intFromPtr(path.ptr) else path.len;
            if (m.n < 8) {
                m.names[m.n] = "rest";
                m.vals[m.n] = path[rest_start..];
                m.n += 1;
            }
            return m;
        }
        const actual = ait.next() orelse return null;
        if (seg.len > 0 and seg[0] == ':') {
            if (actual.len == 0) return null;
            if (m.n < 8) {
                m.names[m.n] = seg[1..];
                m.vals[m.n] = actual;
                m.n += 1;
            }
        } else if (!std.mem.eql(u8, seg, actual)) return null;
    }
    if (ait.next() != null) return null;
    return m;
}

/// Install-time pattern validation: matchFastPattern captures
/// at most 8 params and only a trailing * wildcard matches, so
/// a route past either limit would silently misbehave (dropped
/// params / never matching). Skip that route at install (it
/// falls through to the JS handler); valid siblings still serve.
fn validFastPattern(key: []const u8) bool {
    const sp = std.mem.indexOfScalar(u8, key, ' ') orelse return true;
    const path = key[sp + 1 ..];
    if (std.mem.indexOf(u8, path, "/:") == null and
        std.mem.indexOf(u8, path, "/*") == null) return true;
    var params: usize = 0;
    var it = std.mem.splitScalar(u8, path, '/');
    while (it.next()) |seg| {
        if (std.mem.eql(u8, seg, "*")) {
            params += 1;
            if (it.peek() != null) return false; // mid-path *
        } else if (seg.len > 0 and seg[0] == ':') {
            params += 1;
        }
        if (params > 8) return false;
    }
    return true;
}

fn headValue(head: []const u8, name: []const u8) []const u8 {
    return headValueOpt(head, name) orelse &.{};
}

/// Like headValue but distinguishes absent from present-empty
/// (validation required checks need the difference).
fn headValueOpt(head: []const u8, name: []const u8) ?[]const u8 {
    var it = std.mem.splitSequence(u8, head, "\r\n");
    _ = it.next(); // request line
    while (it.next()) |line| {
        const colon = std.mem.indexOfScalar(u8, line, ':') orelse continue;
        if (std.ascii.eqlIgnoreCase(std.mem.trim(u8, line[0..colon], " \t"), name)) {
            return std.mem.trim(u8, line[colon + 1 ..], " \t");
        }
    }
    return null;
}

fn queryValue(target: []const u8, name: []const u8) []const u8 {
    return queryValueOpt(target, name) orelse &.{};
}

fn queryValueOpt(target: []const u8, name: []const u8) ?[]const u8 {
    const q = std.mem.indexOfScalar(u8, target, '?') orelse return null;
    var it = std.mem.splitScalar(u8, target[q + 1 ..], '&');
    while (it.next()) |pair| {
        const eq = std.mem.indexOfScalar(u8, pair, '=') orelse pair.len;
        if (std.mem.eql(u8, pair[0..eq], name)) {
            return if (eq < pair.len) pair[eq + 1 ..] else &.{};
        }
    }
    return null;
}

fn appendJsonEscaped(out: *std.ArrayList(u8), v: []const u8) bool {
    for (v) |c| {
        switch (c) {
            '"' => out.appendSlice(galloc, "\\\"") catch return false,
            '\\' => out.appendSlice(galloc, "\\\\") catch return false,
            '\n' => out.appendSlice(galloc, "\\n") catch return false,
            '\r' => out.appendSlice(galloc, "\\r") catch return false,
            '\t' => out.appendSlice(galloc, "\\t") catch return false,
            else => {
                if (c < 0x20) {
                    out.print(galloc, "\\u{x:0>4}", .{c}) catch return false;
                } else out.append(galloc, c) catch return false;
            },
        }
    }
    return true;
}

/// ---- Fast-route validation (flag 8) + typed placeholders ----
/// Spec lines: source.name|type|required|min|max|enumCsv
/// source: params/query/headers/body (body = JSON top-level
/// field, primitive only, strict JSON typing: a JSON string
/// does not satisfy number, etc). Types: string, number,
/// integer, boolean, uuid. min/max: numeric bounds for
/// number/integer, byte-length bounds for string/uuid, empty
/// = unbounded. required: 1/true/yes/required. Malformed spec
/// lines are skipped (a JS-side spec bug must not 400 every
/// request); a non-empty body that is not a JSON object fails
/// its first body field. Empty body = all body fields missing,
/// JSON null = missing, object/array field = invalid.
const ValType = enum { string, number, integer, boolean, uuid };

fn parseValType(s: []const u8) ?ValType {
    if (std.mem.eql(u8, s, "string")) return .string;
    if (std.mem.eql(u8, s, "number")) return .number;
    if (std.mem.eql(u8, s, "integer")) return .integer;
    if (std.mem.eql(u8, s, "boolean")) return .boolean;
    if (std.mem.eql(u8, s, "uuid")) return .uuid;
    return null;
}

/// One field value, normalized across sources. params/query/
/// headers are raw strings; body carries its JSON kind so type
/// checks stay strict there.
const FieldVal = struct {
    present: bool = false,
    invalid: bool = false, // body object/array where primitive required
    raw: ?[]const u8 = null, // string form (body: JSON string only)
    body_kind: ?enum { str, boolean, number } = null, // set iff source=body
    b: bool = false,
    num: f64 = 0,
    int: ?i128 = null,
    num_raw: []const u8 = &.{}, // body number_string literal
};

fn bodyFieldVal(v: ?std.json.Value) FieldVal {
    const val = v orelse return .{};
    return switch (val) {
        .null => .{},
        .string => |s| .{ .present = true, .raw = s, .body_kind = .str },
        .bool => |b| .{ .present = true, .body_kind = .boolean, .b = b },
        .integer => |n| .{
            .present = true,
            .body_kind = .number,
            .num = @floatFromInt(n),
            .int = n,
        },
        .float => |f| .{
            .present = true,
            .body_kind = .number,
            .num = f,
            .int = if (std.math.isFinite(f) and f == @trunc(f) and
                f > -1.0e38 and f < 1.0e38) @intFromFloat(f) else null,
        },
        .number_string => |s| .{
            .present = true,
            .body_kind = .number,
            .num = std.fmt.parseFloat(f64, s) catch std.math.nan(f64),
            .int = parseStrictInt(s),
            .num_raw = s,
        },
        .object, .array => .{ .present = true, .invalid = true, .body_kind = .str },
    };
}

/// Strict decimal number: no inf/nan/hex/underscores/spaces,
/// finite result. (parseFloat alone accepts all of those.)
fn parseStrictNumber(s: []const u8) ?f64 {
    var i: usize = 0;
    if (i < s.len and (s[i] == '+' or s[i] == '-')) i += 1;
    var digits: usize = 0;
    while (i < s.len and std.ascii.isDigit(s[i])) : (i += 1) digits += 1;
    if (i < s.len and s[i] == '.') {
        i += 1;
        while (i < s.len and std.ascii.isDigit(s[i])) : (i += 1) digits += 1;
    }
    if (digits == 0) return null;
    if (i < s.len and (s[i] == 'e' or s[i] == 'E')) {
        i += 1;
        if (i < s.len and (s[i] == '+' or s[i] == '-')) i += 1;
        var exp_digits: usize = 0;
        while (i < s.len and std.ascii.isDigit(s[i])) : (i += 1) exp_digits += 1;
        if (exp_digits == 0) return null;
    }
    if (i != s.len) return null;
    const v = std.fmt.parseFloat(f64, s) catch return null;
    return if (std.math.isFinite(v)) v else null;
}

fn parseStrictInt(s: []const u8) ?i128 {
    var i: usize = 0;
    if (i < s.len and (s[i] == '+' or s[i] == '-')) i += 1;
    if (i == s.len) return null;
    for (s[i..]) |c| if (!std.ascii.isDigit(c)) return null;
    return std.fmt.parseInt(i128, s, 10) catch null;
}

fn parseStrictBool(s: []const u8) ?bool {
    if (std.ascii.eqlIgnoreCase(s, "true") or std.mem.eql(u8, s, "1")) return true;
    if (std.ascii.eqlIgnoreCase(s, "false") or std.mem.eql(u8, s, "0")) return false;
    return null;
}

fn isUuid(s: []const u8) bool {
    if (s.len != 36) return false;
    for (s, 0..) |c, i| {
        switch (i) {
            8, 13, 18, 23 => if (c != '-') return false,
            else => if (!std.ascii.isHex(c)) return false,
        }
    }
    return true;
}

const TypedVal = struct {
    canonical: []const u8,
    num: ?f64 = null, // number value for bounds
    int: ?i128 = null, // integer value: exact bounds, no f64 rounding
    len: usize = 0, // string/uuid byte length for bounds
};

/// Type-check a present field and render its canonical form
/// (number 1.50->1.5, integer +007->7, boolean 1->true, uuid
/// lowercased, string as-is). Null = wrong type / unparseable.
/// `buf` (>=512) backs canonical forms that are not the raw
/// string itself.
fn typedValue(typ: ValType, fv: FieldVal, buf: []u8) ?TypedVal {
    if (!fv.present or fv.invalid) return null;
    switch (typ) {
        .string => {
            if (fv.body_kind != null and fv.body_kind != .str) return null;
            const raw = fv.raw orelse return null;
            return .{ .canonical = raw, .len = raw.len };
        },
        .uuid => {
            if (fv.body_kind != null and fv.body_kind != .str) return null;
            const raw = fv.raw orelse return null;
            if (!isUuid(raw) or buf.len < raw.len) return null;
            for (raw, 0..) |c, i| buf[i] = std.ascii.toLower(c);
            return .{ .canonical = buf[0..raw.len], .len = raw.len };
        },
        .boolean => {
            const b = if (fv.body_kind != null) blk: {
                if (fv.body_kind != .boolean) return null;
                break :blk fv.b;
            } else parseStrictBool(fv.raw orelse return null) orelse return null;
            return .{ .canonical = if (b) "true" else "false" };
        },
        .number => {
            if (fv.body_kind != null) {
                if (fv.body_kind != .number) return null;
                if (!std.math.isFinite(fv.num)) {
                    // Huge JSON literal kept as number_string:
                    // syntactically a number; render/compare as-is.
                    if (fv.num_raw.len == 0) return null;
                    return .{ .canonical = fv.num_raw, .num = fv.num };
                }
                if (fv.num == 0) return .{ .canonical = "0", .num = 0 };
                const s = std.fmt.bufPrint(buf, "{d}", .{fv.num}) catch return null;
                return .{ .canonical = s, .num = fv.num };
            }
            const v = parseStrictNumber(fv.raw orelse return null) orelse return null;
            if (v == 0) return .{ .canonical = "0", .num = 0 };
            const s = std.fmt.bufPrint(buf, "{d}", .{v}) catch return null;
            return .{ .canonical = s, .num = v };
        },
        .integer => {
            const n: i128 = if (fv.body_kind != null) blk: {
                if (fv.body_kind != .number) return null;
                break :blk fv.int orelse return null;
            } else parseStrictInt(fv.raw orelse return null) orelse return null;
            const s = std.fmt.bufPrint(buf, "{d}", .{n}) catch return null;
            return .{ .canonical = s, .int = n };
        },
    }
}

fn boundsOk(min_s: []const u8, max_s: []const u8, value: f64) bool {
    // A malformed bound fails closed, never silently unbounds.
    if (min_s.len > 0) {
        const lo = std.fmt.parseFloat(f64, min_s) catch return false;
        if (!std.math.isFinite(lo) or value < lo) return false;
    }
    if (max_s.len > 0) {
        const hi = std.fmt.parseFloat(f64, max_s) catch return false;
        if (!std.math.isFinite(hi) or value > hi) return false;
    }
    return true;
}

fn enumOk(csv: []const u8, raw: ?[]const u8, canonical: []const u8, ignore_case: bool) bool {
    if (std.mem.trim(u8, csv, " \t").len == 0) return true;
    var it = std.mem.splitScalar(u8, csv, ',');
    while (it.next()) |tok| {
        const t = std.mem.trim(u8, tok, " \t");
        const hit = if (ignore_case)
            std.ascii.eqlIgnoreCase(t, canonical) or
                (raw != null and std.ascii.eqlIgnoreCase(t, raw.?))
        else
            std.mem.eql(u8, t, canonical) or
                (raw != null and std.mem.eql(u8, t, raw.?));
        if (hit) return true;
    }
    return false;
}

/// Exact integer bounds: i128 compare when the bound is an
/// integer literal (f64 would round huge values past 2^53 and
/// let 9007199254740993 pass a max of 9007199254740992).
fn intBoundsOk(min_s: []const u8, max_s: []const u8, n: i128) bool {
    const bounds = [2][]const u8{ min_s, max_s };
    for (bounds, 0..) |bound, i| {
        if (bound.len == 0) continue;
        if (parseStrictInt(bound)) |b| {
            if (i == 0 and n < b) return false;
            if (i == 1 and n > b) return false;
        } else if (std.fmt.parseFloat(f64, bound) catch null) |bf| {
            if (std.math.isFinite(bf) and bf == @trunc(bf) and
                bf > -1.0e38 and bf < 1.0e38)
            {
                const b: i128 = @intFromFloat(bf);
                if (i == 0 and n < b) return false;
                if (i == 1 and n > b) return false;
            } else {
                const nf: f64 = @floatFromInt(n);
                if (i == 0 and nf < bf) return false;
                if (i == 1 and nf > bf) return false;
            }
        } else return false; // malformed bound: fail closed
    }
    return true;
}

/// Null = pass; otherwise the issue message for the 400 body.
fn checkSpecField(typ: ValType, required: bool, min_s: []const u8, max_s: []const u8, enum_csv: []const u8, fv: FieldVal) ?[]const u8 {
    if (!fv.present) return if (required) "is required" else null;
    var buf: [1024]u8 = undefined;
    const tv = typedValue(typ, fv, &buf) orelse return switch (typ) {
        .string => "must be a string",
        .number => "must be a number",
        .integer => "must be an integer",
        .boolean => "must be a boolean",
        .uuid => "must be a valid uuid",
    };
    const in_bounds = switch (typ) {
        .string, .uuid => boundsOk(min_s, max_s, @floatFromInt(tv.len)),
        .number => boundsOk(min_s, max_s, tv.num orelse 0),
        .integer => intBoundsOk(min_s, max_s, tv.int orelse 0),
        .boolean => true,
    };
    if (!in_bounds) return switch (typ) {
        .string, .uuid => "length out of range",
        else => "out of range",
    };
    if (!enumOk(enum_csv, fv.raw, tv.canonical, typ == .uuid))
        return "must be one of the allowed values";
    return null;
}

const ValFail = struct {
    source: []const u8, // slice into the spec
    name: []const u8, // slice into the spec
    message: []const u8,
};

/// Validate a request against route.validate. Returns the
/// first failing field or null = pass.
fn validateFastRoute(m: *const FastMatch, target: []const u8, head: []const u8, body: []const u8) ?ValFail {
    var parsed: ?std.json.Parsed(std.json.Value) = null;
    defer if (parsed) |*p| p.deinit();
    var body_state: enum { unparsed, ok, bad } = .unparsed;
    var lines = std.mem.splitScalar(u8, m.route.validate, '\n');
    while (lines.next()) |line_raw| {
        const line = std.mem.trim(u8, line_raw, " \t\r");
        if (line.len == 0) continue;
        var fields: [6][]const u8 = @splat(&.{});
        var fit = std.mem.splitScalar(u8, line, '|');
        var fi: usize = 0;
        while (fit.next()) |f| : (fi += 1) {
            if (fi < fields.len) fields[fi] = f;
        }
        const field = std.mem.trim(u8, fields[0], " \t");
        // Malformed spec lines fail closed (400), never skip:
        // skipping is a validation bypass if the spec and the
        // JS fallback ever disagree. TS validates at startup,
        // so this only fires on hand-built payloads.
        const bad_spec = ValFail{ .source = "validate", .name = field, .message = "invalid validation spec" };
        if (fi > fields.len) return bad_spec;
        const dot = std.mem.indexOfScalar(u8, field, '.') orelse return bad_spec;
        const source = field[0..dot];
        const name = field[dot + 1 ..];
        if (name.len == 0) return bad_spec;
        // rate.limit line: parsed at install, not a field rule.
        if (std.mem.eql(u8, source, "rate")) continue;
        const typ = parseValType(std.mem.trim(u8, fields[1], " \t")) orelse return bad_spec;
        const req_s = std.mem.trim(u8, fields[2], " \t");
        const required = std.mem.eql(u8, req_s, "1") or
            std.ascii.eqlIgnoreCase(req_s, "true") or
            std.ascii.eqlIgnoreCase(req_s, "yes") or
            std.ascii.eqlIgnoreCase(req_s, "required");
        var fv = FieldVal{};
        if (std.mem.eql(u8, source, "params")) {
            if (m.paramOpt(name)) |v| fv = .{ .present = true, .raw = v };
        } else if (std.mem.eql(u8, source, "query")) {
            if (queryValueOpt(target, name)) |v| fv = .{ .present = true, .raw = v };
        } else if (std.mem.eql(u8, source, "headers")) {
            if (headValueOpt(head, name)) |v| fv = .{ .present = true, .raw = v };
        } else if (std.mem.eql(u8, source, "body")) {
            if (body_state == .unparsed) {
                if (std.mem.trim(u8, body, " \t\r\n").len == 0) {
                    body_state = .ok; // no body: fields missing
                } else if (std.json.parseFromSlice(std.json.Value, galloc, body, .{})) |p| {
                    parsed = p;
                    body_state = if (p.value == .object) .ok else .bad;
                } else |_| body_state = .bad;
            }
            if (body_state == .bad)
                return .{ .source = source, .name = name, .message = "must be a valid JSON object" };
            if (parsed) |p| fv = bodyFieldVal(p.value.object.get(name));
        } else return .{ .source = source, .name = name, .message = "invalid validation spec" };
        if (checkSpecField(
            typ,
            required,
            std.mem.trim(u8, fields[3], " \t"),
            std.mem.trim(u8, fields[4], " \t"),
            fields[5],
            fv,
        )) |message| return .{ .source = source, .name = name, .message = message };
    }
    return null;
}

/// Full 400 validation response into `out` (cleared first);
/// returns head length so HEAD can send head only. Keep-alive
/// aware, unlike writeSimple/loopSimple which always close.
/// Body shape matches the JS bunFallback:
/// {"error":"validation failed","issues":[{"source":..,
/// "name":..,"message":..}]}
fn buildValidationResponse(out: *std.ArrayList(u8), fail: ValFail, keep_alive: bool) ?usize {
    out.clearRetainingCapacity();
    var escaped_len: usize = 0;
    for ([_][]const u8{ fail.source, fail.name, fail.message }) |part| {
        for (part) |c| {
            escaped_len += switch (c) {
                '"', '\\', '\n', '\r', '\t' => 2,
                else => if (c < 0x20) 6 else 1,
            };
        }
    }
    const body_len = "{\"error\":\"validation failed\",\"issues\":[{\"source\":\"\",\"name\":\"\",\"message\":\"\"}]}".len + escaped_len;
    out.print(galloc, "HTTP/1.1 400 {s}\r\ncontent-type: application/json\r\ncontent-length: {d}\r\nconnection: {s}\r\nserver: yatta-native\r\n\r\n", .{
        reasonPhrase(400), body_len, if (keep_alive) "keep-alive" else "close",
    }) catch return null;
    const head_len = out.items.len;
    // OOM mid-body must not ship a truncated body under the
    // full content-length: null = caller sends a static 500.
    out.appendSlice(galloc, "{\"error\":\"validation failed\",\"issues\":[{\"source\":\"") catch return null;
    if (!appendJsonEscaped(out, fail.source)) return null;
    out.appendSlice(galloc, "\",\"name\":\"") catch return null;
    if (!appendJsonEscaped(out, fail.name)) return null;
    out.appendSlice(galloc, "\",\"message\":\"") catch return null;
    if (!appendJsonEscaped(out, fail.message)) return null;
    out.appendSlice(galloc, "\"}]}") catch return null;
    if (out.items.len != head_len + body_len) return null;
    return head_len;
}

/// Fast-route token bucket, checked before validation and
/// before cache/template/echo/static (and before a cache miss
/// reaches JS). Bucket key = route pattern + "|" + identity:
/// peer IP for keySource "ip", else that header's value;
/// missing/empty identity shares the route's "global" bucket.
/// Identity is capped at 256 bytes so a huge header value
/// cannot mint huge bucket keys. Map-full/OOM deny (fail
/// closed), mirroring reliability.rateAllow's `=== 1` check.
/// Reuses conn.key_buf as scratch: cacheTry/prefixHead, the
/// only later key_buf users, overwrite it before reading.
fn rateLimitAllow(route: *FastRoute, head: []const u8, conn: *Conn) bool {
    var identity: []const u8 = "global";
    if (std.mem.eql(u8, route.rate_key, "ip")) {
        const peer = conn.ensurePeer();
        if (peer.len > 0) identity = peer;
    } else if (headValueOpt(head, route.rate_key)) |v| {
        if (v.len > 0) identity = v[0..@min(v.len, 256)];
    }
    conn.key_buf.clearRetainingCapacity();
    // Length-prefixed pattern: a bare '|' delimiter lets
    // pattern "GET /a|b"+ip collide with "GET /a"+"b|ip"
    // header identity (shared bucket across routes).
    conn.key_buf.print(galloc, "{d}:", .{route.pattern.len}) catch return false;
    conn.key_buf.appendSlice(galloc, route.pattern) catch return false;
    conn.key_buf.appendSlice(galloc, identity) catch return false;
    // Real clock, not server.coarse_ms: a pure fast-route lane
    // may not refresh the coarse clock, and refill must advance.
    const now_ms = std.Io.Clock.real.now(globalIo()).toMilliseconds();
    return rateAllow(conn.key_buf.items, route.rate_capacity, route.rate_refill_per_sec, now_ms) == 1;
}

/// Full 429 rate-limit response into `out` (cleared first);
/// returns head length so HEAD can send head only. Keep-alive
/// aware; body shape matches the JS bunFallback:
/// {"error":"rate_limited"}
fn buildRateLimitResponse(out: *std.ArrayList(u8), keep_alive: bool) ?usize {
    out.clearRetainingCapacity();
    const body = "{\"error\":\"rate_limited\"}";
    out.print(galloc, "HTTP/1.1 429 {s}\r\ncontent-type: application/json\r\ncontent-length: {d}\r\nconnection: {s}\r\nserver: yatta-native\r\n\r\n", .{
        reasonPhrase(429), body.len, if (keep_alive) "keep-alive" else "close",
    }) catch return null;
    const head_len = out.items.len;
    out.appendSlice(galloc, body) catch return null;
    return head_len;
}

/// Render a template route body into `out` (cleared first).
/// Placeholders: {{params.x}} {{query.x}} {{headers.x}} {{body}}
/// {{method}} {{path}}, optional {{json:...}} escaping. Typed
/// placeholders {{number:params.id}} {{integer:query.n}}
/// {{boolean:query.ok}} {{uuid:headers.x}} {{string:query.s}}
/// (also body.x) render the canonical value, or null when the
/// field is missing/invalid; json: composes: {{json:number:...}}.
fn renderTemplate(m: *const FastMatch, method: []const u8, target: []const u8, head: []const u8, body: []const u8, out: *std.ArrayList(u8)) bool {
    out.clearRetainingCapacity();
    // Lazily parsed JSON body for typed {{type:body.x}} only.
    var parsed_body: ?std.json.Parsed(std.json.Value) = null;
    defer if (parsed_body) |*p| p.deinit();
    var body_tried = false;
    const tpl = m.route.body;
    var i: usize = 0;
    while (i < tpl.len) {
        const open = std.mem.indexOfPos(u8, tpl, i, "{{") orelse {
            out.appendSlice(galloc, tpl[i..]) catch return false;
            break;
        };
        out.appendSlice(galloc, tpl[i..open]) catch return false;
        const close = std.mem.indexOfPos(u8, tpl, open + 2, "}}") orelse {
            out.appendSlice(galloc, tpl[open..]) catch return false;
            break;
        };
        var expr = std.mem.trim(u8, tpl[open + 2 .. close], " \t");
        var json_escape = false;
        if (std.mem.startsWith(u8, expr, "json:")) {
            json_escape = true;
            expr = std.mem.trim(u8, expr[5..], " \t");
        }
        // Typed placeholder {{number:params.id}}: canonical
        // value or null. Unknown type prefix = plain expr.
        var val_type: ?ValType = null;
        if (std.mem.indexOfScalar(u8, expr, ':')) |colon| {
            if (parseValType(expr[0..colon])) |t| {
                val_type = t;
                expr = std.mem.trim(u8, expr[colon + 1 ..], " \t");
            }
        }
        const q = std.mem.indexOfScalar(u8, target, '?') orelse target.len;
        var canon_buf: [1024]u8 = undefined;
        const value: []const u8 = if (val_type) |t| blk: {
            var fv = FieldVal{};
            if (std.mem.startsWith(u8, expr, "params.")) {
                if (m.paramOpt(expr[7..])) |v| fv = .{ .present = true, .raw = v };
            } else if (std.mem.startsWith(u8, expr, "query.")) {
                if (queryValueOpt(target, expr[6..])) |v| fv = .{ .present = true, .raw = v };
            } else if (std.mem.startsWith(u8, expr, "headers.")) {
                if (headValueOpt(head, expr[8..])) |v| fv = .{ .present = true, .raw = v };
            } else if (std.mem.startsWith(u8, expr, "body.")) {
                if (!body_tried) {
                    body_tried = true;
                    if (std.mem.trim(u8, body, " \t\r\n").len > 0) {
                        parsed_body = std.json.parseFromSlice(std.json.Value, galloc, body, .{}) catch null;
                        if (parsed_body != null and parsed_body.?.value != .object) {
                            parsed_body.?.deinit();
                            parsed_body = null;
                        }
                    }
                }
                if (parsed_body) |p| fv = bodyFieldVal(p.value.object.get(expr[5..]));
            } else if (std.mem.eql(u8, expr, "body")) {
                fv = .{ .present = true, .raw = body };
            } else if (std.mem.eql(u8, expr, "method")) {
                fv = .{ .present = true, .raw = method };
            } else if (std.mem.eql(u8, expr, "path")) {
                fv = .{ .present = true, .raw = target[0..q] };
            }
            const tv = typedValue(t, fv, &canon_buf) orelse break :blk "null";
            break :blk tv.canonical;
        } else if (std.mem.startsWith(u8, expr, "params."))
            m.param(expr[7..])
        else if (std.mem.startsWith(u8, expr, "query."))
            queryValue(target, expr[6..])
        else if (std.mem.startsWith(u8, expr, "headers."))
            headValue(head, expr[8..])
        else if (std.mem.eql(u8, expr, "body"))
            body
        else if (std.mem.eql(u8, expr, "method"))
            method
        else if (std.mem.eql(u8, expr, "path"))
            target[0..q]
        else
            &.{};
        // Render cap: exceeding it is an error (caller 500s),
        // never a silently truncated 200 body.
        if (value.len > 1024 * 1024 or out.items.len + value.len > 1024 * 1024)
            return false;
        if (json_escape) {
            if (!appendJsonEscaped(out, value)) return false;
        } else out.appendSlice(galloc, value) catch return false;
        if (out.items.len > 1024 * 1024) return false;
        i = close + 2;
    }
    return true;
}

/// Build the cache key for a cache-route request into `out`.
fn buildCacheKey(route: *FastRoute, method: []const u8, target: []const u8, head: []const u8, host: []const u8, out: *std.ArrayList(u8)) void {
    out.clearRetainingCapacity();
    out.appendSlice(galloc, method) catch {};
    out.append(galloc, ' ') catch {};
    out.appendSlice(galloc, target) catch {};
    out.append(galloc, 0) catch {};
    for (host) |c| out.append(galloc, std.ascii.toLower(c)) catch {};
    if (route.vary.len > 0) {
        var it = std.mem.splitScalar(u8, route.vary, ',');
        while (it.next()) |name| {
            const nm = std.mem.trim(u8, name, " \t");
            if (nm.len == 0) continue;
            // All occurrences: repeated vary headers must not
            // collapse to the first value in the key.
            var hit = std.mem.splitSequence(u8, head, "\r\n");
            _ = hit.next();
            var any = false;
            while (hit.next()) |line| {
                const colon = std.mem.indexOfScalar(u8, line, ':') orelse continue;
                if (std.ascii.eqlIgnoreCase(std.mem.trim(u8, line[0..colon], " \t"), nm)) {
                    out.append(galloc, 0) catch {};
                    out.appendSlice(galloc, std.mem.trim(u8, line[colon + 1 ..], " \t")) catch {};
                    any = true;
                }
            }
            if (!any) out.append(galloc, 0) catch {};
        }
    }
}

/// Echo/template response head: prefix + content-length. Stack
/// first; oversized custom headers fall back to the conn scratch
/// buffer instead of silently sending a headless body. Null = OOM.
fn prefixHead(conn: *Conn, prefix: []const u8, body_len: usize, keep_alive: bool, stack: []u8) ?[]const u8 {
    return std.fmt.bufPrint(stack, "{s}{d}\r\nconnection: {s}\r\nserver: yatta-native\r\n\r\n", .{
        prefix, body_len, if (keep_alive) "keep-alive" else "close",
    }) catch {
        conn.key_buf.clearRetainingCapacity();
        conn.key_buf.print(galloc, "{s}{d}\r\nconnection: {s}\r\nserver: yatta-native\r\n\r\n", .{
            prefix, body_len, if (keep_alive) "keep-alive" else "close",
        }) catch return null;
        return conn.key_buf.items;
    };
}

fn cacheLookup(server: *Server, route: *FastRoute, key: []const u8, keep_alive: bool, is_head: bool, out: *std.ArrayList(u8)) bool {
    const coarse = server.coarse_ms.load(.monotonic);
    const now = if (coarse != 0) coarse else std.Io.Clock.real.now(globalIo()).toMilliseconds();
    route.cache.mutex.lock();
    defer route.cache.mutex.unlock();
    const entry = route.cache.map.get(key) orelse return false;
    if (entry.expires_ms <= now) return false;
    out.clearRetainingCapacity();
    const full = if (keep_alive) entry.full_keep else entry.full_close;
    const head_len = if (keep_alive) entry.head_keep_len else entry.head_close_len;
    // HEAD: stored content-length describes the GET body, but no
    // body bytes may follow (they would corrupt the next response).
    out.appendSlice(galloc, if (is_head) full[0..head_len] else full) catch return false;
    return true;
}

/// Cache hit -> full response in conn.render_buf. Miss -> key
/// left in conn.key_buf for the JS-lane item to store under.
fn cacheTry(server: *Server, route: *FastRoute, method: []const u8, target: []const u8, head: []const u8, host: []const u8, keep_alive: bool, has_auth: bool, has_cookie: bool, conn: *Conn) bool {
    // Personalized requests never read or populate the shared
    // response cache unless the route explicitly varies on the
    // credential header (then it is part of the key). Presence
    // flags come from parseHead; vary_* precomputed at install,
    // so the common no-vary path scans no headers at all.
    if ((!route.vary_auth and has_auth) or
        (!route.vary_cookie and has_cookie))
    {
        conn.key_buf.clearRetainingCapacity(); // empty key = no store
        return false;
    }
    // Host is part of every key (vhosts must not share entries);
    // parseHead already captured it, so the stack fast path
    // stays scan-free. NUL separators are safe: parseHead
    // rejects CTLs in target/host values.
    if (route.vary.len == 0 and method.len + 1 + target.len + 1 + host.len <= 2048) {
        var kbuf: [2048]u8 = undefined;
        @memcpy(kbuf[0..method.len], method);
        kbuf[method.len] = ' ';
        @memcpy(kbuf[method.len + 1 .. method.len + 1 + target.len], target);
        kbuf[method.len + 1 + target.len] = 0;
        for (host, 0..) |c, i|
            kbuf[method.len + 2 + target.len + i] = std.ascii.toLower(c);
        const key = kbuf[0 .. method.len + 2 + target.len + host.len];
        if (cacheLookup(server, route, key, keep_alive, std.ascii.eqlIgnoreCase(method, "HEAD"), &conn.render_buf)) return true;
        conn.key_buf.clearRetainingCapacity();
        conn.key_buf.appendSlice(galloc, key) catch {};
        return false;
    }
    buildCacheKey(route, method, target, head, host, &conn.key_buf);
    return cacheLookup(server, route, conn.key_buf.items, keep_alive, std.ascii.eqlIgnoreCase(method, "HEAD"), &conn.render_buf);
}

fn cacheStore(route: *FastRoute, key: []const u8, status: u16, head: []const u8, body: []const u8) void {
    if (status != 200 or route.cache_ttl_ms == 0 or key.len == 0) return;
    // Byte budget: a single entry larger than the whole budget is
    // never stored (approx size: key + two head+body copies).
    if (key.len + (head.len + body.len + 128) * 2 > max_resp_cache_bytes) return;
    var ttl_ms: i64 = route.cache_ttl_ms;
    {
        var lit = std.mem.splitSequence(u8, head, "\r\n");
        while (lit.next()) |line| {
            const colon = std.mem.indexOfScalar(u8, line, ':') orelse continue;
            const name = std.mem.trim(u8, line[0..colon], " \t");
            const value = std.mem.trim(u8, line[colon + 1 ..], " \t");
            if (std.ascii.eqlIgnoreCase(name, "set-cookie")) return;
            if (std.ascii.eqlIgnoreCase(name, "vary")) {
                // Vary: * never stores. A Vary name the route
                // does not key on would serve one variant to
                // every other: do not store.
                var vit = std.mem.splitScalar(u8, value, ',');
                while (vit.next()) |tok| {
                    const t = std.mem.trim(u8, tok, " \t");
                    if (t.len == 0) continue;
                    if (std.mem.eql(u8, t, "*")) return;
                    if (std.ascii.eqlIgnoreCase(t, "host")) continue; // always keyed
                    var keyed = false;
                    var rit = std.mem.splitScalar(u8, route.vary, ',');
                    while (rit.next()) |rtok| {
                        if (std.ascii.eqlIgnoreCase(std.mem.trim(u8, rtok, " \t"), t))
                            keyed = true;
                    }
                    if (!keyed) return;
                }
            }
            if (std.ascii.eqlIgnoreCase(name, "cache-control")) {
                // Directive tokens, not substrings ("x-private"
                // is not private). max-age/s-maxage cap the
                // route TTL; 0 means do not store at all.
                var dit = std.mem.splitScalar(u8, value, ',');
                while (dit.next()) |tok| {
                    const t = std.mem.trim(u8, tok, " \t");
                    const eq = std.mem.indexOfScalar(u8, t, '=') orelse t.len;
                    const dname = t[0..eq];
                    if (std.ascii.eqlIgnoreCase(dname, "private") or
                        std.ascii.eqlIgnoreCase(dname, "no-store") or
                        std.ascii.eqlIgnoreCase(dname, "no-cache"))
                        return;
                    if (std.ascii.eqlIgnoreCase(dname, "max-age") or
                        std.ascii.eqlIgnoreCase(dname, "s-maxage"))
                    {
                        if (eq >= t.len) return;
                        const secs = std.fmt.parseInt(i64, std.mem.trim(u8, t[eq + 1 ..], " \t\""), 10) catch return;
                        if (secs <= 0) return;
                        ttl_ms = @min(ttl_ms, secs *| 1000);
                    }
                }
            }
        }
    }
    const build = struct {
        fn full(st: u16, hd: []const u8, bd: []const u8, close: bool) []u8 {
            var buf: std.ArrayList(u8) = .empty;
            defer buf.deinit(galloc);
            buf.print(galloc, "HTTP/1.1 {d} {s}\r\n", .{ st, reasonPhrase(st) }) catch return &.{};
            // Copy JS headers minus framing headers we append
            // ourselves (a stored duplicate content-length /
            // connection / transfer-encoding corrupts framing).
            var lit = std.mem.splitSequence(u8, hd, "\r\n");
            while (lit.next()) |line| {
                if (line.len == 0) continue;
                const colon = std.mem.indexOfScalar(u8, line, ':') orelse continue;
                const name = std.mem.trim(u8, line[0..colon], " \t");
                if (std.ascii.eqlIgnoreCase(name, "content-length") or
                    std.ascii.eqlIgnoreCase(name, "connection") or
                    std.ascii.eqlIgnoreCase(name, "transfer-encoding"))
                    continue;
                buf.appendSlice(galloc, line) catch return &.{};
                buf.appendSlice(galloc, "\r\n") catch return &.{};
            }
            buf.print(galloc, "content-length: {d}\r\nconnection: {s}\r\nserver: yatta-native\r\n\r\n", .{
                bd.len, if (close) "close" else "keep-alive",
            }) catch return &.{};
            buf.appendSlice(galloc, bd) catch return &.{};
            return buf.toOwnedSlice(galloc) catch &.{};
        }
    };
    const full_keep = build.full(status, head, body, false);
    const full_close = build.full(status, head, body, true);
    // Empty full response = OOM during build (a real one always
    // has a status line): never cache a headless empty 200.
    if (full_keep.len == 0 or full_close.len == 0) {
        if (full_keep.len > 0) galloc.free(full_keep);
        if (full_close.len > 0) galloc.free(full_close);
        return;
    }
    const entry = galloc.create(RespCacheEntry) catch {
        galloc.free(full_keep);
        galloc.free(full_close);
        return;
    };
    entry.* = .{
        .full_keep = full_keep,
        .full_close = full_close,
        .head_keep_len = full_keep.len - body.len,
        .head_close_len = full_close.len - body.len,
        .bytes = key.len + full_keep.len + full_close.len,
        .expires_ms = std.Io.Clock.real.now(globalIo()).toMilliseconds() + ttl_ms,
    };
    route.cache.mutex.lock();
    defer route.cache.mutex.unlock();
    if (route.cache.map.count() >= 4096 or
        route.cache.bytes + entry.bytes > max_resp_cache_bytes)
    {
        // Bounded: drop the whole generation rather than grow.
        var it = route.cache.map.iterator();
        while (it.next()) |e| {
            galloc.free(e.key_ptr.*);
            galloc.free(e.value_ptr.*.full_keep);
            galloc.free(e.value_ptr.*.full_close);
            galloc.destroy(e.value_ptr.*);
        }
        route.cache.map.clearRetainingCapacity();
        route.cache.bytes = 0;
    }
    if (route.cache.map.fetchRemove(key)) |old| {
        route.cache.bytes -= old.value.bytes;
        galloc.free(old.key);
        galloc.free(old.value.full_keep);
        galloc.free(old.value.full_close);
        galloc.destroy(old.value);
    }
    const key_copy = galloc.dupe(u8, key) catch {
        galloc.free(entry.full_keep);
        galloc.free(entry.full_close);
        galloc.destroy(entry);
        return;
    };
    route.cache.map.put(galloc, key_copy, entry) catch {
        galloc.free(key_copy);
        galloc.free(entry.full_keep);
        galloc.free(entry.full_close);
        galloc.destroy(entry);
        return;
    };
    route.cache.bytes += entry.bytes;
}

/// One inflight shard: enqueue/respond/remove used to serialize on
/// a single queue_mutex shared with ws_map and conn_streams.
const InflightShard = struct {
    mutex: SpinMutex = .{},
    map: std.AutoHashMapUnmanaged(u64, *Item) = .empty,
};

/// Bounded ring queue for connections: push/pop O(1). The old
/// ArrayList+head-index compacted with an O(n) copyForwards under
/// the conn lock every 1024 pops.
const ConnRing = struct {
    buf: []*Conn = &.{},
    head: usize = 0,
    len: usize = 0,
    fn push(self: *ConnRing, conn: *Conn) bool {
        if (self.len >= max_conn_queue) return false;
        if (self.len == self.buf.len) {
            const new_cap = if (self.buf.len == 0) 1024 else self.buf.len * 2;
            const nb = galloc.alloc(*Conn, new_cap) catch return false;
            for (0..self.len) |i| nb[i] = self.buf[(self.head + i) % self.buf.len];
            if (self.buf.len > 0) galloc.free(self.buf);
            self.buf = nb;
            self.head = 0;
        }
        self.buf[(self.head + self.len) % self.buf.len] = conn;
        self.len += 1;
        return true;
    }
    fn pop(self: *ConnRing) ?*Conn {
        if (self.len == 0) return null;
        const conn = self.buf[self.head];
        self.head = (self.head + 1) % self.buf.len;
        self.len -= 1;
        if (self.len == 0) self.head = 0;
        return conn;
    }
};

const Server = struct {
    // Fast routes: RCU-style atomic table pointer. Readers take no
    // lock (was: fast_mutex spinlock per fast-route hit); install
    // swaps the pointer and leaks the old table (bounded by call
    // count) so in-flight workers never race a free.
    fast_ptr: std.atomic.Value(usize) align(64) = .init(0),
    _fast_pad: [56]u8 = @splat(0),
    // Retired fast tables, freed at stop. In-flight workers may
    // still hold route pointers from a retired table, so freeing
    // on reinstall would UAF; the list bounds the leak to one
    // table per reinstall and stop() reclaims all of them.
    fast_mutex: SpinMutex = .{},
    retired_tables: std.ArrayList(*FastTable) = .empty,
    threaded: std.Io.Threaded,
    io: std.Io,
    listen: std.Io.net.Server,
    port: u16,
    tls: ?*TlsConfig,
    max_body: usize,
    idle_ms: u32,
    stopping: PaddedAtomic(bool) = .init(false),
    next_id: PaddedAtomic(u64) = .init(1),
    active_conns: PaddedAtomic(u32) = .init(0),
    served: PaddedAtomic(u64) = .init(0),
    rejected: PaddedAtomic(u64) = .init(0), // bounded-queue overflow
    // Inflight slot table: id = gen<<32 | slot. Blocks of 1024
    // atomic item pointers, published on demand; get is lock-free
    // (was 16-shard hashmap: 3 hash+lock pairs per request).
    slot_blocks: [256]std.atomic.Value(usize) = @splat(.init(0)),
    // Per-slot generation (id = gen<<32 | slot): generation lives
    // with the slot, not the item struct, so a recycled slot can
    // never reissue a previous item's id.
    slot_gen_blocks: [256]std.atomic.Value(usize) = @splat(.init(0)),
    slot_free: std.ArrayList(u32) = .empty, // under item_pool_mutex
    slot_next: u32 = 0, // under item_pool_mutex
    ws_mutex: SpinMutex = .{},
    ws_map: std.AutoHashMapUnmanaged(u64, *WsConn) = .empty,
    streams_mutex: SpinMutex = .{},
    conn_streams: std.AutoHashMapUnmanaged(i64, std.Io.net.Stream) = .empty,
    pending_mutex: SpinMutex = .{},
    pending: std.ArrayList(*Item) = .empty,
    // Spare list swapped with pending on poll so list capacity is
    // retained instead of freed+regrown every poll (heap churn).
    pending_spare: std.ArrayList(*Item) = .empty,
    // Pointer-dispatch WS items: descriptors point into item.body,
    // so release waits until the next pointer poll (JS dispatch is
    // synchronous; text/binary handlers copy before returning).
    ptr_ws: std.ArrayList(*Item) = .empty,
    ptr_ws_mutex: SpinMutex = .{}, // poll_ptrs / stop / trim
    conn_waiting: PaddedAtomic(u32) = .init(0),
    pending_epoch: PaddedAtomic(u32) = .init(0),
    // Accept queue: one acceptor thread feeds workers, instead of
    // every worker poll()ing the listen socket (thundering herd).
    conn_mutex: SpinMutex = .{},
    conn_queue: ConnRing = .{},
    idle_mutex: SpinMutex = .{},
    idle_queue: std.ArrayList(*Conn) = .empty,
    idle_total: PaddedAtomic(u32) = .init(0),
    epoll_fd: std.atomic.Value(i32) = .init(-1),
    idle_wake_fd: std.atomic.Value(i32) = .init(-1),
    conn_epoch: PaddedAtomic(u32) = .init(0),
    // Bounded Item pool (see Item.reset).
    item_pool_mutex: SpinMutex = .{},
    item_pool: std.ArrayList(*Item) = .empty,
    // Bounded Conn freelist: accept/destroy churn was a malloc
    // + buffer regrow per connection. Pooled conns keep their
    // (capped) buffers; reset on acquire.
    conn_pool_mutex: SpinMutex = .{},
    conn_pool: std.ArrayList(*Conn) = .empty,
    // Overflow item structs (buffers freed): never destroyed, so
    // a stale slot pointer deref (refs/id check) stays valid.
    item_graveyard: std.ArrayList(*Item) = .empty,
    // Epoll event loops (Linux plain HTTP): few threads own all
    // connections, like Bun's single loop but in Zig. Worker lane
    // remains for TLS / WebSocket / chunked / non-Linux.
    loops: [8]?*Loop = @splat(null),
    loop_count: u32 = 0,
    loop_rr: PaddedAtomic(u32) = .init(0),
    single_thread: bool = false, // JS thread runs loop[0] itself
    workers_spawned: PaddedAtomic(u32) = .init(0),
    workers_idle: PaddedAtomic(u32) = .init(0),
    workers_max: u32 = 32,
    coarse_ms: std.atomic.Value(i64) = .init(0),
    io_started: PaddedAtomic(u32) = .init(0),

    /// Single-thread loop with no worker threads yet: the JS
    /// thread is the only thread touching pending/loop queues
    /// (io thread owns only the idle queue), so their spinlocks
    /// are pure overhead. workers_spawned is bumped before the
    /// first worker spawns, so locks resume before any race.
    fn solo(self: *Server) bool {
        return self.single_thread and self.workers_spawned.load(.monotonic) == 0;
    }

    fn slotPtr(self: *Server, slot: u32) ?*std.atomic.Value(usize) {
        const raw = self.slot_blocks[slot >> 10].load(.acquire);
        if (raw == 0) return null;
        const block: [*]std.atomic.Value(usize) = @ptrFromInt(raw);
        return &block[slot & 1023];
    }
    /// Retained lookup: caller must dropRef. Retain-then-check-id
    /// closes the recycle race: recycling waits for refs 0, and a
    /// stale id fails the generation check while still retained.
    fn inflightGet(self: *Server, id: u64) ?*Item {
        const slot: u32 = @truncate(id);
        if (slot >= 256 * 1024) return null;
        const cell = self.slotPtr(slot) orelse return null;
        const raw = cell.load(.acquire);
        if (raw == 0) return null;
        const item: *Item = @ptrFromInt(raw);
        if (!item.tryRetain()) return null;
        if (item.id != id) {
            item.dropRef(self);
            return null;
        }
        return item;
    }
    /// Publish a fully-initialized item in its slot cell. Cells
    /// stay 0 while an item is cached/uninitialized, so no
    /// respond/chunk can land on a half-built request.
    fn publishItem(self: *Server, item: *Item) void {
        if (self.slotPtr(item.slot)) |cell|
            cell.store(@intFromPtr(item), .release);
    }
    fn inflightRemove(self: *Server, id: u64) void {
        const slot: u32 = @truncate(id);
        if (slot >= 256 * 1024) return;
        const cell = self.slotPtr(slot) orelse return;
        const raw = cell.load(.acquire);
        if (raw == 0) return;
        const item: *Item = @ptrFromInt(raw);
        if (item.id == id) cell.store(0, .release);
    }
    /// Clear the slot cell for a known item (loop done path):
    /// skips the id decode + item deref inflightRemove repeats.
    fn inflightClearItem(self: *Server, item: *Item) void {
        const cell = self.slotPtr(item.slot) orelse return;
        if (cell.load(.acquire) == @intFromPtr(item)) cell.store(0, .release);
    }
    /// Assign slot+gen+id (cell stays 0 until publishItem).
    /// Caller holds item_pool_mutex.
    fn assignSlotLocked(self: *Server, item: *Item) bool {
        // Peek, allocate, then consume: an OOM allocating the
        // block/gens must not burn the slot forever.
        const slot = if (self.slot_free.items.len > 0)
            self.slot_free.items[self.slot_free.items.len - 1]
        else blk: {
            if (self.slot_next >= 256 * 1024) return false;
            break :blk self.slot_next;
        };
        if (self.slot_blocks[slot >> 10].load(.acquire) == 0) {
            const block = galloc.alloc(std.atomic.Value(usize), 1024) catch return false;
            for (block) |*cell| cell.* = .init(0);
            const gens = galloc.alloc(u32, 1024) catch {
                galloc.free(block);
                return false;
            };
            @memset(gens, 0);
            self.slot_gen_blocks[slot >> 10].store(@intFromPtr(gens.ptr), .release);
            self.slot_blocks[slot >> 10].store(@intFromPtr(block.ptr), .release);
        }
        if (self.slot_free.items.len > 0 and self.slot_free.items[self.slot_free.items.len - 1] == slot) {
            _ = self.slot_free.pop();
        } else {
            self.slot_next = slot + 1;
        }
        const gens: [*]u32 = @ptrFromInt(self.slot_gen_blocks[slot >> 10].load(.acquire));
        gens[slot & 1023] +%= 1;
        if (gens[slot & 1023] == 0) gens[slot & 1023] = 1;
        item.slot = slot;
        item.slot_owned = true;
        item.gen = gens[slot & 1023];
        item.id = (@as(u64, item.gen) << 32) | slot;
        item.refs.store(1, .release);
        item.owner_done.store(false, .release);
        return true;
    }
    /// Sync a cached item's locally-bumped generation back to its
    /// slot before the slot is freed. Caller holds pool mutex.
    fn syncSlotGenLocked(self: *Server, item: *Item) void {
        const raw = self.slot_gen_blocks[item.slot >> 10].load(.acquire);
        if (raw == 0) return;
        const gens: [*]u32 = @ptrFromInt(raw);
        gens[item.slot & 1023] = item.gen;
    }
    fn acquireItem(self: *Server) ?*Item {
        self.item_pool_mutex.lock();
        const pooled = self.item_pool.pop() orelse self.item_graveyard.pop();
        if (pooled) |item| {
            const ok = self.assignSlotLocked(item);
            self.item_pool_mutex.unlock();
            if (!ok) {
                // Slot table full: park it back, do not leak refs.
                self.item_pool_mutex.lock();
                self.item_graveyard.append(galloc, item) catch {};
                self.item_pool_mutex.unlock();
                return null;
            }
            return item;
        }
        self.item_pool_mutex.unlock();
        const item = galloc.create(Item) catch return null;
        item.* = .{ .kind = .http, .id = 0 };
        self.item_pool_mutex.lock();
        const ok = self.assignSlotLocked(item);
        self.item_pool_mutex.unlock();
        if (!ok) {
            self.item_pool_mutex.lock();
            self.item_graveyard.append(galloc, item) catch {};
            self.item_pool_mutex.unlock();
            return null;
        }
        return item;
    }
    /// Owner drop: recycle now if no getter holds the item, else
    /// the last getter recycles (dropRef).
    fn releaseItem(self: *Server, item: *Item) void {
        item.owner_done.store(true, .release);
        if (item.refs.fetchSub(1, .acq_rel) == 1)
            self.recycleItemActual(item);
    }
    /// Actual recycle (refs 0, owner done): clear the slot cell
    /// BEFORE reset, free the slot exactly once, warm-pool or
    /// graveyard the struct (never destroy it).
    fn recycleItemActual(self: *Server, item: *Item) void {
        if (item.slot_owned) {
            if (self.slotPtr(item.slot)) |cell| {
                if (cell.load(.acquire) == @intFromPtr(item))
                    cell.store(0, .release);
            }
        }
        item.reset();
        self.item_pool_mutex.lock();
        if (item.slot_owned) {
            item.slot_owned = false;
            self.syncSlotGenLocked(item);
            self.slot_free.append(galloc, item.slot) catch {};
        }
        if (self.item_pool.items.len < 128) {
            self.item_pool.append(galloc, item) catch {
                item.freeBuffers();
                self.item_graveyard.append(galloc, item) catch {};
            };
        } else {
            item.freeBuffers();
            // Append failure leaks the struct (bounded by peak
            // concurrency) rather than destroying it under a
            // possible stale slot pointer.
            self.item_graveyard.append(galloc, item) catch {};
        }
        self.item_pool_mutex.unlock();
    }
    fn fastRoute(self: *Server, key: []const u8) ?*FastRoute {
        const raw = self.fast_ptr.load(.acquire);
        if (raw == 0) return null;
        const table: *FastTable = @ptrFromInt(raw);
        return table.map.get(key);
    }
    /// Exact key first, then :param/* pattern routes in install order.
    fn fastMatch(self: *Server, key: []const u8, method: []const u8, path: []const u8) ?FastMatch {
        return self.fastMatchRaw(self.fast_ptr.load(.acquire), key, method, path);
    }
    fn fastMatchRaw(self: *Server, raw: usize, key: []const u8, method: []const u8, path: []const u8) ?FastMatch {
        _ = self;
        if (raw == 0) return null;
        const table: *FastTable = @ptrFromInt(raw);
        if (table.map.get(key)) |r| return .{ .route = r };
        for (table.patterns.items) |r| {
            if (matchFastPattern(r, method, path)) |m| return m;
        }
        return null;
    }
    /// Push a connection to workers; false = queue full (caller
    /// closes it: bounded queue, explicit backpressure).
    fn pushConn(self: *Server, conn: *Conn) bool {
        self.conn_mutex.lock();
        const ok = self.conn_queue.push(conn);
        self.conn_mutex.unlock();
        if (!ok) {
            _ = self.rejected.fetchAdd(1, .monotonic);
            return false;
        }
        const waiting = self.conn_waiting.fetchAdd(1, .monotonic) + 1;
        self.maybeSpawnWorkers(waiting);
        _ = self.conn_epoch.fetchAdd(1, .release);
        self.io.futexWake(u32, &self.conn_epoch.v.raw, 1);
        return true;
    }
    /// Lazy worker spawn: threads exist only when queued
    /// connections actually need them. Long-lived WS/chunked
    /// conns occupy a worker for their whole life, so the pool
    /// must grow past the initial eager count (up to
    /// workers_max) or the (N+1)th WS queues forever behind
    /// N open sockets. Called from every conn-queue producer.
    fn maybeSpawnWorkers(self: *Server, waiting: u32) void {
        // Demand is queue length vs IDLE workers, not vs total
        // spawned: busy WS workers pop the queue empty, so a
        // waiting>spawned check never fires for the next WS
        // once spawned >= queue depth (the 9th-WS deadlock).
        // One spawn per producer call bounds burst thread
        // creation; sequential handoffs each spawn their own.
        if (waiting <= self.workers_idle.load(.monotonic)) return;
        const cur = self.workers_spawned.load(.monotonic);
        if (cur >= self.workers_max) return;
        if (self.workers_spawned.cmpxchgStrong(cur, cur + 1, .acq_rel, .monotonic) != null)
            return;
        _ = self.workers_idle.fetchAdd(1, .monotonic); // reserved
        if (std.Thread.spawn(.{ .stack_size = 1024 * 1024 }, workerMain, .{self})) |t| {
            t.detach();
        } else |_| {
            _ = self.workers_spawned.fetchSub(1, .monotonic);
            _ = self.workers_idle.fetchSub(1, .monotonic);
        }
    }
    /// Wake JS poller(s). Single-thread JS sleeps in epoll, not
    /// on pending_epoch: worker-lane enqueues (WS/chunked) must
    /// ring the loop eventfd or wait out the 2ms slice.
    fn wakePoller(self: *Server, n: u32) void {
        if (self.single_thread and self.loop_count > 0) {
            if (self.loops[0]) |loop| loop.wake();
        } else {
            self.io.futexWake(u32, &self.pending_epoch.v.raw, n);
        }
    }
    fn enqueue(self: *Server, item: *Item) bool {
        // Coarse clock (updated per loop iteration / poll batch):
        // a real clock read per enqueue for an 8s aging check is waste.
        const coarse = self.coarse_ms.load(.monotonic);
        item.enqueued_ms = if (coarse != 0) coarse else std.Io.Clock.real.now(self.io).toMilliseconds();
        self.pending_mutex.lock();
        if (self.pending.items.len >= max_pending_items) {
            self.pending_mutex.unlock();
            if (item.kind == .http) self.inflightRemove(item.id);
            _ = self.rejected.fetchAdd(1, .monotonic);
            return false;
        }
        self.pending.append(galloc, item) catch {
            self.pending_mutex.unlock();
            if (item.kind == .http) self.inflightRemove(item.id);
            return false;
        };
        const qlen = self.pending.items.len;
        self.pending_mutex.unlock();
        _ = self.pending_epoch.fetchAdd(1, .release);
        // Wake while the JS batch is still filling (poll_wait
        // accumulates to 64); past that a busy JS thread sees the
        // queue on its next poll without a wake syscall per item.
        // Wake on first item and when the accumulation batch is full
        // (poll_wait target 128) so JS does not sleep out its slice.
        if (qlen == 1 or qlen == 128) {
            self.wakePoller(1);
        } else if (qlen % 64 == 0) {
            // Burst: wake enough handler workers to drain in
            // parallel instead of one joining up to 2ms late.
            self.wakePoller(4);
        }
        return true;
    }
    fn enqueueEvent(self: *Server, kind: ItemKind, id: u64, flags: u8, body: []const u8) void {
        const item = self.acquireItem() orelse return;
        // WS events are not respond/chunk targets: slot cell stays
        // 0 (never published), id is the socket id for JS.
        item.initRequest(kind, id);
        item.flags = flags;
        item.body = galloc.dupe(u8, body) catch &.{};
        if (!self.enqueue(item)) self.releaseItem(item);
    }
};

// Served counter, batched per worker thread: one contended atomic
// fetchAdd per request across 32 workers -> one per 64. Stats may
// lag by <64 per worker; it is an observability counter, not billing.
fn serverNowMs(server: *Server) i64 {
    const coarse = server.coarse_ms.load(.monotonic);
    return if (coarse != 0) coarse else std.Io.Clock.real.now(server.io).toMilliseconds();
}

threadlocal var tls_served_pending: u64 = 0;
threadlocal var tls_served_server: ?*Server = null;
fn noteServed(server: *Server) void {
    if (tls_served_server != server) {
        flushServed();
        tls_served_server = server;
    }
    tls_served_pending += 1;
    if (tls_served_pending >= 64) flushServed();
}
fn flushServed() void {
    if (tls_served_pending > 0) {
        if (tls_served_server) |server| _ = server.served.fetchAdd(tls_served_pending, .monotonic);
        tls_served_pending = 0;
    }
}

// Atomic slots: a plain [16]?*Server global got its registry loop
// const-folded away by the optimizer in the shared library (the
// initializer is comptime-known and the address never escapes).
var registry_ptr: std.atomic.Value(usize) = .init(0);
var registry_mutex: SpinMutex = .{};

/// Caller must hold registry_mutex.
fn registry() *[16]usize {
    const existing = registry_ptr.load(.acquire);
    if (existing != 0) return @ptrFromInt(existing);
    const slots = galloc.create([16]usize) catch @panic("oom");
    slots.* = @splat(0);
    // CAS publish: concurrent first callers must not split into
    // two registries (a server landing in the orphan is lost).
    if (registry_ptr.cmpxchgStrong(0, @intFromPtr(slots), .acq_rel, .acquire)) |winner| {
        galloc.destroy(slots);
        return @ptrFromInt(winner);
    }
    return slots;
}

// Generation-tagged handles (gen<<8 | slot+1): a stopped
// server's slot is reused by the next start, and a stale
// handler worker still polling the old integer must not steal
// or answer the new server's requests.
var registry_gens: [16]u32 = @splat(0);

fn handleSlot(handle: i64) ?usize {
    if (handle < 1) return null;
    const slot: usize = @intCast(handle & 0xff);
    if (slot < 1 or slot > 16) return null;
    return slot - 1;
}

fn getServer(handle: i64) ?*Server {
    const slot = handleSlot(handle) orelse return null;
    const gen: u32 = @intCast(@as(u64, @bitCast(handle)) >> 8);
    if (@atomicLoad(u32, &registry_gens[slot], .acquire) != gen) return null;
    // Lock-free slot read (poll/respond call this per batch):
    // registry() publishes the array once; stop() zeroes a slot
    // under the mutex, an atomic load sees old or new, never torn.
    const raw = @atomicLoad(usize, &registry()[slot], .acquire);
    if (raw <= 1) return null; // 0 empty, 1 reserved (starting)
    if (@atomicLoad(u32, &registry_gens[slot], .acquire) != gen) return null;
    return @ptrFromInt(raw);
}

// --- connection IO ---------------------------------------------------

/// writev without SIGPIPE on Linux (sendmsg MSG_NOSIGNAL).
fn writevNoSignal(fd: std.posix.fd_t, iov: []std.c.iovec_const) isize {
    if (builtin.os.tag == .linux) {
        var msg: std.c.msghdr_const = .{
            .name = null,
            .namelen = 0,
            .iov = @ptrCast(iov.ptr),
            .iovlen = @intCast(iov.len),
            .control = null,
            .controllen = 0,
            .flags = 0,
        };
        return std.c.sendmsg(fd, &msg, 0x4000);
    }
    return std.c.writev(fd, @ptrCast(iov.ptr), @intCast(iov.len));
}

const Conn = struct {
    server: *Server,
    stream: std.Io.net.Stream,
    tls: ?*TlsConn = null,
    rbuf: []u8 = &.{},
    rstart: usize = 0,
    rend: usize = 0,
    head_acc: std.ArrayList(u8) = .empty,
    peer_buf: [48]u8 = undefined,
    peer_len: u8 = 0,
    idle_index: i32 = -1, // position in io thread idle_list (O(1) remove)
    requests: u32 = 0,
    quantum: u32 = 0,
    registered: bool = false,
    streams_tracked: bool = false, // present in server.conn_streams
    epoll_out_armed: bool = false, // EPOLLOUT currently registered
    epoll_in_armed: bool = true, // EPOLLIN currently registered
    handshaked: bool = false,
    last_active_ms: i64 = 0,
    // Epoll-loop lane state (Linux plain HTTP only).
    // Atomic: loop thread nulls it (destroy/handoff) while JS
    // respond/chunk/abort read it on another thread.
    loop: std.atomic.Value(usize) = .init(0),
    peer_ready: bool = false,
    refs: std.atomic.Value(u32) = .init(1),
    out: std.ArrayList(u8) = .empty,
    out_off: usize = 0,
    waiting: ?*Item = null, // JS handler in flight
    stream_item: ?*Item = null, // streaming response being pumped
    close_after: bool = false,
    dead: bool = false, // peer gone / closing; loop destroys
    done_queued: std.atomic.Value(bool) = .init(false),
    loop_index: i32 = -1,
    fast_route: ?*FastRoute = null, // exact-route cache; pattern == key
    fast_table: usize = 0,
    render_buf: std.ArrayList(u8) = .empty, // template/cache response build
    // Per-connection head-parse cache: keep-alive fleets repeat the
    // identical head; a memcmp against the stored copy replaces the
    // full header scan. Parsed offsets/flags below are valid only
    // when pc_head matches the incoming head byte-for-byte.
    pc_head: std.ArrayList(u8) = .empty,
    pc_method_off: u32 = 0,
    pc_method_len: u32 = 0,
    pc_target_off: u32 = 0,
    pc_target_len: u32 = 0,
    pc_host_off: u32 = 0,
    pc_host_len: u32 = 0,
    pc_body_len: i64 = -1, // -1 = no content-length
    pc_flags: u8 = 0, // bit0 keep_alive bit1 chunked bit2 upgrade bit3 expect bit4 auth bit5 cookie
    key_buf: std.ArrayList(u8) = .empty, // cache key build
    head_scan_from: usize = 0, // incremental CRLFCRLF scan offset
    head_scan_rstart: usize = 0,
    // Inline buffer last: untouched tail pages stay out of RSS
    // for idle connections (3000-conn bench).
    rbuf_storage: [256]u8 = undefined,

    fn loopPtr(self: *Conn) ?*Loop {
        const raw = self.loop.load(.acquire);
        return if (raw == 0) null else @ptrFromInt(raw);
    }
    fn setLoop(self: *Conn, loop: ?*Loop) void {
        self.loop.store(if (loop) |l| @intFromPtr(l) else 0, .release);
    }
    fn ensurePeer(self: *Conn) []u8 {
        if (!self.peer_ready) {
            const peer = peerString(self.stream, &self.peer_buf);
            self.peer_len = @intCast(peer.len);
            self.peer_ready = true;
        }
        return self.peer_buf[0..self.peer_len];
    }
    fn retain(self: *Conn) void {
        _ = self.refs.fetchAdd(1, .monotonic);
    }
    fn releaseRef(self: *Conn) void {
        if (self.refs.fetchSub(1, .acq_rel) == 1) destroyConn(self);
    }

    fn fd(self: *Conn) i64 {
        if (comptime is_windows) return @intCast(@intFromPtr(self.stream.socket.handle));
        return @intCast(self.stream.socket.handle);
    }
    fn rawRead(self: *Conn, buf: []u8) !usize {
        if (comptime is_windows) {
            var data = [1][]u8{buf};
            return self.stream.read(self.server.io, &data) catch return error.ReadFailed;
        } else {
            return std.posix.read(self.stream.socket.handle, buf) catch return error.ReadFailed;
        }
    }
    fn rawWriteAll(self: *Conn, data: []const u8) !void {
        if (comptime is_windows) {
            var wbuf: [16384]u8 = undefined;
            var writer = std.Io.net.Stream.Writer.init(self.stream, self.server.io, &wbuf);
            writer.interface.writeAll(data) catch return error.WriteFailed;
            writer.interface.flush() catch return error.WriteFailed;
            return;
        }
        var off: usize = 0;
        while (off < data.len) {
            const n = if (builtin.os.tag == .linux)
                std.c.send(self.stream.socket.handle, data.ptr + off, data.len - off, 0x4000) // MSG_NOSIGNAL
            else
                std.c.write(self.stream.socket.handle, data.ptr + off, data.len - off);
            if (n <= 0) return error.WriteFailed;
            off += @intCast(n);
            // Write progress is activity: a slow reader draining
            // a large response must not idle-expire mid-body.
            self.last_active_ms = serverNowMs(self.server);
        }
    }
    /// Head+body in one syscall (plain lane; TLS encrypts separately).
    fn writeHeadBody(self: *Conn, head: []const u8, body: []const u8) !void {
        if (self.tls != null or comptime is_windows) {
            try self.writeAll(head);
            if (body.len > 0) try self.writeAll(body);
            return;
        }
        var iov = [2]std.c.iovec_const{
            .{ .base = head.ptr, .len = head.len },
            .{ .base = body.ptr, .len = body.len },
        };
        var idx: usize = 0;
        while (idx < iov.len) {
            if (iov[idx].len == 0) { idx += 1; continue; }
            const n = writevNoSignal(self.stream.socket.handle, iov[idx..]);
            if (n <= 0) return error.WriteFailed;
            self.last_active_ms = serverNowMs(self.server);
            var left: usize = @intCast(n);
            while (left > 0 and idx < iov.len) {
                if (left >= iov[idx].len) { left -= iov[idx].len; idx += 1; }
                else { iov[idx].base += left; iov[idx].len -= left; left = 0; }
            }
        }
    }
    /// Plaintext read (TLS-decrypted when TLS). 0 = EOF.
    fn read(self: *Conn, buf: []u8) !usize {
        if (self.tls) |t| return t.readPlain(self, buf);
        return self.rawRead(buf);
    }
    fn writeAll(self: *Conn, data: []const u8) !void {
        if (self.tls) |t| return t.writePlain(self, data);
        return self.rawWriteAll(data);
    }
    /// Grow rbuf to at least min_len, preserving buffered bytes
    /// and rstart/rend. Retained across keep-alive requests (idle
    /// trim tiers reclaim it). OOM keeps the old buffer.
    fn growRbuf(self: *Conn, min_len: usize) void {
        if (self.rbuf.len >= min_len) return;
        const nb = galloc.alloc(u8, min_len) catch return;
        @memcpy(nb[0..self.rend], self.rbuf[0..self.rend]);
        if (self.rbuf.len > 0 and self.rbuf.ptr != &self.rbuf_storage)
            galloc.free(self.rbuf);
        self.rbuf = nb;
    }
    /// Buffered plaintext byte source for HTTP/WS parsing.
    /// First fill grows the 256-byte inline buffer to 8KiB once:
    /// worker/TLS reads were 256-byte bites (a syscall + TLS
    /// record copy per bite) for every head/body.
    fn fill(self: *Conn) !bool {
        if (self.rstart < self.rend) return true;
        self.growRbuf(8192);
        self.rstart = 0;
        self.rend = try self.read(self.rbuf);
        return self.rend > 0;
    }
    fn readExact(self: *Conn, out: []u8) !void {
        var off: usize = 0;
        while (off < out.len) {
            if (self.rstart < self.rend) {
                const n = @min(out.len - off, self.rend - self.rstart);
                @memcpy(out[off .. off + n], self.rbuf[self.rstart .. self.rstart + n]);
                self.rstart += n;
                off += n;
            } else if (out.len - off >= 4096) {
                // Large remainder, nothing buffered: read straight
                // into out instead of bouncing through rbuf copies.
                const n = try self.read(out[off..]);
                if (n == 0) return error.EndOfStream;
                off += n;
            } else if (!try self.fill()) return error.EndOfStream;
        }
    }
    /// One LF-terminated line into buf (LF excluded, CR kept),
    /// scanning buffered bytes instead of readExact per byte.
    /// error.BadRequest past buf capacity, EndOfStream on EOF.
    fn readLineCapped(self: *Conn, buf: []u8) !usize {
        var llen: usize = 0;
        while (true) {
            if (self.rstart >= self.rend) {
                if (!try self.fill()) return error.EndOfStream;
                continue;
            }
            const avail = self.rbuf[self.rstart..self.rend];
            if (std.mem.indexOfScalar(u8, avail, '\n')) |idx| {
                if (llen + idx > buf.len) return error.BadRequest;
                @memcpy(buf[llen .. llen + idx], avail[0..idx]);
                self.rstart += idx + 1;
                return llen + idx;
            }
            if (llen + avail.len > buf.len) return error.BadRequest;
            @memcpy(buf[llen .. llen + avail.len], avail);
            llen += avail.len;
            self.rstart = self.rend;
        }
    }
    /// Discard one LF-terminated line; returns its non-CR length
    /// (trailer lines: only emptiness + a cap matter).
    fn discardLineCapped(self: *Conn, max_non_cr: usize) !usize {
        var count: usize = 0;
        while (true) {
            if (self.rstart >= self.rend) {
                if (!try self.fill()) return error.EndOfStream;
                continue;
            }
            const avail = self.rbuf[self.rstart..self.rend];
            const idx = std.mem.indexOfScalar(u8, avail, '\n') orelse avail.len;
            for (avail[0..idx]) |ch| {
                if (ch != '\r') {
                    count += 1;
                    if (count > max_non_cr) return error.BadRequest;
                }
            }
            self.rstart += idx;
            if (idx < avail.len) {
                self.rstart += 1; // consume LF
                return count;
            }
        }
    }
    fn close(self: *Conn) void {
        // Sole-ref destroy path: plain close() already sends FIN,
        // the extra shutdown() was a wasted syscall per conn.
        // TLS keeps shutdown after close_notify so the peer sees
        // an orderly TLS + TCP teardown.
        if (self.tls) |t| {
            t.sendCloseNotify(self);
            t.deinit();
            galloc.destroy(t);
            self.tls = null;
            self.stream.shutdown(self.server.io, .both) catch {};
        }
        self.stream.close(self.server.io);
    }
};

fn setSockOpts(server: *Server, stream: std.Io.net.Stream) void {
    if (comptime is_windows) return;
    const fd = stream.socket.handle;
    if (builtin.os.tag != .linux) {
        // Linux acceptor already set TCP_NODELAY at accept time.
        const one: c_int = 1;
        std.posix.setsockopt(fd, std.posix.IPPROTO.TCP, std.posix.TCP.NODELAY, std.mem.asBytes(&one)) catch {};
    }
    const idle_sec: i64 = @intCast(@max(1, server.idle_ms / 1000));
    const tv = std.posix.timeval{ .sec = @intCast(idle_sec), .usec = 0 };
    std.posix.setsockopt(fd, std.posix.SOL.SOCKET, std.posix.SO.RCVTIMEO, std.mem.asBytes(&tv)) catch {};
    const tv2 = std.posix.timeval{ .sec = 30, .usec = 0 };
    std.posix.setsockopt(fd, std.posix.SOL.SOCKET, std.posix.SO.SNDTIMEO, std.mem.asBytes(&tv2)) catch {};
}

/// accept4(SOCK_NONBLOCK|SOCK_CLOEXEC) on Linux: the accepted
/// socket is born nonblocking, saving the fcntl GETFL+SETFL pair
/// per connection. Peer address parsed from sockaddr_storage into
/// the std Stream shape peerString/close already consume.
/// Returns null on EAGAIN/error (caller breaks the drain).
fn acceptStream(server: *Server, nonblock: bool) ?std.Io.net.Stream {
    if (builtin.os.tag != .linux) {
        return server.listen.accept(server.io) catch null;
    }
    var storage: [128]u8 align(8) = undefined;
    var addrlen: std.c.socklen_t = storage.len;
    const flags: c_uint = 0o2000000 | (if (nonblock) @as(c_uint, 0o4000) else 0); // CLOEXEC|NONBLOCK
    const fd = std.c.accept4(server.listen.socket.handle, @ptrCast(&storage), &addrlen, flags);
    if (fd < 0) return null;
    // sa_family is native-endian; port/flowinfo network order;
    // scope_id native. (Flowinfo was read little-endian.)
    const family = std.mem.readInt(u16, storage[0..2], builtin.cpu.arch.endian());
    const port = std.mem.readInt(u16, storage[2..4], .big);
    const address: std.Io.net.IpAddress = if (family == 10) .{ .ip6 = .{
        .port = port,
        .bytes = storage[8..24].*,
        .flow = std.mem.readInt(u32, storage[4..8], .big),
        .interface = .{ .index = std.mem.readInt(u32, storage[24..28], builtin.cpu.arch.endian()) },
    } } else .{ .ip4 = .{ .bytes = storage[4..8].*, .port = port } };
    return .{ .socket = .{ .handle = fd, .address = address } };
}

fn peerString(stream: std.Io.net.Stream, buf: []u8) []u8 {
    const addr = stream.socket.address;
    switch (addr) {
        .ip4 => |a| {
            const b = a.bytes;
            return std.fmt.bufPrint(buf, "{d}.{d}.{d}.{d}", .{ b[0], b[1], b[2], b[3] }) catch buf[0..0];
        },
        .ip6 => |a| {
            const b = a.bytes;
            // IPv4-mapped form is the common dual-stack case.
            if (std.mem.allEqual(u8, b[0..10], 0) and b[10] == 0xff and b[11] == 0xff) {
                return std.fmt.bufPrint(buf, "{d}.{d}.{d}.{d}", .{ b[12], b[13], b[14], b[15] }) catch buf[0..0];
            }
            var w: std.Io.Writer = .fixed(buf);
            for (0..8) |i| {
                if (i > 0) w.writeByte(':') catch break;
                w.print("{x}", .{std.mem.readInt(u16, b[i * 2 ..][0..2], .big)}) catch break;
            }
            return w.buffered();
        },
    }
}

// --- HTTP ------------------------------------------------------------

fn containsIgnoreCase(haystack: []const u8, needle: []const u8) bool {
    if (needle.len > haystack.len) return false;
    var i: usize = 0;
    while (i + needle.len <= haystack.len) : (i += 1) {
        if (std.ascii.eqlIgnoreCase(haystack[i .. i + needle.len], needle)) return true;
    }
    return false;
}

fn headerValue(head: []const u8, name: []const u8) ?[]const u8 {
    var lines = std.mem.splitSequence(u8, head, "\r\n");
    _ = lines.next(); // request line
    while (lines.next()) |line| {
        if (line.len == 0) continue;
        const colon = std.mem.indexOfScalar(u8, line, ':') orelse continue;
        if (std.ascii.eqlIgnoreCase(std.mem.trim(u8, line[0..colon], " \t"), name)) {
            return std.mem.trim(u8, line[colon + 1 ..], " \t");
        }
    }
    return null;
}

fn reasonPhrase(status: u16) []const u8 {
    return switch (status) {
        100 => "Continue",
        101 => "Switching Protocols",
        200 => "OK",
        201 => "Created",
        202 => "Accepted",
        204 => "No Content",
        206 => "Partial Content",
        301 => "Moved Permanently",
        302 => "Found",
        303 => "See Other",
        304 => "Not Modified",
        307 => "Temporary Redirect",
        308 => "Permanent Redirect",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        408 => "Request Timeout",
        409 => "Conflict",
        410 => "Gone",
        411 => "Length Required",
        413 => "Payload Too Large",
        414 => "URI Too Long",
        415 => "Unsupported Media Type",
        422 => "Unprocessable Entity",
        426 => "Upgrade Required",
        429 => "Too Many Requests",
        431 => "Request Header Fields Too Large",
        500 => "Internal Server Error",
        501 => "Not Implemented",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        504 => "Gateway Timeout",
        else => "Status",
    };
}

fn writeSimple(conn: *Conn, status: u16, body: []const u8) void {
    var buf: [512]u8 = undefined;
    const head = std.fmt.bufPrint(&buf, "HTTP/1.1 {d} {s}\r\ncontent-type: text/plain\r\ncontent-length: {d}\r\nconnection: close\r\nserver: yatta-native\r\n\r\n", .{ status, reasonPhrase(status), body.len }) catch return;
    conn.writeHeadBody(head, body) catch {};
}

const HeadResult = struct {
    method: []u8,
    target: []u8,
    head: []u8,
    version_minor: u8,
    keep_alive: bool,
    content_length: ?usize,
    chunked: bool,
    upgrade_ws: bool,
    expect_continue: bool,
    // First authorization/cookie header present with a value:
    // cache bypass check without rescanning the head.
    has_auth: bool = false,
    has_cookie: bool = false,
    head_owned: bool = true,
    // Host value (slice into head): response-cache keys must
    // include it without rescanning the head per hit.
    host: []u8 = &.{},
};

fn parseHead(head: []u8, head_owned: bool) !HeadResult {
    // Manual single-pass scan (splitScalar/splitSequence iterator
    // layers cost per request on the loop lane). Semantics match
    // the iterator version: extra spaces yield empty parts and
    // fail the checks below, header lines without a colon are
    // skipped, duplicate content-length keeps the last value.
    // Bare CR/LF anywhere in the head is a smuggling shape:
    // reject before any line splitting interprets it.
    if (!validCrlfFraming(head)) return error.BadRequest;
    const line_end = std.mem.indexOf(u8, head, "\r\n") orelse head.len;
    const line = head[0..line_end];
    const sp1 = std.mem.indexOfScalar(u8, line, ' ') orelse return error.BadRequest;
    const method = line[0..sp1];
    const rest1 = line[sp1 + 1 ..];
    const sp2 = std.mem.indexOfScalar(u8, rest1, ' ') orelse return error.BadRequest;
    const target = rest1[0..sp2];
    const rest2 = rest1[sp2 + 1 ..];
    const sp3 = std.mem.indexOfScalar(u8, rest2, ' ') orelse rest2.len;
    const version = rest2[0..sp3];
    if (method.len > 32 or !isToken(method) or target.len == 0) return error.BadRequest;
    for (target) |c| if (c <= 0x20 or c == 0x7f) return error.BadRequest;
    if (version.len != 8 or !std.mem.startsWith(u8, version, "HTTP/1.") or
        version[7] < '0' or version[7] > '9') return error.BadRequest;
    if (sp3 != rest2.len) return error.BadRequest; // extra tokens
    const minor: u8 = version[7] - '0';
    var keep_alive = minor >= 1;
    var content_length: ?usize = null;
    var chunked = false;
    var saw_te = false;
    var upgrade_ws = false;
    var conn_upgrade = false;
    var saw_close = false;
    var saw_keep = false;
    var host: []u8 = &.{};
    var has_ws_key = false;
    var expect_continue = false;
    var has_auth = false;
    var has_cookie = false;
    var seen_auth = false;
    var seen_cookie = false;
    var pos: usize = if (line_end < head.len) line_end + 2 else head.len;
    while (pos < head.len) {
        const eol = std.mem.indexOfPos(u8, head, pos, "\r\n") orelse head.len;
        const hline = head[pos..eol];
        pos = if (eol < head.len) eol + 2 else head.len;
        if (hline.len == 0) continue;
        const colon = std.mem.indexOfScalar(u8, hline, ':') orelse
            return error.BadRequest;
        // Header name must be a token (no spaces/CTLs before the
        // colon) and the value must not carry bare CTLs.
        if (!isToken(hline[0..colon])) return error.BadRequest;
        if (!validFieldValue(hline[colon + 1 ..])) return error.BadRequest;
        const name = hline[0..colon];
        const value = std.mem.trim(u8, hline[colon + 1 ..], " \t");
        // Length dispatch first: most headers (host, user-agent,
        // accept...) match nothing and skip every comparison.
        switch (name.len) {
            10 => if (std.ascii.eqlIgnoreCase(name, "connection")) {
                // Comma tokens, exact match, close wins, and
                // tokens accumulate across duplicate Connection
                // headers (a second header must not erase the
                // first one's close/upgrade).
                var tit = std.mem.splitScalar(u8, value, ',');
                while (tit.next()) |tok| {
                    const t = std.mem.trim(u8, tok, " \t");
                    if (std.ascii.eqlIgnoreCase(t, "close")) saw_close = true;
                    if (std.ascii.eqlIgnoreCase(t, "keep-alive")) saw_keep = true;
                    if (std.ascii.eqlIgnoreCase(t, "upgrade")) conn_upgrade = true;
                }
            },
            14 => if (std.ascii.eqlIgnoreCase(name, "content-length")) {
                // Digits only (parseInt accepts '+'), and duplicate
                // headers must agree (request-smuggling guard).
                if (value.len == 0) return error.BadRequest;
                for (value) |ch| if (ch < '0' or ch > '9') return error.BadRequest;
                const parsed = std.fmt.parseInt(usize, value, 10) catch return error.BadRequest;
                if (content_length != null and content_length.? != parsed)
                    return error.BadRequest;
                content_length = parsed;
            },
            17 => {
                if (std.ascii.eqlIgnoreCase(name, "transfer-encoding")) {
                    saw_te = true;
                    // Exact token match: "xchunked" is not chunked,
                    // and unsupported codings are rejected, not
                    // silently treated as identity framing.
                    var tit = std.mem.splitScalar(u8, value, ',');
                    var saw_any = false;
                    while (tit.next()) |tok| {
                        const t = std.mem.trim(u8, tok, " \t");
                        if (t.len == 0) continue;
                        saw_any = true;
                        if (std.ascii.eqlIgnoreCase(t, "chunked")) {
                            chunked = true;
                        } else if (!std.ascii.eqlIgnoreCase(t, "identity")) {
                            return error.BadRequest;
                        }
                    }
                    if (!saw_any) return error.BadRequest;
                } else if (std.ascii.eqlIgnoreCase(name, "sec-websocket-key")) {
                    has_ws_key = true;
                }
            },
            4 => if (std.ascii.eqlIgnoreCase(name, "host")) {
                if (host.len == 0) host = @constCast(value);
            },
            7 => if (std.ascii.eqlIgnoreCase(name, "upgrade")) {
                upgrade_ws = std.ascii.eqlIgnoreCase(value, "websocket");
            },
            6 => {
                if (std.ascii.eqlIgnoreCase(name, "expect")) {
                    expect_continue = std.ascii.eqlIgnoreCase(value, "100-continue");
                } else if (std.ascii.eqlIgnoreCase(name, "cookie")) {
                    seen_cookie = true;
                    if (value.len > 0) has_cookie = true;
                }
            },
            13 => if (std.ascii.eqlIgnoreCase(name, "authorization")) {
                seen_auth = true;
                if (value.len > 0) has_auth = true;
            },
            else => {},
        }
    }
    if (saw_close) keep_alive = false else if (saw_keep) keep_alive = true;
    // Any TE + CL is ambiguous framing (smuggling): reject,
    // including TE: identity beside a content-length.
    if ((saw_te or chunked) and content_length != null) return error.BadRequest;
    return .{
        .method = @constCast(method),
        .target = @constCast(target),
        .head = head,
        .version_minor = minor,
        .keep_alive = keep_alive,
        .content_length = content_length,
        .chunked = chunked,
        // A real upgrade needs all three: Upgrade: websocket,
        // Connection: upgrade token, and the WS key. Upgrade
        // alone (or key alone) is a plain request.
        .upgrade_ws = upgrade_ws and has_ws_key and conn_upgrade,
        .expect_continue = expect_continue,
        .has_auth = has_auth,
        .has_cookie = has_cookie,
        .head_owned = head_owned,
        .host = host,
    };
}

fn readHead(conn: *Conn) !?HeadResult {
    // Zero-copy fast path: the whole head is already in the read
    // buffer (the common keep-alive case). Head/method/target slice
    // into rbuf; the worker owns the connection until the response
    // is written, and a body read first dupes the head (see
    // processConn) because fill() would overwrite rbuf.
    if (conn.rstart < conn.rend) {
        // Scan only valid bytes: rbuf past rend is stale/uninit.
        if (std.mem.indexOf(u8, conn.rbuf[conn.rstart..conn.rend], "\r\n\r\n")) |rel| {
            const end = conn.rstart + rel;
            if (end - conn.rstart > 65536) return error.HeadTooLarge;
            const head = conn.rbuf[conn.rstart..end];
            conn.rstart = end + 4;
            return try parseHead(head, false);
        }
    } else {
        // First read straight into rbuf, then retry the fast path
        // before paying accumulator copies.
        if (!try conn.fill()) return null; // clean EOF
        // Scan only valid bytes: rbuf past rend is stale/uninit.
        if (std.mem.indexOf(u8, conn.rbuf[conn.rstart..conn.rend], "\r\n\r\n")) |rel| {
            const end = conn.rstart + rel;
            if (end - conn.rstart > 65536) return error.HeadTooLarge;
            const head = conn.rbuf[conn.rstart..end];
            conn.rstart = end + 4;
            return try parseHead(head, false);
        }
    }
    // Slow path: accumulate until CRLFCRLF (cap 64KiB), keeping
    // pipelined leftover. Accumulator reused across requests.
    var acc = &conn.head_acc;
    acc.clearRetainingCapacity();
    var scan_from: usize = 0;
    while (true) {
        if (std.mem.indexOfPos(u8, acc.items, scan_from, "\r\n\r\n")) |end| {
            if (end > 65536) return error.HeadTooLarge;
            const head_len = end + 4;
            const leftover = acc.items[head_len..];
            if (leftover.len > conn.rbuf.len) {
                // Alloc + copy: rbuf may be the inline storage,
                // which realloc must never touch.
                const nb = galloc.alloc(u8, pow2Ceil(@max(leftover.len, 8192))) catch return error.HeadTooLarge;
                if (conn.rbuf.ptr != &conn.rbuf_storage) galloc.free(conn.rbuf);
                conn.rbuf = nb;
            }
            @memcpy(conn.rbuf[0..leftover.len], leftover);
            conn.rstart = 0;
            conn.rend = leftover.len;
            const head = try galloc.dupe(u8, acc.items[0..end]);
            errdefer galloc.free(head);
            return try parseHead(head, true);
        }
        if (acc.items.len > 65536) return error.HeadTooLarge;
        scan_from = if (acc.items.len > 3) acc.items.len - 3 else 0;
        if (conn.rstart >= conn.rend) {
            if (!try conn.fill()) {
                if (acc.items.len == 0) return null;
                return error.EndOfStream;
            }
        }
        const avail = conn.rbuf[conn.rstart..conn.rend];
        try acc.appendSlice(galloc, avail);
        conn.rstart = conn.rend;
    }
}

const BodyResult = struct { bytes: []u8, owned: bool };
/// Strict chunk-size: parseInt accepts '+', '-', '_' (1_0 = 16),
/// a parser-differential smuggling shape. ASCII hex only.
fn parseChunkSize(raw: []const u8) !usize {
    const t = std.mem.trim(u8, raw, " \t");
    if (t.len == 0) return error.BadRequest;
    var val: usize = 0;
    for (t) |ch| {
        const digit: usize = switch (ch) {
            '0'...'9' => ch - '0',
            'a'...'f' => ch - 'a' + 10,
            'A'...'F' => ch - 'A' + 10,
            else => return error.BadRequest,
        };
        if (val > (std.math.maxInt(usize) >> 4)) return error.BadRequest;
        val = (val << 4) | digit;
    }
    return val;
}
fn readBody(conn: *Conn, hr: *const HeadResult, max_body: usize) !BodyResult {
    if (hr.chunked) {
        var body: std.ArrayList(u8) = .empty;
        errdefer body.deinit(galloc);
        var line_buf: [128]u8 = undefined;
        while (true) {
            // chunk-size line: buffered scan, not byte-at-a-time
            const llen = try conn.readLineCapped(&line_buf);
            const line = std.mem.trim(u8, line_buf[0..llen], "\r \t");
            const semi = std.mem.indexOfScalar(u8, line, ';') orelse line.len;
            const size = try parseChunkSize(line[0..semi]);
            if (size == 0) {
                // Trailers: lines until an empty line, capped in
                // count and bytes (tiny-line flood pins a worker).
                var trailer_lines: usize = 0;
                var trailer_bytes: usize = 0;
                while (true) {
                    const tlen = try conn.discardLineCapped(8192);
                    if (tlen == 0) break;
                    trailer_lines += 1;
                    trailer_bytes += tlen;
                    if (trailer_lines > 128 or trailer_bytes > 65536)
                        return error.BadRequest;
                }
                break;
            }
            if (size > max_body or body.items.len > max_body - size)
                return error.BodyTooLarge;
            const start = body.items.len;
            try body.resize(galloc, start + size);
            try conn.readExact(body.items[start..]);
            var crlf: [2]u8 = undefined;
            try conn.readExact(&crlf);
            if (!std.mem.eql(u8, &crlf, "\r\n")) return error.BadRequest;
        }
        return .{ .bytes = try body.toOwnedSlice(galloc), .owned = true };
    }
    const len = hr.content_length orelse 0;
    if (len > max_body) return error.BodyTooLarge;
    if (len == 0) return .{ .bytes = &.{}, .owned = true };
    // Zero-copy: whole body already in the read buffer (the usual
    // echo/API case). Slice it; the worker owns the connection
    // until the response is written, and pipelined bytes after the
    // body stay buffered. Was: alloc + memcpy per request.
    if (conn.rend - conn.rstart >= len) {
        const body = conn.rbuf[conn.rstart .. conn.rstart + len];
        conn.rstart += len;
        return .{ .bytes = body, .owned = false };
    }
    const body = try galloc.alloc(u8, len);
    errdefer galloc.free(body);
    try conn.readExact(body);
    return .{ .bytes = body, .owned = true };
}

fn waitResponse(server: *Server, item: *Item) bool {
    // 0 waiting, 4 respond() claimed and is writing fields.
    while (true) {
        const st = item.resp_state.load(.acquire);
        if (st == 1 or st == 3) return true; // 3 = already written
        if (st == 2) return false; // aborted
        if (server.stopping.load(.acquire) and st == 0) return false;
        server.io.futexWaitUncancelable(u32, &item.resp_state.raw, st);
    }
}

/// Acquire a Conn (freelist first), fully reset for `stream`.
fn acquireConn(server: *Server, stream: std.Io.net.Stream) ?*Conn {
    server.conn_pool_mutex.lock();
    const pooled = server.conn_pool.pop();
    server.conn_pool_mutex.unlock();
    const conn = pooled orelse (galloc.create(Conn) catch return null);
    if (pooled == null) {
        conn.* = .{ .server = server, .stream = stream };
        conn.rbuf = &conn.rbuf_storage;
        return conn;
    }
    // Preserve capped buffers, reset everything else. Oversized
    // buffers were freed at destroy time.
    const rbuf = conn.rbuf;
    const head_acc = conn.head_acc;
    const out = conn.out;
    const render_buf = conn.render_buf;
    const key_buf = conn.key_buf;
    const pc_head = conn.pc_head;
    conn.* = .{ .server = server, .stream = stream };
    conn.rbuf = if (rbuf.len > 0) rbuf else &conn.rbuf_storage;
    conn.head_acc = head_acc;
    conn.head_acc.clearRetainingCapacity();
    conn.out = out;
    conn.out.clearRetainingCapacity();
    conn.render_buf = render_buf;
    conn.render_buf.clearRetainingCapacity();
    conn.key_buf = key_buf;
    conn.key_buf.clearRetainingCapacity();
    conn.pc_head = pc_head;
    conn.pc_head.clearRetainingCapacity();
    return conn;
}

fn destroyConn(conn: *Conn) void {
    const server = conn.server;
    if (conn.registered) {
        if (conn.streams_tracked) {
            server.streams_mutex.lock();
            _ = server.conn_streams.remove(conn.fd());
            server.streams_mutex.unlock();
        }
        _ = server.active_conns.fetchSub(1, .monotonic);
    }
    conn.close();
    // Pool for reuse (bounded): refs hit 0, so no legit holder
    // remains. Buffers past 64KiB are freed, not pooled.
    if (conn.rbuf.len > 65536 and conn.rbuf.ptr != &conn.rbuf_storage) {
        galloc.free(conn.rbuf);
        conn.rbuf = &.{};
    }
    inline for (.{ &conn.head_acc, &conn.out, &conn.render_buf, &conn.key_buf, &conn.pc_head }) |list| {
        if (list.capacity > 65536) list.clearAndFree(galloc);
    }
    server.conn_pool_mutex.lock();
    if (server.conn_pool.items.len < 128) {
        server.conn_pool.append(galloc, conn) catch {
            server.conn_pool_mutex.unlock();
            freeConnBuffers(conn);
            return;
        };
        server.conn_pool_mutex.unlock();
        return;
    }
    server.conn_pool_mutex.unlock();
    freeConnBuffers(conn);
}

fn freeConnBuffers(conn: *Conn) void {
    if (conn.rbuf.len > 0 and conn.rbuf.ptr != &conn.rbuf_storage) galloc.free(conn.rbuf);
    conn.head_acc.deinit(galloc);
    conn.out.deinit(galloc);
    conn.render_buf.deinit(galloc);
    conn.key_buf.deinit(galloc);
    conn.pc_head.deinit(galloc);
    galloc.destroy(conn);
}

const ConnOutcome = enum { destroy, idle, requeue };

fn freeHead(hr: *const HeadResult) void {
    if (hr.head_owned and hr.head.len > 0) galloc.free(hr.head);
}

/// Fairness under many connections: a worker must not hog one
/// keep-alive connection while hundreds wait in the accept queue
/// (that was the p95/p99 disaster at c=1000: 32 workers serving
/// 32 sockets, 968 unread). Yield to the back of the queue after
/// one response; pipelined buffered data is served first.
fn shouldYield(server: *Server, conn: *Conn) bool {
    // Bounded quantum per pick: yielding every request pays queue
    // lock/wake/cache churn; 4 keeps queue wait bounded (~one
    // round of workers*4 responses) at far lower churn.
    conn.quantum += 1;
    if (conn.quantum < 4) return false;
    return conn.rstart >= conn.rend and
        server.conn_waiting.load(.monotonic) > 0 and
        !server.stopping.load(.acquire);
}

fn handleConn(server: *Server, conn: *Conn) void {
    conn.quantum = 0;
    if (!conn.registered) {
        _ = server.active_conns.fetchAdd(1, .monotonic);
        setSockOpts(server, conn.stream);
        server.streams_mutex.lock();
        if (server.conn_streams.put(galloc, conn.fd(), conn.stream)) {
            conn.streams_tracked = true;
        } else |_| {}
        server.streams_mutex.unlock();
        conn.registered = true; // peer formatted lazily on demand
    }
    if (server.tls) |cfg| {
        if (!conn.handshaked) {
            conn.tls = tlsHandshake(server, conn, cfg) catch {
                conn.releaseRef();
                return;
            };
            conn.handshaked = true;
        }
    }
    // One retained 8KiB read buffer for the worker/TLS lane
    // (preserves any pipelined leftover from a loop handoff).
    conn.growRbuf(8192);
    switch (processConn(server, conn)) {
        .idle => if (registerIdle(server, conn)) return,
        .requeue => {
            if (server.pushConn(conn)) return;
        },
        .destroy => {},
    }
    // releaseRef, not destroyConn: a loop event batch may still
    // hold a ref after handoff; destroying here UAFs its defer.
    conn.releaseRef();
}

fn processConn(server: *Server, conn: *Conn) ConnOutcome {
    while (!server.stopping.load(.acquire)) {
        if (builtin.os.tag == .linux) {
            // Picked from the queue but the client has not sent yet
            // and others are waiting: park on epoll instead of
            // blocking a worker in readHead.
            if (conn.tls == null and conn.rstart >= conn.rend and
                server.conn_waiting.load(.monotonic) > 0)
            {
                var pfd = [1]std.posix.pollfd{.{
                    .fd = conn.stream.socket.handle,
                    .events = std.posix.POLL.IN,
                    .revents = 0,
                }};
                const ready = std.posix.poll(&pfd, 0) catch 0;
                if (ready == 0) return .idle;
            }
        }
        const hr_opt = readHead(conn) catch |err| {
            if (err == error.HeadTooLarge) writeSimple(conn, 431, "headers too large");
            if (err == error.BadRequest) writeSimple(conn, 400, "bad request");
            return .destroy;
        };
        var hr = hr_opt orelse break;
        conn.requests += 1;
        conn.last_active_ms = serverNowMs(server);
        // 10000th request is served with connection: close
        // instead of consuming and dropping the 10001st.
        if (conn.requests >= 10000) hr.keep_alive = false;
        // 413 before 100: inviting a body we will reject on
        // size alone wastes the upload and can deadlock a
        // client waiting to send it.
        if ((hr.content_length orelse 0) > server.max_body) {
            writeSimple(conn, 413, "payload too large");
            freeHead(&hr);
            return .destroy;
        }
        if (hr.expect_continue) {
            conn.writeAll("HTTP/1.1 100 Continue\r\n\r\n") catch {
                freeHead(&hr);
                return .destroy;
            };
        }
        const body_buffered = !hr.chunked and
            (hr.content_length orelse 0) <= conn.rend - conn.rstart;
        if (!hr.head_owned and !body_buffered and (hr.chunked or (hr.content_length orelse 0) > 0)) {
            // Body reads refill rbuf, which the borrowed head slices
            // into. Copy the head and re-slice method/target.
            const owned = galloc.dupe(u8, hr.head) catch {
                return .destroy;
            };
            const m_off = @intFromPtr(hr.method.ptr) - @intFromPtr(hr.head.ptr);
            const t_off = @intFromPtr(hr.target.ptr) - @intFromPtr(hr.head.ptr);
            hr.method = owned[m_off .. m_off + hr.method.len];
            hr.target = owned[t_off .. t_off + hr.target.len];
            hr.head = owned;
            hr.head_owned = true;
        }
        const body_result = readBody(conn, &hr, server.max_body) catch |err| {
            if (err == error.BodyTooLarge) writeSimple(conn, 413, "payload too large");
            if (err == error.BadRequest) writeSimple(conn, 400, "bad request");
            freeHead(&hr);
            return .destroy;
        };
        const body = body_result.bytes;
        const body_owned = body_result.owned;
        var pending_cache_route: ?*FastRoute = null;
        // Fast lane: registered route -> prebuilt bytes straight from
        // Zig. This is the architecture fix: the JS-handler lane pays
        // two FFI crossings + Request/Response construction per request,
        // which is why Bun (native handler objects) beat it. Hot,
        // cacheable routes never leave Zig.
        if (!hr.upgrade_ws) {
            const q = std.mem.indexOfScalar(u8, hr.target, '?') orelse hr.target.len;
            var key_buf: [2048]u8 = undefined;
            if (hr.method.len + 1 + q <= key_buf.len) {
                @memcpy(key_buf[0..hr.method.len], hr.method);
                key_buf[hr.method.len] = ' ';
                @memcpy(key_buf[hr.method.len + 1 .. hr.method.len + 1 + q], hr.target[0..q]);
                const key = key_buf[0 .. hr.method.len + 1 + q];
                const fmatch = server.fastMatch(key, hr.method, hr.target[0..q]);
                if (fmatch) |fm| {
                    const r = fm.route;
                    // Rate limit first, then validation, both
                    // before cache/template/echo/static (and
                    // before a cache miss reaches JS).
                    if (r.rate_capacity > 0 and !rateLimitAllow(r, hr.head, conn)) {
                        const head_len = buildRateLimitResponse(&conn.render_buf, hr.keep_alive) orelse {
                            writeSimple(conn, 500, "server error");
                            freeHead(&hr);
                            if (body_owned and body.len > 0) galloc.free(body);
                            return .destroy;
                        };
                        const is_head_r = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = blk: {
                            conn.writeAll(conn.render_buf.items[0..if (is_head_r) head_len else conn.render_buf.items.len]) catch break :blk false;
                            break :blk true;
                        };
                        noteServed(server);
                        freeHead(&hr);
                        if (body_owned and body.len > 0) galloc.free(body);
                        if (!ok or !hr.keep_alive) return .destroy;
                        if (shouldYield(server, conn)) return .requeue;
                        continue;
                    }
                    if (r.validate.len > 0) {
                        if (validateFastRoute(&fm, hr.target, hr.head, body)) |fail| {
                            const head_len = buildValidationResponse(&conn.render_buf, fail, hr.keep_alive) orelse {
                                writeSimple(conn, 500, "server error");
                                freeHead(&hr);
                                if (body_owned and body.len > 0) galloc.free(body);
                                return .destroy;
                            };
                            const is_head_v = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                            const ok = blk: {
                                conn.writeAll(conn.render_buf.items[0..if (is_head_v) head_len else conn.render_buf.items.len]) catch break :blk false;
                                break :blk true;
                            };
                            noteServed(server);
                            freeHead(&hr);
                            if (body_owned and body.len > 0) galloc.free(body);
                            if (!ok or !hr.keep_alive) return .destroy;
                            if (shouldYield(server, conn)) return .requeue;
                            continue;
                        }
                    }
                    if (r.cache_ttl_ms > 0) {
                        if (cacheTry(server, r, hr.method, hr.target, hr.head, hr.host, hr.keep_alive, hr.has_auth, hr.has_cookie, conn)) {
                            _ = r.cache.hits.fetchAdd(1, .monotonic);
                            const ok = blk: {
                                conn.writeAll(conn.render_buf.items) catch break :blk false;
                                break :blk true;
                            };
                            noteServed(server);
                            freeHead(&hr);
                            if (body_owned and body.len > 0) galloc.free(body);
                            if (!ok or !hr.keep_alive) return .destroy;
                            if (shouldYield(server, conn)) return .requeue;
                            continue;
                        }
                        _ = r.cache.misses.fetchAdd(1, .monotonic);
                        pending_cache_route = r; // JS runs; respond() stores
                    } else if (r.template) {
                        if (!renderTemplate(&fm, hr.method, hr.target, hr.head, body, &conn.render_buf)) {
                            writeSimple(conn, 500, "server error");
                            freeHead(&hr);
                            if (body_owned and body.len > 0) galloc.free(body);
                            return .destroy;
                        }
                        var tbuf: [1024]u8 = undefined;
                        const prefix = if (hr.keep_alive) r.head_keep else r.head_close;
                        const thead = prefixHead(conn, prefix, conn.render_buf.items.len, hr.keep_alive, &tbuf);
                        const is_head_t = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = blk: {
                            if (thead == null) break :blk false;
                            conn.writeHeadBody(thead.?, if (is_head_t) &.{} else conn.render_buf.items) catch break :blk false;
                            break :blk true;
                        };
                        noteServed(server);
                        freeHead(&hr);
                        if (body_owned and body.len > 0) galloc.free(body);
                        if (!ok or !hr.keep_alive) return .destroy;
                        if (shouldYield(server, conn)) return .requeue;
                        continue;
                    } else if (r.echo) {
                        var ebuf: [1024]u8 = undefined;
                        const prefix = if (hr.keep_alive) r.head_keep else r.head_close;
                        const ehead = prefixHead(conn, prefix, body.len, hr.keep_alive, &ebuf);
                        const is_head_e = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = blk: {
                            if (ehead == null) break :blk false;
                            // HEAD: content-length of the echo, no body.
                            conn.writeHeadBody(ehead.?, if (is_head_e) &.{} else body) catch break :blk false;
                            break :blk true;
                        };
                        noteServed(server);
                        freeHead(&hr);
                        if (body_owned and body.len > 0) galloc.free(body);
                        if (!ok or !hr.keep_alive) return .destroy;
                        if (shouldYield(server, conn)) return .requeue;
                        continue;
                    }
                    if (pending_cache_route == null) {
                    const head_bytes = if (hr.keep_alive) r.head_keep else r.head_close;
                    const is_head = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                    const ok = blk: {
                        if (is_head or r.body.len == 0) {
                            conn.writeAll(head_bytes) catch break :blk false;
                        } else {
                            conn.writeHeadBody(head_bytes, r.body) catch break :blk false;
                        }
                        break :blk true;
                    };
                    noteServed(server);
                    freeHead(&hr);
                    if (body_owned and body.len > 0) galloc.free(body);
                    if (!ok or !hr.keep_alive) return .destroy;
                    if (shouldYield(server, conn)) return .requeue;
                    if (builtin.os.tag == .linux) {
                        if (conn.tls == null and conn.rstart >= conn.rend and
                            !server.stopping.load(.acquire))
                        {
                            var pfd = [1]std.posix.pollfd{.{
                                .fd = conn.stream.socket.handle,
                                .events = std.posix.POLL.IN,
                                .revents = 0,
                            }};
                            const ready = std.posix.poll(&pfd, 1) catch 0;
                            if (ready == 0) return .idle;
                        }
                    }
                    continue;
                    }
                }
            }
        }
        const item = server.acquireItem() orelse {
            freeHead(&hr);
            if (body_owned and body.len > 0) galloc.free(body);
            return .destroy;
        };
        const req_id = item.id; // slot id assigned at acquire
        // Register the socket before JS sees the upgrade, so a welcome
        // frame from open() queues instead of racing registration.
        var ws_conn: ?*WsConn = null;
        if (hr.upgrade_ws) {
            if (galloc.create(WsConn)) |ws| {
                ws.* = .{ .server = server, .id = req_id, .stream = conn.stream, .tls = conn.tls };
                server.ws_mutex.lock();
                const put_ok = blk: {
                    server.ws_map.put(galloc, req_id, ws) catch break :blk false;
                    break :blk true;
                };
                server.ws_mutex.unlock();
                if (put_ok) {
                    ws_conn = ws;
                } else {
                    // Unregistered ws would never receive sends and
                    // leak; destroy it, upgrade proceeds unregistered
                    // only as a plain 101 then close via wsLoop guard.
                    ws.releaseRef();
                }
            } else |_| {}
        }
        item.initRequest(.http, req_id);
        item.flags = (if (server.tls != null) @as(u8, 1) else 0) |
            (if (hr.upgrade_ws) @as(u8, 2) else 0);
        item.a = hr.method;
        item.b = hr.target;
        item.c = conn.ensurePeer();
        item.head = hr.head;
        item.body = body;
        item.abc_owned = false;
        item.head_owned = hr.head_owned;
        item.body_owned = body_owned;
        item.conn_stream = conn.stream;
        item.conn_tls = conn.tls != null;
        item.keep_alive = hr.keep_alive;
        item.is_head = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
        item.upgrade_ws = hr.upgrade_ws;
        if (pending_cache_route) |cr| {
            item.cache_route = cr;
            item.cache_key = galloc.dupe(u8, conn.key_buf.items) catch &.{};
        }
        server.publishItem(item);
        if (!server.enqueue(item)) {
            writeSimple(conn, 503, "server busy");
            if (ws_conn) |ws| wsTeardown(server, ws, req_id);
            server.releaseItem(item);
            return .destroy;
        }
        if (!waitResponse(server, item)) {
            server.inflightRemove(item.id);
            if (ws_conn) |ws| wsTeardown(server, ws, req_id);
            server.releaseItem(item);
            return .destroy;
        }
        const already_written = item.resp_state.load(.acquire) == 3;
        const is_ws = hr.upgrade_ws and item.resp_status == 101;
        const close_after = !hr.keep_alive or (item.resp_flags & 2) != 0;
        const stream_resp = (item.resp_flags & 1) != 0;
        // status line + JS headers + framing, in a stack buffer
        // (heap only when JS headers are unusually large).
        const no_body = item.resp_status == 204 or item.resp_status == 304 or
            (item.resp_status >= 100 and item.resp_status < 200);
        var stack_head: [4096]u8 = undefined;
        var heap_head: std.ArrayList(u8) = .empty;
        defer heap_head.deinit(galloc);
        var hw: std.Io.Writer = .fixed(&stack_head);
        const head_fits = blk: {
            hw.print("HTTP/1.1 {d} {s}\r\n", .{ item.resp_status, reasonPhrase(item.resp_status) }) catch break :blk false;
            if (item.resp_head.len > 0) {
                hw.writeAll(item.resp_head) catch break :blk false;
                if (!std.mem.endsWith(u8, item.resp_head, "\r\n")) hw.writeAll("\r\n") catch break :blk false;
            }
            if (stream_resp and !no_body) {
                hw.writeAll("transfer-encoding: chunked\r\n") catch break :blk false;
            } else if (!no_body and !is_ws) {
                hw.print("content-length: {d}\r\n", .{item.resp_body.len}) catch break :blk false;
            }
            // WS 101: JS head already carries Connection:
            // Upgrade; appending keep-alive duplicates it.
            if (is_ws) {
                hw.writeAll("server: yatta-native\r\n\r\n") catch break :blk false;
            } else {
                hw.print("connection: {s}\r\nserver: yatta-native\r\n\r\n", .{
                    if (close_after) "close" else "keep-alive",
                }) catch break :blk false;
            }
            break :blk true;
        };
        const head_bytes: []const u8 = if (head_fits) hw.buffered() else blk: {
            heap_head.print(galloc, "HTTP/1.1 {d} {s}\r\n", .{ item.resp_status, reasonPhrase(item.resp_status) }) catch {};
            if (item.resp_head.len > 0) {
                heap_head.appendSlice(galloc, item.resp_head) catch {};
                if (!std.mem.endsWith(u8, item.resp_head, "\r\n")) heap_head.appendSlice(galloc, "\r\n") catch {};
            }
            if (stream_resp and !no_body) {
                heap_head.appendSlice(galloc, "transfer-encoding: chunked\r\n") catch {};
            } else if (!no_body and !is_ws) {
                heap_head.print(galloc, "content-length: {d}\r\n", .{item.resp_body.len}) catch {};
            }
            if (is_ws) {
                heap_head.appendSlice(galloc, "server: yatta-native\r\n\r\n") catch {};
            } else {
                heap_head.print(galloc, "connection: {s}\r\nserver: yatta-native\r\n\r\n", .{
                    if (close_after) "close" else "keep-alive",
                }) catch {};
            }
            break :blk heap_head.items;
        };
        // One writev for head+body on the buffered path.
        // bit3 partial remainder, bit4 full raw prebuilt response:
        // both are wire bytes, never wrap in another head.
        const raw_full = (item.resp_flags & 24) != 0;
        const single_write = !stream_resp and !no_body and !is_ws and !raw_full and
            !std.ascii.eqlIgnoreCase(hr.method, "HEAD") and item.resp_body.len > 0;
        const head_ok = blk: {
            if (already_written or raw_full) break :blk true;
            if (single_write) {
                conn.writeHeadBody(head_bytes, item.resp_body) catch break :blk false;
            } else {
                conn.writeAll(head_bytes) catch break :blk false;
            }
            break :blk true;
        };
        var write_ok = head_ok;
        if (write_ok and raw_full) {
            conn.writeAll(item.resp_body) catch { write_ok = false; };
        } else if (write_ok and !no_body and !is_ws and !std.ascii.eqlIgnoreCase(hr.method, "HEAD")) {
            if (stream_resp) {
                if (item.resp_body.len > 0) write_ok = writeChunk(conn, item.resp_body);
                // pump JS chunks until final
                while (write_ok) {
                    var chunk: ?[]u8 = null;
                    var final = false;
                    item.chunk_mutex.lock();
                    if (item.chunk_head < item.chunks.items.len) {
                        chunk = item.chunks.items[item.chunk_head];
                        item.chunk_head += 1;
                        item.chunk_bytes -= chunk.?.len;
                        if (item.chunk_head == item.chunks.items.len) {
                            item.chunks.clearRetainingCapacity();
                            item.chunk_head = 0;
                        }
                    }
                    final = item.chunk_final and item.chunk_head >= item.chunks.items.len;
                    const epoch = item.chunk_epoch.load(.acquire);
                    item.chunk_mutex.unlock();
                    if (chunk) |ch| {
                        if (ch.len > 0) write_ok = writeChunk(conn, ch);
                        galloc.free(ch);
                        continue;
                    }
                    if (final) break; // pump
                    if (server.stopping.load(.acquire)) break; // pump
                    server.io.futexWaitUncancelable(u32, &item.chunk_epoch.raw, epoch);
                }
                if (write_ok) conn.writeAll("0\r\n\r\n") catch {
                    write_ok = false;
                };
            } else if (item.resp_body.len > 0 and !single_write) {
                conn.writeAll(item.resp_body) catch {
                    write_ok = false;
                };
            }
        }
        noteServed(server);
        const item_id = item.id;
        server.inflightRemove(item_id);
        server.releaseItem(item);
        if (!write_ok) {
            if (ws_conn) |ws| wsTeardown(server, ws, item_id);
            return .destroy;
        }
        if (is_ws) {
            if (ws_conn) |ws| {
                wsLoop(server, conn, item_id, ws);
                wsTeardown(server, ws, item_id);
            }
            return .destroy;
        }
        if (ws_conn) |ws| wsTeardown(server, ws, item_id);
        if (close_after) return .destroy;
        if (shouldYield(server, conn)) return .requeue;
        if (builtin.os.tag == .linux) {
            if (conn.tls == null and conn.rstart >= conn.rend and
                !server.stopping.load(.acquire)) {
                // Brief wait for the next keep-alive request on this
                // worker; only truly idle sockets pay the epoll hop.
                var pfd = [1]std.posix.pollfd{.{
                    .fd = conn.stream.socket.handle,
                    .events = std.posix.POLL.IN,
                    .revents = 0,
                }};
                const ready = std.posix.poll(&pfd, 1) catch 0;
                if (ready == 0) return .idle;
            }
        }
    }
    return .destroy;
}

fn writeChunk(conn: *Conn, data: []const u8) bool {
    var buf: [32]u8 = undefined;
    const head = std.fmt.bufPrint(&buf, "{x}\r\n", .{data.len}) catch return false;
    if (conn.tls == null and comptime !is_windows) {
        // One writev syscall, not three writes.
        var iov = [3]std.c.iovec_const{
            .{ .base = head.ptr, .len = head.len },
            .{ .base = data.ptr, .len = data.len },
            .{ .base = "\r\n".ptr, .len = 2 },
        };
        var idx: usize = 0;
        while (idx < iov.len) {
            if (iov[idx].len == 0) { idx += 1; continue; }
            const n = writevNoSignal(conn.stream.socket.handle, iov[idx..]);
            if (n <= 0) return false;
            conn.last_active_ms = serverNowMs(conn.server);
            var left: usize = @intCast(n);
            while (left > 0 and idx < iov.len) {
                if (left >= iov[idx].len) { left -= iov[idx].len; idx += 1; }
                else { iov[idx].base += left; iov[idx].len -= left; left = 0; }
            }
        }
        return true;
    }
    conn.writeAll(head) catch return false;
    conn.writeAll(data) catch return false;
    conn.writeAll("\r\n") catch return false;
    return true;
}

// --- WebSocket ---------------------------------------------------------

/// Owner teardown: unregister, mark closed under write_mutex
/// (in-flight senders finish first or bail on closed, never
/// write to a destroyed conn/TLS/fd), drop the owner ref.
fn wsTeardown(server: *Server, ws: *WsConn, id: u64) void {
    server.ws_mutex.lock();
    if (server.ws_map.get(id) == ws) _ = server.ws_map.remove(id);
    server.ws_mutex.unlock();
    ws.write_mutex.lockUncancelable(ws.server.io);
    ws.closed.store(true, .release);
    ws.write_mutex.unlock(ws.server.io);
    ws.releaseRef();
}

fn wsSendFrame(ws: *WsConn, opcode: u8, data: []const u8) bool {
    // RFC 6455: control frames (8/9/10) carry at most 125
    // bytes and must not be fragmented (we never fragment).
    if (opcode > 15 or (opcode >= 8 and data.len > 125)) return false;
    ws.write_mutex.lockUncancelable(ws.server.io);
    defer ws.write_mutex.unlock(ws.server.io);
    if (ws.closed.load(.acquire)) return false;
    if (!ws.ready) {
        // Bounded pre-ready queue: a welcome-frame flood must not
        // grow memory without limit before the 101 is on the wire.
        if (ws.pending.items.len >= max_ws_pending_frames or
            data.len > max_ws_pending_bytes or
            ws.pending_bytes > max_ws_pending_bytes - data.len)
        {
            _ = ws.server.rejected.fetchAdd(1, .monotonic);
            return false;
        }
        const copy = galloc.dupe(u8, data) catch return false;
        ws.pending.append(galloc, .{ .opcode = opcode, .data = copy }) catch {
            galloc.free(copy);
            return false;
        };
        ws.pending_bytes += data.len;
        return true;
    }
    return wsWriteFrameLocked(ws, opcode, data);
}

fn wsWriteFrameLocked(ws: *WsConn, opcode: u8, data: []const u8) bool {
    if (opcode > 15 or (opcode >= 8 and data.len > 125)) return false;
    var conn = Conn{ .server = ws.server, .stream = ws.stream, .tls = ws.tls };
    var head: [10]u8 = undefined;
    var hlen: usize = 2;
    head[0] = 0x80 | opcode;
    if (data.len < 126) {
        head[1] = @intCast(data.len);
    } else if (data.len <= 0xffff) {
        head[1] = 126;
        std.mem.writeInt(u16, head[2..4], @intCast(data.len), .big);
        hlen = 4;
    } else {
        head[1] = 127;
        std.mem.writeInt(u64, head[2..10], data.len, .big);
        hlen = 10;
    }
    if (ws.tls != null and hlen + data.len <= 16384) {
        // One TLS record, not two (2x AEAD + 2x send otherwise).
        var coalesced: [16384]u8 = undefined;
        @memcpy(coalesced[0..hlen], head[0..hlen]);
        @memcpy(coalesced[hlen .. hlen + data.len], data);
        conn.writeAll(coalesced[0 .. hlen + data.len]) catch return false;
        return true;
    }
    // Head+payload in one writev (plain lane), not two writes.
    conn.writeHeadBody(head[0..hlen], data) catch return false;
    return true;
}

fn wsLoop(server: *Server, conn: *Conn, id: u64, ws: *WsConn) void {
    // 101 is on the wire: flush queued frames in order, then go live.
    ws.write_mutex.lockUncancelable(ws.server.io);
    ws.ready = true;
    for (ws.pending.items) |frame| {
        _ = wsWriteFrameLocked(ws, frame.opcode, frame.data);
        galloc.free(frame.data);
    }
    ws.pending.clearRetainingCapacity();
    ws.pending_bytes = 0;
    const was_closed = ws.closed.load(.acquire);
    ws.write_mutex.unlock(ws.server.io);
    // Caller (processConn) runs wsTeardown after wsLoop returns.
    if (was_closed) {
        var code_buf0: [2]u8 = undefined;
        std.mem.writeInt(u16, &code_buf0, 1000, .big);
        server.enqueueEvent(.ws_close, id, 0, &code_buf0);
        return;
    }
    var frag: std.ArrayList(u8) = .empty;
    defer frag.deinit(galloc);
    var frag_opcode: u8 = 0;
    var frag_active = false;
    var close_code: u16 = 1005; // no status received
    while (!server.stopping.load(.acquire)) {
        var h: [2]u8 = undefined;
        conn.readExact(&h) catch break;
        const fin = (h[0] & 0x80) != 0;
        const opcode = h[0] & 0x0f;
        const masked = (h[1] & 0x80) != 0;
        if (h[0] & 0x70 != 0) break; // RSV must be 0 (no extensions)
        if (!masked) break; // RFC 6455: client frames MUST be masked
        var len: u64 = h[1] & 0x7f;
        if (len == 126) {
            var ext: [2]u8 = undefined;
            conn.readExact(&ext) catch break;
            len = std.mem.readInt(u16, &ext, .big);
        } else if (len == 127) {
            var ext: [8]u8 = undefined;
            conn.readExact(&ext) catch break;
            len = std.mem.readInt(u64, &ext, .big);
        }
        if (len > 16 * 1024 * 1024) break;
        if (opcode >= 8 and (!fin or len > 125)) break; // control rules
        if (opcode == 0 and !frag_active) break;
        if ((opcode == 1 or opcode == 2) and frag_active) break;
        var mask: [4]u8 = .{ 0, 0, 0, 0 };
        if (masked) conn.readExact(&mask) catch break;
        var stack_payload: [1024]u8 = undefined;
        const payload: []u8 = if (len <= stack_payload.len)
            stack_payload[0..@intCast(len)]
        else
            galloc.alloc(u8, @intCast(len)) catch break;
        const payload_heap = len > stack_payload.len;
        conn.readExact(payload) catch {
            if (payload_heap) galloc.free(payload);
            break;
        };
        if (masked) {
            // 8-byte XOR blocks + scalar tail.
            const mask64 = std.mem.readInt(u64, &[_]u8{ mask[0], mask[1], mask[2], mask[3], mask[0], mask[1], mask[2], mask[3] }, .little);
            var ui: usize = 0;
            while (ui + 8 <= payload.len) : (ui += 8) {
                const v = std.mem.readInt(u64, payload[ui..][0..8], .little) ^ mask64;
                std.mem.writeInt(u64, payload[ui..][0..8], v, .little);
            }
            while (ui < payload.len) : (ui += 1) payload[ui] ^= mask[ui % 4];
        }
        switch (opcode) {
            0, 1, 2 => {
                if (opcode != 0) frag_opcode = opcode;
                if (frag.items.len + payload.len > 16 * 1024 * 1024) {
                    if (payload_heap) galloc.free(payload);
                    break;
                }
                frag.appendSlice(galloc, payload) catch {
                    if (payload_heap) galloc.free(payload);
                    break;
                };
                if (payload_heap) galloc.free(payload);
                if (fin) {
                    frag_active = false;
                    server.enqueueEvent(.ws_msg, id, frag_opcode, frag.items);
                    frag.clearRetainingCapacity();
                } else {
                    frag_active = true;
                }
            },
            8 => {
                if (payload.len == 1) {
                    if (payload_heap) galloc.free(payload);
                    break;
                }
                if (payload.len >= 2) {
                    close_code = std.mem.readInt(u16, payload[0..2], .big);
                } else {
                    close_code = 1005;
                }
                _ = wsSendFrame(ws, 8, payload);
                if (payload_heap) galloc.free(payload);
                break;
            },
            9 => {
                _ = wsSendFrame(ws, 10, payload);
                server.enqueueEvent(.ws_ping, id, 9, payload);
                if (payload_heap) galloc.free(payload);
            },
            10 => {
                server.enqueueEvent(.ws_pong, id, 10, payload);
                if (payload_heap) galloc.free(payload);
            },
            else => {
                if (payload_heap) galloc.free(payload);
                break;
            },
        }
    }
    var code_buf: [2]u8 = undefined;
    std.mem.writeInt(u16, &code_buf, close_code, .big);
    server.enqueueEvent(.ws_close, id, 0, &code_buf);
}

// --- epoll event loops (Linux plain HTTP) ---------------------------
// Architecture fix, round two: worker-per-connection (32 threads,
// fairness quantum, queue handoffs) lost to Bun's single native event
// loop at many connections. Here a few epoll loops own every plain
// HTTP connection: read -> parse -> fast-route write, all inline, no
// queue, no quantum, no thread wakeup per request. Dynamic requests
// enqueue to JS exactly as before; respond() direct-writes from the
// JS thread and wakes the owning loop through an eventfd to resume
// the connection (pipelined bytes, keep-alive, streaming pump).
// TLS / WebSocket-upgrade / chunked-request connections hand off to
// the worker lane with their buffered bytes intact.

extern fn malloc_trim(pad: usize) c_int;
extern fn mallopt(param: c_int, value: c_int) c_int;

/// Copy src into a retained buffer, growing only when needed.
fn copyInto(buf: *[]u8, src: []const u8) ?[]u8 {
    if (buf.len < src.len) {
        // Geometric growth (pow2, min 512) up to 64KiB so a
        // growing response does not realloc every request;
        // exact above that (recycle shrinks past 64KiB anyway).
        const cap = if (src.len <= 65536) pow2Ceil(@max(src.len, 512)) else src.len;
        const nb = galloc.alloc(u8, cap) catch return null;
        if (buf.len > 0) galloc.free(buf.*);
        buf.* = nb;
    }
    @memcpy(buf.*[0..src.len], src);
    return buf.*[0..src.len];
}

const Loop = struct {
    server: *Server,
    epfd: i32 = -1,
    wake_fd: i32 = -1,
    mutex: SpinMutex = .{},
    fresh: std.ArrayList(*Conn) = .empty, // accepted, not yet in epoll
    done: std.ArrayList(*Conn) = .empty, // JS response / chunk ready
    pending_local: std.ArrayList(*Item) = .empty, // loop-thread only
    item_cache: [64]?*Item = @splat(null), // loop-thread only
    item_cache_len: usize = 0,
    release_local: std.ArrayList(*Item) = .empty, // loop-thread only
    conns: std.ArrayList(*Conn) = .empty, // loop-thread only
    fresh_local: std.ArrayList(*Conn) = .empty,
    done_local: std.ArrayList(*Conn) = .empty,
    earliest_ms: i64 = std.math.maxInt(i64),
    last_trim_ms: i64 = 0,
    last_event_ms: i64 = 0,
    last_scan_ms: i64 = 0,

    fn wake(self: *Loop) void {
        if (builtin.os.tag != .linux) return;
        if (self.wake_fd >= 0) {
            const one: u64 = 1;
            _ = std.c.write(self.wake_fd, @ptrCast(&one), 8);
        }
    }
    /// Queue conn for the loop thread (response ready / continue).
    /// Deduped: at most one queue entry per connection.
    fn queueDone(self: *Loop, conn: *Conn) void {
        // Wake only on the 0->1 transition: a nonempty queue
        // means the loop is already awake or a wake is pending,
        // and the swap in loopIteration drains everything queued
        // by then (later appends see an empty queue and wake).
        // Single-thread: the JS thread drives the loop and
        // loopIteration refuses to sleep with done work queued,
        // so the eventfd write is pure overhead there.
        if (self.queueDoneQuiet(conn) and !self.server.single_thread)
            self.wake();
    }
    /// Batch version for respond(): one mutex + appendSlice per
    /// loop for the whole response batch (was lock+append per item).
    /// Returns true when the done queue transitioned 0->nonempty
    /// (caller wakes the loop; see queueDone).
    fn queueDoneBatch(self: *Loop, conns: []*Conn) bool {
        var transitioned = false;
        // Chunked flush: respond batches hold up to 256 conns,
        // the stack staging buffer holds 128.
        var fresh: [128]*Conn = undefined;
        var n_fresh: usize = 0;
        for (conns) |conn| {
            if (conn.done_queued.swap(true, .acq_rel)) continue;
            conn.retain();
            fresh[n_fresh] = conn;
            n_fresh += 1;
            if (n_fresh == fresh.len) {
                if (self.flushDoneBatch(fresh[0..n_fresh])) transitioned = true;
                n_fresh = 0;
            }
        }
        if (n_fresh > 0 and self.flushDoneBatch(fresh[0..n_fresh]))
            transitioned = true;
        return transitioned;
    }
    fn flushDoneBatch(self: *Loop, batch: []*Conn) bool {
        self.mutex.lock();
        const was_empty = self.done.items.len == 0;
        self.done.appendSlice(galloc, batch) catch {
            self.mutex.unlock();
            for (batch) |conn| {
                conn.done_queued.store(false, .release);
                conn.releaseRef();
            }
            return false;
        };
        self.mutex.unlock();
        return was_empty;
    }
    fn acquireCached(self: *Loop) ?*Item {
        if (self.item_cache_len == 0) {
            // Refill under one pool lock.
            const server = self.server;
            server.item_pool_mutex.lock();
            while (self.item_cache_len < self.item_cache.len) {
                const item = server.item_pool.pop() orelse break;
                if (!server.assignSlotLocked(item)) {
                    server.item_pool.appendAssumeCapacity(item);
                    break;
                }
                self.item_cache[self.item_cache_len] = item;
                self.item_cache_len += 1;
            }
            server.item_pool_mutex.unlock();
            if (self.item_cache_len == 0) return server.acquireItem();
        }
        self.item_cache_len -= 1;
        const item = self.item_cache[self.item_cache_len].?;
        self.item_cache[self.item_cache_len] = null;
        item.refs.store(1, .release);
        item.owner_done.store(false, .release);
        return item;
    }
    fn releaseDeferred(self: *Loop, item: *Item) void {
        // Owner drop. A respond/chunk getter may still hold the
        // item; then the last getter recycles via the server pool.
        item.owner_done.store(true, .release);
        if (item.refs.fetchSub(1, .acq_rel) != 1) return;
        // Loop-local recycle: keep the slot, bump the generation
        // (stale ids fail the gen check), cache for next acquire.
        // Slot cell stays 0 while cached: no respond/chunk/stop
        // can land on an idle cached item.
        if (item.slot_owned and self.item_cache_len < self.item_cache.len) {
            if (self.server.slotPtr(item.slot)) |cell| {
                if (cell.load(.acquire) == @intFromPtr(item))
                    cell.store(0, .release);
            }
            item.reset();
            item.gen +%= 1;
            if (item.gen == 0) item.gen = 1;
            item.id = (@as(u64, item.gen) << 32) | item.slot;
            self.item_cache[self.item_cache_len] = item;
            self.item_cache_len += 1;
            return;
        }
        self.release_local.append(galloc, item) catch {
            self.server.recycleItemActual(item);
            return;
        };
        if (self.release_local.items.len >= 128) self.flushReleaseLocal();
    }
    fn flushReleaseLocal(self: *Loop) void {
        if (self.release_local.items.len == 0) return;
        for (self.release_local.items) |item|
            self.server.recycleItemActual(item);
        self.release_local.clearRetainingCapacity();
    }
    /// Burst over (loop thread, idle iteration): destroy cached
    /// items past a warm minimum and free list capacities sized
    /// by the burst (conns list alone holds 3000 pointers after
    /// an idle-connection flood). Everything regrows on demand.
    fn trimIdle(self: *Loop) void {
        while (self.item_cache_len > 8) {
            self.item_cache_len -= 1;
            const item = self.item_cache[self.item_cache_len].?;
            self.item_cache[self.item_cache_len] = null;
            // Cached items own their slot; recycle returns it
            // exactly once and graveyards the struct.
            self.server.recycleItemActual(item);
        }
        if (self.conns.capacity > 256 and self.conns.items.len < self.conns.capacity / 4)
            self.conns.shrinkAndFree(galloc, self.conns.items.len);
        if (self.pending_local.items.len == 0) self.pending_local.clearAndFree(galloc);
        if (self.release_local.items.len == 0) self.release_local.clearAndFree(galloc);
        if (self.fresh_local.items.len == 0) self.fresh_local.clearAndFree(galloc);
        if (self.done_local.items.len == 0) self.done_local.clearAndFree(galloc);
        self.mutex.lock();
        if (self.fresh.items.len == 0) self.fresh.clearAndFree(galloc);
        if (self.done.items.len == 0) self.done.clearAndFree(galloc);
        self.mutex.unlock();
    }
    /// Queue without waking; true = queue went 0->1.
    fn queueDoneQuiet(self: *Loop, conn: *Conn) bool {
        if (conn.done_queued.swap(true, .acq_rel)) return false;
        conn.retain();
        self.mutex.lock();
        const was_empty = self.done.items.len == 0;
        self.done.append(galloc, conn) catch {
            self.mutex.unlock();
            conn.done_queued.store(false, .release);
            conn.releaseRef();
            return false;
        };
        self.mutex.unlock();
        return was_empty;
    }
};

const EPOLLIN: u32 = 0x001;
const EPOLLOUT: u32 = 0x004;
const EPOLLERR: u32 = 0x008;
const EPOLLHUP: u32 = 0x010;
const EPOLLRDHUP: u32 = 0x2000;

fn loopEpollMod(loop: *Loop, conn: *Conn) void {
    if (builtin.os.tag != .linux) return;
    // MOD only when EPOLLOUT arming actually flips: flush/write
    // paths call this per response, and an unchanged MOD is a
    // wasted syscall on the hot lane.
    const want_out = conn.out_off < conn.out.items.len;
    // While a handler/stream owns the conn, readable pipelined
    // bytes (or HUP) would refire level-triggered EPOLLIN forever
    // and spin the loop at 100% CPU: disarm IN until done.
    const want_in = conn.waiting == null and conn.stream_item == null;
    if (want_out == conn.epoll_out_armed and want_in == conn.epoll_in_armed) return;
    var ev: std.c.epoll_event = .{
        .events = (if (want_in) EPOLLIN else @as(u32, 0)) | (if (want_out) EPOLLOUT else @as(u32, 0)),
        .data = .{ .ptr = @intFromPtr(conn) },
    };
    if (std.c.epoll_ctl(loop.epfd, 3, conn.stream.socket.handle, &ev) == 0) {
        conn.epoll_out_armed = want_out;
        conn.epoll_in_armed = want_in;
    }
}

/// Remove from loop ownership and destroy (owner ref released).
fn loopDestroy(loop: *Loop, conn: *Conn) void {
    // Sole ref: destroyConn closes the fd, which removes it from
    // epoll automatically — skip the DEL syscall. With refs held
    // (in-flight item) the fd stays open, so DEL explicitly or a
    // readable dead conn would spin level-triggered epoll.
    if (builtin.os.tag == .linux and conn.refs.load(.acquire) > 1)
        _ = std.c.epoll_ctl(loop.epfd, 2, conn.stream.socket.handle, null); // DEL
    conn.epoll_out_armed = false;
    if (conn.loop_index >= 0) {
        const idx: usize = @intCast(conn.loop_index);
        if (idx < loop.conns.items.len and loop.conns.items[idx] == conn) {
            const moved = loop.conns.items[loop.conns.items.len - 1];
            _ = loop.conns.swapRemove(idx);
            moved.loop_index = @intCast(idx);
        }
        conn.loop_index = -1;
    }
    if (conn.waiting) |item| {
        // Disconnect while JS handler in flight: abort-claim so a
        // late respond is a no-op, shut the socket so the peer
        // does not hang, drop the owner ref (a respond getter
        // holding the item recycles it on its drop). No leak.
        conn.server.inflightRemove(item.id);
        _ = item.resp_state.cmpxchgStrong(0, 2, .acq_rel, .acquire);
        conn.stream.shutdown(conn.server.io, .both) catch {};
        conn.waiting = null;
        loop.releaseDeferred(item);
    }
    if (conn.stream_item) |item| {
        conn.server.inflightRemove(item.id);
        item.chunk_mutex.lock();
        item.chunk_final = true;
        _ = item.chunk_epoch.fetchAdd(1, .release);
        item.chunk_mutex.unlock();
        conn.server.io.futexWake(u32, &item.chunk_epoch.raw, 1);
        conn.stream.shutdown(conn.server.io, .both) catch {};
        conn.stream_item = null;
        loop.releaseDeferred(item);
    }
    conn.setLoop(null);
    conn.releaseRef(); // owner ref; item/queue refs may keep it alive
}

/// Hand the connection to the worker lane (WS upgrade, chunked
/// request body, expect-continue): buffered bytes stay in rbuf,
/// socket goes back to blocking with timeouts.
fn loopHandoff(loop: *Loop, conn: *Conn) void {
    const server = conn.server;
    _ = std.c.epoll_ctl(loop.epfd, 2, conn.stream.socket.handle, null);
    conn.epoll_out_armed = false;
    if (conn.loop_index >= 0) {
        const idx: usize = @intCast(conn.loop_index);
        if (idx < loop.conns.items.len and loop.conns.items[idx] == conn) {
            const moved = loop.conns.items[loop.conns.items.len - 1];
            _ = loop.conns.swapRemove(idx);
            moved.loop_index = @intCast(idx);
        }
        conn.loop_index = -1;
    }
    conn.setLoop(null);
    // Single-thread accepts skip conn_streams (force-stop walks
    // loop.conns); a handed-off conn leaves the loop, so register
    // it or force-stop cannot shut its socket down.
    if (!conn.streams_tracked) {
        server.streams_mutex.lock();
        const tracked = blk: {
            server.conn_streams.put(galloc, conn.fd(), conn.stream) catch break :blk false;
            break :blk true;
        };
        server.streams_mutex.unlock();
        if (!tracked) {
            conn.releaseRef();
            return;
        }
        conn.streams_tracked = true;
    }
    const flags = std.c.fcntl(conn.stream.socket.handle, 3, @as(c_int, 0));
    if (flags >= 0) _ = std.c.fcntl(conn.stream.socket.handle, 4, flags & ~@as(c_int, 0o4000));
    setSockOpts(server, conn.stream);
    if (!server.pushConn(conn)) conn.releaseRef();
}

/// Nonblocking writev of head+body; remainder copied to conn.out.
/// Returns false on hard error.
fn loopWrite(loop: *Loop, conn: *Conn, head: []const u8, body: []const u8) bool {
    if (conn.out_off < conn.out.items.len) {
        // Already backed up: append in order, flush on EPOLLOUT.
        // Cap queued output: a slow reader pipelining requests
        // must not grow conn.out without bound.
        if (conn.out.items.len - conn.out_off + head.len + body.len > 4 * 1024 * 1024) {
            conn.dead = true;
            return false;
        }
        conn.out.appendSlice(galloc, head) catch {
            conn.dead = true;
            return false;
        };
        conn.out.appendSlice(galloc, body) catch {
            conn.dead = true; // half-queued response must not linger
            return false;
        };
        loopEpollMod(loop, conn);
        return true;
    }
    if ((head.len == 0) != (body.len == 0)) {
        // Single slice (raw prebuilt response passed as either
        // arg): plain send, no iovec/sendmsg setup. Callers
        // pass full responses as `head` with empty body, which
        // used to take the sendmsg path for one buffer.
        const single = if (head.len > 0) head else body;
        var sent: usize = 0;
        while (sent < single.len) {
            const n = if (builtin.os.tag == .linux)
                std.c.send(conn.stream.socket.handle, single.ptr + sent, single.len - sent, 0x4000 | 0x40)
            else
                std.c.write(conn.stream.socket.handle, single.ptr + sent, single.len - sent);
            if (n < 0) {
                const err = std.c._errno().*;
                if (err == @intFromEnum(std.c.E.INTR)) continue;
                if (err == @intFromEnum(std.c.E.AGAIN)) break;
                return false;
            }
            if (n == 0) break;
            sent += @intCast(n);
            conn.last_active_ms = serverNowMs(conn.server);
        }
        if (sent < single.len) {
            conn.out.clearRetainingCapacity();
            conn.out_off = 0;
            conn.out.appendSlice(galloc, single[sent..]) catch {
                conn.dead = true;
                return false;
            };
            loopEpollMod(loop, conn);
        }
        return true;
    }
    var iov = [2]std.c.iovec_const{
        .{ .base = head.ptr, .len = head.len },
        .{ .base = body.ptr, .len = body.len },
    };
    var idx: usize = 0;
    while (idx < iov.len) {
        if (iov[idx].len == 0) {
            idx += 1;
            continue;
        }
        const n = writevNoSignal(conn.stream.socket.handle, iov[idx..]);
        if (n < 0) {
            const err = std.c._errno().*;
            if (err == @intFromEnum(std.c.E.INTR)) continue;
            if (err == @intFromEnum(std.c.E.AGAIN)) break;
            return false;
        }
        if (n == 0) break;
        conn.last_active_ms = serverNowMs(conn.server);
        var left: usize = @intCast(n);
        while (left > 0 and idx < iov.len) {
            if (left >= iov[idx].len) {
                left -= iov[idx].len;
                idx += 1;
            } else {
                iov[idx].base += left;
                iov[idx].len -= left;
                left = 0;
            }
        }
    }
    if (idx < iov.len) {
        conn.out.clearRetainingCapacity();
        conn.out_off = 0;
        while (idx < iov.len) {
            conn.out.appendSlice(galloc, iov[idx].base[0..iov[idx].len]) catch {
                conn.dead = true;
                return false;
            };
            idx += 1;
        }
        loopEpollMod(loop, conn);
    }
    return true;
}

/// Flush conn.out; true when fully drained.
fn loopFlushOut(loop: *Loop, conn: *Conn) bool {
    while (conn.out_off < conn.out.items.len) {
        const data = conn.out.items[conn.out_off..];
        const n = std.c.send(conn.stream.socket.handle, data.ptr, data.len, 0x4000 | 0x40); // NOSIGNAL|DONTWAIT
        if (n < 0) {
            const err = std.c._errno().*;
            if (err == @intFromEnum(std.c.E.INTR)) continue;
            if (err == @intFromEnum(std.c.E.AGAIN)) break;
            conn.dead = true;
            break;
        }
        if (n == 0) break;
        conn.out_off += @intCast(n);
        conn.last_active_ms = serverNowMs(conn.server);
    }
    if (conn.out_off >= conn.out.items.len) {
        // Retain up to 64KiB for the next response (idle trim
        // tiers reclaim it); freeing past 4KiB realloc'd per
        // large response on keep-alive connections.
        if (conn.out.capacity > 65536) conn.out.clearAndFree(galloc) else conn.out.clearRetainingCapacity();
        conn.out_off = 0;
        loopEpollMod(loop, conn);
        return true;
    }
    // Compact occasionally so a slow reader cannot grow the buffer
    // with already-written prefix bytes.
    if (conn.out_off > 65536) {
        const rest = conn.out.items[conn.out_off..];
        std.mem.copyForwards(u8, conn.out.items[0..rest.len], rest);
        conn.out.shrinkRetainingCapacity(rest.len);
        conn.out_off = 0;
    }
    loopEpollMod(loop, conn); // arm EPOLLOUT for the remainder
    return false;
}

fn loopSimple(loop: *Loop, conn: *Conn, status: u16, body: []const u8) void {
    var buf: [512]u8 = undefined;
    const head = std.fmt.bufPrint(&buf, "HTTP/1.1 {d} {s}\r\ncontent-type: text/plain\r\ncontent-length: {d}\r\nconnection: close\r\nserver: yatta-native\r\n\r\n", .{ status, reasonPhrase(status), body.len }) catch return;
    _ = loopWrite(loop, conn, head, body);
    conn.close_after = true;
    // Drained already: mark dead so every caller path (fresh
    // accept, done queue, epoll event) destroys promptly instead
    // of leaving a connection:close socket open until idle scan.
    if (conn.out_off >= conn.out.items.len) conn.dead = true;
}

/// Ensure room to read more; compact or grow the read buffer.
/// Returns false when buffered bytes already exceed sane caps.
fn loopEnsureRoom(server: *Server, conn: *Conn) bool {
    if (conn.rend < conn.rbuf.len) return true;
    if (conn.rstart > 0) {
        const rest = conn.rbuf[conn.rstart..conn.rend];
        std.mem.copyForwards(u8, conn.rbuf[0..rest.len], rest);
        conn.rend = rest.len;
        conn.rstart = 0;
        conn.head_scan_rstart = 0; // scan offset is buf-relative
        if (conn.rend < conn.rbuf.len) return true;
    }
    const cap = server.max_body +| 128 * 1024;
    if (conn.rbuf.len >= cap) return false;
    // Geometric, min 4KiB, power of two: 256->512->1K doubling
    // paid an alloc+copy per step on every large request.
    const new_len = @min(pow2Ceil(@max(conn.rbuf.len * 2, 4096)), cap);
    const nb = galloc.alloc(u8, new_len) catch return false;
    @memcpy(nb[0..conn.rend], conn.rbuf[0..conn.rend]);
    if (conn.rbuf.ptr != &conn.rbuf_storage) galloc.free(conn.rbuf);
    conn.rbuf = nb;
    return true;
}

/// Pump streaming chunks for conn.stream_item into conn.out.
/// Releases the item when the final chunk is queued.
fn loopPumpStream(loop: *Loop, conn: *Conn) void {
    const item = conn.stream_item orelse return;
    const server = conn.server;
    var wrote = false;
    while (true) {
        if (conn.out.items.len - conn.out_off > 1024 * 1024) break; // backpressure
        var chunk: ?[]u8 = null;
        var final = false;
        item.chunk_mutex.lock();
        if (item.chunk_head < item.chunks.items.len) {
            chunk = item.chunks.items[item.chunk_head];
            item.chunk_head += 1;
            item.chunk_bytes -= chunk.?.len;
            if (item.chunk_head == item.chunks.items.len) {
                item.chunks.clearRetainingCapacity();
                item.chunk_head = 0;
            }
        }
        final = item.chunk_final and item.chunk_head >= item.chunks.items.len;
        item.chunk_mutex.unlock();
        if (chunk) |ch| {
            defer galloc.free(ch);
            if (ch.len == 0) continue; // never emit terminator mid-stream
            var hbuf: [32]u8 = undefined;
            const h = std.fmt.bufPrint(&hbuf, "{x}\r\n", .{ch.len}) catch {
                conn.dead = true;
                return;
            };
            conn.out.appendSlice(galloc, h) catch {
                conn.dead = true;
                return;
            };
            conn.out.appendSlice(galloc, ch) catch {
                conn.dead = true;
                return;
            };
            conn.out.appendSlice(galloc, "\r\n") catch {
                conn.dead = true;
                return;
            };
            wrote = true;
            continue;
        }
        if (final) {
            conn.out.appendSlice(galloc, "0\r\n\r\n") catch {
                conn.dead = true;
                return;
            };
            conn.stream_item = null;
            loopEpollMod(loop, conn); // re-arm EPOLLIN
            server.inflightClearItem(item);
            server.releaseItem(item);
            wrote = true;
        }
        break;
    }
    // Flush now (or arm EPOLLOUT): without this chunks sat in
    // conn.out until final, buffering the whole stream.
    if (wrote and conn.out_off < conn.out.items.len)
        _ = loopFlushOut(loop, conn);
}

/// JS response landed for conn.waiting. Write it (or note the
/// direct-write already did), release the item, resume parsing.
fn loopHandleDone(loop: *Loop, conn: *Conn) void {
    const server = conn.server;
    if (conn.stream_item != null) loopPumpStream(loop, conn);
    const item = conn.waiting orelse return;
    const state = item.resp_state.load(.acquire);
    if (state == 0 or state == 4) return; // spurious/claimed; respond re-queues
    conn.waiting = null;
    loopEpollMod(loop, conn); // re-arm EPOLLIN
    if (state == 2) { // aborted (force stop)
        server.inflightClearItem(item);
        loop.releaseDeferred(item);
        conn.dead = true;
        return;
    }
    const close_after = !item.keep_alive or (item.resp_flags & 2) != 0;
    const stream_resp = (item.resp_flags & 1) != 0;
    var ok = true;
    if (state == 3) {
        // respond() direct-wrote the whole response from JS thread.
        conn.last_active_ms = serverNowMs(server);
    } else if (item.resp_flags & 24 != 0) {
        // Raw full response prebuilt by JS (bit4) or raw remainder
        // of a partial direct write (bit3): one write, no head build.
        ok = loopWrite(loop, conn, &.{}, item.resp_body);
    } else {
        const no_body = item.resp_status == 204 or item.resp_status == 304 or
            (item.resp_status >= 100 and item.resp_status < 200);
        var stack_head: [4096]u8 = undefined;
        var heap_head: std.ArrayList(u8) = .empty;
        defer heap_head.deinit(galloc);
        const built = buildRespHead(&stack_head, item.resp_status, item.resp_head, if (no_body) null else item.resp_body.len, close_after, stream_resp and !no_body, false);
        const head_bytes: []const u8 = if (built) |b| b else blk: {
            heap_head.print(galloc, "HTTP/1.1 {d} {s}\r\n", .{ item.resp_status, reasonPhrase(item.resp_status) }) catch {};
            if (item.resp_head.len > 0) {
                heap_head.appendSlice(galloc, item.resp_head) catch {};
                if (!std.mem.endsWith(u8, item.resp_head, "\r\n")) heap_head.appendSlice(galloc, "\r\n") catch {};
            }
            if (stream_resp and !no_body) {
                heap_head.appendSlice(galloc, "transfer-encoding: chunked\r\n") catch {};
            } else if (!no_body) {
                heap_head.print(galloc, "content-length: {d}\r\n", .{item.resp_body.len}) catch {};
            }
            heap_head.print(galloc, "connection: {s}\r\nserver: yatta-native\r\n\r\n", .{
                if (close_after) "close" else "keep-alive",
            }) catch {};
            break :blk heap_head.items;
        };
        if (stream_resp and !no_body and !item.is_head) {
            ok = loopWrite(loop, conn, head_bytes, &.{});
            if (ok and item.resp_body.len > 0) {
                var hbuf: [32]u8 = undefined;
                const h = std.fmt.bufPrint(&hbuf, "{x}\r\n", .{item.resp_body.len}) catch "";
                conn.out.appendSlice(galloc, h) catch {
                    ok = false;
                };
                if (ok) conn.out.appendSlice(galloc, item.resp_body) catch {
                    ok = false;
                };
                if (ok) conn.out.appendSlice(galloc, "\r\n") catch {
                    ok = false;
                };
                if (!ok) conn.dead = true;
            }
            if (ok) {
                conn.stream_item = item; // released by pump at final
                // Lazy EPOLLIN disarm (see loopProcess).
                loopPumpStream(loop, conn);
                // Initial chunk may sit in out with no pump write
                // (no JS chunk yet): flush/arm EPOLLOUT now.
                if (conn.out_off < conn.out.items.len)
                    _ = loopFlushOut(loop, conn);
                noteServed(server);
                if (close_after) conn.close_after = true;
                return;
            }
        } else {
            const send_body: []const u8 = if (no_body or item.is_head) &.{} else item.resp_body;
            ok = loopWrite(loop, conn, head_bytes, send_body);
        }
    }
    noteServed(server);
    server.inflightClearItem(item);
    loop.releaseDeferred(item);
    if (!ok) conn.dead = true;
    if (close_after) conn.close_after = true;
}

/// Parse and serve every complete request already buffered.
/// Bounded per call for fairness across connections; leftover
/// complete requests re-queue the connection.
/// Loop-lane enqueue: collect locally during the epoll iteration,
/// then one pending lock + appendSlice + wake for the whole batch
/// (was lock+atomic+wake-check per request).
fn loopEnqueue(loop: *Loop, item: *Item) void {
    loop.pending_local.append(galloc, item) catch {
        _ = loop.server.enqueue(item);
        return;
    };
    if (loop.pending_local.items.len >= 128) flushLoopPending(loop);
}
fn flushLoopPending(loop: *Loop) void {
    const server = loop.server;
    if (loop.pending_local.items.len == 0) return;
    // Drop items aborted by loopDestroy in this same iteration
    // (conn died before the flush): the owner already released
    // them, enqueueing would hand JS a recycled item.
    {
        var w: usize = 0;
        for (loop.pending_local.items) |item| {
            if (item.resp_state.load(.acquire) == 2) continue;
            loop.pending_local.items[w] = item;
            w += 1;
        }
        loop.pending_local.shrinkRetainingCapacity(w);
        if (w == 0) return;
    }
    const coarse = server.coarse_ms.load(.monotonic);
    const now_ms = if (coarse != 0) coarse else std.Io.Clock.real.now(server.io).toMilliseconds();
    for (loop.pending_local.items) |item| item.enqueued_ms = now_ms;
    const solo = server.solo();
    if (!solo) server.pending_mutex.lock();
    const room = if (server.pending.items.len >= max_pending_items)
        0
    else
        max_pending_items - server.pending.items.len;
    var take = @min(room, loop.pending_local.items.len);
    // OOM: nothing was enqueued; every item takes the 503 path
    // below instead of being silently lost with conn.waiting set.
    server.pending.appendSlice(galloc, loop.pending_local.items[0..take]) catch {
        take = 0;
    };
    const qlen = server.pending.items.len;
    if (!solo) server.pending_mutex.unlock();
    if (take > 0 and !server.single_thread) {
        _ = server.pending_epoch.fetchAdd(1, .release);
        // Wake enough handler workers to drain the batch in
        // parallel (was: 1, serializing a 128-item flush
        // behind one worker until its next poll).
        server.io.futexWake(u32, &server.pending_epoch.v.raw, @intCast(@min(take, 8)));
    }
    _ = qlen;
    // Overflow (bounded queue): answer 503 through the done path.
    for (loop.pending_local.items[take..]) |item| {
        _ = server.rejected.fetchAdd(1, .monotonic);
        // Claim first: a respond that already claimed the item
        // owns the response; do not overwrite its fields.
        if (item.resp_state.cmpxchgStrong(0, 4, .acq_rel, .acquire) != null)
            continue;
        item.resp_status = 503;
        item.resp_head = copyInto(&item.resp_head_buf, "content-type: text/plain") orelse &.{};
        item.resp_body = copyInto(&item.resp_body_buf, "server busy") orelse &.{};
        item.resp_state.store(1, .release);
        if (item.loop_conn) |conn| loop.queueDone(conn);
    }
    loop.pending_local.clearRetainingCapacity();
}

fn loopProcess(loop: *Loop, conn: *Conn) void {
    const server = conn.server;
    var served_here: u32 = 0;
    while (!conn.dead and conn.waiting == null and conn.stream_item == null) {
        if (conn.out_off < conn.out.items.len) {
            if (!loopFlushOut(loop, conn)) return;
            if (conn.close_after) {
                conn.dead = true;
                return;
            }
        } else if (conn.close_after) {
            conn.dead = true;
            return;
        }
        // Compact a large consumed prefix before parsing so a
        // later body grow does not allocate rstart wasted bytes.
        if (conn.rstart >= 8192) {
            const rest = conn.rbuf[conn.rstart..conn.rend];
            std.mem.copyForwards(u8, conn.rbuf[0..rest.len], rest);
            conn.rend = rest.len;
            conn.rstart = 0;
            conn.head_scan_rstart = 0;
        }
        const buf = conn.rbuf[conn.rstart..conn.rend];
        if (buf.len == 0) return;
        if (conn.head_scan_rstart != conn.rstart) {
            conn.head_scan_from = 0;
            conn.head_scan_rstart = conn.rstart;
        }
        const head_end = std.mem.indexOfPos(u8, buf, conn.head_scan_from, "\r\n\r\n") orelse {
            // Slow/partial head: resume scanning where we left
            // off instead of rescanning from byte 0 per event.
            conn.head_scan_from = buf.len -| 3;
            if (buf.len > 65536) {
                loopSimple(loop, conn, 431, "headers too large");
            }
            return;
        };
        conn.head_scan_from = 0;
        if (head_end > 65536) {
            loopSimple(loop, conn, 431, "headers too large");
            return;
        }
        // Head-parse cache hit: identical head bytes on this
        // connection (the keep-alive fleet shape) reuse the parsed
        // offsets/flags; memcmp replaces the header scan.
        var hr: HeadResult = if (conn.pc_head.items.len == head_end and head_end > 0 and
            std.mem.eql(u8, conn.pc_head.items, buf[0..head_end]))
        .{
            .method = @constCast(buf[conn.pc_method_off .. conn.pc_method_off + conn.pc_method_len]),
            .target = @constCast(buf[conn.pc_target_off .. conn.pc_target_off + conn.pc_target_len]),
            .head = @constCast(buf[0..head_end]),
            .version_minor = 1,
            .keep_alive = conn.pc_flags & 1 != 0,
            .content_length = if (conn.pc_body_len >= 0) @intCast(conn.pc_body_len) else null,
            .chunked = conn.pc_flags & 2 != 0,
            .upgrade_ws = conn.pc_flags & 4 != 0,
            .expect_continue = conn.pc_flags & 8 != 0,
            .has_auth = conn.pc_flags & 16 != 0,
            .has_cookie = conn.pc_flags & 32 != 0,
            .head_owned = false,
            .host = @constCast(buf[conn.pc_host_off .. conn.pc_host_off + conn.pc_host_len]),
        } else blk: {
            const parsed = parseHead(@constCast(buf[0..head_end]), false) catch {
                loopSimple(loop, conn, 400, "bad request");
                return;
            };
            // Never cache a body length that cannot round-trip
            // i64 or exceeds max_body: repeat head would parse
            // as no-body and desync the connection.
            if (head_end <= 1024 and
                (parsed.content_length == null or
                    (parsed.content_length.? <= std.math.maxInt(i64) and
                        parsed.content_length.? <= server.max_body)))
            {
                conn.pc_head.clearRetainingCapacity();
                conn.pc_head.appendSlice(galloc, buf[0..head_end]) catch {};
                if (conn.pc_head.items.len == head_end) {
                    conn.pc_method_off = @intCast(@intFromPtr(parsed.method.ptr) - @intFromPtr(buf.ptr));
                    conn.pc_method_len = @intCast(parsed.method.len);
                    conn.pc_target_off = @intCast(@intFromPtr(parsed.target.ptr) - @intFromPtr(buf.ptr));
                    conn.pc_target_len = @intCast(parsed.target.len);
                    conn.pc_host_off = if (parsed.host.len > 0)
                        @intCast(@intFromPtr(parsed.host.ptr) - @intFromPtr(buf.ptr))
                    else
                        0;
                    conn.pc_host_len = @intCast(parsed.host.len);
                    conn.pc_body_len = if (parsed.content_length) |cl| @intCast(cl) else -1;
                    conn.pc_flags = (if (parsed.keep_alive) @as(u8, 1) else 0) |
                        (if (parsed.chunked) @as(u8, 2) else 0) |
                        (if (parsed.upgrade_ws) @as(u8, 4) else 0) |
                        (if (parsed.expect_continue) @as(u8, 8) else 0) |
                        (if (parsed.has_auth) @as(u8, 16) else 0) |
                        (if (parsed.has_cookie) @as(u8, 32) else 0);
                }
            }
            break :blk parsed;
        };
        if (hr.upgrade_ws or hr.chunked or hr.expect_continue) {
            loopHandoff(loop, conn);
            return;
        }
        const body_len = hr.content_length orelse 0;
        if (body_len > server.max_body) {
            loopSimple(loop, conn, 413, "payload too large");
            return;
        }
        const total = std.math.add(usize, head_end + 4, body_len) catch {
            loopSimple(loop, conn, 413, "payload too large");
            return;
        };
        if (buf.len < total) {
            // Grow to the full request for ordinary bodies (1KB
            // echo: one read steady-state), but cap eager growth
            // for huge declared lengths: a 60-byte header claiming
            // a 10MB body must not force a 10MB alloc per conn.
            // loopEnsureRoom grows further as bytes actually land.
            const eager_total = if (total <= 65536)
                total
            else
                head_end + 4 + 65536;
            // Compact first: allocating rstart+eager wastes the
            // consumed prefix on every pipelined connection.
            if (conn.rstart > 0) {
                const rest = conn.rbuf[conn.rstart..conn.rend];
                std.mem.copyForwards(u8, conn.rbuf[0..rest.len], rest);
                conn.rend = rest.len;
                conn.rstart = 0;
                conn.head_scan_rstart = 0;
            }
            if (conn.rbuf.len < eager_total) {
                const nb = galloc.alloc(u8, pow2Ceil(@max(eager_total, 4096))) catch return;
                @memcpy(nb[0..conn.rend], conn.rbuf[0..conn.rend]);
                if (conn.rbuf.ptr != &conn.rbuf_storage) galloc.free(conn.rbuf);
                conn.rbuf = nb;
            }
            return; // wait for the rest of the body
        }
        const head_slice = buf[0..head_end];
        const body_slice = buf[head_end + 4 .. total];
        var pending_cache_route: ?*FastRoute = null;
        conn.requests += 1;
        conn.last_active_ms = serverNowMs(server);
        // 10000th request served with connection: close instead
        // of consuming and dropping the next pipelined request.
        if (conn.requests >= 10000) hr.keep_alive = false;
        // Fast lane: prebuilt bytes, zero JS, inline writev.
        const fast_raw = server.fast_ptr.load(.acquire);
        if (fast_raw != 0) {
            const q = std.mem.indexOfScalar(u8, hr.target, '?') orelse hr.target.len;
            var key_buf: [2048]u8 = undefined;
            if (hr.method.len + 1 + q <= key_buf.len) {
                @memcpy(key_buf[0..hr.method.len], hr.method);
                key_buf[hr.method.len] = ' ';
                @memcpy(key_buf[hr.method.len + 1 .. hr.method.len + 1 + q], hr.target[0..q]);
                const key = key_buf[0 .. hr.method.len + 1 + q];
                const table_raw = fast_raw;
                var fmatch: ?FastMatch = null;
                if (conn.fast_route != null and conn.fast_table == table_raw and
                    std.mem.eql(u8, conn.fast_route.?.pattern, key))
                {
                    fmatch = .{ .route = conn.fast_route.? };
                } else {
                    fmatch = server.fastMatchRaw(fast_raw, key, hr.method, hr.target[0..q]);
                    // Only exact routes go in the per-conn cache:
                    // pattern params differ per request. An exact
                    // route's pattern is the key itself, so no
                    // per-conn key copy is needed to validate.
                    const exact = if (fmatch) |fm| std.mem.eql(u8, fm.route.pattern, key) else false;
                    if (exact) {
                        conn.fast_route = fmatch.?.route;
                        conn.fast_table = table_raw;
                    } else {
                        conn.fast_route = null;
                    }
                }
                if (fmatch) |fm| {
                    const r = fm.route;
                    // Rate limit first, then validation, both
                    // before cache/template/echo/static (and
                    // before a cache miss reaches JS).
                    if (r.rate_capacity > 0 and !rateLimitAllow(r, head_slice, conn)) {
                        const head_len = buildRateLimitResponse(&conn.render_buf, hr.keep_alive) orelse {
                            loopSimple(loop, conn, 500, "server error");
                            return;
                        };
                        const is_head_r = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = loopWrite(loop, conn, conn.render_buf.items[0..if (is_head_r) head_len else conn.render_buf.items.len], &.{});
                        noteServed(server);
                        conn.rstart += total;
                        if (conn.rstart >= conn.rend) { conn.rstart = 0; conn.rend = 0; }
                        if (!ok) { conn.dead = true; return; }
                        if (!hr.keep_alive) conn.close_after = true;
                        served_here += 1;
                        if (served_here >= 128 and conn.rstart < conn.rend) { loop.queueDone(conn); return; }
                        continue;
                    }
                    if (r.validate.len > 0) {
                        if (validateFastRoute(&fm, hr.target, head_slice, body_slice)) |fail| {
                            const head_len = buildValidationResponse(&conn.render_buf, fail, hr.keep_alive) orelse {
                                loopSimple(loop, conn, 500, "server error");
                                return;
                            };
                            const is_head_v = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                            const ok = loopWrite(loop, conn, conn.render_buf.items[0..if (is_head_v) head_len else conn.render_buf.items.len], &.{});
                            noteServed(server);
                            conn.rstart += total;
                            if (conn.rstart >= conn.rend) { conn.rstart = 0; conn.rend = 0; }
                            if (!ok) { conn.dead = true; return; }
                            if (!hr.keep_alive) conn.close_after = true;
                            served_here += 1;
                            if (served_here >= 128 and conn.rstart < conn.rend) { loop.queueDone(conn); return; }
                            continue;
                        }
                    }
                    if (r.cache_ttl_ms > 0) {
                        if (cacheTry(server, r, hr.method, hr.target, head_slice, hr.host, hr.keep_alive, hr.has_auth, hr.has_cookie, conn)) {
                            _ = r.cache.hits.fetchAdd(1, .monotonic);
                            const ok = loopWrite(loop, conn, conn.render_buf.items, &.{});
                            noteServed(server);
                            conn.rstart += total;
                            if (conn.rstart >= conn.rend) { conn.rstart = 0; conn.rend = 0; }
                            if (!ok) { conn.dead = true; return; }
                            if (!hr.keep_alive) conn.close_after = true;
                            served_here += 1;
                            if (served_here >= 128 and conn.rstart < conn.rend) { loop.queueDone(conn); return; }
                            continue;
                        }
                        _ = r.cache.misses.fetchAdd(1, .monotonic);
                        pending_cache_route = r;
                    } else if (r.template) {
                        if (!renderTemplate(&fm, hr.method, hr.target, head_slice, body_slice, &conn.render_buf)) {
                            loopSimple(loop, conn, 500, "server error");
                            return;
                        }
                        var tbuf: [1024]u8 = undefined;
                        const prefix = if (hr.keep_alive) r.head_keep else r.head_close;
                        const thead = prefixHead(conn, prefix, conn.render_buf.items.len, hr.keep_alive, &tbuf);
                        const is_head_t = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = thead != null and loopWrite(loop, conn, thead.?, if (is_head_t) &.{} else conn.render_buf.items);
                        noteServed(server);
                        conn.rstart += total;
                        if (conn.rstart >= conn.rend) { conn.rstart = 0; conn.rend = 0; }
                        if (!ok) { conn.dead = true; return; }
                        if (!hr.keep_alive) conn.close_after = true;
                        served_here += 1;
                        if (served_here >= 128 and conn.rstart < conn.rend) { loop.queueDone(conn); return; }
                        continue;
                    } else if (r.echo) {
                        var ebuf: [1024]u8 = undefined;
                        const prefix = if (hr.keep_alive) r.head_keep else r.head_close;
                        const ehead = prefixHead(conn, prefix, body_slice.len, hr.keep_alive, &ebuf);
                        const is_head_e = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                        const ok = ehead != null and loopWrite(loop, conn, ehead.?, if (is_head_e) &.{} else body_slice);
                        noteServed(server);
                        conn.rstart += total;
                        if (conn.rstart >= conn.rend) {
                            conn.rstart = 0;
                            conn.rend = 0;
                        }
                        if (!ok) {
                            conn.dead = true;
                            return;
                        }
                        if (!hr.keep_alive) conn.close_after = true;
                        served_here += 1;
                        if (served_here >= 128 and conn.rstart < conn.rend) {
                            loop.queueDone(conn);
                            return;
                        }
                        continue;
                    }
                    if (pending_cache_route == null) {
                    const is_head = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
                    const ok = if (is_head)
                        loopWrite(loop, conn, if (hr.keep_alive) r.head_keep else r.head_close, &.{})
                    else if (hr.keep_alive)
                        loopWrite(loop, conn, r.full_keep, &.{})
                    else
                        loopWrite(loop, conn, r.full_close, &.{});
                    noteServed(server);
                    conn.rstart += total;
                    if (conn.rstart >= conn.rend) {
                        conn.rstart = 0;
                        conn.rend = 0;
                    }
                    if (!ok) {
                        conn.dead = true;
                        return;
                    }
                    if (!hr.keep_alive) conn.close_after = true;
                    served_here += 1;
                    if (served_here >= 128 and conn.rstart < conn.rend) {
                        loop.queueDone(conn);
                        return;
                    }
                    continue;
                    }
                }
            }
        }
        // Dynamic lane: dupe head/body (buffer moves on), enqueue.
        const item = loop.acquireCached() orelse {
            conn.dead = true;
            return;
        };
        // Zero-copy: head/body slice the conn rbuf. Safe because
        // loopReadable does not read/compact while an item waits,
        // and JS poll copies out before responding; the loop only
        // touches rbuf again in loopProcess after done handling.
        const head_copy: []u8 = @constCast(head_slice);
        const body_copy: []u8 = @constCast(body_slice);
        const m_off = @intFromPtr(hr.method.ptr) - @intFromPtr(head_slice.ptr);
        const t_off = @intFromPtr(hr.target.ptr) - @intFromPtr(head_slice.ptr);
        conn.retain(); // item.loop_conn ref
        item.initRequest(.http, item.id);
        item.a = head_copy[m_off .. m_off + hr.method.len];
        item.b = head_copy[t_off .. t_off + hr.target.len];
        item.c = conn.ensurePeer();
        item.head = head_copy;
        item.body = body_copy;
        item.abc_owned = false;
        item.head_owned = false;
        item.body_owned = false;
        item.conn_stream = conn.stream;
        item.keep_alive = hr.keep_alive;
        item.is_head = std.ascii.eqlIgnoreCase(hr.method, "HEAD");
        item.loop_conn = conn;
        if (pending_cache_route) |cr| {
            item.cache_route = cr;
            item.cache_key = galloc.dupe(u8, conn.key_buf.items) catch &.{};
        }
        conn.rstart += total;
        if (conn.rstart >= conn.rend) {
            conn.rstart = 0;
            conn.rend = 0;
        }
        conn.waiting = item;
        // Lazy EPOLLIN disarm: leave IN armed while the handler
        // runs. The eager disarm+rearm cost 2 epoll_ctl per JS
        // request; disarm only if readable data actually
        // arrives while waiting (loopReadable), which is the
        // only case level-triggered EPOLLIN would spin.
        server.publishItem(item);
        loopEnqueue(loop, item);
        return; // one in-flight per connection (HTTP/1.1 order)
    }
}

fn loopReadable(loop: *Loop, conn: *Conn) void {
    const server = conn.server;
    if (conn.waiting != null and conn.waiting.?.resp_state.load(.acquire) != 0) {
        loopHandleDone(loop, conn);
        if (conn.dead) return;
    }
    if (conn.waiting != null) {
        // Readable bytes arrived while JS owns the conn:
        // disarm IN now (lazy) or level-triggered epoll
        // refires forever. loopHandleDone re-arms.
        loopEpollMod(loop, conn);
        return; // response pending; rbuf slices live in the item
    }
    if (conn.stream_item != null) {
        // Streaming: the item's head/body slice rbuf, so reading
        // (compact/grow in loopEnsureRoom) would dangle them and
        // swallow pipelined bytes. Pump only; read resumes once
        // the final chunk releases the item. Level-triggered
        // epoll refires for anything the peer sent meanwhile.
        loopPumpStream(loop, conn);
        if (conn.dead or conn.loopPtr() != loop) return;
        if (conn.stream_item != null) {
            loopEpollMod(loop, conn); // lazy disarm, see waiting
            return;
        }
        loopProcess(loop, conn); // pipelined bytes already buffered
        if (conn.dead or conn.loopPtr() != loop) return;
        if (conn.waiting != null or conn.stream_item != null) return;
    }
    // Read once per event (level-triggered: epoll re-fires if more
    // remains), bounded so one flooding socket cannot starve others.
    var reads: u32 = 0;
    while (reads < 16) : (reads += 1) {
        if (!loopEnsureRoom(server, conn)) {
            conn.dead = true;
            return;
        }
        const space = conn.rbuf[conn.rend..];
        const n = std.c.read(conn.stream.socket.handle, space.ptr, space.len);
        if (n < 0) {
            const err = std.c._errno().*;
            if (err == @intFromEnum(std.c.E.INTR)) continue;
            if (err == @intFromEnum(std.c.E.AGAIN)) break;
            conn.dead = true;
            return;
        }
        if (n == 0) {
            // Peer closed. If a JS response is still coming, keep
            // the conn until done handling destroys it.
            if (conn.waiting == null and conn.stream_item == null) conn.dead = true;
            conn.close_after = true;
            _ = std.c.epoll_ctl(loop.epfd, 2, conn.stream.socket.handle, null);
            conn.epoll_out_armed = false;
            return;
        }
        conn.rend += @intCast(n);
        loopProcess(loop, conn);
        if (conn.dead or conn.loopPtr() != loop) return; // destroyed/handed off
        if (conn.waiting != null or conn.stream_item != null) return;
        if (@as(usize, @intCast(n)) < space.len) break; // drained
    }
}

fn loopInit(loop: *Loop) bool {
    if (builtin.os.tag != .linux) return false;
    const server = loop.server;
    loop.epfd = std.c.epoll_create1(0);
    if (loop.epfd < 0) return false;
    loop.wake_fd = std.c.eventfd(0, 0o4000); // EFD_NONBLOCK
    if (loop.wake_fd < 0) {
        if (builtin.os.tag == .linux) _ = std.c.close(loop.epfd);
        loop.epfd = -1;
        return false;
    }
    var wake_ev: std.c.epoll_event = .{ .events = EPOLLIN, .data = .{ .ptr = 0 } };
    if (std.c.epoll_ctl(loop.epfd, 1, loop.wake_fd, &wake_ev) != 0) {
        if (builtin.os.tag == .linux) {
            _ = std.c.close(loop.wake_fd);
            _ = std.c.close(loop.epfd);
        }
        loop.wake_fd = -1;
        loop.epfd = -1;
        return false;
    }
    // Accept directly in the loop (EPOLLEXCLUSIVE wakes one loop):
    // no acceptor thread, no fresh-queue wake hop per connection.
    var listen_ev: std.c.epoll_event = .{
        .events = EPOLLIN | (1 << 28), // EPOLLEXCLUSIVE
        .data = .{ .ptr = 1 },
    };
    if (std.c.epoll_ctl(loop.epfd, 1, server.listen.socket.handle, &listen_ev) != 0) {
        if (builtin.os.tag == .linux) {
            _ = std.c.close(loop.wake_fd);
            _ = std.c.close(loop.epfd);
        }
        loop.wake_fd = -1;
        loop.epfd = -1;
        return false;
    }
    return true;
}

/// One epoll iteration: wait, accept/read/parse, JS completions,
/// idle expiry. Runs on the loop thread, or on the JS thread in
/// single-thread mode (poll_wait drives it, Bun-style one loop).
const Timespec = extern struct { sec: i64, nsec: i64 };
extern "c" fn epoll_pwait2(epfd: c_int, events: [*]std.c.epoll_event, maxevents: c_int, timeout: ?*const Timespec, sigmask: ?*const anyopaque) c_int;
extern "c" fn clock_gettime(clk: c_int, tp: *Timespec) c_int;
var pwait2_ok: std.atomic.Value(u32) = .init(1); // cleared on ENOSYS

fn monoUs() i64 {
    var ts: Timespec = undefined;
    _ = clock_gettime(1, &ts); // CLOCK_MONOTONIC
    return ts.sec * 1_000_000 + @divTrunc(ts.nsec, 1000);
}

/// epoll_wait with microsecond timeout (epoll_pwait2): the 1ms
/// granularity of epoll_wait is too coarse for batch
/// accumulation windows. Falls back to epoll_wait on ENOSYS.
fn epollWaitUs(epfd: i32, events: []std.c.epoll_event, timeout_us: u32) c_int {
    if (pwait2_ok.load(.monotonic) != 0) {
        const ts = Timespec{ .sec = @intCast(timeout_us / 1_000_000), .nsec = @intCast((timeout_us % 1_000_000) * 1000) };
        const n = epoll_pwait2(epfd, events.ptr, @intCast(events.len), &ts, null);
        if (n >= 0) return n;
        const err = std.c._errno().*;
        if (err == @intFromEnum(std.c.E.INTR)) return 0;
        if (err != 38) return -1; // not ENOSYS: real error
        pwait2_ok.store(0, .monotonic);
    }
    return std.c.epoll_wait(epfd, events.ptr, @intCast(events.len), @intCast((timeout_us + 999) / 1000));
}

/// full=false: accumulation pass — epoll events only, skipping
/// fresh/done queue swaps, idle expiry and trim (next full pass
/// does them). Returns events seen (for accumulation growth).
fn loopIteration(loop: *Loop, timeout_us: u32, full: bool) c_int {
    if (builtin.os.tag != .linux) return 0;
    const server = loop.server;
    var events: [512]std.c.epoll_event = undefined;
    const fresh = &loop.fresh_local;
    const done = &loop.done_local;
    var epoll_n: c_int = 0;
    {
        // Single-thread queueDone skips the eventfd wake, so a
        // full pass must not sleep while done work is queued.
        var wait_us = timeout_us;
        if (full and server.single_thread) {
            const has_done = if (server.solo())
                loop.done.items.len > 0
            else blk: {
                loop.mutex.lock();
                defer loop.mutex.unlock();
                break :blk loop.done.items.len > 0;
            };
            if (has_done) wait_us = 0;
        }
        const n = epollWaitUs(loop.epfd, &events, wait_us);
        epoll_n = n;
        // Retain every conn in the event batch up front: done/fresh
        // handling below may destroy a conn that also appears in
        // this batch, and the event loop must not deref freed
        // memory. Released at every exit of this iteration.
        // Retain only on full passes: fresh/done handling (the
        // destroy risk) runs only there; accumulation passes
        // would pay 2 atomic RMWs per event for nothing.
        if (full and n > 0) {
            for (events[0..@intCast(n)]) |ev| {
                if (ev.data.ptr > 1) {
                    const c: *Conn = @ptrFromInt(ev.data.ptr);
                    c.retain();
                }
            }
        }
        defer {
            if (full and n > 0) {
                for (events[0..@intCast(n)]) |ev| {
                    if (ev.data.ptr > 1) {
                        const c: *Conn = @ptrFromInt(ev.data.ptr);
                        c.releaseRef();
                    }
                }
            }
        }
        if (full) {
        // Register accepted connections.
        if (!server.solo()) loop.mutex.lock();
        std.mem.swap(std.ArrayList(*Conn), fresh, &loop.fresh);
        if (!server.solo()) loop.mutex.unlock();
        for (fresh.items) |conn| {
            var ev: std.c.epoll_event = .{ .events = EPOLLIN, .data = .{ .ptr = @intFromPtr(conn) } };
            if (std.c.epoll_ctl(loop.epfd, 1, conn.stream.socket.handle, &ev) == 0) {
                conn.loop_index = @intCast(loop.conns.items.len);
                loop.conns.append(galloc, conn) catch {
                    conn.setLoop(null);
                    conn.releaseRef();
                    continue;
                };
                if (conn.last_active_ms < loop.earliest_ms) loop.earliest_ms = conn.last_active_ms;
                // Data may already be queued (TCP_DEFER_ACCEPT).
                loopReadable(loop, conn);
                if (conn.loopPtr() == loop and conn.out_off >= conn.out.items.len and
                    (conn.dead or (conn.close_after and conn.waiting == null and conn.stream_item == null)))
                    loopDestroy(loop, conn);
            } else {
                conn.setLoop(null);
                conn.releaseRef();
            }
        }
        fresh.clearRetainingCapacity();
        // JS completions.
        if (!server.solo()) loop.mutex.lock();
        std.mem.swap(std.ArrayList(*Conn), done, &loop.done);
        if (!server.solo()) loop.mutex.unlock();
        for (done.items) |conn| {
            conn.done_queued.store(false, .release);
            if (conn.loopPtr() == loop) {
                loopHandleDone(loop, conn);
                if (conn.loopPtr() == loop and !conn.dead) loopProcess(loop, conn);
                if (conn.loopPtr() == loop and conn.dead and conn.out_off >= conn.out.items.len)
                    loopDestroy(loop, conn);
            }
            conn.releaseRef(); // queue ref
        }
        done.clearRetainingCapacity();
        }
        if (n > 0) {
            for (events[0..@intCast(n)]) |ev| {
                if (ev.data.ptr == 0) {
                    var buf: [64]u8 = undefined;
                    _ = std.c.read(loop.wake_fd, &buf, buf.len);
                    continue;
                }
                if (ev.data.ptr == 1) {
                    // Accept drain: register + serve inline.
                    var accepted: u32 = 0;
                    while (accepted < 512) : (accepted += 1) {
                        const stream = acceptStream(server, true) orelse break;
                        const conn = acquireConn(server, stream) orelse {
                            stream.close(server.io);
                            continue;
                        };
                        _ = server.active_conns.fetchAdd(1, .monotonic);
                        // Single-thread: force-stop walks loop.conns
                        // directly, so the fd->stream hashmap (lock +
                        // put per accept, remove per destroy) is only
                        // for the multi-thread lanes.
                        if (!server.single_thread) {
                            server.streams_mutex.lock();
                            if (server.conn_streams.put(galloc, conn.fd(), conn.stream)) {
                                conn.streams_tracked = true;
                            } else |_| {}
                            server.streams_mutex.unlock();
                        }
                        conn.registered = true; // peer lazy
                        conn.last_active_ms = serverNowMs(server);
                        // TCP_NODELAY set on the listen socket is
                        // inherited by accepts on Linux (verified);
                        // no per-accept setsockopt.
                        conn.setLoop(loop);
                        var cev: std.c.epoll_event = .{ .events = EPOLLIN, .data = .{ .ptr = @intFromPtr(conn) } };
                        if (std.c.epoll_ctl(loop.epfd, 1, conn.stream.socket.handle, &cev) == 0) {
                            conn.loop_index = @intCast(loop.conns.items.len);
                            loop.conns.append(galloc, conn) catch {
                                conn.setLoop(null);
                                conn.releaseRef();
                                continue;
                            };
                            if (conn.last_active_ms < loop.earliest_ms) loop.earliest_ms = conn.last_active_ms;
                            loopReadable(loop, conn);
                            if (conn.loopPtr() == loop and conn.dead) loopDestroy(loop, conn);
                        } else {
                            conn.setLoop(null);
                            conn.releaseRef();
                        }
                    }
                    continue;
                }
                const conn: *Conn = @ptrFromInt(ev.data.ptr);
                if (conn.loopPtr() != loop) continue;
                if (ev.events & EPOLLOUT != 0) {
                    if (loopFlushOut(loop, conn)) {
                        if (conn.stream_item != null) loopPumpStream(loop, conn);
                        if (conn.out_off < conn.out.items.len) _ = loopFlushOut(loop, conn);
                        // Stream just finished with pipelined bytes
                        // already in rbuf: no EPOLLIN will fire for
                        // bytes the kernel no longer holds.
                        if (conn.loopPtr() == loop and !conn.dead and
                            conn.stream_item == null and conn.waiting == null and
                            conn.rstart < conn.rend)
                            loopProcess(loop, conn);
                    }
                }
                if (conn.loopPtr() == loop and !conn.dead and ev.events & (EPOLLIN | EPOLLRDHUP | EPOLLHUP | EPOLLERR) != 0) {
                    loopReadable(loop, conn);
                }
                if (conn.loopPtr() == loop and conn.dead and conn.out_off >= conn.out.items.len) {
                    loopDestroy(loop, conn);
                } else if (conn.loopPtr() == loop and conn.close_after and conn.waiting == null and
                    conn.stream_item == null and conn.out_off >= conn.out.items.len)
                {
                    loopDestroy(loop, conn);
                }
            }
        }
        if (!full) return epoll_n;
        flushLoopPending(loop);
        // Idle expiry, gated on earliest deadline.
        const now = std.Io.Clock.real.now(server.io).toMilliseconds();
        server.coarse_ms.store(now, .monotonic);
        if ((now - loop.earliest_ms > @as(i64, @intCast(server.idle_ms))) or
            (now - loop.earliest_ms > 500 and now - loop.last_scan_ms > 250))
        {
            loop.last_scan_ms = now;
            loop.earliest_ms = std.math.maxInt(i64);
            var i: usize = 0;
            while (i < loop.conns.items.len) {
                const conn = loop.conns.items[i];
                if (conn.waiting != null and conn.waiting.?.resp_state.load(.acquire) != 0) {
                    loopHandleDone(loop, conn);
                    if (conn.loopPtr() == loop and !conn.dead) loopProcess(loop, conn);
                }
                if (conn.loopPtr() != loop) continue;
                if (conn.dead and conn.out_off >= conn.out.items.len) {
                    loopDestroy(loop, conn); // finished during scan: now, not at idle expiry
                } else if ((conn.waiting == null or conn.dead) and conn.stream_item == null and
                    now - conn.last_active_ms > @as(i64, @intCast(server.idle_ms)))
                {
                    loopDestroy(loop, conn); // swap-removes at i
                } else {
                    // Idle trim tiers (see idleTrimWanted): huge
                    // buffers at 500ms for RSS, >=8KiB at 2s, all
                    // at 10s. Small retained buffers survive short
                    // keep-alive gaps without realloc churn.
                    const idle_for = now - conn.last_active_ms;
                    if (conn.waiting == null and conn.stream_item == null and
                        idle_for > 500)
                    {
                        if (conn.out.capacity > 0 and conn.out_off >= conn.out.items.len and
                            idleTrimWanted(conn.out.capacity, idle_for))
                        {
                            conn.out.clearAndFree(galloc);
                            conn.out_off = 0;
                        }
                        if (conn.head_acc.capacity > 0 and idleTrimWanted(conn.head_acc.capacity, idle_for))
                            conn.head_acc.clearAndFree(galloc);
                        if (conn.render_buf.capacity > 0 and idleTrimWanted(conn.render_buf.capacity, idle_for))
                            conn.render_buf.clearAndFree(galloc);
                        if (conn.key_buf.capacity > 0 and idleTrimWanted(conn.key_buf.capacity, idle_for))
                            conn.key_buf.clearAndFree(galloc);
                        if (conn.pc_head.capacity > 0 and idleTrimWanted(conn.pc_head.capacity, idle_for))
                            conn.pc_head.clearAndFree(galloc);
                        if (conn.rbuf.ptr != &conn.rbuf_storage and conn.rstart >= conn.rend and
                            idleTrimWanted(conn.rbuf.len, idle_for))
                        {
                            galloc.free(conn.rbuf);
                            conn.rbuf = &conn.rbuf_storage;
                            conn.rstart = 0;
                            conn.rend = 0;
                        }
                    }
                    if (conn.last_active_ms < loop.earliest_ms) loop.earliest_ms = conn.last_active_ms;
                    i += 1;
                }
            }
        }
        flushLoopPending(loop);
        loop.flushReleaseLocal();
        flushServed();
        // Return freed heap pages to the OS after load bursts so
        // RSS tracks live connections, not the historical peak.
        // Idle iterations only: trimming mid-load walks the heap
        // and munmaps pages the next burst re-faults, which lands
        // directly in p99. Idle epoll timeouts still trim ~1/s.
        if (epoll_n > 0) loop.last_event_ms = now;
        // Trim only after >=2s of quiet: trimming in a brief
        // lull munmaps pages the next burst re-faults (p99).
        if (epoll_n <= 0 and now - loop.last_event_ms >= 2000 and
            now - loop.last_trim_ms >= 2000)
        {
            loop.last_trim_ms = now;
            loop.trimIdle();
            if (builtin.abi == .gnu) _ = malloc_trim(0);
        }
    }
    return epoll_n;
}

fn loopMain(loop: *Loop) void {
    // loopInit ran synchronously in yatta_server_start so a
    // failed loop is never counted; keep the guard for safety.
    if (loop.epfd < 0 and !loopInit(loop)) return;
    const server = loop.server;
    while (!server.stopping.load(.acquire)) {
        _ = loopIteration(loop, 250_000, true);
    }
    // Stopping: destroy everything we own; drain queues.
    while (loop.conns.items.len > 0) {
        loopDestroy(loop, loop.conns.items[loop.conns.items.len - 1]);
    }
    loop.mutex.lock();
    const rest_fresh = loop.fresh;
    loop.fresh = .empty;
    const rest_done = loop.done;
    loop.done = .empty;
    loop.mutex.unlock();
    for (rest_fresh.items) |conn| {
        conn.setLoop(null);
        conn.releaseRef();
    }
    for (rest_done.items) |conn| conn.releaseRef();
    // Drain item caches/queues: slots returned, structs parked.
    while (loop.item_cache_len > 0) {
        loop.item_cache_len -= 1;
        const item = loop.item_cache[loop.item_cache_len].?;
        loop.item_cache[loop.item_cache_len] = null;
        server.recycleItemActual(item);
    }
    // pending_local items were conn.waiting items already
    // aborted/released by the loopDestroy sweep: no second
    // release (double-recycle).
    loop.pending_local.clearRetainingCapacity();
    loop.flushReleaseLocal();
    if (loop.epfd >= 0) {
        if (builtin.os.tag == .linux) _ = std.c.close(loop.epfd);
        loop.epfd = -1;
    }
    if (loop.wake_fd >= 0) {
        if (builtin.os.tag == .linux) _ = std.c.close(loop.wake_fd);
        loop.wake_fd = -1;
    }
}

fn registerIdle(server: *Server, conn: *Conn) bool {
    if (builtin.os.tag != .linux) return false;
    if (server.epoll_fd.load(.acquire) < 0) {
        // Lazy io thread: pure loop-lane servers never register
        // idle conns, so spawning it at start was a wasted thread.
        // First worker-lane idle registration starts it; wait
        // briefly for its epoll fd, else close instead of idle.
        if (server.io_started.cmpxchgStrong(0, 1, .acq_rel, .monotonic) == null) {
            if (std.Thread.spawn(.{ .stack_size = 256 * 1024 }, ioMain, .{server})) |t| {
                t.detach();
            } else |_| {
                server.io_started.store(0, .release);
                return false;
            }
        }
        var spins: u32 = 0;
        while (server.epoll_fd.load(.acquire) < 0 and spins < 100000) : (spins += 1) {
            std.Thread.yield() catch {};
            // ioMain failed and reset: try spawning again.
            if (server.io_started.load(.acquire) == 0 and
                server.io_started.cmpxchgStrong(0, 1, .acq_rel, .monotonic) == null)
            {
                if (std.Thread.spawn(.{ .stack_size = 256 * 1024 }, ioMain, .{server})) |t| {
                    t.detach();
                } else |_| {
                    server.io_started.store(0, .release);
                    return false;
                }
            }
        }
        if (server.epoll_fd.load(.acquire) < 0) return false;
    }
    // Bounded idle set: past the cap the connection closes instead
    // of growing epoll/RAM without limit (backpressure).
    if (server.idle_total.load(.monotonic) >= max_idle_conns) {
        _ = server.rejected.fetchAdd(1, .monotonic);
        return false;
    }
    _ = server.idle_total.fetchAdd(1, .monotonic);
    conn.last_active_ms = std.Io.Clock.real.now(server.io).toMilliseconds();
    server.idle_mutex.lock();
    // Stopping check under the same mutex ioMain drains with:
    // either the drain sees this conn, or stopping is already
    // set and we refuse — never an orphan in a dead queue.
    if (server.stopping.load(.acquire)) {
        server.idle_mutex.unlock();
        _ = server.idle_total.fetchSub(1, .monotonic);
        return false;
    }
    server.idle_queue.append(galloc, conn) catch {
        server.idle_mutex.unlock();
        _ = server.idle_total.fetchSub(1, .monotonic);
        return false;
    };
    server.idle_mutex.unlock();
    const wfd = server.idle_wake_fd.load(.acquire);
    if (wfd >= 0) {
        const one: u64 = 1;
        _ = std.c.write(wfd, @ptrCast(&one), 8);
    }
    return true;
}

/// Epoll thread owning idle keep-alive connections (Linux). Workers
/// only touch a connection while a request is actually in flight, so
/// thousands of idle sockets cost no threads. TLS stays worker-bound.
fn ioMain(server: *Server) void {
    if (builtin.os.tag != .linux) return;
    const epfd = std.c.epoll_create1(0);
    if (epfd < 0) {
        server.io_started.store(0, .release); // retry next register
        return;
    }
    const wake = std.c.eventfd(0, 0);
    if (wake < 0) {
        if (builtin.os.tag == .linux) _ = std.c.close(epfd);
        server.io_started.store(0, .release);
        return;
    }
    server.epoll_fd.store(epfd, .release);
    server.idle_wake_fd.store(wake, .release);
    var wake_ev: std.c.epoll_event = .{ .events = 0x001, .data = .{ .ptr = 0 } };
    _ = std.c.epoll_ctl(epfd, 1, wake, &wake_ev); // EPOLL_CTL_ADD
    var idle_list: std.ArrayList(*Conn) = .empty;
    defer idle_list.deinit(galloc);
    var last_trim_scan_ms: i64 = 0;
    var fresh: std.ArrayList(*Conn) = .empty;
    defer fresh.deinit(galloc);
    var earliest_idle_ms: i64 = std.math.maxInt(i64);
    var events: [256]std.c.epoll_event = undefined;
    while (!server.stopping.load(.acquire)) {
        const n = std.c.epoll_wait(epfd, &events, events.len, 250);
        // Register newly-idle connections. Swap lists so capacity
        // is retained (was: deinit + regrow every loop iteration).
        server.idle_mutex.lock();
        std.mem.swap(std.ArrayList(*Conn), &fresh, &server.idle_queue);
        server.idle_mutex.unlock();
        for (fresh.items) |conn| {
            var ev: std.c.epoll_event = .{ .events = 0x001 | 0x2000, .data = .{ .ptr = @intFromPtr(conn) } };
            if (std.c.epoll_ctl(epfd, 1, conn.stream.socket.handle, &ev) == 0) {
                conn.idle_index = @intCast(idle_list.items.len);
                idle_list.append(galloc, conn) catch {
                    _ = server.idle_total.fetchSub(1, .monotonic);
                    conn.releaseRef();
                    continue;
                };
                if (conn.last_active_ms < earliest_idle_ms) earliest_idle_ms = conn.last_active_ms;
            } else {
                _ = server.idle_total.fetchSub(1, .monotonic);
                conn.releaseRef();
            }
        }
        fresh.clearRetainingCapacity();
        if (n > 0) {
            // Batch: one conn lock + one futex wake for all ready
            // connections (was: lock+wake per connection), and O(1)
            // idle removal via the stored index (was: linear scan).
            var ready: [256]*Conn = undefined;
            var n_ready: usize = 0;
            for (events[0..@intCast(n)]) |ev| {
                if (ev.data.ptr == 0) {
                    var buf: [8]u8 = undefined;
                    _ = std.c.read(wake, &buf, 8);
                    continue;
                }
                const conn: *Conn = @ptrFromInt(ev.data.ptr);
                _ = std.c.epoll_ctl(epfd, 2, conn.stream.socket.handle, null); // DEL
                if (conn.idle_index >= 0) {
                    const idx: usize = @intCast(conn.idle_index);
                    const moved = idle_list.items[idle_list.items.len - 1];
                    _ = idle_list.swapRemove(idx);
                    moved.idle_index = @intCast(idx);
                    conn.idle_index = -1;
                }
                _ = server.idle_total.fetchSub(1, .monotonic);
                ready[n_ready] = conn;
                n_ready += 1;
            }
            if (n_ready > 0) {
                var pushed: u32 = 0;
                server.conn_mutex.lock();
                for (ready[0..n_ready]) |conn| {
                    if (server.conn_queue.push(conn)) {
                        pushed += 1;
                    } else {
                        _ = server.rejected.fetchAdd(1, .monotonic);
                        conn.releaseRef();
                    }
                }
                server.conn_mutex.unlock();
                if (pushed > 0) {
                    const waiting = server.conn_waiting.fetchAdd(pushed, .monotonic) + pushed;
                    server.maybeSpawnWorkers(waiting);
                    _ = server.conn_epoch.fetchAdd(1, .release);
                    server.io.futexWake(u32, &server.conn_epoch.v.raw, pushed);
                }
            }
        }
        const now = std.Io.Clock.real.now(server.io).toMilliseconds();
        // Idle trim tiers for worker-lane buffers (retained 8KiB
        // rbuf, render/key/head scratch): same policy as the loop
        // lane, scanned at most 1/s and only when some conn has
        // been idle past the first tier.
        if (idle_list.items.len > 0 and now - earliest_idle_ms > 500 and now - last_trim_scan_ms > 1000) {
            last_trim_scan_ms = now;
            for (idle_list.items) |conn| {
                const idle_for = now - conn.last_active_ms;
                if (idle_for <= 500) continue;
                if (conn.rbuf.ptr != &conn.rbuf_storage and conn.rstart >= conn.rend and
                    idleTrimWanted(conn.rbuf.len, idle_for))
                {
                    galloc.free(conn.rbuf);
                    conn.rbuf = &conn.rbuf_storage;
                    conn.rstart = 0;
                    conn.rend = 0;
                }
                if (conn.head_acc.capacity > 0 and idleTrimWanted(conn.head_acc.capacity, idle_for))
                    conn.head_acc.clearAndFree(galloc);
                if (conn.render_buf.capacity > 0 and idleTrimWanted(conn.render_buf.capacity, idle_for))
                    conn.render_buf.clearAndFree(galloc);
                if (conn.key_buf.capacity > 0 and idleTrimWanted(conn.key_buf.capacity, idle_for))
                    conn.key_buf.clearAndFree(galloc);
                if (conn.pc_head.capacity > 0 and idleTrimWanted(conn.pc_head.capacity, idle_for))
                    conn.pc_head.clearAndFree(galloc);
                if (conn.out.capacity > 0 and conn.out_off >= conn.out.items.len and
                    idleTrimWanted(conn.out.capacity, idle_for))
                {
                    conn.out.clearAndFree(galloc);
                    conn.out_off = 0;
                }
            }
        }
        // Idle expiry, gated on the earliest deadline: no O(n) scan
        // of thousands of idle sockets every 250ms when none can
        // possibly have expired yet.
        if (now - earliest_idle_ms > @as(i64, @intCast(server.idle_ms))) {
            earliest_idle_ms = std.math.maxInt(i64);
            var i: usize = 0;
            while (i < idle_list.items.len) {
                const conn = idle_list.items[i];
                if (now - conn.last_active_ms > @as(i64, @intCast(server.idle_ms))) {
                    _ = std.c.epoll_ctl(epfd, 2, conn.stream.socket.handle, null);
                    const moved = idle_list.items[idle_list.items.len - 1];
                    _ = idle_list.swapRemove(i);
                    moved.idle_index = @intCast(i);
                    _ = server.idle_total.fetchSub(1, .monotonic);
                    conn.releaseRef();
                } else {
                    if (conn.last_active_ms < earliest_idle_ms) earliest_idle_ms = conn.last_active_ms;
                    i += 1;
                }
            }
        }
    }
    for (idle_list.items) |conn| conn.releaseRef();
    server.idle_mutex.lock();
    const rest = server.idle_queue;
    server.idle_queue = .empty;
    server.idle_mutex.unlock();
    for (rest.items) |conn| conn.releaseRef();
    if (builtin.os.tag == .linux) _ = std.c.close(epfd);
    if (builtin.os.tag == .linux) _ = std.c.close(wake);
    server.epoll_fd.store(-1, .release);
    server.idle_wake_fd.store(-1, .release);
}

fn acceptorMain(server: *Server) void {
    while (!server.stopping.load(.acquire)) {
        if (comptime !is_windows) {
            var pfd = [1]std.posix.pollfd{.{
                .fd = server.listen.socket.handle,
                .events = std.posix.POLL.IN,
                .revents = 0,
            }};
            const ready = std.posix.poll(&pfd, 250) catch 0;
            if (ready == 0) continue;
            if (pfd[0].revents & std.posix.POLL.IN == 0) continue;
        }
        // Batched accept drain (io_uring multishot-accept idea on
        // the epoll lane): one wakeup accepts everything already
        // queued, one lock enqueues the batch, one futex wake
        // releases that many workers.
        var batch: [256]*Conn = undefined;
        var n_batch: usize = 0;
        while (n_batch < batch.len) {
            // Listen socket is nonblocking on Linux: accept until
            // EAGAIN instead of a poll(0) syscall per connection.
            const stream = acceptStream(server, server.loop_count > 0) orelse break;
            // TCP_NODELAY + clamped buffers are set once on the
            // listen socket and inherited by accepted sockets
            // (verified on Linux): 3 setsockopt syscalls per
            // connection saved.
            const conn = acquireConn(server, stream) orelse {
                stream.close(server.io);
                continue;
            };
            batch[n_batch] = conn;
            n_batch += 1;
            // Non-Linux listen sockets stay blocking: one accept
            // per batch, never block holding accepted conns.
            if (builtin.os.tag != .linux) break;
        }
        if (n_batch == 0) {
            if (server.stopping.load(.acquire)) break;
            server.io.sleep(.fromMilliseconds(5), .awake) catch {};
            continue;
        }
        loop_lane: {
            if (builtin.os.tag != .linux) break :loop_lane;
            if (server.loop_count == 0) break :loop_lane;
            // Epoll-loop lane: register + assign round-robin. The
            // loop thread owns the connection from here.
            for (batch[0..n_batch]) |conn| {
                _ = server.active_conns.fetchAdd(1, .monotonic);
                server.streams_mutex.lock();
                if (server.conn_streams.put(galloc, conn.fd(), conn.stream)) {
                    conn.streams_tracked = true;
                } else |_| {}
                server.streams_mutex.unlock();
                conn.registered = true; // peer lazy
                conn.last_active_ms = serverNowMs(server);
                // TCP_NODELAY inherited from listen socket (Linux).
                const li = server.loop_rr.fetchAdd(1, .monotonic) % server.loop_count;
                const loop = server.loops[li].?;
                conn.setLoop(loop);
                loop.mutex.lock();
                const fresh_was_empty = loop.fresh.items.len == 0;
                loop.fresh.append(galloc, conn) catch {
                    loop.mutex.unlock();
                    conn.setLoop(null);
                    conn.releaseRef();
                    continue;
                };
                loop.mutex.unlock();
                // Wake only on 0->1 (same argument as queueDone):
                // a 256-conn accept batch was 256 eventfd writes.
                if (fresh_was_empty) loop.wake();
            }
            continue;
        }
        server.conn_mutex.lock();
        var accepted: usize = 0;
        for (batch[0..n_batch]) |conn| {
            if (!server.conn_queue.push(conn)) {
                _ = server.rejected.fetchAdd(1, .monotonic);
                conn.releaseRef(); // destroyConn closes + pools
                continue;
            }
            accepted += 1;
        }
        server.conn_mutex.unlock();
        if (accepted > 0) {
            const waiting = server.conn_waiting.fetchAdd(@intCast(accepted), .monotonic) + @as(u32, @intCast(accepted));
            server.maybeSpawnWorkers(waiting);
            _ = server.conn_epoch.fetchAdd(1, .release);
            server.io.futexWake(u32, &server.conn_epoch.v.raw, @intCast(accepted));
        }
    }
    // Wake every worker so they can see stopping and exit.
    _ = server.conn_epoch.fetchAdd(1, .release);
    server.io.futexWake(u32, &server.conn_epoch.v.raw, std.math.maxInt(u32));
    _ = server.pending_epoch.fetchAdd(1, .release);
    server.io.futexWake(u32, &server.pending_epoch.v.raw, std.math.maxInt(u32));
}

fn workerMain(server: *Server) void {
    // Counted idle at spawn (eager preset / lazy reservation).
    var counted_idle = true;
    while (!server.stopping.load(.acquire)) {
        server.conn_mutex.lock();
        if (server.conn_queue.pop()) |conn| {
            _ = server.conn_waiting.fetchSub(1, .monotonic);
            server.conn_mutex.unlock();
            if (counted_idle) {
                _ = server.workers_idle.fetchSub(1, .monotonic);
                counted_idle = false;
            }
            handleConn(server, conn);
            flushServed();
            continue;
        }
        const epoch = server.conn_epoch.load(.acquire);
        server.conn_mutex.unlock();
        if (!counted_idle) {
            _ = server.workers_idle.fetchAdd(1, .monotonic);
            counted_idle = true;
        }
        if (server.stopping.load(.acquire)) break;
        server.io.futexWaitUncancelable(u32, &server.conn_epoch.v.raw, epoch);
    }
    if (counted_idle) _ = server.workers_idle.fetchSub(1, .monotonic);
}

// --- server FFI exports ------------------------------------------------

extern "c" fn socket(domain: c_int, sock_type: c_int, protocol: c_int) c_int;

/// Listen socket with SO_REUSEADDR always (TIME_WAIT restart) and
/// SO_REUSEPORT only when asked. std ListenOptions.reuse_address
/// sets both together, which would silently share the port by
/// default. POSIX manual socket; Windows keeps the std path
/// (REUSEADDR there has sharing semantics).
fn listenSocket(io: std.Io, addr: std.Io.net.IpAddress, reuse_port: bool) ?std.Io.net.Server {
    if (comptime is_windows) {
        return addr.listen(io, .{
            .reuse_address = reuse_port,
            .kernel_backlog = 65535,
        }) catch null;
    }
    const is_mac = builtin.os.tag == .macos or builtin.os.tag == .ios;
    const af_inet: c_int = 2;
    const af_inet6: c_int = if (is_mac) 30 else 10;
    const family: c_int = switch (addr) {
        .ip4 => af_inet,
        .ip6 => af_inet6,
    };
    // Scoped IPv6 needs std's interface handling; fall back.
    if (addr == .ip6 and addr.ip6.interface.index != 0) {
        return addr.listen(io, .{
            .reuse_address = reuse_port,
            .kernel_backlog = 65535,
        }) catch null;
    }
    const fd = socket(family, 1, 0); // SOCK_STREAM
    if (fd < 0) return null;
    var fd_open = true;
    defer if (fd_open) { _ = std.c.close(fd); };
    const fd_flags = std.c.fcntl(fd, 1, @as(c_int, 0)); // F_GETFD
    if (fd_flags >= 0) _ = std.c.fcntl(fd, 2, fd_flags | 1); // FD_CLOEXEC
    const sol_socket: c_int = if (is_mac) 0xffff else 1;
    const so_reuseaddr: u32 = if (is_mac) 4 else 2;
    const so_reuseport: u32 = if (is_mac) 512 else 15;
    const one: c_int = 1;
    _ = std.c.setsockopt(fd, sol_socket, so_reuseaddr, &one, @sizeOf(c_int));
    if (reuse_port)
        _ = std.c.setsockopt(fd, sol_socket, so_reuseport, &one, @sizeOf(c_int));
    var storage: [128]u8 align(8) = @splat(0);
    var addr_len: std.c.socklen_t = 0;
    switch (addr) {
        .ip4 => |a| {
            if (is_mac) {
                storage[0] = 16;
                storage[1] = @intCast(af_inet);
            } else {
                std.mem.writeInt(u16, storage[0..2], @intCast(af_inet), builtin.cpu.arch.endian());
            }
            std.mem.writeInt(u16, storage[2..4], a.port, .big);
            @memcpy(storage[4..8], &a.bytes);
            addr_len = 16;
        },
        .ip6 => |a| {
            if (is_mac) {
                storage[0] = 28;
                storage[1] = @intCast(af_inet6);
            } else {
                std.mem.writeInt(u16, storage[0..2], @intCast(af_inet6), builtin.cpu.arch.endian());
            }
            std.mem.writeInt(u16, storage[2..4], a.port, .big);
            std.mem.writeInt(u32, storage[4..8], a.flow, .big);
            @memcpy(storage[8..24], &a.bytes);
            std.mem.writeInt(u32, storage[24..28], a.interface.index, builtin.cpu.arch.endian());
            addr_len = 28;
        },
    }
    if (std.c.bind(fd, @ptrCast(&storage), addr_len) != 0) return null;
    if (std.c.listen(fd, 65535) != 0) return null;
    var bound: [128]u8 align(8) = @splat(0);
    var bound_len: std.c.socklen_t = bound.len;
    var out_addr = addr;
    if (std.c.getsockname(fd, @ptrCast(&bound), &bound_len) == 0) {
        out_addr.setPort(std.mem.readInt(u16, bound[2..4], .big));
    }
    fd_open = false;
    return .{ .socket = .{ .handle = fd, .address = out_addr }, .options = {} };
}

/// Start native server. Returns handle >0, or negative:
/// -1 bad args, -2 bind/listen failed, -3 TLS key unsupported (RSA),
/// -4 TLS cert/key parse failed, -5 too many servers.
pub export fn yatta_server_start(
    host: ?[*]const u8,
    host_len: usize,
    port: u16,
    workers: u32,
    max_body: usize,
    idle_ms: u32,
    cert_pem: ?[*]const u8,
    cert_len: usize,
    key_pem: ?[*]const u8,
    key_len: usize,
    reuse_port: u32, // bit0 SO_REUSEPORT, bit1 force loop threads
    out_port: ?*u16,
) i64 {
    if (builtin.os.tag == .linux and builtin.abi == .gnu) {
        // RSS discipline: trim/mmap thresholds low so burst
        // allocations return to the OS instead of sitting in the
        // heap high-water mark. M_TRIM_THRESHOLD=-1,
        // M_MMAP_THRESHOLD=-3. glibc-only symbols (musl has no
        // mallopt/malloc_trim: referencing them broke musl
        // links). No M_ARENA_MAX: capping arenas serializes
        // malloc process-wide for the host app too.
        // Process-wide by nature; YATTA_NATIVE_MALLOPT=0 opts out.
        const mallopt_env = std.c.getenv("YATTA_NATIVE_MALLOPT");
        const mallopt_off = if (mallopt_env) |v|
            std.mem.eql(u8, std.mem.span(v), "0")
        else
            false;
        if (!mallopt_off) {
            _ = mallopt(-1, 64 * 1024);
            _ = mallopt(-3, 64 * 1024);
        }
    }
    if (host_len == 0 or host == null) return -1;
    if ((cert_len == 0) != (key_len == 0)) return -1;
    // Reserve the registry slot FIRST: registry-full used to
    // return -5 after binding, leaking the listening socket
    // (port stayed bound) plus server/TLS allocations.
    var handle: i64 = -5;
    {
        registry_mutex.lock();
        defer registry_mutex.unlock();
        const slots = registry();
        for (0..slots.len) |i| {
            if (slots[i] == 0) {
                slots[i] = 1; // sentinel; getServer treats as empty
                // Atomic: getServer reads gens with atomicLoad; a
                // plain compound store races and can transiently
                // publish gen 0 on wrap.
                const prev_gen = @atomicLoad(u32, &registry_gens[i], .monotonic);
                const next_gen: u32 = if (prev_gen +% 1 == 0) 1 else prev_gen +% 1;
                @atomicStore(u32, &registry_gens[i], next_gen, .release);
                handle = @intCast((@as(u64, next_gen) << 8) | (i + 1));
                break;
            }
        }
    }
    if (handle < 0) return -5;
    var published = false;
    defer if (!published) {
        registry_mutex.lock();
        defer registry_mutex.unlock();
        const slot = &registry()[handleSlot(handle).?];
        if (slot.* == 1) slot.* = 0;
    };
    var tls_cfg: ?*TlsConfig = null;
    if (cert_len > 0) {
        tls_cfg = parseTlsConfig(cert_pem.?[0..cert_len], key_pem.?[0..key_len]) catch |err| {
            return if (err == error.UnsupportedKey) -3 else -4;
        };
    }
    const server = galloc.create(Server) catch {
        if (tls_cfg) |cfg| freeTlsConfig(cfg);
        return -2;
    };
    server.threaded = std.Io.Threaded.init(galloc, .{ .async_limit = .nothing });
    server.io = server.threaded.io();
    const addr = std.Io.net.IpAddress.resolve(server.io, host.?[0..host_len], port) catch {
        if (tls_cfg) |cfg| freeTlsConfig(cfg);
        galloc.destroy(server);
        return -2;
    };
    // SO_REUSEADDR always, SO_REUSEPORT only when asked (cluster
    // workers): a second process on the same port still fails
    // loudly with EADDRINUSE instead of silently sharing it.
    server.listen = listenSocket(server.io, addr, reuse_port & 1 != 0) orelse {
        if (tls_cfg) |cfg| freeTlsConfig(cfg);
        galloc.destroy(server);
        return -2;
    };
    server.port = server.listen.socket.address.getPort();
    if (builtin.os.tag == .linux) {
        // Wake the acceptor only once request data arrives, and
        // never Nagle-delay small responses (top-$12 entries all
        // set both; constants: TCP_DEFER_ACCEPT=9, TCP_NODELAY=1).
        const one: c_int = 1;
        _ = std.c.setsockopt(server.listen.socket.handle, 6, 9, &one, @sizeOf(c_int));
        // Inherited by accepted sockets: no Nagle delay, clamped
        // buffers so hundreds of thousands of keep-alive sockets
        // fit RAM (16 KiB each way; kernel doubles the value).
        _ = std.c.setsockopt(server.listen.socket.handle, 6, 1, &one, @sizeOf(c_int)); // TCP_NODELAY
        // Socket buffers left to kernel autotuning: the 16 KiB
        // clamp cost throughput/CPU on the big bench (more wakeups
        // per byte); idle-connection RAM is bounded by the idle cap.
        const flags = std.c.fcntl(server.listen.socket.handle, 3, @as(c_int, 0)); // F_GETFL
        if (flags >= 0) _ = std.c.fcntl(server.listen.socket.handle, 4, flags | 0o4000); // F_SETFL|O_NONBLOCK
    }
    server.tls = tls_cfg;
    server.max_body = if (max_body == 0) 10 * 1024 * 1024 else max_body;
    server.idle_ms = if (idle_ms == 0) 255000 else idle_ms;
    server.fast_ptr = .init(0);
    server.fast_mutex = .{};
    server.retired_tables = .empty;
    server.stopping = .init(false);
    server.next_id = .init(1);
    server.active_conns = .init(0);
    server.served = .init(0);
    server.rejected = .init(0);
    server.slot_blocks = @splat(.init(0));
    server.slot_gen_blocks = @splat(.init(0));
    server.slot_free = .empty;
    server.slot_next = 0;
    server.ws_mutex = .{};
    server.ws_map = .empty;
    server.streams_mutex = .{};
    server.conn_streams = .empty;
    server.pending_mutex = .{};
    server.pending = .empty;
    server.pending_spare = .empty;
    server.ptr_ws = .empty;
    server.ptr_ws_mutex = .{};
    server.conn_waiting = .init(0);
    server.pending_epoch = .init(0);
    server.conn_mutex = .{};
    server.conn_queue = .{};
    server.idle_mutex = .{};
    server.idle_queue = .empty;
    server.idle_total = .init(0);
    server.epoll_fd = .init(-1);
    server.idle_wake_fd = .init(-1);
    server.conn_epoch = .init(0);
    server.item_pool_mutex = .{};
    server.item_pool = .empty;
    server.conn_pool_mutex = .{};
    server.conn_pool = .empty;
    server.item_graveyard = .empty;
    server.loops = @splat(null);
    server.loop_count = 0;
    server.single_thread = false;
    server.coarse_ms = .init(0);
    server.io_started = .init(0);
    server.loop_rr = .init(0);
    // Workers fields initialized before any loop thread can
    // accept and call pushConn (lazy worker spawn reads them).
    server.workers_spawned = .init(0);
    server.workers_idle = .init(0);
    server.workers_max = std.math.clamp(workers, 1, 512);
    // Linux plain HTTP: epoll loops own connections (see Loop).
    // Loop count scales with CPUs but leaves room for the JS thread
    // and the client; workers remain for WS/chunked handoffs.
    if (builtin.os.tag == .linux) {
        if (tls_cfg == null) {
            const cpus = std.Thread.getCpuCount() catch 4;
            var want: u32 = @intCast(std.math.clamp(cpus / 4, 1, 8));
            if (std.c.getenv("YATTA_NATIVE_LOOPS")) |v| {
                const parsed = std.fmt.parseInt(u32, std.mem.span(v), 10) catch want;
                want = std.math.clamp(parsed, 0, 8); // 0 = worker lane only
            }
            // Single-thread mode: the JS thread drives loop[0]
            // from poll_wait (Bun-style one loop, no eventfd/futex
            // hops). Default on for plain HTTP; YATTA_NATIVE_SINGLE=0
            // restores loop threads.
            const single_env = std.c.getenv("YATTA_NATIVE_SINGLE");
            const single = reuse_port & 2 == 0 and
                (if (single_env) |v| !std.mem.eql(u8, std.mem.span(v), "0") else true);
            if (single and want > 0) {
                if (galloc.create(Loop)) |loop| {
                    loop.* = .{ .server = server };
                    if (loopInit(loop)) {
                        server.loops[0] = loop;
                        server.loop_count = 1;
                        server.single_thread = true;
                    } else {
                        galloc.destroy(loop);
                    }
                } else |_| {}
            }
            if (builtin.os.tag != .linux or !server.single_thread) {
                var spawned: u32 = 0;
                for (0..want) |i| {
                    const loop = galloc.create(Loop) catch break;
                    loop.* = .{ .server = server };
                    // Init here, not in loopMain: a loop whose
                    // epoll setup failed used to count toward
                    // loop_count anyway, and if every loop died
                    // no acceptor was spawned either (dead server
                    // that still reported started).
                    if (!loopInit(loop)) {
                        galloc.destroy(loop);
                        break;
                    }
                    server.loops[i] = loop;
                    const t = std.Thread.spawn(.{ .stack_size = 512 * 1024 }, loopMain, .{loop}) catch {
                        server.loops[i] = null;
                        if (loop.epfd >= 0) _ = std.c.close(loop.epfd);
                        if (loop.wake_fd >= 0) _ = std.c.close(loop.wake_fd);
                        galloc.destroy(loop);
                        break;
                    };
                    t.detach();
                    spawned += 1;
                }
                server.loop_count = spawned;
            }
        }
    }
    // Respect the requested count up to a sane cap on BOTH
    // lanes (the loop lane used to clamp to 8, so the 9th
    // concurrent WS/chunked conn deadlocked behind 8 workers;
    // HTTPS defaulted to clamp(cpus,2,32) blocking workers).
    // Floor 32: spawn is lazy past the eager count, so the
    // floor costs nothing until long-lived conns queue up.
    server.workers_max = std.math.clamp(workers, 32, 512);
    const n_workers = if (server.loop_count > 0)
        0
    else
        @min(server.workers_max, @max(@as(u32, 2), @min(workers, 32)));
    // Preset before spawning: loop threads are already live
    // and a handoff pushConn must see the eager pool, not 0.
    server.workers_spawned.store(n_workers, .release);
    server.workers_idle.store(n_workers, .release);
    for (0..n_workers) |_| {
        const t = std.Thread.spawn(.{ .stack_size = 1024 * 1024 }, workerMain, .{server}) catch {
            _ = server.workers_spawned.fetchSub(1, .monotonic);
            _ = server.workers_idle.fetchSub(1, .monotonic);
            break;
        };
        t.detach();
    }
    if (server.loop_count == 0) {
        if (std.Thread.spawn(.{ .stack_size = 256 * 1024 }, acceptorMain, .{server})) |t| t.detach() else |_| {}
    }
    // ioMain spawns lazily in registerIdle: pure loop-lane
    // servers never pay for the idle thread.
    {
        registry_mutex.lock();
        defer registry_mutex.unlock();
        registry()[handleSlot(handle).?] = @intFromPtr(server);
    }
    published = true;
    if (out_port) |p| p.* = server.port;
    return handle;
}

/// Stop accepting; force!=0 also drops live connections and aborts
/// in-flight requests. Server struct is leaked (workers may still be
/// unwinding) — bounded by the 16-slot registry.
/// Abort one in-flight item (force stop / queue OOM): claim
/// 0->2 so a racing respond cannot overwrite, end any stream,
/// wake worker + chunk pumps, queue the loop conn for done
/// handling. Caller holds a ref or the owner reference.
fn abortItem(server: *Server, item: *Item) void {
    if (item.kind != .http) return;
    _ = item.resp_state.cmpxchgStrong(0, 2, .acq_rel, .acquire);
    item.chunk_mutex.lock();
    item.chunk_final = true;
    _ = item.chunk_epoch.fetchAdd(1, .release);
    item.chunk_mutex.unlock();
    server.io.futexWake(u32, &item.resp_state.raw, 1);
    server.io.futexWake(u32, &item.chunk_epoch.raw, 1);
    if (item.loop_conn) |conn| {
        if (conn.loopPtr()) |loop| loop.queueDone(conn);
    }
}

pub export fn yatta_server_stop(handle: i64, force: u32) i32 {
    const server = getServer(handle) orelse return -1;
    {
        // Claim: only the stop that zeroes our registry slot
        // tears down; a concurrent second stop is a no-op error.
        registry_mutex.lock();
        defer registry_mutex.unlock();
        const slot = &registry()[handleSlot(handle).?];
        if (slot.* != @intFromPtr(server)) return -1;
        slot.* = 0;
    }
    server.stopping.store(true, .release);
    {
        server.ptr_ws_mutex.lock();
        const held = server.ptr_ws;
        server.ptr_ws = .empty;
        server.ptr_ws_mutex.unlock();
        for (held.items) |item| server.releaseItem(item);
        var held_mut = held;
        held_mut.deinit(galloc);
    }
    _ = server.conn_epoch.fetchAdd(1, .release);
    server.io.futexWake(u32, &server.conn_epoch.v.raw, std.math.maxInt(u32));
    if (builtin.os.tag == .linux) {
        const wfd = server.idle_wake_fd.load(.acquire);
        if (wfd >= 0) {
            const one: u64 = 1;
            _ = std.c.write(wfd, @ptrCast(&one), 8);
        }
        for (server.loops[0..server.loop_count]) |maybe| {
            if (maybe) |loop| loop.wake();
        }
    }
    server.listen.socket.close(server.io);
    if (force == 0) {
        // Wake worker-lane waiters: waitResponse re-checks
        // stopping after a futex wake; without this TLS/chunked
        // worker threads hung forever on graceful stop.
        for (&server.slot_blocks) |*block_cell| {
            const raw = block_cell.load(.acquire);
            if (raw == 0) continue;
            const block: [*]std.atomic.Value(usize) = @ptrFromInt(raw);
            for (block[0..1024]) |*cell| {
                const iraw = cell.load(.acquire);
                if (iraw == 0) continue;
                const item: *Item = @ptrFromInt(iraw);
                if (!item.tryRetain()) continue;
                if (cell.load(.acquire) == iraw)
                    server.io.futexWake(u32, &item.resp_state.raw, 1);
                item.dropRef(server);
            }
        }
    }
    if (force != 0) {
        // Published in-flight items: retain before touching, so
        // recycling cannot race the abort.
        for (&server.slot_blocks) |*block_cell| {
            const raw = block_cell.load(.acquire);
            if (raw == 0) continue;
            const block: [*]std.atomic.Value(usize) = @ptrFromInt(raw);
            for (block[0..1024]) |*cell| {
                const iraw = cell.load(.acquire);
                if (iraw == 0) continue;
                const item: *Item = @ptrFromInt(iraw);
                if (!item.tryRetain()) continue;
                if (cell.load(.acquire) == iraw) abortItem(server, item);
                item.dropRef(server);
            }
        }
        // Pending (not yet polled) items: abort HTTP items and
        // DROP them from the queue — owners (worker/loop conn)
        // release them, and returning them to pending left
        // dangling pointers to recycled items for a later poll.
        // WS events have no owner but this queue: release here.
        const pending_items = takePending(server);
        for (pending_items.items) |item| {
            if (item.kind == .http) {
                abortItem(server, item);
            } else {
                server.releaseItem(item);
            }
        }
        var pending_mut = pending_items;
        pending_mut.deinit(galloc);
        server.streams_mutex.lock();
        var fit = server.conn_streams.valueIterator();
        while (fit.next()) |st| {
            st.shutdown(server.io, .both) catch {};
        }
        server.streams_mutex.unlock();
        for (server.loops[0..server.loop_count]) |maybe| {
            if (maybe) |loop| loop.wake();
        }
    }
    if (server.single_thread) {
        // JS thread owns the loop: no loop thread will clean up,
        // and JS stops polling on stop() — destroy conns and
        // drain item caches on graceful stop too, or every
        // socket/epfd/wake_fd/pooled item leaks per stop.
        if (server.loops[0]) |loop| {
            while (loop.conns.items.len > 0) {
                loopDestroy(loop, loop.conns.items[loop.conns.items.len - 1]);
            }
            for (loop.done.items) |conn| {
                conn.done_queued.store(false, .release);
                conn.releaseRef();
            }
            loop.done.clearRetainingCapacity();
            for (loop.fresh.items) |conn| {
                conn.setLoop(null);
                conn.releaseRef();
            }
            loop.fresh.clearRetainingCapacity();
            // pending_local items are conn.waiting items the
            // loopDestroy sweep above already aborted/released;
            // releasing again here double-recycled them. Any
            // item whose conn is gone was released by its owner.
            loop.pending_local.clearRetainingCapacity();
            while (loop.item_cache_len > 0) {
                loop.item_cache_len -= 1;
                const item = loop.item_cache[loop.item_cache_len].?;
                loop.item_cache[loop.item_cache_len] = null;
                server.recycleItemActual(item);
            }
            loop.flushReleaseLocal();
            if (loop.epfd >= 0) {
                if (builtin.os.tag == .linux) _ = std.c.close(loop.epfd);
                loop.epfd = -1;
            }
            if (loop.wake_fd >= 0) {
                if (builtin.os.tag == .linux) _ = std.c.close(loop.wake_fd);
                loop.wake_fd = -1;
            }
        }
    }
    for (server.loops[0..server.loop_count]) |maybe| {
        if (maybe) |loop| loop.wake();
    }
    // Reclaim fast tables (current + retired). Stopping is set
    // and the registry slot is gone, so no new fast hits or
    // responds can start; a worker mid-hit on the worker lane
    // is the one residual race, bounded to the stop call.
    {
        server.fast_mutex.lock();
        const cur_raw = server.fast_ptr.swap(0, .acq_rel);
        const retired = server.retired_tables;
        server.retired_tables = .empty;
        server.fast_mutex.unlock();
        if (cur_raw != 0) freeFastTable(@ptrFromInt(cur_raw));
        for (retired.items) |t| freeFastTable(t);
        var retired_mut = retired;
        retired_mut.deinit(galloc);
    }
    return 0;
}

/// Swap the pending list out (serialize/describe without the lock,
/// so workers enqueueing/responding never wait on our work) and
/// apply the bounded-pass ordering shared by both poll lanes.
fn takePending(server: *Server) std.ArrayList(*Item) {
    const solo = server.solo();
    if (!solo) server.pending_mutex.lock();
    const items = server.pending;
    server.pending = server.pending_spare;
    server.pending.clearRetainingCapacity();
    server.pending_spare = .empty;
    if (!solo) server.pending_mutex.unlock();
    // FIFO order, bounded by the poll cap (batchTarget). A
    // newest-first reorder under deep backlog was measured and
    // removed: with a bounded poll it starves the oldest items
    // across successive polls and lands directly in p99, while
    // FIFO bounds every wait by queue length / service rate.
    return items;
}

/// Put unconsumed items back in front of anything enqueued
/// meanwhile, merged outside the lock. Was: insertSlice(0) O(n)
/// memmove under the pending spinlock.
fn returnPending(server: *Server, items_in: std.ArrayList(*Item), consumed: usize) void {
    var items = items_in;
    const solo = server.solo();
    const leftover_len = items.items.len - consumed;
    if (leftover_len > 0) {
        std.mem.copyForwards(*Item, items.items[0..leftover_len], items.items[consumed..]);
        items.shrinkRetainingCapacity(leftover_len);
        while (true) {
            if (!solo) server.pending_mutex.lock();
            if (server.pending.items.len == 0) {
                if (server.pending_spare.capacity != 0) server.pending_spare.deinit(galloc);
                server.pending_spare = server.pending;
                server.pending = items;
                if (!solo) server.pending_mutex.unlock();
                break;
            }
            var newer = server.pending;
            server.pending = server.pending_spare;
            server.pending.clearRetainingCapacity();
            server.pending_spare = .empty;
            if (!solo) server.pending_mutex.unlock();
            items.appendSlice(galloc, newer.items) catch {
                // OOM merging: abort the newer items so their
                // workers/conns unblock instead of hanging on a
                // silently dropped queue entry.
                for (newer.items) |item| {
                    if (item.kind == .http) {
                        abortItem(server, item);
                    } else {
                        server.releaseItem(item);
                    }
                }
            };
            newer.clearRetainingCapacity();
            if (!solo) server.pending_mutex.lock();
            if (server.pending_spare.capacity == 0) server.pending_spare = newer else newer.deinit(galloc);
            if (!solo) server.pending_mutex.unlock();
        }
    } else {
        items.clearRetainingCapacity();
        if (!solo) server.pending_mutex.lock();
        if (server.pending_spare.capacity == 0) server.pending_spare = items else items.deinit(galloc);
        if (!solo) server.pending_mutex.unlock();
    }
}

/// Drain pending items into `out`. Format: u32 count, then per item
/// kind u8, flags u8, id u64, a/b/c/head/body lens u32 each, bytes.
/// Returns bytes written (4 when empty), or -needed when the first
/// item does not fit (JS grows its buffer and retries).
pub export fn yatta_server_poll(handle: i64, out: ?[*]u8, cap: usize) i64 {
    const server = getServer(handle) orelse return -1;
    const o = out orelse return -1;
    if (cap < 4) return -1;
    // Unconditional: worker/TLS lanes have no loopIteration to
    // refresh coarse_ms, and cacheLookup would serve expired
    // entries after idle if empty polls skipped the clock.
    server.coarse_ms.store(std.Io.Clock.real.now(server.io).toMilliseconds(), .monotonic);
    const items = takePending(server);
    var written: usize = 4;
    var count: u32 = 0;
    var consumed: usize = 0;
    // Batch-local dedupe: keep-alive fleets repeat the identical
    // head/target/peer on nearly every item. Omit repeats within
    // this poll batch (flags bit2/3/4, length 0); JS reuses the
    // previous item's parsed values. Self-contained per batch, so
    // handler workers each see a complete first item.
    var prev_a: []u8 = &.{};
    var prev_b: []u8 = &.{};
    var prev_c: []u8 = &.{};
    var prev_head: []u8 = &.{};
    var have_prev = false;
    while (consumed < items.items.len) {
        const item = items.items[consumed];
        const omit_a = have_prev and item.kind == .http and std.mem.eql(u8, item.a, prev_a);
        const omit_b = have_prev and item.kind == .http and std.mem.eql(u8, item.b, prev_b);
        const omit_c = have_prev and item.kind == .http and std.mem.eql(u8, item.c, prev_c);
        const omit_head = have_prev and item.kind == .http and std.mem.eql(u8, item.head, prev_head);
        const need = (32 + (if (omit_a) 0 else item.a.len) + (if (omit_b) 0 else item.b.len) +
            (if (omit_c) 0 else item.c.len) + (if (omit_head) 0 else item.head.len) + item.body.len + 3) & ~@as(usize, 3);
        // Cap the batch at the accumulation target: one epoll
        // iteration can queue 512, and dispatching all of them
        // serializes the tail behind the whole batch in JS.
        if (written + need > cap or count >= batchTarget()) break;
        consumed += 1;
        var p = o[written..];
        p[0] = @intFromEnum(item.kind);
        p[1] = item.flags | (if (omit_head) @as(u8, 4) else 0) |
            (if (omit_b) @as(u8, 8) else 0) | (if (omit_c) @as(u8, 16) else 0) |
            (if (item.kind == .http and item.keep_alive) @as(u8, 32) else 0) |
            (if (omit_a) @as(u8, 64) else 0);
        std.mem.writeInt(u32, p[4..8], @truncate(item.id), .little);
        std.mem.writeInt(u32, p[8..12], @truncate(item.id >> 32), .little);
        std.mem.writeInt(u32, p[12..16], @intCast(if (omit_a) 0 else item.a.len), .little);
        std.mem.writeInt(u32, p[16..20], @intCast(if (omit_b) 0 else item.b.len), .little);
        std.mem.writeInt(u32, p[20..24], @intCast(if (omit_c) 0 else item.c.len), .little);
        std.mem.writeInt(u32, p[24..28], @intCast(if (omit_head) 0 else item.head.len), .little);
        std.mem.writeInt(u32, p[28..32], @intCast(item.body.len), .little);
        var off: usize = 32;
        if (!omit_a) {
            @memcpy(p[off .. off + item.a.len], item.a);
            off += item.a.len;
        }
        if (!omit_b) {
            @memcpy(p[off .. off + item.b.len], item.b);
            off += item.b.len;
        }
        if (!omit_c) {
            @memcpy(p[off .. off + item.c.len], item.c);
            off += item.c.len;
        }
        if (!omit_head) {
            @memcpy(p[off .. off + item.head.len], item.head);
            off += item.head.len;
        }
        @memcpy(p[off .. off + item.body.len], item.body);
        off += item.body.len;
        if (item.kind == .http) {
            prev_a = item.a;
            prev_b = item.b;
            prev_c = item.c;
            prev_head = item.head;
            have_prev = true;
        }
        written += need;
        count += 1;
        if (item.kind != .http) server.releaseItem(item);
        // http items stay alive in inflight until the worker writes.
    }
    const first_need: ?usize = if (consumed < items.items.len)
        4 + items.items[consumed].serializedLen()
    else
        null;
    returnPending(server, items, consumed);
    if (count == 0 and first_need != null) {
        return -@as(i64, @intCast(first_need.?));
    }
    std.mem.writeInt(u32, o[0..4], count, .little);
    return @intCast(written);
}

/// Pointer-dispatch poll (prototype, opt-in): write fixed 96-byte
/// descriptors instead of copying payloads into a poll buffer.
/// Layout: kind u8 @0, flags u8 @1, id u64 @8, then five
/// {ptr u64, len u32, pad u32} slices @16/32/48/64/80 for
/// method/target/peer/head/body. Dedupe flags match the serialized
/// lane (bit2 head, bit3 target, bit4 peer, bit6 method; omitted
/// slices have ptr/len 0). HTTP slices stay valid while the item is
/// inflight (the loop does not read the conn until the response is
/// written); JS copies an unread body at batch end, same contract
/// as the serialized lane. WS items are held in ptr_ws and released
/// at the next pointer poll. Returns descriptor count.
pub export fn yatta_server_poll_ptrs(handle: i64, out: ?[*]u8, cap_desc: usize) i64 {
    const server = getServer(handle) orelse return -1;
    const o = out orelse return -1;
    if (cap_desc == 0) return -1;
    if (!(server.solo() and server.ptr_ws.items.len == 0)) {
        server.ptr_ws_mutex.lock();
        const held = server.ptr_ws;
        server.ptr_ws = .empty;
        server.ptr_ws_mutex.unlock();
        for (held.items) |item| server.releaseItem(item);
        var held_mut = held;
        held_mut.deinit(galloc);
    }
    // Unconditional: worker/TLS lanes have no loopIteration to
    // refresh coarse_ms, and cacheLookup would serve expired
    // entries after idle if empty polls skipped the clock.
    server.coarse_ms.store(std.Io.Clock.real.now(server.io).toMilliseconds(), .monotonic);
    const items = takePending(server);
    const take = @min(@min(items.items.len, cap_desc), batchTarget());
    // JS reconstructs pointers as f64 (lo + hi*2^32): exact
    // only below 2^53. A slice at/above that would become a
    // corrupt pointer in JS — refuse the batch (items stay
    // queued) instead of handing out a wrong address.
    for (items.items[0..take]) |item| {
        for ([_][]u8{ item.a, item.b, item.c, item.head, item.body }) |part| {
            if (part.len > 0 and @intFromPtr(part.ptr) >= (1 << 53)) {
                returnPending(server, items, 0);
                return -2;
            }
        }
    }
    var prev_a: []u8 = &.{};
    var prev_b: []u8 = &.{};
    var prev_c: []u8 = &.{};
    var prev_head: []u8 = &.{};
    var have_prev = false;
    var ws_held: [512]*Item = undefined;
    var ws_held_len: usize = 0;
    for (items.items[0..take], 0..) |item, i| {
        const omit_a = have_prev and item.kind == .http and std.mem.eql(u8, item.a, prev_a);
        const omit_b = have_prev and item.kind == .http and std.mem.eql(u8, item.b, prev_b);
        const omit_c = have_prev and item.kind == .http and std.mem.eql(u8, item.c, prev_c);
        const omit_head = have_prev and item.kind == .http and std.mem.eql(u8, item.head, prev_head);
        const d = o[i * 96 .. i * 96 + 96];
        // Zero pad + omitted slices explicitly: stale descriptor
        // bytes from a previous batch must never be readable.
        @memset(d[2..8], 0);
        d[0] = @intFromEnum(item.kind);
        d[1] = item.flags | (if (omit_head) @as(u8, 4) else 0) |
            (if (omit_b) @as(u8, 8) else 0) | (if (omit_c) @as(u8, 16) else 0) |
            (if (item.kind == .http and item.keep_alive) @as(u8, 32) else 0) |
            (if (omit_a) @as(u8, 64) else 0);
        std.mem.writeInt(u64, d[8..16], item.id, .little);
        const slices = [5][]u8{ item.a, item.b, item.c, item.head, item.body };
        const omits = [5]bool{ omit_a, omit_b, omit_c, omit_head, false };
        for (slices, omits, 0..) |part, omit, slot| {
            const base = 16 + slot * 16;
            @memset(d[base + 12 .. base + 16], 0);
            if (omit or part.len == 0) {
                std.mem.writeInt(u64, d[base..][0..8], 0, .little);
                std.mem.writeInt(u32, d[base + 8 ..][0..4], 0, .little);
                continue;
            }
            std.mem.writeInt(u32, d[base + 8 ..][0..4], @intCast(part.len), .little);
            std.mem.writeInt(u64, d[base..][0..8], @intFromPtr(part.ptr), .little);
        }
        if (item.kind == .http) {
            prev_a = item.a;
            prev_b = item.b;
            prev_c = item.c;
            prev_head = item.head;
            have_prev = true;
        } else {
            ws_held[ws_held_len] = item;
            ws_held_len += 1;
        }
    }
    if (ws_held_len > 0) {
        server.ptr_ws_mutex.lock();
        const appended = blk: {
            server.ptr_ws.appendSlice(galloc, ws_held[0..ws_held_len]) catch break :blk false;
            break :blk true;
        };
        server.ptr_ws_mutex.unlock();
        if (!appended) {
            // OOM holding WS items: release now (JS dispatch of
            // this batch already copied what it needed is NOT
            // guaranteed, but leaking/hanging is worse; bodies
            // were described, handler copies synchronously).
            for (ws_held[0..ws_held_len]) |item| server.releaseItem(item);
        }
    }
    returnPending(server, items, take);
    return @intCast(take);
}

/// Like yatta_server_poll, but waits up to timeout_ms for work via
/// futex instead of JS spin-polling (which burned a core under load).
var batch_target_cached: std.atomic.Value(usize) = .init(0);
var batch_us_cached: std.atomic.Value(u32) = .init(0);
fn batchTarget() usize {
    const cached = batch_target_cached.load(.monotonic);
    if (cached != 0) return cached;
    const v = std.c.getenv("YATTA_NATIVE_BATCH");
    const parsed: usize = if (v) |p| std.fmt.parseInt(usize, std.mem.span(p), 10) catch 256 else 256;
    const clamped = std.math.clamp(parsed, 1, 512);
    batch_target_cached.store(clamped, .monotonic);
    return clamped;
}
fn batchUs() u32 {
    const cached = batch_us_cached.load(.monotonic);
    if (cached != 0) return cached;
    const v = std.c.getenv("YATTA_NATIVE_BATCH_US");
    const parsed: u32 = if (v) |p| std.fmt.parseInt(u32, std.mem.span(p), 10) catch 200 else 200;
    const clamped = std.math.clamp(parsed, 1, 5000);
    batch_us_cached.store(clamped, .monotonic);
    return clamped;
}

/// Pending length without racing worker appends: unlocked only
/// while solo (no worker thread exists yet).
fn pendingLen(server: *Server) usize {
    if (server.solo()) return server.pending.items.len;
    server.pending_mutex.lock();
    defer server.pending_mutex.unlock();
    return server.pending.items.len;
}

fn waitForBatch(server: *Server, timeout_ms: u32) void {
    // Batch accumulation: returning on the first item gave ~4-item
    // batches at c=1000 (37k poll/dispatch/flush cycles per 150k
    // requests). Wait briefly for the batch to fill to 64; the
    // 300us cap bounds added latency at low load.
    // Tunable for bench sweeps; defaults measured on the big bench
    // (128 items / 100us window beat 300us and 0us, median runs).
    const batch_target: usize = batchTarget();
    const batch_us_env: u32 = batchUs();
    var batch_us: u32 = batch_us_env;
    if (builtin.os.tag == .linux and server.single_thread) {
        // Drive epoll on this (JS) thread until a batch is ready
        // or the timeout slice ends; respond() writes inline.
        // Accumulation: the first epoll wave at c=1000 is only
        // ~13 ready sockets; clients keep arriving while we read
        // that wave, so extra nonblocking passes collect the rest
        // of the wave into one JS dispatch batch instead of
        // paying poll/dispatch/flush cycles per ~13 requests.
        // No waiting/spinning: a pass that sees no events ends
        // accumulation (latency at low load unchanged).
        const loop = server.loops[0].?;
        // Real deadline: an iteration that returns early (idle
        // close, fast-route hit) must not count as a full slice.
        const deadline_us = monoUs() + @as(i64, timeout_ms) * 1000;
        while (!server.stopping.load(.acquire)) {
            const qlen = pendingLen(server) + loop.pending_local.items.len;
            if (qlen >= batch_target) break;
            if (qlen == 0) {
                const remain_us = deadline_us - monoUs();
                if (remain_us <= 0) break;
                const slice_us: u32 = @intCast(@min(remain_us, 2000));
                _ = loopIteration(loop, slice_us, true);
                flushLoopPending(loop);
                continue;
            }
            // Have work: collect the rest of the arrival wave
            // for up to batch_us (microsecond epoll timeout;
            // sleeping, not spinning) until the batch fills or
            // a pass times out with nothing new.
            // Low load (tiny first wave): dispatch now, do not
            // add the accumulation window to request latency.
            if (pendingLen(server) + loop.pending_local.items.len < 4) {
                flushLoopPending(loop);
                break;
            }
            const deadline = monoUs() + @as(i64, @intCast(batch_us_env));
            var passes: u32 = 0;
            while (passes < 32) : (passes += 1) {
                const before = pendingLen(server) + loop.pending_local.items.len;
                if (before >= batch_target) break;
                const remain = deadline - monoUs();
                if (remain <= 0) break;
                const ev = loopIteration(loop, @intCast(remain), false);
                const after = pendingLen(server) + loop.pending_local.items.len;
                if (ev <= 0 or after == before) break;
            }
            flushLoopPending(loop);
            break;
        }
        return;
    }
    // Cap: timeout_ms * 1000 overflows u32 past ~4294967ms.
    const timeout_us: u32 = @intCast(@min(@as(u64, timeout_ms) * 1000, std.math.maxInt(u32)));
    var waited_us: u32 = 0;
    while (!server.stopping.load(.acquire)) {
        server.pending_mutex.lock();
        const qlen = server.pending.items.len;
        server.pending_mutex.unlock();
        if (qlen >= batch_target) break;
        // Adaptive window: under load a longer accumulation cuts
        // wake/flush cycles ~5x (measured big bench); light load
        // keeps the short window so latency stays low.
        if (qlen >= 8 and batch_us < 150) batch_us = 150;
        if (qlen > 0 and waited_us >= batch_us) break;
        if (qlen == 0 and waited_us >= timeout_us) break;
        const epoch = server.pending_epoch.load(.acquire);
        const slice_us: u32 = if (qlen == 0) timeout_us - waited_us else @min(100, batch_us - waited_us);
        server.io.futexWaitTimeout(u32, &server.pending_epoch.v.raw, epoch, .{
            .duration = .{ .raw = .fromMicroseconds(slice_us), .clock = .awake },
        }) catch {};
        waited_us += slice_us;
        if (qlen == 0) {
            // Woke for first item(s): start the accumulation window.
            waited_us = 0;
            server.pending_mutex.lock();
            const now_len = server.pending.items.len;
            server.pending_mutex.unlock();
            if (now_len == 0) break; // timeout with no work
            if (now_len < 4) break; // low load: no accumulation latency
        }
    }
    return;
}

pub export fn yatta_server_poll_wait(handle: i64, out: ?[*]u8, cap: usize, timeout_ms: u32) i64 {
    const server = getServer(handle) orelse return -1;
    waitForBatch(server, timeout_ms);
    return yatta_server_poll(handle, out, cap);
}

pub export fn yatta_server_poll_wait_ptrs(handle: i64, out: ?[*]u8, cap_desc: usize, timeout_ms: u32) i64 {
    const server = getServer(handle) orelse return -1;
    waitForBatch(server, timeout_ms);
    return yatta_server_poll_ptrs(handle, out, cap_desc);
}

/// Batch responses: u32 count; per response id u64, status u16,
/// flags u8, pad u8, head_len u32, body_len u32, head, body.
/// Returns how many were accepted.
/// Write a small plain-HTTP response right here, nonblocking, so the
/// client can pipeline its next request while the worker wakes.
/// Returns true when fully written. On partial write, stores the raw
/// remainder in resp_body with flag bit3 and returns false. Returns
/// false untouched for TLS/streaming/large/Windows (worker lane).
const MSG_DONTWAIT: c_uint = if (builtin.os.tag == .macos or builtin.os.tag == .ios) 0x80 else 0x40;

/// Manual response-head build: std.fmt Writer.print re-parses the
/// format string on every response; this is appends + one itoa.
fn itoa(buf: []u8, v: usize) []u8 {
    var tmp: [20]u8 = undefined;
    var i: usize = tmp.len;
    var x = v;
    if (x == 0) {
        i -= 1;
        tmp[i] = '0';
    }
    while (x > 0) {
        i -= 1;
        tmp[i] = @intCast('0' + x % 10);
        x /= 10;
    }
    const out = buf[0 .. tmp.len - i];
    @memcpy(out, tmp[i..]);
    return out;
}

fn buildRespHead(buf: []u8, status: u16, head: []const u8, body_len: ?usize, close_after: bool, chunked: bool, omit_connection: bool) ?[]u8 {
    var n: usize = 0;
    const put = struct {
        fn f(b: []u8, pos: *usize, bytes: []const u8) bool {
            if (pos.* + bytes.len > b.len) return false;
            @memcpy(b[pos.* .. pos.* + bytes.len], bytes);
            pos.* += bytes.len;
            return true;
        }
    }.f;
    if (!put(buf, &n, "HTTP/1.1 ")) return null;
    var num: [20]u8 = undefined;
    if (!put(buf, &n, itoa(&num, status))) return null;
    if (!put(buf, &n, " ")) return null;
    if (!put(buf, &n, reasonPhrase(status))) return null;
    if (!put(buf, &n, "\r\n")) return null;
    if (head.len > 0) {
        if (!put(buf, &n, head)) return null;
        if (!std.mem.endsWith(u8, head, "\r\n")) {
            if (!put(buf, &n, "\r\n")) return null;
        }
    }
    if (chunked) {
        if (!put(buf, &n, "transfer-encoding: chunked\r\n")) return null;
    } else if (body_len) |bl| {
        if (!put(buf, &n, "content-length: ")) return null;
        if (!put(buf, &n, itoa(&num, bl))) return null;
        if (!put(buf, &n, "\r\n")) return null;
    }
    if (omit_connection) {
        // WS 101: JS head already has Connection: Upgrade.
        if (!put(buf, &n, "server: yatta-native\r\n\r\n")) return null;
    } else if (!put(buf, &n, if (close_after) "connection: close\r\nserver: yatta-native\r\n\r\n" else "connection: keep-alive\r\nserver: yatta-native\r\n\r\n")) return null;
    return buf[0..n];
}

fn tryDirectWrite(it: *Item, status: u16, flags: u8, head: []const u8, body: []const u8) bool {
    if (comptime is_windows) return false;
    if (it.conn_tls or it.conn_stream == null) return false;
    // Loop lane stays loop-written: measured 2026-12-28, direct
    // write from the JS thread moved sendmsg onto the bottleneck
    // thread and lost throughput/CPU vs the parallel loop writer.
    if (it.loop_conn != null) return false;
    if (flags & 1 != 0) return false; // streaming
    if (head.len + body.len > 128 * 1024) return false;
    const is_ws = it.upgrade_ws and status == 101;
    const no_body = status == 204 or status == 304 or (status >= 100 and status < 200);
    const close_after = !it.keep_alive or (flags & 2) != 0;
    // bit4: body is already the full wire response (JS raw lane).
    // Building another head here double-wrapped it on worker lanes.
    const raw_full = flags & 16 != 0;
    var stack_head: [4096]u8 = undefined;
    const head_bytes: []const u8 = if (raw_full) &.{} else buildRespHead(&stack_head, status, head, if (no_body or is_ws) null else body.len, close_after and !is_ws, false, is_ws) orelse return false;
    const send_body: []const u8 = if (raw_full) body else if (no_body or is_ws or it.is_head) &.{} else body;
    const fd = it.conn_stream.?.socket.handle;
    var iov = [2]std.c.iovec_const{
        .{ .base = head_bytes.ptr, .len = head_bytes.len },
        .{ .base = send_body.ptr, .len = send_body.len },
    };
    var idx: usize = 0;
    var total_written: usize = 0;
    while (idx < iov.len) {
        if (iov[idx].len == 0) { idx += 1; continue; }
        var msg: std.c.msghdr_const = .{
            .name = null,
            .namelen = 0,
            .iov = @ptrCast(&iov[idx]),
            .iovlen = @intCast(iov.len - idx),
            .control = null,
            .controllen = 0,
            .flags = 0,
        };
        const send_flags: c_uint = MSG_DONTWAIT |
            (if (builtin.os.tag == .linux) @as(c_uint, 0x4000) else 0); // MSG_NOSIGNAL
        const n = std.c.sendmsg(fd, &msg, send_flags);
        if (n < 0) {
            const err = std.c._errno().*;
            if (err == @intFromEnum(std.c.E.INTR)) continue;
            break; // EAGAIN or hard error: remainder path below
        }
        if (n == 0) break;
        total_written += @intCast(n);
        var left: usize = @intCast(n);
        while (left > 0 and idx < iov.len) {
            if (left >= iov[idx].len) { left -= iov[idx].len; idx += 1; }
            else { iov[idx].base += left; iov[idx].len -= left; left = 0; }
        }
    }
    const total = head_bytes.len + send_body.len;
    if (total_written >= total) return true;
    if (total_written == 0) return false; // untouched: worker lane
    // Partial: hand the raw remainder to the worker. On OOM the
    // prefix is already on the wire: mark raw-remainder + close
    // with an empty body so the worker never rewrites the full
    // response (duplicate prefix) and the conn closes truncated.
    const rest = galloc.alloc(u8, total - total_written) catch {
        it.resp_body = &.{};
        it.resp_owned = false;
        it.resp_flags = flags | 8 | 2;
        return false;
    };
    if (total_written < head_bytes.len) {
        @memcpy(rest[0 .. head_bytes.len - total_written], head_bytes[total_written..]);
        @memcpy(rest[head_bytes.len - total_written ..], send_body);
    } else {
        @memcpy(rest, send_body[total_written - head_bytes.len ..]);
    }
    it.resp_body = rest;
    it.resp_flags = flags | 8;
    return false;
}

pub export fn yatta_server_respond(handle: i64, data: ?[*]const u8, len: usize) i64 {
    const server = getServer(handle) orelse return -1;
    const d = (data orelse return -1)[0..len];
    if (len < 4) return -1;
    const count = std.mem.readInt(u32, d[0..4], .little);
    var off: usize = 4;
    var accepted: i64 = 0;
    var done: u32 = 0;
    var wake_mask: u8 = 0;
    // Inflight lookups hit one of 16 shards, not one global lock.
    while (done < count) {
        const Entry = struct { id: u64, status: u16, flags: u8, head: []const u8, body: []const u8, item: ?*Item = null };
        var entries: [256]Entry = undefined;
        var n_entries: usize = 0;
        while (done + n_entries < count and n_entries < entries.len) {
            // Checked stepwise: head_len+body_len wraps usize
            // on 32-bit and slips past a summed comparison.
            if (len - off < 20) break;
            const id = std.mem.readInt(u64, d[off..][0..8], .little);
            const status = std.mem.readInt(u16, d[off + 8 ..][0..2], .little);
            const flags = d[off + 10];
            const head_len = std.mem.readInt(u32, d[off + 12 ..][0..4], .little);
            const body_len = std.mem.readInt(u32, d[off + 16 ..][0..4], .little);
            off += 20;
            if (head_len > len - off) break;
            if (body_len > len - off - head_len) break;
            entries[n_entries] = .{
                .id = id,
                .status = status,
                .flags = flags,
                .head = d[off .. off + head_len],
                .body = d[off + head_len .. off + head_len + body_len],
            };
            n_entries += 1;
            const entry_len = 20 + @as(usize, head_len) + body_len;
            off += ((entry_len + 3) & ~@as(usize, 3)) - 20;
        }
        if (n_entries == 0) break;
        var done_conns: [256]*Conn = undefined;
        var done_loops: [256]*Loop = undefined;
        var n_done: usize = 0;
        for (entries[0..n_entries]) |*e| e.item = server.inflightGet(e.id);
        for (entries[0..n_entries]) |*e| {
            const it = e.item orelse continue;
            // Claim 0->4: concurrent/duplicate responds and force
            // stop cannot both write this item's fields.
            if (it.resp_state.cmpxchgStrong(0, 4, .acq_rel, .acquire) != null)
                continue;
            it.resp_status = e.status;
            it.resp_flags = e.flags;
            if (it.cache_route) |cr| {
                if (e.flags == 0) cacheStore(cr, it.cache_key, e.status, e.head, e.body);
            }
            if (tryDirectWrite(it, e.status, e.flags, e.head, e.body)) {
                it.resp_state.store(3, .release);
            } else if (it.resp_flags & 8 != 0) {
                // Partial direct write: resp_body holds raw remainder.
                it.resp_state.store(1, .release);
            } else if (server.single_thread and it.loop_conn != null and e.flags & 1 == 0) {
                // Written inline below from the JS respBuf slices:
                // no copyInto. Streaming excluded (item outlives
                // this call); partial writes copy the remainder.
                it.resp_head = @constCast(e.head);
                it.resp_body = @constCast(e.body);
                it.resp_owned = false;
                it.resp_state.store(1, .release);
            } else {
                const head_copy = copyInto(&it.resp_head_buf, e.head);
                const body_copy = copyInto(&it.resp_body_buf, e.body);
                if (head_copy == null or body_copy == null) {
                    // OOM: honest static 500, never a truncated
                    // head/body accepted as the real response.
                    it.resp_status = 500;
                    it.resp_head = &.{};
                    it.resp_body = @constCast("server error");
                    it.resp_owned = false;
                } else {
                    it.resp_head = head_copy.?;
                    it.resp_body = body_copy.?;
                }
                it.resp_state.store(1, .release);
            }
            // Capture loop target before publishing state above is
            // already done via the retained item ref: the item
            // cannot recycle until we dropRef at batch end, so
            // loop_conn/loop reads here are stable.
            if (it.loop_conn == null) server.io.futexWake(u32, &it.resp_state.raw, 1);
            if (it.loop_conn) |conn| {
                if (conn.loopPtr()) |loop| {
                    done_conns[n_done] = conn;
                    done_loops[n_done] = loop;
                    n_done += 1;
                }
            }
            accepted += 1;
        }
        if (builtin.os.tag == .linux and server.single_thread) {
            // This thread owns the loop: write responses inline,
            // no done queue / eventfd wake / epoll round-trip.
            for (done_conns[0..n_done], done_loops[0..n_done]) |conn, loop| {
                if (conn.loopPtr() == loop) {
                    loopHandleDone(loop, conn);
                    // Pipelined bytes are the only reason to re-enter
                    // loopProcess here; the common keep-alive case
                    // has an empty rbuf and epoll will fire on the
                    // next request.
                    if (conn.loopPtr() == loop and !conn.dead and
                        (conn.rstart < conn.rend or conn.close_after or
                            conn.out_off < conn.out.items.len))
                        loopProcess(loop, conn);
                    if (conn.loopPtr() == loop and conn.dead and conn.out_off >= conn.out.items.len)
                        loopDestroy(loop, conn);
                }
            }
            flushLoopPending(server.loops[0].?);
        } else {
            // Bucket by loop index (loop_count <= 8): interleaved
            // responses otherwise take one loop mutex per conn.
            var buckets: [8][256]*Conn = undefined;
            var counts: [8]usize = @splat(0);
            for (done_conns[0..n_done], done_loops[0..n_done]) |conn, loop| {
                for (server.loops[0..server.loop_count], 0..) |maybe, li| {
                    if (maybe == loop) {
                        buckets[li][counts[li]] = conn;
                        counts[li] += 1;
                        break;
                    }
                }
            }
            for (server.loops[0..server.loop_count], 0..) |maybe, li| {
                if (counts[li] == 0) continue;
                if (maybe.?.queueDoneBatch(buckets[li][0..counts[li]]))
                    wake_mask |= @as(u8, 1) << @intCast(li);
            }
        }
        for (entries[0..n_entries]) |*e| {
            if (e.item) |it| it.dropRef(server);
        }
        done += @intCast(n_entries);
    }
    // One eventfd wake per loop for the whole response batch
    // (was: one write syscall per response).
    if (builtin.os.tag != .linux or !server.single_thread) {
        // Wake only loops that received responses this batch.
        for (server.loops[0..server.loop_count], 0..) |maybe, li| {
            if (wake_mask & (@as(u8, 1) << @intCast(li)) != 0) {
                if (maybe) |loop| loop.wake();
            }
        }
    }
    return accepted;
}

/// Append one streaming chunk (final!=0 ends the body). Returns
/// -4 when the bounded chunk queue is full: JS must wait and retry
/// (backpressure) instead of buffering a stream without limit.
pub export fn yatta_server_chunk(handle: i64, id: u64, data: ?[*]const u8, len: usize, final: u32) i32 {
    const server = getServer(handle) orelse return -1;
    if (len > 0 and data == null) return -1;
    const it = server.inflightGet(id) orelse return -2;
    defer it.dropRef(server);
    it.chunk_mutex.lock();
    // State validation under the mutex: chunk only on a live
    // streaming response. Before respond publishes, -4 makes JS
    // retry; after final/abort/non-stream, -2 ends the pump.
    const state = it.resp_state.load(.acquire);
    if (it.kind != .http or state == 2 or it.chunk_final or
        (state == 1 and it.resp_flags & 1 == 0) or state == 3)
    {
        it.chunk_mutex.unlock();
        return -2;
    }
    if (state == 0 or state == 4) {
        it.chunk_mutex.unlock();
        return -4;
    }
    if (len > 0) {
        if (it.chunks.items.len - it.chunk_head >= max_chunk_queue or
            len > max_chunk_bytes or it.chunk_bytes > max_chunk_bytes - len)
        {
            it.chunk_mutex.unlock();
            _ = server.rejected.fetchAdd(1, .monotonic);
            return -4;
        }
        const copy = galloc.dupe(u8, data.?[0..len]) catch {
            it.chunk_mutex.unlock();
            return -3;
        };
        it.chunks.append(galloc, copy) catch {
            galloc.free(copy);
            it.chunk_mutex.unlock();
            return -3;
        };
        it.chunk_bytes += len;
    }
    if (final != 0) it.chunk_final = true;
    _ = it.chunk_epoch.fetchAdd(1, .release);
    const loop_conn = it.loop_conn;
    it.chunk_mutex.unlock();
    server.io.futexWake(u32, &it.chunk_epoch.raw, 1);
    if (loop_conn) |conn| {
        if (conn.loopPtr()) |loop| loop.queueDone(conn);
    }
    return 0;
}

pub export fn yatta_server_ws_send(handle: i64, id: u64, opcode: u32, data: ?[*]const u8, len: usize) i32 {
    const server = getServer(handle) orelse return -1;
    if (opcode > 15) return -1;
    if (len > 0 and data == null) return -1;
    server.ws_mutex.lock();
    const ws = server.ws_map.get(id);
    if (ws) |w| w.retain();
    server.ws_mutex.unlock();
    const w = ws orelse return -2;
    defer w.releaseRef();
    const payload: []const u8 = if (len == 0) &.{} else data.?[0..len];
    return if (wsSendFrame(w, @intCast(opcode), payload)) 0 else -3;
}

pub export fn yatta_server_ws_close(handle: i64, id: u64, code: u32, reason: ?[*]const u8, reason_len: usize) i32 {
    const server = getServer(handle) orelse return -1;
    if (code > 65535) return -1;
    if (reason_len > 0 and reason == null) return -1;
    server.ws_mutex.lock();
    const ws = server.ws_map.get(id);
    if (ws) |w| w.retain();
    server.ws_mutex.unlock();
    const w = ws orelse return -2;
    defer w.releaseRef();
    var buf: [128]u8 = undefined;
    std.mem.writeInt(u16, buf[0..2], @intCast(code), .big);
    const rlen = @min(reason_len, buf.len - 2);
    if (rlen > 0) @memcpy(buf[2 .. 2 + rlen], reason.?[0..rlen]);
    // Close frame + closed flag under write_mutex: a concurrent
    // sender finishes first or bails, never writes after close
    // into a destroyed conn/TLS. Pre-ready: queue the close frame
    // behind the 101 (wsLoop flushes, then exits on closed).
    w.write_mutex.lockUncancelable(server.io);
    if (w.closed.load(.acquire)) {
        w.write_mutex.unlock(server.io);
        return 0;
    }
    const was_ready = w.ready;
    if (was_ready) {
        _ = wsWriteFrameLocked(w, 8, buf[0 .. 2 + rlen]);
        // Shutdown under the lock: teardown needs the lock before
        // destroyConn closes the fd, so the fd cannot be closed
        // and reassigned to an innocent socket before shutdown.
        w.stream.shutdown(server.io, .both) catch {};
    } else if (w.pending.items.len < max_ws_pending_frames) {
        if (galloc.dupe(u8, buf[0 .. 2 + rlen])) |copy| {
            w.pending.append(galloc, .{ .opcode = 8, .data = copy }) catch
                galloc.free(copy);
        } else |_| {}
    }
    w.closed.store(true, .release);
    w.write_mutex.unlock(server.io);
    return 0;
}

fn freeFastRoute(route: *FastRoute) void {
    if (route.head_keep.len > 0) galloc.free(route.head_keep);
    if (route.head_close.len > 0 and route.head_close.ptr != route.head_keep.ptr)
        galloc.free(route.head_close);
    if (route.body.len > 0) galloc.free(route.body);
    if (route.full_keep.len > 0) galloc.free(route.full_keep);
    if (route.full_close.len > 0) galloc.free(route.full_close);
    if (route.pattern.len > 0) galloc.free(route.pattern);
    if (route.vary.len > 0) galloc.free(route.vary);
    if (route.validate.len > 0) galloc.free(route.validate);
    if (route.rate_key.len > 0) galloc.free(route.rate_key);
    route.cache.release();
    galloc.destroy(route);
}

fn adoptCache(old_table: *FastTable, route: *FastRoute) void {
    if (route.cache_ttl_ms == 0) return;
    var old_route: ?*FastRoute = old_table.map.get(route.pattern);
    if (old_route == null) {
        for (old_table.patterns.items) |r| {
            if (std.mem.eql(u8, r.pattern, route.pattern)) {
                old_route = r;
                break;
            }
        }
    }
    const old = old_route orelse return;
    if (old.cache_ttl_ms == 0 or old.cache == route.cache) return;
    old.cache.retain();
    route.cache.release();
    route.cache = old.cache;
}

fn freeFastTable(table: *FastTable) void {
    var vit = table.map.valueIterator();
    while (vit.next()) |r| freeFastRoute(r.*);
    var kit = table.map.keyIterator();
    while (kit.next()) |k| galloc.free(k.*);
    table.map.deinit(galloc);
    for (table.patterns.items) |r| freeFastRoute(r);
    table.patterns.deinit(galloc);
    galloc.destroy(table);
}

/// Install/replace the fast-route table. Format: u32 count; per route
/// key_len u32 ("GET /path"), status u16, head_len u32, body_len u32,
/// flags u32 (1 echo, 2 template, 4 cache, 8 validate/rate),
/// ttl_ms u32, vary_len u32, key, head (header lines, no
/// trailing CRLF needed), body, vary payload (flag 8:
/// "varyNames\0validateSpec", spec may carry a
/// rate.limit|capacity|refillPerSec|keySource line).
/// Responses are prebuilt here (keep-alive + close variants) so a hit
/// is one hash lookup + one writev in Zig. Returns routes installed.
pub export fn yatta_server_set_fast_routes(handle: i64, data: ?[*]const u8, len: usize) i64 {
    const server = getServer(handle) orelse return -1;
    const d = (data orelse return -1)[0..len];
    if (len < 4) return -1;
    const count = std.mem.readInt(u32, d[0..4], .little);
    // Validate the whole buffer first: a truncated entry must
    // not install a partial table over the previous routes.
    {
        var voff: usize = 4;
        for (0..count) |_| {
            if (len - voff < 26) return -1;
            const kl = std.mem.readInt(u32, d[voff..][0..4], .little);
            const hl = std.mem.readInt(u32, d[voff + 6 ..][0..4], .little);
            const bl = std.mem.readInt(u32, d[voff + 10 ..][0..4], .little);
            const vl = std.mem.readInt(u32, d[voff + 22 ..][0..4], .little);
            voff += 26;
            if (kl > len - voff) return -1;
            if (hl > len - voff - kl) return -1;
            if (bl > len - voff - kl - hl) return -1;
            if (vl > len - voff - kl - hl - bl) return -1;
            voff += kl + hl + bl + vl;
        }
    }
    const table = galloc.create(FastTable) catch return -2;
    table.* = .{};
    var off: usize = 4;
    var installed: i64 = 0;
    for (0..count) |_| {
        if (len - off < 26) break;
        const key_len = std.mem.readInt(u32, d[off..][0..4], .little);
        const status = std.mem.readInt(u16, d[off + 4 ..][0..2], .little);
        const head_len = std.mem.readInt(u32, d[off + 6 ..][0..4], .little);
        const body_len = std.mem.readInt(u32, d[off + 10 ..][0..4], .little);
        const route_flags = std.mem.readInt(u32, d[off + 14 ..][0..4], .little);
        const ttl_ms = std.mem.readInt(u32, d[off + 18 ..][0..4], .little);
        const vary_len = std.mem.readInt(u32, d[off + 22 ..][0..4], .little);
        off += 26;
        // Checked step-by-step: u32 lens can wrap usize addition
        // on 32-bit and slip past a summed comparison.
        if (key_len > len - off) break;
        if (head_len > len - off - key_len) break;
        if (body_len > len - off - key_len - head_len) break;
        if (vary_len > len - off - key_len - head_len - body_len) break;
        const key = d[off .. off + key_len];
        const head = d[off + key_len .. off + key_len + head_len];
        const body = d[off + key_len + head_len .. off + key_len + head_len + body_len];
        const vary = d[off + key_len + head_len + body_len .. off + key_len + head_len + body_len + vary_len];
        off += key_len + head_len + body_len + vary_len;
        if (!validFastPattern(key)) {
            installed += 1;
            continue;
        }
        const route = galloc.create(FastRoute) catch break;
        const resp_cache = galloc.create(RespCache) catch {
            galloc.destroy(route);
            break;
        };
        resp_cache.* = .{};
        route.* = .{
            .head_keep = &.{},
            .head_close = &.{},
            .body = galloc.dupe(u8, body) catch &.{},
            .cache = resp_cache,
        };
        // 1xx/204/304 must not carry a body or content-length:
        // drop it at install so every lane stays framed. Echo/
        // template/cache on such a status would print a
        // content-length and a body anyway: static no-body wins.
        const no_body_status = status < 200 or status == 204 or status == 304;
        if (no_body_status) {
            galloc.free(route.body);
            route.body = &.{};
        }
        route.pattern = galloc.dupe(u8, key) catch &.{};
        route.template = route_flags & 2 != 0 and !no_body_status;
        route.echo = route_flags & 1 != 0 and !no_body_status;
        // Cache + echo/template conflict: the lanes check cache
        // first, so a template/echo route with cache set would
        // never render. The explicit render mode wins; cache
        // only applies to handler-backed routes.
        if (route_flags & 4 != 0 and !no_body_status and
            route_flags & 3 == 0)
            route.cache_ttl_ms = ttl_ms;
        // Flag 8: vary payload is "varyNames\0validateSpec";
        // before the NUL stays vary names, after it is the
        // validation spec. No NUL = no spec, all vary.
        var vary_part = vary;
        var validate_spec: []const u8 = &.{};
        if (route_flags & 8 != 0) {
            if (std.mem.indexOfScalar(u8, vary, 0)) |nul| {
                vary_part = vary[0..nul];
                validate_spec = vary[nul + 1 ..];
            }
        }
        route.vary = galloc.dupe(u8, vary_part) catch &.{};
        route.validate = galloc.dupe(u8, validate_spec) catch &.{};
        // Rate limit rides the same spec payload as one
        // rate.limit|capacity|refillPerSec|keySource line;
        // parse it out here so a hit never re-parses. JS
        // validates the options at startup; a malformed line
        // from a hand-built payload installs no limit.
        var rate_key_part: []const u8 = &.{};
        {
            var spec_lines = std.mem.splitScalar(u8, validate_spec, '\n');
            while (spec_lines.next()) |line_raw| {
                const line = std.mem.trim(u8, line_raw, " \t\r");
                if (!std.mem.startsWith(u8, line, "rate.limit|")) continue;
                var fields: [4][]const u8 = @splat(&.{});
                var fit = std.mem.splitScalar(u8, line, '|');
                var fi: usize = 0;
                while (fit.next()) |f| : (fi += 1) {
                    if (fi < fields.len) fields[fi] = std.mem.trim(u8, f, " \t");
                }
                const capacity = std.fmt.parseFloat(f64, fields[1]) catch continue;
                const refill = std.fmt.parseFloat(f64, fields[2]) catch continue;
                if (!std.math.isFinite(capacity) or capacity < 1 or
                    !std.math.isFinite(refill) or refill < 0 or
                    fields[3].len == 0) continue;
                route.rate_capacity = capacity;
                route.rate_refill_per_sec = refill;
                rate_key_part = fields[3];
                break; // first valid rate line wins
            }
        }
        route.rate_key = galloc.dupe(u8, rate_key_part) catch &.{};
        // Exact tokens only: "x-cookie" must not count as varying
        // on Cookie (that bypassed the credential cache guard).
        {
            var vit = std.mem.splitScalar(u8, route.vary, ',');
            while (vit.next()) |tok| {
                const t = std.mem.trim(u8, tok, " \t");
                if (std.ascii.eqlIgnoreCase(t, "authorization")) route.vary_auth = true;
                if (std.ascii.eqlIgnoreCase(t, "cookie")) route.vary_cookie = true;
            }
        }
        if (route.echo or route.template) {
            // Echo/template: build only the prefix heads (length
            // printed per request); no static full responses.
            const buildPrefix = struct {
                fn f(st: u16, hd: []const u8) []u8 {
                    var buf: std.ArrayList(u8) = .empty;
                    defer buf.deinit(galloc);
                    buf.print(galloc, "HTTP/1.1 {d} {s}\r\n", .{ st, reasonPhrase(st) }) catch return &.{};
                    if (hd.len > 0) {
                        buf.appendSlice(galloc, hd) catch return &.{};
                        if (!std.mem.endsWith(u8, hd, "\r\n")) buf.appendSlice(galloc, "\r\n") catch return &.{};
                    }
                    buf.appendSlice(galloc, "content-length: ") catch return &.{};
                    return buf.toOwnedSlice(galloc) catch &.{};
                }
            };
            route.head_keep = buildPrefix.f(status, head);
            route.head_close = route.head_keep;
        } else {
            const build = struct {
                fn headBytes(st: u16, hd: []const u8, blen: usize, close: bool) []u8 {
                    var buf: std.ArrayList(u8) = .empty;
                    defer buf.deinit(galloc);
                    buf.print(galloc, "HTTP/1.1 {d} {s}\r\n", .{ st, reasonPhrase(st) }) catch return &.{};
                    if (hd.len > 0) {
                        buf.appendSlice(galloc, hd) catch return &.{};
                        if (!std.mem.endsWith(u8, hd, "\r\n")) buf.appendSlice(galloc, "\r\n") catch return &.{};
                    }
                    if (!(st < 200 or st == 204 or st == 304))
                        buf.print(galloc, "content-length: {d}\r\n", .{blen}) catch return &.{};
                    buf.print(galloc, "connection: {s}\r\nserver: yatta-native\r\n\r\n", .{
                        if (close) "close" else "keep-alive",
                    }) catch return &.{};
                    return buf.toOwnedSlice(galloc) catch &.{};
                }
            };
            route.head_keep = build.headBytes(status, head, route.body.len, false);
            route.head_close = build.headBytes(status, head, route.body.len, true);
            route.full_keep = std.mem.concat(galloc, u8, &.{ route.head_keep, route.body }) catch &.{};
            route.full_close = std.mem.concat(galloc, u8, &.{ route.head_close, route.body }) catch &.{};
        }
        const sp = std.mem.indexOfScalar(u8, key, ' ') orelse key.len;
        const path_part = if (sp < key.len) key[sp + 1 ..] else key;
        if (std.mem.indexOf(u8, path_part, "/:") != null or
            std.mem.indexOf(u8, path_part, "/*") != null)
        {
            // Duplicate pattern replaces in place (first match
            // wins at lookup, so appending would shadow it).
            var replaced = false;
            for (table.patterns.items) |*slot| {
                if (std.mem.eql(u8, slot.*.pattern, key)) {
                    freeFastRoute(slot.*);
                    slot.* = route;
                    replaced = true;
                    break;
                }
            }
            if (!replaced) table.patterns.append(galloc, route) catch {
                freeFastRoute(route);
                break;
            };
        } else {
            const key_copy = galloc.dupe(u8, key) catch {
                freeFastRoute(route);
                break;
            };
            // Duplicate key replaces: free the old route/key
            // instead of leaking both into the new table.
            const old_entry = table.map.fetchPut(galloc, key_copy, route) catch {
                galloc.free(key_copy);
                freeFastRoute(route);
                break;
            };
            if (old_entry) |old| {
                galloc.free(old.key);
                freeFastRoute(old.value);
            }
        }
        // OOM dupes installed empty pattern/body/vary/validate:
        // fail the whole install and keep the old table instead.
        if ((key.len > 0 and route.pattern.len == 0) or
            (body.len > 0 and route.body.len == 0 and !(status < 200 or status == 204 or status == 304)) or
            (vary_part.len > 0 and route.vary.len == 0) or
            (validate_spec.len > 0 and route.validate.len == 0) or
            (rate_key_part.len > 0 and route.rate_key.len == 0) or
            route.head_keep.len == 0 or route.head_close.len == 0 or
            (!route.echo and !route.template and (route.full_keep.len == 0 or route.full_close.len == 0)))
        {
            break;
        }
        installed += 1;
    }
    if (installed != count) {
        freeFastTable(table);
        return -2;
    }
    // Carry response-cache state across the reinstall: same
    // pattern + cache enabled on both sides adopts the old
    // shared RespCache (entries, counters, in-flight stores).
    server.fast_mutex.lock();
    const old_raw = server.fast_ptr.load(.acquire);
    if (old_raw != 0) {
        const old_table: *FastTable = @ptrFromInt(old_raw);
        var vit = table.map.valueIterator();
        while (vit.next()) |r| adoptCache(old_table, r.*);
        for (table.patterns.items) |r| adoptCache(old_table, r);
        // Retire, do not free: in-flight workers may still hold
        // routes from the old table. Freed at stop (bounded by
        // reinstall count; see Server.retired_tables).
        server.retired_tables.append(galloc, old_table) catch {};
    }
    server.fast_ptr.store(@intFromPtr(table), .release);
    server.fast_mutex.unlock();
    return installed;
}

pub export fn yatta_server_stats(handle: i64, out: ?[*]u8, cap: usize) i64 {
    const server = getServer(handle) orelse return -1;
    const o = out orelse return -1;
    server.pending_mutex.lock();
    const pending = server.pending.items.len;
    server.pending_mutex.unlock();
    server.ws_mutex.lock();
    const ws_count = server.ws_map.count();
    server.ws_mutex.unlock();
    var resp_cache_hits: u64 = 0;
    var resp_cache_misses: u64 = 0;
    const fraw = server.fast_ptr.load(.acquire);
    if (fraw != 0) {
        const table: *FastTable = @ptrFromInt(fraw);
        var vit = table.map.valueIterator();
        while (vit.next()) |r| {
            resp_cache_hits += r.*.cache.hits.load(.monotonic);
            resp_cache_misses += r.*.cache.misses.load(.monotonic);
        }
        for (table.patterns.items) |r| {
            resp_cache_hits += r.cache.hits.load(.monotonic);
            resp_cache_misses += r.cache.misses.load(.monotonic);
        }
    }
    const text = std.fmt.bufPrint(o[0..cap], "port={d} active={d} served={d} pending={d} ws={d} tls={d} io_uring={d} rejected={d} idle={d} cache_hits={d} cache_misses={d}", .{
        server.port,
        server.active_conns.load(.monotonic),
        server.served.load(.monotonic),
        pending,
        ws_count,
        @intFromBool(server.tls != null),
        @intFromBool(ioUringAvailable()),
        server.rejected.load(.monotonic),
        server.idle_total.load(.monotonic),
        resp_cache_hits,
        resp_cache_misses,
    }) catch return -2;
    return @intCast(text.len);
}

/// Burst over (JS idle GC calls this): shrink the retained item
/// pool to a warm minimum and return freed heap pages to the OS,
/// so RSS tracks live work instead of the historical peak.
/// Pool items above the minimum are destroyed outside the lock.
pub export fn yatta_server_trim(handle: i64) i32 {
    const server = getServer(handle) orelse return -1;
    var excess: [120]*Item = undefined;
    var n_excess: usize = 0;
    server.item_pool_mutex.lock();
    while (server.item_pool.items.len > 8 and n_excess < excess.len) {
        excess[n_excess] = server.item_pool.pop().?;
        n_excess += 1;
    }
    if (server.slot_free.capacity > 256)
        server.slot_free.shrinkAndFree(galloc, server.slot_free.items.len);
    if (server.item_pool.capacity > 256)
        server.item_pool.shrinkAndFree(galloc, server.item_pool.items.len);
    // Excess structs park in the graveyard with buffers freed:
    // never destroyed under a possible stale slot pointer.
    for (excess[0..n_excess]) |item| {
        item.freeBuffers();
        server.item_graveyard.append(galloc, item) catch {};
    }
    server.item_pool_mutex.unlock();
    // Burst-sized queue capacities return too (empty at idle;
    // a non-empty queue is live work and keeps its storage).
    server.pending_mutex.lock();
    if (server.pending.items.len == 0) server.pending.clearAndFree(galloc);
    if (server.pending_spare.items.len == 0) server.pending_spare.clearAndFree(galloc);
    server.pending_mutex.unlock();
    server.ptr_ws_mutex.lock();
    if (server.ptr_ws.items.len == 0) server.ptr_ws.clearAndFree(galloc);
    server.ptr_ws_mutex.unlock();
    server.idle_mutex.lock();
    if (server.idle_queue.items.len == 0) server.idle_queue.clearAndFree(galloc);
    server.idle_mutex.unlock();
    if (builtin.os.tag == .linux and builtin.abi == .gnu) _ = malloc_trim(0);
    return @intCast(n_excess);
}

/// Runtime io_uring probe (Linux): the top $12-challenge entries
/// are all io_uring + SQLite B-tree reads. Yatta's lane is epoll
/// today; this probe reports whether the host even allows
/// io_uring (many sandboxes seccomp it to EPERM) so stats/docs
/// never claim a ring that cannot exist. 1 = setup syscall works.
var io_uring_probe: std.atomic.Value(i32) = .init(-1);
fn ioUringAvailable() bool {
    const cached = io_uring_probe.load(.acquire);
    if (cached >= 0) return cached == 1;
    var ok = false;
    if (builtin.os.tag == .linux) {
        var params: [120]u8 = @splat(0);
        const rc = std.os.linux.syscall2(.io_uring_setup, 8, @intFromPtr(&params));
        if (@as(isize, @bitCast(rc)) >= 0) {
            ok = true;
            _ = std.c.close(@intCast(rc));
        }
    }
    io_uring_probe.store(if (ok) 1 else 0, .release);
    return ok;
}

pub export fn yatta_io_uring_available() i64 {
    return if (ioUringAvailable()) 1 else 0;
}

// --- TLS 1.3 server ----------------------------------------------------
// Subset, honestly scoped: TLS_AES_128_GCM_SHA256 and
// TLS_CHACHA20_POLY1305_SHA256, X25519 key share, Ed25519 or
// ECDSA-P256 certificates, ALPN http/1.1, no 0-RTT, no client certs,
// no session resumption. Anything else fails the handshake cleanly
// (or, for RSA keys, fails at start so TS falls back to Bun.serve).

const Sha256 = std.crypto.hash.sha2.Sha256;
const Hkdf = std.crypto.kdf.hkdf.HkdfSha256;
const HmacSha256 = std.crypto.auth.hmac.sha2.HmacSha256;

fn pemBlocks(pem: []const u8, label: []const u8, out: *std.ArrayList([]u8)) !void {
    const begin = try std.fmt.allocPrint(galloc, "-----BEGIN {s}-----", .{label});
    defer galloc.free(begin);
    const end = try std.fmt.allocPrint(galloc, "-----END {s}-----", .{label});
    defer galloc.free(end);
    var rest = pem;
    while (std.mem.indexOf(u8, rest, begin)) |start| {
        rest = rest[start + begin.len ..];
        const stop = std.mem.indexOf(u8, rest, end) orelse break;
        const b64 = rest[0..stop];
        rest = rest[stop + end.len ..];
        const decoder = std.base64.standard.decoderWithIgnore(" \t\r\n");
        const buf = try galloc.alloc(u8, b64.len / 4 * 3 + 3);
        const written = decoder.decode(buf, b64) catch {
            galloc.free(buf);
            return error.BadPem;
        };
        out.append(galloc, buf[0..written]) catch |err| {
            galloc.free(buf);
            return err;
        };
    }
}

// Minimal DER reader (definite lengths only, as in certs/keys).
const Der = struct {
    data: []const u8,
    pos: usize = 0,
    fn next(self: *Der) !struct { tag: u8, value: []const u8 } {
        if (self.pos + 2 > self.data.len) return error.BadDer;
        const tag = self.data[self.pos];
        self.pos += 1;
        var len: usize = self.data[self.pos];
        self.pos += 1;
        if (len & 0x80 != 0) {
            const n = len & 0x7f;
            if (n == 0 or n > 4 or self.pos + n > self.data.len) return error.BadDer;
            len = 0;
            for (0..n) |_| {
                len = (len << 8) | self.data[self.pos];
                self.pos += 1;
            }
        }
        if (self.pos + len > self.data.len) return error.BadDer;
        const value = self.data[self.pos .. self.pos + len];
        self.pos += len;
        return .{ .tag = tag, .value = value };
    }
};

const oid_ed25519 = [_]u8{ 0x2b, 0x65, 0x70 };
const oid_ec = [_]u8{ 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01 };
const oid_p256 = [_]u8{ 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07 };
const oid_rsa = [_]u8{ 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01 };

fn freeTlsConfig(cfg: *TlsConfig) void {
    for (cfg.certs_der) |der| galloc.free(der);
    galloc.free(cfg.certs_der);
    galloc.destroy(cfg);
}

fn parseTlsConfig(cert_pem: []const u8, key_pem: []const u8) !*TlsConfig {
    var certs: std.ArrayList([]u8) = .empty;
    var certs_owned = true;
    defer if (certs_owned) {
        for (certs.items) |der| galloc.free(der);
        certs.deinit(galloc);
    };
    try pemBlocks(cert_pem, "CERTIFICATE", &certs);
    if (certs.items.len == 0) return error.BadPem;
    var keys: std.ArrayList([]u8) = .empty;
    defer {
        for (keys.items) |der| galloc.free(der);
        keys.deinit(galloc);
    }
    try pemBlocks(key_pem, "PRIVATE KEY", &keys);
    var sec1 = false;
    if (keys.items.len == 0) {
        try pemBlocks(key_pem, "EC PRIVATE KEY", &keys);
        sec1 = true;
    }
    if (keys.items.len == 0) {
        // RSA PRIVATE KEY label: honest unsupported.
        var rsa: std.ArrayList([]u8) = .empty;
        defer {
            for (rsa.items) |der| galloc.free(der);
            rsa.deinit(galloc);
        }
        try pemBlocks(key_pem, "RSA PRIVATE KEY", &rsa);
        if (rsa.items.len > 0) return error.UnsupportedKey;
        return error.BadPem;
    }
    const der = keys.items[0];
    var kind: TlsKeyKind = .ecdsa_p256;
    var secret: [32]u8 = undefined;
    if (sec1) {
        var top = Der{ .data = der };
        const seq = try top.next();
        if (seq.tag != 0x30) return error.BadDer;
        var inner = Der{ .data = seq.value };
        const version = try inner.next();
        if (version.tag != 0x02) return error.BadDer;
        const priv = try inner.next();
        if (priv.tag != 0x04 or priv.value.len != 32) return error.BadDer;
        @memcpy(&secret, priv.value);
        kind = .ecdsa_p256;
    } else {
        var top = Der{ .data = der };
        const seq = try top.next();
        if (seq.tag != 0x30) return error.BadDer;
        var inner = Der{ .data = seq.value };
        const version = try inner.next();
        if (version.tag != 0x02) return error.BadDer;
        const alg = try inner.next();
        if (alg.tag != 0x30) return error.BadDer;
        var alg_der = Der{ .data = alg.value };
        const oid = try alg_der.next();
        if (oid.tag != 0x06) return error.BadDer;
        const priv_octet = try inner.next();
        if (priv_octet.tag != 0x04) return error.BadDer;
        if (std.mem.eql(u8, oid.value, &oid_rsa)) return error.UnsupportedKey;
        if (std.mem.eql(u8, oid.value, &oid_ed25519)) {
            var pd = Der{ .data = priv_octet.value };
            const seed = try pd.next();
            if (seed.tag != 0x04 or seed.value.len != 32) return error.BadDer;
            @memcpy(&secret, seed.value);
            kind = .ed25519;
        } else if (std.mem.eql(u8, oid.value, &oid_ec)) {
            const params = try alg_der.next();
            if (params.tag != 0x06 or !std.mem.eql(u8, params.value, &oid_p256))
                return error.UnsupportedKey;
            var pd = Der{ .data = priv_octet.value };
            const sec1_seq = try pd.next();
            if (sec1_seq.tag != 0x30) return error.BadDer;
            var s1 = Der{ .data = sec1_seq.value };
            const s1_version = try s1.next();
            if (s1_version.tag != 0x02) return error.BadDer;
            const priv = try s1.next();
            if (priv.tag != 0x04 or priv.value.len != 32) return error.BadDer;
            @memcpy(&secret, priv.value);
            kind = .ecdsa_p256;
        } else return error.UnsupportedKey;
    }
    const cfg = try galloc.create(TlsConfig);
    errdefer galloc.destroy(cfg);
    cfg.* = .{ .certs_der = try certs.toOwnedSlice(galloc), .kind = kind, .secret = secret };
    switch (kind) {
        .ed25519 => cfg.ed_kp = std.crypto.sign.Ed25519.KeyPair.generateDeterministic(secret) catch
            return error.BadDer,
        .ecdsa_p256 => {
            const Ecdsa = std.crypto.sign.ecdsa.EcdsaP256Sha256;
            const sk = Ecdsa.SecretKey.fromBytes(secret) catch return error.BadDer;
            cfg.ec_kp = Ecdsa.KeyPair.fromSecretKey(sk) catch return error.BadDer;
        },
    }
    certs_owned = false;
    return cfg;
}

const Cipher = enum { aes128gcm, chacha20 };
const TrafficKeys = struct {
    key: [32]u8,
    key_len: usize,
    iv: [12]u8,
    seq: u64 = 0,
};

fn expandLabel(secret: [32]u8, label: []const u8, context: []const u8, out: []u8) void {
    var info: [4 + 6 + 32 + 1 + 32]u8 = undefined;
    std.mem.writeInt(u16, info[0..2], @intCast(out.len), .big);
    const full_label_len = 6 + label.len;
    info[2] = @intCast(full_label_len);
    @memcpy(info[3..9], "tls13 ");
    @memcpy(info[9 .. 9 + label.len], label);
    var p: usize = 9 + label.len;
    info[p] = @intCast(context.len);
    p += 1;
    @memcpy(info[p .. p + context.len], context);
    p += context.len;
    Hkdf.expand(out, info[0..p], secret);
}

fn deriveSecret(secret: [32]u8, label: []const u8, transcript_hash: [32]u8) [32]u8 {
    var out: [32]u8 = undefined;
    expandLabel(secret, label, &transcript_hash, &out);
    return out;
}

fn trafficKeys(secret: [32]u8, cipher: Cipher) TrafficKeys {
    var tk = TrafficKeys{ .key = @splat(0), .key_len = if (cipher == .aes128gcm) 16 else 32, .iv = undefined };
    expandLabel(secret, "key", "", tk.key[0..tk.key_len]);
    expandLabel(secret, "iv", "", &tk.iv);
    return tk;
}

const TlsConn = struct {
    cipher: Cipher,
    read_keys: TrafficKeys,
    write_keys: TrafficKeys,
    read_secret: [32]u8,
    write_secret: [32]u8,
    plain: std.ArrayList(u8) = .empty,
    plain_pos: usize = 0,
    write_mutex: std.Io.Mutex = .init,
    // Handshake-message reassembly: Finished/KeyUpdate may be
    // fragmented across records or coalesced into one; the old
    // code assumed exactly one whole message per record and
    // dropped/ignored the rest.
    hs_frag: std.ArrayList(u8) = .empty,
    ccs_seen: u32 = 0,
    handshake_done: bool = false,

    fn deinit(self: *TlsConn) void {
        self.plain.deinit(galloc);
        self.hs_frag.deinit(galloc);
    }
    fn nonce(iv: [12]u8, seq: u64) [12]u8 {
        var n = iv;
        const s = std.mem.readInt(u64, n[4..12], .big) ^ seq;
        std.mem.writeInt(u64, n[4..12], s, .big);
        return n;
    }
    fn encryptRecord(self: *TlsConn, conn: *Conn, content_type: u8, data: []const u8) !void {
        // Split oversized flights (large cert chains) into legal
        // records instead of overflowing the stack buffer.
        if (data.len > 16384) {
            var off: usize = 0;
            while (off < data.len) {
                const n = @min(data.len - off, 16384);
                try self.encryptRecord(conn, content_type, data[off .. off + n]);
                off += n;
            }
            return;
        }
        // Stack buffers only: was two heap allocs +
        // copies (inner list + out) per TLS record.
        var inner_buf: [16385]u8 = undefined;
        @memcpy(inner_buf[0..data.len], data);
        inner_buf[data.len] = content_type;
        const inner = inner_buf[0 .. data.len + 1];
        const total = inner.len + 16;
        var header: [5]u8 = .{ 23, 3, 3, @intCast(total >> 8), @intCast(total & 0xff) };
        var out_buf: [5 + 16385 + 16]u8 = undefined;
        const out = out_buf[0 .. 5 + total];
        @memcpy(out[0..5], &header);
        // AEAD record limit (RFC 8446 5.3): AES-GCM keys must
        // rotate (KeyUpdate) well before seq exhaustion.
        if (self.cipher == .aes128gcm and self.write_keys.seq >= (1 << 24))
            return error.KeyUpdateRequired;
        const n = nonce(self.write_keys.iv, self.write_keys.seq);
        self.write_keys.seq += 1;
        switch (self.cipher) {
            .aes128gcm => {
                var tag: [16]u8 = undefined;
                std.crypto.aead.aes_gcm.Aes128Gcm.encrypt(
                    out[5 .. 5 + inner.len],
                    &tag,
                    inner,
                    &header,
                    n,
                    self.write_keys.key[0..16].*,
                );
                @memcpy(out[5 + inner.len ..], &tag);
            },
            .chacha20 => {
                var tag: [16]u8 = undefined;
                std.crypto.aead.chacha_poly.ChaCha20Poly1305.encrypt(
                    out[5 .. 5 + inner.len],
                    &tag,
                    inner,
                    &header,
                    n,
                    self.write_keys.key,
                );
                @memcpy(out[5 + inner.len ..], &tag);
            },
        }
        try conn.rawWriteAll(out);
    }
    fn writePlain(self: *TlsConn, conn: *Conn, data: []const u8) !void {
        self.write_mutex.lockUncancelable(conn.server.io);
        defer self.write_mutex.unlock(conn.server.io);
        var off: usize = 0;
        while (off < data.len) {
            const n = @min(data.len - off, 16384);
            try self.encryptRecord(conn, 23, data[off .. off + n]);
            off += n;
        }
        if (data.len == 0) try self.encryptRecord(conn, 23, "");
    }
    /// Read one decrypted record; returns content type, appends payload
    /// to `out` (handshake) or plain buffer (app data).
    fn readRecord(self: *TlsConn, conn: *Conn) !u8 {
        var header: [5]u8 = undefined;
        try readRawExact(conn, &header);
        const len = std.mem.readInt(u16, header[3..5], .big);
        if (len > 16645) return error.RecordTooLarge;
        // Stack record buffer + in-place decrypt: was two heap
        // allocs per record.
        var payload_buf: [16645]u8 = undefined;
        const payload = payload_buf[0..len];
        try readRawExact(conn, payload);
        if (header[0] == 20) {
            // Middlebox-compat CCS: exactly one, before the
            // handshake completes, payload must be {1} with a
            // legacy version. Unbounded/unvalidated CCS was a
            // free record-flood lane past every other check.
            self.ccs_seen += 1;
            if (self.handshake_done or self.ccs_seen > 1 or
                len != 1 or payload[0] != 1 or
                header[1] != 3 or header[2] != 3)
                return error.BadRecord;
            return 20;
        }
        if (header[0] == 21) return error.Alert;
        if (header[0] != 23) return error.BadRecord;
        if (len < 17) return error.BadRecord;
        const cipher_text = payload[0 .. len - 16];
        const tag = payload[len - 16 ..][0..16].*;
        const plain = cipher_text; // decrypt in place
        if (self.cipher == .aes128gcm and self.read_keys.seq >= (1 << 24))
            return error.KeyUpdateRequired;
        const n = nonce(self.read_keys.iv, self.read_keys.seq);
        switch (self.cipher) {
            .aes128gcm => std.crypto.aead.aes_gcm.Aes128Gcm.decrypt(
                plain,
                cipher_text,
                tag,
                &header,
                n,
                self.read_keys.key[0..16].*,
            ) catch return error.DecryptFailed,
            .chacha20 => std.crypto.aead.chacha_poly.ChaCha20Poly1305.decrypt(
                plain,
                cipher_text,
                tag,
                &header,
                n,
                self.read_keys.key,
            ) catch return error.DecryptFailed,
        }
        self.read_keys.seq += 1;
        // strip padding zeros; last nonzero byte is content type
        var end = plain.len;
        while (end > 0 and plain[end - 1] == 0) end -= 1;
        if (end == 0) return error.BadRecord;
        const ctype = plain[end - 1];
        const content = plain[0 .. end - 1];
        if (ctype == 23) {
            if (self.plain_pos > 0) {
                const rest = self.plain.items[self.plain_pos..];
                @memmove(self.plain.items[0..rest.len], rest);
                self.plain.items.len = rest.len;
                self.plain_pos = 0;
            }
            try self.plain.appendSlice(galloc, content);
        } else if (ctype == 22) {
            // Handshake (Finished / KeyUpdate): append to the
            // reassembly buffer; caller parses whole messages.
            if (self.hs_frag.items.len + content.len > 65536)
                return error.BadRecord;
            try self.hs_frag.appendSlice(galloc, content);
        } else if (ctype == 21) {
            return error.Alert;
        } else {
            return error.BadRecord; // unknown inner content type
        }
        return ctype;
    }
    fn readPlain(self: *TlsConn, conn: *Conn, buf: []u8) !usize {
        while (self.plain_pos >= self.plain.items.len) {
            // Drain any complete post-handshake messages first
            // (a KeyUpdate coalesced with Finished, or split
            // across records, waits in hs_frag).
            if (try self.handlePostHandshake(conn)) continue;
            const ctype = self.readRecord(conn) catch return error.ReadFailed;
            if (ctype == 22) {
                _ = try self.handlePostHandshake(conn);
            }
        }
        const avail = self.plain.items[self.plain_pos..];
        const n = @min(buf.len, avail.len);
        @memcpy(buf[0..n], avail[0..n]);
        self.plain_pos += n;
        return n;
    }
    /// Parse whole handshake messages out of hs_frag. Returns
    /// true if at least one complete message was consumed.
    /// Incomplete trailing bytes stay buffered for the next
    /// record (fragmented KeyUpdate).
    fn handlePostHandshake(self: *TlsConn, conn: *Conn) !bool {
        var consumed_any = false;
        while (self.hs_frag.items.len >= 4) {
            const msg = self.hs_frag.items;
            const msg_len = (@as(usize, msg[1]) << 16) |
                (@as(usize, msg[2]) << 8) | msg[3];
            if (msg_len > 65536) return error.BadRecord;
            if (msg.len < 4 + msg_len) break; // fragmented: wait
            const body = msg[4 .. 4 + msg_len];
            if (msg[0] == 24) {
                // KeyUpdate body is exactly one byte:
                // 0 = update_not_requested, 1 = requested.
                if (msg_len != 1 or body[0] > 1) return error.BadRecord;
                const requested = body[0] == 1;
                var next: [32]u8 = undefined;
                expandLabel(self.read_secret, "traffic upd", "", &next);
                self.read_secret = next;
                self.read_keys = trafficKeys(next, self.cipher);
                if (requested) {
                    // Rotate write keys under write_mutex: a
                    // concurrent WS sender encrypting without
                    // it would race seq (AEAD nonce reuse).
                    self.write_mutex.lockUncancelable(conn.server.io);
                    const enc_result = self.encryptRecord(conn, 22, &[_]u8{ 24, 0, 0, 1, 0 });
                    var wnext: [32]u8 = undefined;
                    expandLabel(self.write_secret, "traffic upd", "", &wnext);
                    self.write_secret = wnext;
                    self.write_keys = trafficKeys(wnext, self.cipher);
                    self.write_mutex.unlock(conn.server.io);
                    try enc_result;
                }
            }
            // Other post-handshake types from a client
            // (NewSessionTicket is server-only): skip the
            // framed message, never desync on its length.
            const rest = self.hs_frag.items[4 + msg_len ..];
            std.mem.copyForwards(u8, self.hs_frag.items[0..rest.len], rest);
            self.hs_frag.items.len = rest.len;
            consumed_any = true;
        }
        return consumed_any;
    }
    fn sendCloseNotify(self: *TlsConn, conn: *Conn) void {
        self.write_mutex.lockUncancelable(conn.server.io);
        defer self.write_mutex.unlock(conn.server.io);
        self.encryptRecord(conn, 21, &[_]u8{ 1, 0 }) catch {};
    }
};

fn readRawExact(conn: *Conn, out: []u8) !void {
    var off: usize = 0;
    while (off < out.len) {
        const n = try conn.rawRead(out[off..]);
        if (n == 0) return error.EndOfStream;
        off += n;
    }
}

fn sendAlert(conn: *Conn, code: u8) void {
    conn.rawWriteAll(&[_]u8{ 21, 3, 3, 0, 2, 2, code }) catch {};
}

fn handshakeMsg(alloc_list: *std.ArrayList(u8), msg_type: u8, body: []const u8) !void {
    try alloc_list.append(galloc, msg_type);
    try alloc_list.append(galloc, @intCast((body.len >> 16) & 0xff));
    try alloc_list.append(galloc, @intCast((body.len >> 8) & 0xff));
    try alloc_list.append(galloc, @intCast(body.len & 0xff));
    try alloc_list.appendSlice(galloc, body);
}

fn tlsHandshake(server: *Server, conn: *Conn, cfg: *TlsConfig) !*TlsConn {
    // --- read ClientHello (possibly fragmented across records) ---
    var hs: std.ArrayList(u8) = .empty;
    defer hs.deinit(galloc);
    var client_hello: []u8 = &.{};
    while (true) {
        var header: [5]u8 = undefined;
        try readRawExact(conn, &header);
        if (header[0] != 22) {
            sendAlert(conn, 10);
            return error.BadHandshake;
        }
        const len = std.mem.readInt(u16, header[3..5], .big);
        if (len > 16645) return error.BadHandshake;
        const payload = try galloc.alloc(u8, len);
        defer galloc.free(payload);
        try readRawExact(conn, payload);
        try hs.appendSlice(galloc, payload);
        if (hs.items.len >= 4) {
            const msg_len = (@as(usize, hs.items[1]) << 16) | (@as(usize, hs.items[2]) << 8) | hs.items[3];
            if (hs.items.len >= 4 + msg_len) {
                client_hello = try galloc.dupe(u8, hs.items[0 .. 4 + msg_len]);
                break;
            }
        }
        if (hs.items.len > 65536) return error.BadHandshake;
    }
    defer galloc.free(client_hello);
    if (client_hello[0] != 1) {
        sendAlert(conn, 10);
        return error.BadHandshake;
    }
    // --- parse ClientHello body ---
    const body = client_hello[4..];
    var p: usize = 0;
    const need = struct {
        fn take(b: []const u8, pos: *usize, n: usize) ![]const u8 {
            if (pos.* + n > b.len) return error.BadHandshake;
            defer pos.* += n;
            return b[pos.* .. pos.* + n];
        }
    };
    _ = try need.take(body, &p, 2 + 32); // legacy version + random
    const sid_len = (try need.take(body, &p, 1))[0];
    if (sid_len > 32) return error.BadHandshake; // RFC 8446 legacy_session_id
    const session_id = try need.take(body, &p, sid_len);
    const cs_len = std.mem.readInt(u16, (try need.take(body, &p, 2))[0..2], .big);
    const cipher_suites = try need.take(body, &p, cs_len);
    const comp_len = (try need.take(body, &p, 1))[0];
    _ = try need.take(body, &p, comp_len);
    var cipher: ?Cipher = null;
    var i: usize = 0;
    while (i + 2 <= cipher_suites.len) : (i += 2) {
        const cs = std.mem.readInt(u16, cipher_suites[i..][0..2], .big);
        if (cs == 0x1301) cipher = .aes128gcm;
        if (cs == 0x1303 and cipher == null) cipher = .chacha20;
    }
    const chosen_cipher = cipher orelse {
        sendAlert(conn, 40);
        return error.NoCipher;
    };
    var client_pub: ?[32]u8 = null;
    var supports_tls13 = false;
    var alpn_http11 = false;
    var sig_algs_ok = false;
    var sig_algs_seen = false;
    if (p + 2 <= body.len) {
        const ext_total = std.mem.readInt(u16, body[p..][0..2], .big);
        p += 2;
        const ext_end = @min(body.len, p + ext_total);
        while (p + 4 <= ext_end) {
            const etype = std.mem.readInt(u16, body[p..][0..2], .big);
            const elen = std.mem.readInt(u16, body[p + 2 ..][0..2], .big);
            p += 4;
            if (p + elen > ext_end) break;
            const edata = body[p .. p + elen];
            p += elen;
            switch (etype) {
                43 => { // supported_versions
                    if (edata.len >= 1) {
                        var q: usize = 1;
                        while (q + 2 <= edata.len) : (q += 2) {
                            if (std.mem.readInt(u16, edata[q..][0..2], .big) == 0x0304) supports_tls13 = true;
                        }
                    }
                },
                51 => { // key_share
                    if (edata.len >= 2) {
                        var q: usize = 2;
                        while (q + 4 <= edata.len) {
                            const group = std.mem.readInt(u16, edata[q..][0..2], .big);
                            const klen = std.mem.readInt(u16, edata[q + 2 ..][0..2], .big);
                            q += 4;
                            if (q + klen > edata.len) break;
                            if (group == 0x001d and klen == 32) {
                                client_pub = edata[q..][0..32].*;
                            }
                            q += klen;
                        }
                    }
                },
                16 => { // ALPN: u16 list len, then len-prefixed names
                    if (edata.len >= 2) {
                        const list_len = std.mem.readInt(u16, edata[0..2], .big);
                        var q: usize = 2;
                        const list_end = @min(edata.len, 2 + list_len);
                        while (q < list_end) {
                            const nlen = edata[q];
                            q += 1;
                            if (q + nlen > list_end) break;
                            if (std.mem.eql(u8, edata[q .. q + nlen], "http/1.1"))
                                alpn_http11 = true;
                            q += nlen;
                        }
                    }
                },
                13 => { // signature_algorithms: u16 list len + pairs
                    if (sig_algs_seen) return error.BadHandshake;
                    sig_algs_seen = true;
                    const want: u16 = if (cfg.kind == .ed25519) 0x0807 else 0x0403;
                    sig_algs_ok = false;
                    if (edata.len >= 2) {
                        const list_len = std.mem.readInt(u16, edata[0..2], .big);
                        const list_end = @min(edata.len, 2 + list_len);
                        var q: usize = 2;
                        while (q + 2 <= list_end) : (q += 2) {
                            if (std.mem.readInt(u16, edata[q..][0..2], .big) == want) sig_algs_ok = true;
                        }
                    }
                },
                else => {},
            }
        }
    }
    if (!supports_tls13 or client_pub == null or !sig_algs_ok) {
        sendAlert(conn, 40);
        return error.BadHandshake;
    }
    // --- ServerHello ---
    var seed: [32]u8 = undefined;
    server.io.random(&seed);
    const kp = std.crypto.dh.X25519.KeyPair.generateDeterministic(seed);
    const shared = std.crypto.dh.X25519.scalarmult(kp.secret_key, client_pub.?) catch {
        sendAlert(conn, 40);
        return error.BadHandshake;
    };
    var server_random: [32]u8 = undefined;
    server.io.random(&server_random);
    var sh_body: std.ArrayList(u8) = .empty;
    defer sh_body.deinit(galloc);
    try sh_body.appendSlice(galloc, &[_]u8{ 3, 3 });
    try sh_body.appendSlice(galloc, &server_random);
    try sh_body.append(galloc, @intCast(session_id.len));
    try sh_body.appendSlice(galloc, session_id);
    const cs_bytes: [2]u8 = if (chosen_cipher == .aes128gcm) .{ 0x13, 0x01 } else .{ 0x13, 0x03 };
    try sh_body.appendSlice(galloc, &cs_bytes);
    try sh_body.append(galloc, 0); // compression
    // extensions: supported_versions + key_share
    var sh_ext: std.ArrayList(u8) = .empty;
    defer sh_ext.deinit(galloc);
    try sh_ext.appendSlice(galloc, &[_]u8{ 0, 43, 0, 2, 3, 4 });
    try sh_ext.appendSlice(galloc, &[_]u8{ 0, 51, 0, 36, 0, 29, 0, 32 });
    try sh_ext.appendSlice(galloc, &kp.public_key);
    try sh_body.append(galloc, @intCast(sh_ext.items.len >> 8));
    try sh_body.append(galloc, @intCast(sh_ext.items.len & 0xff));
    try sh_body.appendSlice(galloc, sh_ext.items);
    var sh_msg: std.ArrayList(u8) = .empty;
    defer sh_msg.deinit(galloc);
    try handshakeMsg(&sh_msg, 2, sh_body.items);
    // send ServerHello record + dummy CCS (middlebox compat)
    {
        var rec: std.ArrayList(u8) = .empty;
        defer rec.deinit(galloc);
        try rec.appendSlice(galloc, &[_]u8{ 22, 3, 3, @intCast(sh_msg.items.len >> 8), @intCast(sh_msg.items.len & 0xff) });
        try rec.appendSlice(galloc, sh_msg.items);
        try rec.appendSlice(galloc, &[_]u8{ 20, 3, 3, 0, 1, 1 });
        try conn.rawWriteAll(rec.items);
    }
    // --- key schedule ---
    var transcript = Sha256.init(.{});
    transcript.update(client_hello);
    transcript.update(sh_msg.items);
    var th_ch_sh: [32]u8 = undefined;
    {
        var t = transcript;
        t.final(&th_ch_sh);
    }
    const zeros: [32]u8 = @splat(0);
    const early = Hkdf.extract(&zeros, &zeros);
    var empty_hash: [32]u8 = undefined;
    Sha256.hash("", &empty_hash, .{});
    const derived1 = deriveSecret(early, "derived", empty_hash);
    const handshake_secret = Hkdf.extract(&derived1, &shared);
    const c_hs = deriveSecret(handshake_secret, "c hs traffic", th_ch_sh);
    const s_hs = deriveSecret(handshake_secret, "s hs traffic", th_ch_sh);
    const derived2 = deriveSecret(handshake_secret, "derived", empty_hash);
    const master = Hkdf.extract(&derived2, &zeros);

    const tls = try galloc.create(TlsConn);
    tls.* = .{
        .cipher = chosen_cipher,
        .read_keys = trafficKeys(c_hs, chosen_cipher),
        .write_keys = trafficKeys(s_hs, chosen_cipher),
        .read_secret = c_hs,
        .write_secret = s_hs,
    };
    errdefer {
        tls.deinit();
        galloc.destroy(tls);
    }
    // --- encrypted flight: EE, Certificate, CertVerify, Finished ---
    var flight: std.ArrayList(u8) = .empty;
    defer flight.deinit(galloc);
    {
        var ee: std.ArrayList(u8) = .empty;
        defer ee.deinit(galloc);
        if (alpn_http11) {
            // extensions len, ALPN ext: list len, proto len, "http/1.1"
            try ee.appendSlice(galloc, &[_]u8{ 0, 15, 0, 16, 0, 11, 0, 9, 8 });
            try ee.appendSlice(galloc, "http/1.1");
        } else {
            try ee.appendSlice(galloc, &[_]u8{ 0, 0 });
        }
        try handshakeMsg(&flight, 8, ee.items);
        transcript.update(flight.items);
    }
    {
        var cert_body: std.ArrayList(u8) = .empty;
        defer cert_body.deinit(galloc);
        try cert_body.append(galloc, 0); // request context
        var entries: std.ArrayList(u8) = .empty;
        defer entries.deinit(galloc);
        for (cfg.certs_der) |der| {
            try entries.append(galloc, @intCast((der.len >> 16) & 0xff));
            try entries.append(galloc, @intCast((der.len >> 8) & 0xff));
            try entries.append(galloc, @intCast(der.len & 0xff));
            try entries.appendSlice(galloc, der);
            try entries.appendSlice(galloc, &[_]u8{ 0, 0 }); // extensions
        }
        try cert_body.append(galloc, @intCast((entries.items.len >> 16) & 0xff));
        try cert_body.append(galloc, @intCast((entries.items.len >> 8) & 0xff));
        try cert_body.append(galloc, @intCast(entries.items.len & 0xff));
        try cert_body.appendSlice(galloc, entries.items);
        const before = flight.items.len;
        try handshakeMsg(&flight, 11, cert_body.items);
        transcript.update(flight.items[before..]);
    }
    {
        var th: [32]u8 = undefined;
        var t = transcript;
        t.final(&th);
        // signed content: 64 spaces + context + 0x00 + transcript hash
        var content: std.ArrayList(u8) = .empty;
        defer content.deinit(galloc);
        try content.appendNTimes(galloc, ' ', 64);
        try content.appendSlice(galloc, "TLS 1.3, server CertificateVerify");
        try content.append(galloc, 0);
        try content.appendSlice(galloc, &th);
        var cv_body: std.ArrayList(u8) = .empty;
        defer cv_body.deinit(galloc);
        switch (cfg.kind) {
            .ed25519 => {
                const ed_kp = cfg.ed_kp.?;
                const sig = try ed_kp.sign(content.items, null);
                try cv_body.appendSlice(galloc, &[_]u8{ 0x08, 0x07, 0, 64 });
                try cv_body.appendSlice(galloc, &sig.toBytes());
            },
            .ecdsa_p256 => {
                const Ecdsa = std.crypto.sign.ecdsa.EcdsaP256Sha256;
                const ec_kp = cfg.ec_kp.?;
                var noise: [32]u8 = undefined;
                server.io.random(&noise);
                const sig = try ec_kp.sign(content.items, noise);
                var der_buf: [Ecdsa.Signature.der_encoded_length_max]u8 = undefined;
                const der_sig = sig.toDer(&der_buf);
                try cv_body.appendSlice(galloc, &[_]u8{ 0x04, 0x03 });
                try cv_body.append(galloc, @intCast(der_sig.len >> 8));
                try cv_body.append(galloc, @intCast(der_sig.len & 0xff));
                try cv_body.appendSlice(galloc, der_sig);
            },
        }
        const before = flight.items.len;
        try handshakeMsg(&flight, 15, cv_body.items);
        transcript.update(flight.items[before..]);
    }
    {
        var th: [32]u8 = undefined;
        var t = transcript;
        t.final(&th);
        var finished_key: [32]u8 = undefined;
        expandLabel(s_hs, "finished", "", &finished_key);
        var verify: [32]u8 = undefined;
        HmacSha256.create(&verify, &th, &finished_key);
        const before = flight.items.len;
        try handshakeMsg(&flight, 20, &verify);
        transcript.update(flight.items[before..]);
    }
    try tls.encryptRecord(conn, 22, flight.items);
    // app secrets from transcript through server Finished
    var th_full: [32]u8 = undefined;
    {
        var t = transcript;
        t.final(&th_full);
    }
    const c_ap = deriveSecret(master, "c ap traffic", th_full);
    const s_ap = deriveSecret(master, "s ap traffic", th_full);
    // --- read client Finished (may be fragmented across
    // records, or coalesced with a following KeyUpdate) ---
    while (true) {
        if (tls.hs_frag.items.len >= 4) {
            const msg = tls.hs_frag.items;
            const msg_len = (@as(usize, msg[1]) << 16) |
                (@as(usize, msg[2]) << 8) | msg[3];
            if (msg[0] != 20 or msg_len != 32) return error.BadHandshake;
            if (msg.len >= 4 + msg_len) {
                var finished_key: [32]u8 = undefined;
                expandLabel(c_hs, "finished", "", &finished_key);
                var expected: [32]u8 = undefined;
                HmacSha256.create(&expected, &th_full, &finished_key);
                if (!std.crypto.timing_safe.eql([32]u8, expected, msg[4..36].*)) {
                    return error.BadFinished;
                }
                // Keep any coalesced bytes for readPlain.
                const rest = tls.hs_frag.items[4 + msg_len ..];
                std.mem.copyForwards(u8, tls.hs_frag.items[0..rest.len], rest);
                tls.hs_frag.items.len = rest.len;
                break;
            }
        }
        const ctype = try tls.readRecord(conn);
        if (ctype != 20 and ctype != 22) return error.BadHandshake;
    }
    tls.handshake_done = true;
    tls.plain.clearRetainingCapacity();
    tls.plain_pos = 0;
    tls.read_secret = c_ap;
    tls.write_secret = s_ap;
    tls.read_keys = trafficKeys(c_ap, chosen_cipher);
    tls.write_keys = trafficKeys(s_ap, chosen_cipher);
    return tls;
}


