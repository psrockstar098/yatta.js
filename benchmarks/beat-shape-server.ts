/**
 * Minimal BEAT v1 line-protocol server for tests/benchmarks when a real
 * beat-zig binary is unavailable. NOT a BEAT replacement: PING/SET/GET/
 * INCR/DEL/PUBLISH only, in-memory, one process.
 * Usage: bun benchmarks/beat-shape-server.ts [port]  (prints chosen port)
 */
const store = new Map<string, string>();
const server = Bun.listen({
  hostname: "127.0.0.1",
  port: Number(process.argv[2] ?? 0),
  socket: {
    data(socket, data) {
      for (const line of new TextDecoder().decode(data).split("\n")) {
        if (!line) continue;
        const [cmd, key, value] = line.split(" ");
        if (cmd === "PING") socket.write("+PONG\n");
        else if (cmd === "SET") {
          store.set(key!, value!);
          socket.write("+OK\n");
        } else if (cmd === "GET") socket.write(`$${store.get(key!) ?? -1}\n`);
        else if (cmd === "DEL") socket.write(`:${store.delete(key!) ? 1 : 0}\n`);
        else if (cmd === "INCR") {
          const n = Number(store.get(key!) ?? 0) + 1;
          store.set(key!, String(n));
          socket.write(`:${n}\n`);
        } else if (cmd === "PUBLISH") socket.write(":0\n");
        else socket.write("-ERR unknown\n");
      }
    },
  },
});
console.log(server.port);
