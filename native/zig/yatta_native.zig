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
    var scanner = std.json.Scanner.initCompleteInput(std.heap.page_allocator, data);
    defer scanner.deinit();
    var count: i64 = 0;
    var depth: i64 = 0;
    while (true) {
        const tok = scanner.next() catch return -1;
        switch (tok) {
            .object_begin, .array_begin => {
                count += 1;
                depth += 1;
            },
            .object_end, .array_end => depth -= 1,
            .string, .number, .true, .false, .null => count += 1,
            .end_of_document => break,
            else => {},
        }
        if (depth < 0) return -1;
    }
    if (depth != 0) return -1;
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
    var qnorm: f64 = 0;
    for (q[0..dim]) |x| qnorm += @as(f64, x) * x;
    qnorm = @sqrt(qnorm);
    if (qnorm == 0) return -1;
    const inv: f32 = @floatCast(1.0 / qnorm);
    for (0..count) |row| {
        const vec = v[row * dim .. row * dim + dim];
        // 4-wide unrolled dot; compiler vectorizes on ReleaseFast.
        var acc: @Vector(4, f32) = @splat(0);
        var i: usize = 0;
        while (i + 4 <= dim) : (i += 4) {
            const a: @Vector(4, f32) = q[i..][0..4].*;
            const b: @Vector(4, f32) = vec[i..][0..4].*;
            acc += a * b;
        }
        var sum: f32 = @reduce(.Add, acc);
        while (i < dim) : (i += 1) sum += q[i] * vec[i];
        o[row] = sum * inv;
    }
    return 0;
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
    var write_buf: [8192]u8 = undefined;
    var writer = std.Io.net.Stream.Writer.init(stream, io, &write_buf);
    writer.interface.writeAll(c[0..cmds_len]) catch return -3;
    writer.interface.flush() catch return -3;
    var read_buf: [8192]u8 = undefined;
    var reader = std.Io.net.Stream.Reader.init(stream, io, &read_buf);
    var written: usize = 0;
    var lines: usize = 0;
    while (lines < reply_lines) {
        const line = reader.interface.takeDelimiterInclusive('\n') catch return -3;
        if (written + line.len > out_cap) return -4;
        @memcpy(o[written .. written + line.len], line);
        written += line.len;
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
    const alloc = std.heap.page_allocator;
    const io = globalIo();
    var client: std.http.Client = .{ .allocator = alloc, .io = io };
    defer client.deinit();
    if (ca_len > 0) {
        // Seed the CA bundle with the caller's PEM (private CA / tests).
        // Setting `now` stops the client rescanning system roots over it.
        var bundle: std.crypto.Certificate.Bundle = .empty;
        const pem = ca_pem.?[0..ca_len];
        addPemCerts(&bundle, alloc, pem) catch return -2;
        client.ca_bundle = bundle;
        client.now = std.Io.Clock.real.now(io);
    }
    var aw: std.Io.Writer.Allocating = .init(alloc);
    defer aw.deinit();
    const result = client.fetch(.{
        .location = .{ .url = u[0..url_len] },
        .response_writer = &aw.writer,
    }) catch return -2;
    const body = aw.writer.buffered();
    if (body.len > out_cap) return -3;
    @memcpy(o[0..body.len], body);
    if (status_out) |sp| sp.* = @intFromEnum(result.status);
    return @intCast(body.len);
}

fn addPemCerts(bundle: *std.crypto.Certificate.Bundle, alloc: std.mem.Allocator, pem: []const u8) !void {
    const now_sec = std.Io.Clock.real.now(globalIo()).toSeconds();
    var rest = pem;
    while (std.mem.indexOf(u8, rest, "-----BEGIN CERTIFICATE-----")) |start| {
        rest = rest[start + "-----BEGIN CERTIFICATE-----".len ..];
        const end = std.mem.indexOf(u8, rest, "-----END CERTIFICATE-----") orelse break;
        const b64 = std.mem.trim(u8, rest[0..end], " \t\r\n");
        rest = rest[end..];
        const decoder = std.base64.standard.decoderWithIgnore(" \t\r\n");
        const der_len = b64.len / 4 * 3 + 3;
        const decoded_start: u32 = @intCast(bundle.bytes.items.len);
        try bundle.bytes.resize(alloc, bundle.bytes.items.len + der_len);
        const written = try decoder.decode(bundle.bytes.items[decoded_start..], b64);
        bundle.bytes.items.len = decoded_start + written;
        try bundle.parseCert(alloc, decoded_start, now_sec);
    }
}

