// Peer-to-peer mesh: one RTCPeerConnection per other person in the room, with
// the server used only to pass introductions. Uses the WebRTC "perfect
// negotiation" pattern so both sides can add tracks at once without deadlock.

export type MeshStatus = 'connecting' | 'open' | 'closed' | 'full';

export interface MeshEvents {
  onStatus(status: MeshStatus): void;
  onWelcome(selfId: string, peers: { id: string; name: string }[]): void;
  onJoined(id: string, name: string): void;
  onLeft(id: string): void;
  onStream(id: string, stream: MediaStream): void;
  /** App-level messages (reactions, hand raises...). Contents are untrusted. */
  onMessage(from: string, data: Record<string, unknown>): void;
}

interface Conn {
  pc: RTCPeerConnection;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  settingAnswer: boolean;
}

// STUN lets two browsers discover a direct route. There is no TURN relay, so
// a guest behind a very strict firewall may fail to connect.
const RTC_CONFIG: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

const KEEP_ALIVE_MS = 4 * 60 * 1000;

export class Mesh {
  private ws: WebSocket | null = null;
  private selfId = '';
  private conns = new Map<string, Conn>();
  private closed = false;
  private keepAlive = 0;

  constructor(
    private readonly room: string,
    private readonly name: string,
    private readonly local: MediaStream,
    private readonly ev: MeshEvents,
  ) {}

  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    this.ev.onStatus('connecting');
    let full = false;

    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'join', room: this.room, name: this.name }));
      // Free hosts put the server to sleep after a quiet spell, which would cut
      // the room off mid-call. A tiny message now and then keeps it awake; the
      // server ignores message types it doesn't know.
      this.keepAlive = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ t: 'ping' }));
      }, KEEP_ALIVE_MS);
    };
    ws.onmessage = (e) => {
      let m: any;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      switch (m.t) {
        case 'welcome':
          this.selfId = m.id;
          this.ev.onWelcome(m.id, m.peers);
          this.ev.onStatus('open');
          for (const p of m.peers) this.addConn(p.id);
          break;
        case 'joined':
          this.ev.onJoined(m.id, m.name);
          this.addConn(m.id);
          break;
        case 'left':
          this.dropConn(m.id);
          this.ev.onLeft(m.id);
          break;
        case 'full':
          full = true;
          this.ev.onStatus('full');
          break;
        case 'msg':
          if (!m.d || typeof m.d !== 'object' || typeof m.from !== 'string') break;
          if (m.d.k === 'sdp' || m.d.k === 'ice') void this.onSignal(m.from, m.d);
          else this.ev.onMessage(m.from, m.d);
          break;
      }
    };
    ws.onclose = () => {
      clearInterval(this.keepAlive);
      if (!this.closed && !full) this.ev.onStatus('closed');
    };
  }

  /** Broadcast to the room, or to one peer when `to` is given. */
  send(data: Record<string, unknown>, to?: string) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: 'msg', to, d: data }));
  }

  close() {
    this.closed = true;
    for (const id of [...this.conns.keys()]) this.dropConn(id);
    this.ws?.close();
  }

  private addConn(id: string) {
    if (this.conns.has(id)) return;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    // Exactly one side must yield when offers collide; comparing ids picks it.
    const conn: Conn = { pc, polite: this.selfId < id, makingOffer: false, ignoreOffer: false, settingAnswer: false };
    this.conns.set(id, conn);

    pc.ontrack = (e) => {
      if (e.streams[0]) this.ev.onStream(id, e.streams[0]);
    };
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ k: 'ice', c: e.candidate.toJSON() }, id);
    };
    pc.onnegotiationneeded = async () => {
      try {
        conn.makingOffer = true;
        await pc.setLocalDescription();
        this.send({ k: 'sdp', s: pc.localDescription?.toJSON() }, id);
      } catch (err) {
        console.warn('[pod] offer failed', err);
      } finally {
        conn.makingOffer = false;
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') pc.restartIce();
    };

    for (const track of this.local.getTracks()) pc.addTrack(track, this.local);
  }

  private dropConn(id: string) {
    const conn = this.conns.get(id);
    if (!conn) return;
    conn.pc.ontrack = conn.pc.onicecandidate = conn.pc.onnegotiationneeded = null;
    conn.pc.close();
    this.conns.delete(id);
  }

  private async onSignal(from: string, d: any) {
    const conn = this.conns.get(from);
    if (!conn) return;
    const { pc } = conn;
    try {
      if (d.k === 'sdp' && d.s) {
        // An answer that is mid-application leaves us "not stable" for a moment
        // even though we're about to be; don't mistake that for a collision.
        const ready = !conn.makingOffer && (pc.signalingState === 'stable' || conn.settingAnswer);
        conn.ignoreOffer = !conn.polite && d.s.type === 'offer' && !ready;
        if (conn.ignoreOffer) return;
        conn.settingAnswer = d.s.type === 'answer';
        try {
          await pc.setRemoteDescription(d.s);
        } finally {
          conn.settingAnswer = false;
        }
        if (d.s.type === 'offer') {
          await pc.setLocalDescription();
          this.send({ k: 'sdp', s: pc.localDescription?.toJSON() }, from);
        }
      } else if (d.k === 'ice' && d.c) {
        try {
          await pc.addIceCandidate(d.c);
        } catch (err) {
          if (!conn.ignoreOffer) throw err;
        }
      }
    } catch (err) {
      console.warn('[pod] signaling hiccup', err);
    }
  }
}
