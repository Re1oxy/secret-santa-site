# secret-santa-site

A small Secret Santa site I made for New Year 2027 with friends. No accounts and no passwords, you just type your name and you're in.

The UI is in Ukrainian.

## What it does

- Everyone joins by typing their name. The name gets tied to that device (browser), so nobody can just type someone else's name and get into their account.
- On signup you get a personal 6-digit code (it's always shown on your card). To log in from another device, type your name + that code.
- There's a logout button, it shows your code one more time before logging you out.
- Lost your code? The organizer clicks "код" next to your name in the admin panel and gives you a one-time code.
- 3 wrong codes in a row and Santa pops up wagging his finger. Ай-ай-ай.
- You can rename yourself any time (the ✏️ next to your name). Names have to be unique.
- You can add wishes: what you want, what you definitely don't want, and links to stuff (up to 8).
- Wishes can be edited any time, even after the draw.
- The organizer presses "draw" and everyone gets a random person to gift. You only see your own person.
- Anonymous chat with two tabs:
  - "my giftee" - you write as Santa, they see "Secret Santa", not your name
  - "my Santa" - talk to whoever is gifting you
- The organizer can reset the draw and remove people (before the draw).

## Tech stack

- **Node.js** (18+), plain `http` module, no npm dependencies at all
- **JSON file** as storage (`data.json`), saved on every change
- **Vanilla HTML/CSS/JS** frontend, one file in `public/`, no frameworks or build step
- Polling for updates (state every 8s, chat every 3s)
- **Docker** for deploying
- Google Fonts (Unbounded + Rubik)

## Project structure

```
server.js          the whole backend + API
public/index.html  the whole frontend
package.json       just a start script
Dockerfile         for cloud hosting
```

## Config

All optional, set as environment variables:

| Variable    | What it does                                          | Default            |
|-------------|-------------------------------------------------------|--------------------|
| `PORT`      | port to listen on                                     | `3000`             |
| `DATA_DIR`  | folder where `data.json` is stored                    | project folder     |
| `ADMIN_KEY` | organizer key                                         | random, printed in the log |

The organizer panel is at `https://your-site/?admin=YOUR_KEY`. Don't send this link to anyone. The admin panel only shows up in the tab where you opened that link (it survives a reload, but other tabs and new tabs are normal).

To start a new game from scratch, delete `data.json` (or the file on your volume).

---

## Running it

The point is to have it on a public address so friends can open it from their phones. Pick whatever works for you, Railway is the easiest.

### 1. Railway (recommended)

Free plan, no card needed, $5 of usage a month which is way more than this needs. The app sleeps when nobody uses it and wakes up in a few seconds.

1. Go to https://railway.com and log in with GitHub.
2. **New Project** -> **Deploy from GitHub repo** -> pick this repo.
3. Open the service -> **Variables**, add:
   ```
   DATA_DIR=/data
   ADMIN_KEY=something-only-you-know
   ```
4. Right click the service (or Ctrl+K) -> **Add Volume**, mount path `/data`.
   Don't skip this, without a volume all data is gone after every redeploy.
5. **Settings** -> **Networking** -> **Generate Domain**. You get something like `https://secret-santa-xxxx.up.railway.app`.
6. Send that link to friends, open `https://.../?admin=something-only-you-know` yourself.

Railway picks up the Dockerfile automatically, nothing else to set up.

### 2. Fly.io

Also has a free monthly allowance.

1. Install flyctl: https://fly.io/docs/flyctl/install/
2. In the project folder:
   ```
   fly launch --no-deploy
   fly volumes create santa_data --size 1
   ```
3. Add this to the generated `fly.toml`:
   ```toml
   [mounts]
     source = "santa_data"
     destination = "/data"
   ```
   and check that `internal_port = 3000`.
4. Set the key and deploy:
   ```
   fly secrets set ADMIN_KEY=something-only-you-know
   fly deploy
   ```
5. Your site is at `https://<app-name>.fly.dev`.

### 3. Any VPS with Docker

```
docker build -t secret-santa .
docker run -d --name santa -p 80:3000 \
  -e ADMIN_KEY=something-only-you-know \
  -v santa-data:/data \
  --restart unless-stopped \
  secret-santa
```

Then it's on `http://your-server-ip`. Put nginx/caddy in front if you want https.

### 4. From your own PC with a tunnel

Good for a quick test or if you don't want to deploy. Works behind any router/NAT, nothing to configure. The site is only up while your PC and both terminals are running.

```
node server.js
```

in a second terminal:

```
cloudflared tunnel --url http://localhost:3000
```

It prints a `https://something.trycloudflare.com` link, send that to friends. The link changes every time you restart cloudflared. `ngrok http 3000` works the same way.

cloudflared download: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/

### 5. From your own PC with port forwarding

Only works if you control the router and have a real public IP (not behind CGNAT, corporate network etc).

1. Run `node server.js` (or `PORT=80 node server.js`).
2. In the router settings forward external port 80 (or 3000) to your PC's local IP, port 3000.
3. Allow node through the firewall.
4. Friends open `http://your-public-ip:3000`.

### 6. Just local

```
node server.js
```

Open http://localhost:3000. People on the same Wi-Fi can use `http://your-local-ip:3000`.

---

## Notes

- There are no passwords on purpose. The login is a random token saved in the browser. If someone clears their browser data they need a new code from the organizer.
- After every 10 wrong codes the name is locked for 5 minutes, so codes can't really be brute forced. Admin one-time codes also die after 5 wrong tries.
- Draw needs at least 3 people. Nobody gets themselves.
- After the draw new people can't join. Reset the draw if someone was late.