// ---------------------------------------------------------------------
// Full-lane stateful primitives. State lives in the native library
// (one process), guarded by one mutex. Every function has a JS twin in
// src/native with identical semantics. BEAT-backed variants in TS give
// the shared/multi-process version of cache/jobs/event/metrics.
// ---------------------------------------------------------------------

const SpinMutex = struct {
    locked: std.atomic.Value(bool) = .init(false),
    fn lock(self: *SpinMutex) void {
        while (self.locked.swap(true, .acquire)) std.atomic.spinLoopHint();
    }
    fn unlock(self: *SpinMutex) void {
        self.locked.store(false, .release);
    }
};
var state_mutex: SpinMutex = .{};
const galloc = std.heap.smp_allocator;

fn slice(ptr: ?[*]const u8, len: usize) ?[]const u8 {
    if (len == 0) return &.{};
    const p = ptr orelse return null;
    return p[0..len];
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
        if (pattern.len == 0) continue;
        var params_buf: [4096]u8 = undefined;
        var params_len: usize = 0;
        if (matchPattern(pattern, path_s, &params_buf, &params_len)) {
            _ = writeOut(out, out_cap, params_buf[0..params_len]);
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
                if (!first) {
                    rest[rest_len] = '/';
                    rest_len += 1;
                }
                first = false;
                if (rest_len + part.len > rest.len) return false;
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
var cache_map: std.StringHashMapUnmanaged(CacheEntry) = .empty;
var cache_hits: u64 = 0;
var cache_misses: u64 = 0;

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
    state_mutex.lock();
    defer state_mutex.unlock();
    const key_copy = galloc.dupe(u8, k) catch return -2;
    const val_copy = galloc.dupe(u8, v) catch return -2;
    const gop = cache_map.getOrPut(galloc, key_copy) catch return -2;
    if (gop.found_existing) {
        galloc.free(gop.value_ptr.value);
        galloc.free(key_copy);
    }
    gop.value_ptr.* = .{
        .value = val_copy,
        .expires_at_ms = if (ttl_ms <= 0) std.math.maxInt(i64) else now_ms + ttl_ms,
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
    state_mutex.lock();
    defer state_mutex.unlock();
    const entry = cache_map.get(k) orelse {
        cache_misses += 1;
        return -1;
    };
    if (now_ms >= entry.expires_at_ms) {
        cache_misses += 1;
        return -1;
    }
    cache_hits += 1;
    return writeOut(out, out_cap, entry.value);
}

pub export fn yatta_cache_del(key: ?[*]const u8, key_len: usize) i32 {
    const k = slice(key, key_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    if (cache_map.fetchRemove(k)) |kv| {
        galloc.free(kv.key);
        galloc.free(kv.value.value);
        return 1;
    }
    return 0;
}

/// Writes "hits misses size" text. Observability snapshot.
pub export fn yatta_cache_stats(out: ?[*]u8, out_cap: usize) i64 {
    state_mutex.lock();
    defer state_mutex.unlock();
    var buf: [128]u8 = undefined;
    const text = std.fmt.bufPrint(&buf, "{d} {d} {d}", .{ cache_hits, cache_misses, cache_map.count() }) catch return -2;
    return writeOut(out, out_cap, text);
}

// --- Jobs: delay queue (min-heap by run_at) ---
const Job = struct { id: u64, run_at_ms: i64, payload: []u8 };
var jobs: std.ArrayList(Job) = .empty;
var next_job_id: u64 = 1;

pub export fn yatta_job_push(run_at_ms: i64, payload: ?[*]const u8, payload_len: usize) i64 {
    const p = slice(payload, payload_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const copy = galloc.dupe(u8, p) catch return -2;
    const id = next_job_id;
    next_job_id += 1;
    jobs.append(galloc, .{ .id = id, .run_at_ms = run_at_ms, .payload = copy }) catch return -2;
    return @intCast(id);
}

/// Pop the earliest due job (run_at <= now). Writes payload, returns
/// its length; -1 when nothing due. Job id written to id_out.
pub export fn yatta_job_pop_due(now_ms: i64, out: ?[*]u8, out_cap: usize, id_out: ?*u64) i64 {
    state_mutex.lock();
    defer state_mutex.unlock();
    var best: ?usize = null;
    for (jobs.items, 0..) |job, i| {
        if (job.run_at_ms <= now_ms and (best == null or job.run_at_ms < jobs.items[best.?].run_at_ms))
            best = i;
    }
    const idx = best orelse return -1;
    const job = jobs.orderedRemove(idx);
    defer galloc.free(job.payload);
    if (id_out) |p| p.* = job.id;
    return writeOut(out, out_cap, job.payload);
}

pub export fn yatta_job_count() i64 {
    state_mutex.lock();
    defer state_mutex.unlock();
    return @intCast(jobs.items.len);
}

// --- Events: ring buffer with sequence numbers ---
const Event = struct { seq: u64, topic: []u8, payload: []u8 };
var events: std.ArrayList(Event) = .empty;
var next_seq: u64 = 1;
const max_events = 1024;

pub export fn yatta_event_emit(
    topic: ?[*]const u8,
    topic_len: usize,
    payload: ?[*]const u8,
    payload_len: usize,
) i64 {
    const t = slice(topic, topic_len) orelse return -1;
    const p = slice(payload, payload_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const seq = next_seq;
    next_seq += 1;
    events.append(galloc, .{
        .seq = seq,
        .topic = galloc.dupe(u8, t) catch return -2,
        .payload = galloc.dupe(u8, p) catch return -2,
    }) catch return -2;
    while (events.items.len > max_events) {
        const old = events.orderedRemove(0);
        galloc.free(old.topic);
        galloc.free(old.payload);
    }
    return @intCast(seq);
}

/// Poll events with seq > since_seq. Writes "seq topic payload\n"
/// lines, returns next cursor (last seq seen, or since_seq).
pub export fn yatta_event_poll(since_seq: u64, out: ?[*]u8, out_cap: usize) i64 {
    state_mutex.lock();
    defer state_mutex.unlock();
    var written: usize = 0;
    for (events.items) |event| {
        if (event.seq <= since_seq) continue;
        var line_buf: [8192]u8 = undefined;
        const line = std.fmt.bufPrint(&line_buf, "{d} {s} {s}\n", .{ event.seq, event.topic, event.payload }) catch continue;
        if (written + line.len > out_cap) break;
        const o = out orelse return -1;
        @memcpy(o[written .. written + line.len], line);
        written += line.len;
    }
    // Encode: cursor in high bits is fragile; caller reads lines and
    // tracks last seq. Return bytes written; cursor via last line.
    return @intCast(written);
}

// --- Reliability: token bucket + circuit breaker + backoff ---
const Bucket = struct { tokens: f64, updated_ms: i64 };
var buckets: std.StringHashMapUnmanaged(Bucket) = .empty;

pub export fn yatta_rate_allow(
    key: ?[*]const u8,
    key_len: usize,
    capacity: f64,
    refill_per_sec: f64,
    now_ms: i64,
) i32 {
    const k = slice(key, key_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const gop = buckets.getOrPut(galloc, k) catch return -2;
    if (!gop.found_existing) {
        gop.key_ptr.* = galloc.dupe(u8, k) catch return -2;
        gop.value_ptr.* = .{ .tokens = capacity, .updated_ms = now_ms };
    }
    const bucket = gop.value_ptr;
    const elapsed_sec = @as(f64, @floatFromInt(@max(now_ms - bucket.updated_ms, 0))) / 1000.0;
    bucket.tokens = @min(capacity, bucket.tokens + elapsed_sec * refill_per_sec);
    bucket.updated_ms = now_ms;
    if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return 1;
    }
    return 0;
}

const Breaker = struct { failures: u32, opened_at_ms: i64 };
var breakers: std.StringHashMapUnmanaged(Breaker) = .empty;

/// 1 = call allowed (closed or cooldown passed), 0 = open, reject fast.
pub export fn yatta_breaker_allow(
    name: ?[*]const u8,
    name_len: usize,
    threshold: u32,
    cooldown_ms: i64,
    now_ms: i64,
) i32 {
    const n = slice(name, name_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const breaker = breakers.get(n) orelse return 1;
    if (breaker.failures < threshold) return 1;
    return if (now_ms - breaker.opened_at_ms >= cooldown_ms) 1 else 0;
}

pub export fn yatta_breaker_record(
    name: ?[*]const u8,
    name_len: usize,
    success: i32,
    threshold: u32,
    now_ms: i64,
) i32 {
    const n = slice(name, name_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const gop = breakers.getOrPut(galloc, n) catch return -2;
    if (!gop.found_existing) {
        gop.key_ptr.* = galloc.dupe(u8, n) catch return -2;
        gop.value_ptr.* = .{ .failures = 0, .opened_at_ms = 0 };
    }
    if (success != 0) {
        gop.value_ptr.failures = 0;
    } else {
        gop.value_ptr.failures += 1;
        if (gop.value_ptr.failures >= threshold)
            gop.value_ptr.opened_at_ms = now_ms;
    }
    return @intCast(gop.value_ptr.failures);
}

/// Exponential backoff with deterministic jitter (seeded, testable).
pub export fn yatta_backoff_ms(attempt: u32, base_ms: i64, cap_ms: i64, seed: u64) i64 {
    var delay: i64 = base_ms;
    var i: u32 = 0;
    while (i < attempt and delay < cap_ms) : (i += 1) delay *= 2;
    delay = @min(delay, cap_ms);
    var x = seed ^ (@as(u64, attempt) *% 0x9e3779b97f4a7c15);
    x ^= x >> 33;
    x *%= 0xff51afd7ed558ccd;
    x ^= x >> 33;
    const jitter_span: u64 = @intCast(@divTrunc(delay, 4) + 1);
    return delay + @as(i64, @intCast(x % jitter_span));
}

// --- Observability: counters + histograms ---
var counters: std.StringHashMapUnmanaged(i64) = .empty;
const Histogram = struct { count: u64, sum: f64, min: f64, max: f64 };
var histograms: std.StringHashMapUnmanaged(Histogram) = .empty;

pub export fn yatta_metric_inc(name: ?[*]const u8, name_len: usize, delta: i64) i64 {
    const n = slice(name, name_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const gop = counters.getOrPut(galloc, n) catch return -2;
    if (!gop.found_existing) {
        gop.key_ptr.* = galloc.dupe(u8, n) catch return -2;
        gop.value_ptr.* = 0;
    }
    gop.value_ptr.* += delta;
    return gop.value_ptr.*;
}

pub export fn yatta_metric_get(name: ?[*]const u8, name_len: usize) i64 {
    const n = slice(name, name_len) orelse return 0;
    state_mutex.lock();
    defer state_mutex.unlock();
    return counters.get(n) orelse 0;
}

pub export fn yatta_histogram_observe(name: ?[*]const u8, name_len: usize, value: f64) i32 {
    const n = slice(name, name_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    const gop = histograms.getOrPut(galloc, n) catch return -2;
    if (!gop.found_existing) {
        gop.key_ptr.* = galloc.dupe(u8, n) catch return -2;
        gop.value_ptr.* = .{ .count = 0, .sum = 0, .min = value, .max = value };
    }
    const h = gop.value_ptr;
    h.count += 1;
    h.sum += value;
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
    state_mutex.lock();
    defer state_mutex.unlock();
    const h = histograms.get(n) orelse return -1;
    var buf: [256]u8 = undefined;
    const avg = if (h.count > 0) h.sum / @as(f64, @floatFromInt(h.count)) else 0;
    const text = std.fmt.bufPrint(&buf, "{d} {d:.3} {d:.3} {d:.3} {d:.3}", .{ h.count, h.sum, h.min, h.max, avg }) catch return -2;
    return writeOut(out, out_cap, text);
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
    const line_end = std.mem.indexOf(u8, h, "\r\n") orelse std.mem.indexOfScalar(u8, h, '\n') orelse return -1;
    const request_line = h[0..line_end];
    var parts = std.mem.splitScalar(u8, request_line, ' ');
    const method = parts.next() orelse return -1;
    const path = parts.next() orelse return -1;
    const version = parts.next() orelse return -1;
    if (!std.mem.startsWith(u8, version, "HTTP/")) return -1;
    var header_count: usize = 0;
    var content_length: i64 = 0;
    var rest = h[line_end..];
    while (std.mem.indexOf(u8, rest, "\n")) |nl| {
        rest = rest[nl + 1 ..];
        const end = std.mem.indexOfScalar(u8, rest, '\n') orelse rest.len;
        var line = rest[0..end];
        if (line.len > 0 and line[line.len - 1] == '\r') line = line[0 .. line.len - 1];
        if (line.len == 0) break;
        header_count += 1;
        if (std.ascii.startsWithIgnoreCase(line, "content-length:")) {
            const value = std.mem.trim(u8, line["content-length:".len..], " \t");
            content_length = std.fmt.parseInt(i64, value, 10) catch return -1;
        }
        if (end >= rest.len) break;
    }
    var buf: [4096]u8 = undefined;
    const text = std.fmt.bufPrint(&buf, "{s}\n{s}\n{d}\n{d}\n", .{ method, path, header_count, content_length }) catch return -4;
    return writeOut(out, out_cap, text);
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
    const ks = slice(keys, keys_len) orelse return -1;
    const o = out orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    var written: usize = 0;
    var it = std.mem.splitScalar(u8, ks, '\n');
    while (it.next()) |key| {
        if (key.len == 0) continue;
        const entry = cache_map.get(key);
        const value: []const u8 = if (entry != null and now_ms < entry.?.expires_at_ms) blk: {
            cache_hits += 1;
            break :blk entry.?.value;
        } else blk: {
            cache_misses += 1;
            break :blk "";
        };
        if (written + value.len + 1 > out_cap) return -4;
        @memcpy(o[written .. written + value.len], value);
        written += value.len;
        o[written] = '\n';
        written += 1;
    }
    return @intCast(written);
}

/// Pairs "key\tvalue" \n-separated, one TTL for all. Returns count set.
pub export fn yatta_cache_set_many(
    pairs: ?[*]const u8,
    pairs_len: usize,
    ttl_ms: i64,
    now_ms: i64,
) i64 {
    const ps = slice(pairs, pairs_len) orelse return -1;
    state_mutex.lock();
    defer state_mutex.unlock();
    var count: i64 = 0;
    var it = std.mem.splitScalar(u8, ps, '\n');
    while (it.next()) |line| {
        if (line.len == 0) continue;
        const tab = std.mem.indexOfScalar(u8, line, '\t') orelse continue;
        const key = line[0..tab];
        const value = line[tab + 1 ..];
        const key_copy = galloc.dupe(u8, key) catch return -2;
        const val_copy = galloc.dupe(u8, value) catch return -2;
        const gop = cache_map.getOrPut(galloc, key_copy) catch return -2;
        if (gop.found_existing) {
            galloc.free(gop.value_ptr.value);
            galloc.free(key_copy);
        }
        gop.value_ptr.* = .{
            .value = val_copy,
            .expires_at_ms = if (ttl_ms <= 0) std.math.maxInt(i64) else now_ms + ttl_ms,
        };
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
    state_mutex.lock();
    defer state_mutex.unlock();
    var count: i64 = 0;
    var it = std.mem.splitScalar(u8, ns, '\n');
    while (it.next()) |name| {
        if (name.len == 0) continue;
        const gop = counters.getOrPut(galloc, name) catch return -2;
        if (!gop.found_existing) {
            gop.key_ptr.* = galloc.dupe(u8, name) catch return -2;
            gop.value_ptr.* = 0;
        }
        gop.value_ptr.* += delta;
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
    state_mutex.lock();
    defer state_mutex.unlock();
    var count: i64 = 0;
    var it = std.mem.splitScalar(u8, ps, '\n');
    while (it.next()) |payload| {
        if (payload.len == 0) continue;
        const copy = galloc.dupe(u8, payload) catch return -2;
        const id = next_job_id;
        next_job_id += 1;
        jobs.append(galloc, .{ .id = id, .run_at_ms = run_at_ms, .payload = copy }) catch return -2;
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
    state_mutex.lock();
    defer state_mutex.unlock();
    var last: i64 = -1;
    var it = std.mem.splitScalar(u8, ls, '\n');
    while (it.next()) |line| {
        if (line.len == 0) continue;
        const tab = std.mem.indexOfScalar(u8, line, '\t') orelse continue;
        const seq = next_seq;
        next_seq += 1;
        events.append(galloc, .{
            .seq = seq,
            .topic = galloc.dupe(u8, line[0..tab]) catch return -2,
            .payload = galloc.dupe(u8, line[tab + 1 ..]) catch return -2,
        }) catch return -2;
        last = @intCast(seq);
    }
    while (events.items.len > max_events) {
        const old = events.orderedRemove(0);
        galloc.free(old.topic);
        galloc.free(old.payload);
    }
    return last;
}
