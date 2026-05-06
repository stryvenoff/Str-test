// ══════════════════════════════════════════════════════
//  ChatRoom – Serveur WebSocket + HTTP
// ══════════════════════════════════════════════════════
const http = require('http');
const fs   = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

// ✅ IMPORTANT : port dynamique pour hébergement
const PORT = process.env.PORT || 3000;

// ── Historique en mémoire (200 messages max) ──
const history = [];
const MAX_HISTORY = 200;

// ── Serveur HTTP : sert index.html ──
const httpServer = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'index.html');
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(data);
  });
});

// ── Serveur WebSocket ──
const wss = new WebSocketServer({ server: httpServer });
const clients = new Map(); // ws → { id, name, avatar, color }

wss.on('connection', (ws) => {
  let userId = null;

  ws.on('message', (raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    switch (data.type) {

      case 'join':
        userId = data.id;
        clients.set(ws, {
          id: data.id,
          name: data.name,
          avatar: data.avatar,
          color: data.color
        });

        ws.send(JSON.stringify({ type: 'history', messages: history }));
        broadcastUsers();

        broadcast({
          type: 'system',
          text: `${data.avatar} ${data.name} a rejoint le chat`
        }, null);

        console.log(`[+] ${data.name} connecté (${clients.size} en ligne)`);
        break;

      case 'message':
        if (!userId) return;

        const msg = {
          id:     data.msg.id,
          userId: data.msg.userId,
          name:   data.msg.name,
          avatar: data.msg.avatar,
          color:  data.msg.color,
          text:   data.msg.text,
          ts:     data.msg.ts
        };

        history.push(msg);
        if (history.length > MAX_HISTORY) history.shift();

        broadcast({ type: 'message', msg }, null);
        break;

      case 'typing':
      case 'stop_typing':
        broadcast(data, ws);
        break;
    }
  });

  ws.on('close', () => {
    const user = clients.get(ws);
    if (user) {
      clients.delete(ws);
      broadcastUsers();

      broadcast({
        type: 'system',
        text: `${user.avatar} ${user.name} a quitté le chat`
      }, null);

      console.log(`[-] ${user.name} déconnecté (${clients.size} en ligne)`);
    }
  });
});

// ── Utilitaires ──
function broadcast(data, except) {
  const msg = JSON.stringify(data);
  for (const [ws] of clients) {
    if (ws !== except && ws.readyState === 1) {
      ws.send(msg);
    }
  }
}

function broadcastUsers() {
  const users = [...clients.values()];
  const msg = JSON.stringify({ type: 'users', users });

  for (const [ws] of clients) {
    if (ws.readyState === 1) {
      ws.send(msg);
    }
  }
}

// ── Démarrage ──
httpServer.listen(PORT, () => {
  console.log('\n════════════════════════════════════════');
  console.log('  💬 ChatRoom démarré !');
  console.log('════════════════════════════════════════');
  console.log(`  Port utilisé : ${PORT}`);
  console.log('════════════════════════════════════════\n');
});