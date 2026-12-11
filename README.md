# secret-santa-site

Small secret santa site for me and my friends. No accounts, you just type your name.

- everyone joins with a name and can add what they want / don't want + links
- admin hits "draw", everyone only sees who they're gifting
- anonymous chat with your santa / your giftee

## Run locally

```
node server.js
```

Needs node 18+. Open http://localhost:3000. The admin link gets printed on start.

Data is saved to `data.json` (delete it to start over).

Env vars:
- `PORT` (default 3000)
- `DATA_DIR` - where data.json goes
- `ADMIN_KEY` - set your own admin key, otherwise it's random

## Deploy on Railway

1. New project -> deploy from github repo
2. Variables: `DATA_DIR=/data`, `ADMIN_KEY=whatever`
3. Add a volume mounted at `/data` (otherwise data is lost on redeploy)
4. Settings -> Networking -> generate domain
5. Open `https://your-domain/?admin=whatever` to get the admin panel

Quick test from your own pc without deploying: `cloudflared tunnel --url http://localhost:3000`
