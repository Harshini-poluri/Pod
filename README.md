# the pod 💖

A cozy little video room for recording a podcast with your friends: virtual
backgrounds, emoji face covers, reactions, a topic jar, hand raising, and a
one-click combined recording.

## Run it

```bash
npm install
npm run dev        # app on http://localhost:5173, signaling server on :3001
```

Open the link, hit **Start the pod**, and open the room link in a second tab or
browser to play both sides.

For a production-style run (one process serves everything):

```bash
npm run build
npm start          # http://localhost:3001
```

`npm run setup` (run automatically before dev/build) copies the MediaPipe
runtime into `public/` and downloads the two models the effects need (about 16 MB together).

## Put it online (free)

The app is one Node process that serves the site and the `/ws` signaling
endpoint, so it needs a host that allows WebSockets. `render.yaml` sets it up
as a free web service on [Render](https://render.com):

1. Push this folder to a GitHub repository.
2. In Render: **New > Blueprint**, pick the repository, and apply.
3. Share the `https://<name>.onrender.com` address it gives you.

A free Render service goes to sleep after 15 quiet minutes, so the first
visit after a break takes about a minute to load. It stays awake while a call
is on.

## Good to know

- **Cameras need https or localhost.** Friends on other devices can't join
  `http://<your-ip>:3001`; the app has to be deployed behind https (or put
  behind a tunnel) first.
- **Calls are peer-to-peer**, capped at 8 people per room. Only a public STUN
  server is used, so someone on a very strict network may fail to connect
  until a TURN relay is added in `src/lib/mesh.ts`.
- **Recording is local.** "Go on air" records the whole room (grid + mixed
  audio) in the browser of whoever pressed it and downloads a `.webm` when
  stopped. Everyone sees the "On air" badge.
- **Best in Chrome or Edge.** Background blur and glow-up rely on canvas
  filters that Safari doesn't support yet.

## Where things live

| Path | What it does |
| --- | --- |
| `server/index.js` | WebSocket signaling: rooms, join/leave, message relay |
| `src/lib/effects.ts` | Camera -> segmentation / face detection -> canvas -> outgoing stream |
| `src/lib/backgrounds.ts` | The preset backgrounds, painted with canvas |
| `src/lib/mesh.ts` | WebRTC connections between everyone in the room |
| `src/lib/recorder.ts` | Combined room recording |
| `src/lib/content.ts` | Room names, topic jar prompts, reactions, emoji |
| `src/index.css` | Design tokens (palette, fonts, radii), day and night-in themes |
| `src/pages/` | Home, join screen (`RoomFlow`), and the room |
