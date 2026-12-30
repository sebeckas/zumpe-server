const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const rooms = new Map();

function getRoom(code) {
  const key = (code || "ZUMPE").toUpperCase();
  if (!rooms.has(key)) rooms.set(key, { players: {}, holes: [] });
  return rooms.get(key);
}

io.on("connection", (socket) => {
  let currentRoom = "ZUMPE";

  socket.on("room:join", ({ room, nick, id }) => {
    currentRoom = (room || "ZUMPE").toUpperCase();
    socket.join(currentRoom);
    const r = getRoom(currentRoom);
    r.players[socket.id] = {
      id: id || socket.id,
      nick: (nick || "Žvejys").slice(0, 16),
      x: 0,
      z: 0,
      charIdx: 0,
      score: 0
    };
    socket.emit("holes:init", r.holes.slice(-40));
    io.to(currentRoom).emit("room:state", r.players);
  });

  socket.on("player:update", (data) => {
    const r = getRoom(data?.room || currentRoom);
    const prev = r.players[socket.id] || {};
    r.players[socket.id] = {
      ...prev,
      ...data,
      nick: (data?.nick || prev.nick || "Žvejys").slice(0, 16)
    };
    io.to(currentRoom).emit("room:state", r.players);
  });

  socket.on("hole:add", (hole) => {
    if (!hole || typeof hole.x !== "number" || typeof hole.z !== "number") return;
    const r = getRoom(currentRoom);
    const cleanHole = { x: hole.x, z: hole.z };
    r.holes.push(cleanHole);
    if (r.holes.length > 60) r.holes.shift();
    socket.to(currentRoom).emit("hole:add", cleanHole);
  });

  socket.on("catch:add", (data) => {
    const r = getRoom(data?.room || currentRoom);
    const player = r.players[socket.id];
    if (!player) return;

    const pts = typeof data?.pts === "number" && Number.isFinite(data.pts) ? data.pts : 0;
    if (pts > 0) {
      player.score = (player.score || 0) + pts;
    }

    const nick = (data?.nick || player.nick || "Žvejys").slice(0, 16);
    const fish = typeof data?.fish === "string" && data.fish.trim() ? data.fish.trim() : "žuvis";
    const kg = typeof data?.kg === "number" && Number.isFinite(data.kg) ? data.kg.toFixed(1) : String(data?.kg || "0.0");

    io.to(currentRoom).emit("catch:notify", {
      nick,
      fish,
      kg,
      pts
    });
    io.to(currentRoom).emit("room:state", r.players);
  });

  socket.on("disconnect", () => {
    const r = getRoom(currentRoom);
    delete r.players[socket.id];
    io.to(currentRoom).emit("room:state", r.players);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Zumpės Socket.io serveris: :${PORT}`));
