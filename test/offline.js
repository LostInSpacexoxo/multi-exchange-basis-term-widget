// Redirect the SDK transports before importing any clients, including CommonJS clients.
import http from "node:http";
import https from "node:https";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (options.host !== "127.0.0.1") throw new Error("Offline test blocked external connection");
  return connect.apply(this, args);
};
for (const name of [
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "ALL_PROXY",
  "http_proxy",
  "https_proxy",
  "all_proxy",
])
  delete process.env[name];
https.request = (options, callback) => {
  const port = Number(process.env.MOCK_PORT);
  if (!port) throw new Error("Missing local fixture server");
  return http.request(
    {
      hostname: "127.0.0.1",
      port,
      path: options.path,
      method: options.method,
      headers: options.headers,
    },
    callback,
  );
};
syncBuiltinESMExports();
