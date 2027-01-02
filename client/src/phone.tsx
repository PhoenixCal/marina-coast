// People tab + Marina Coast 18 Pro phone + real voice chat
// (Selena, 2026-12-28).
//
// Why nobody could hear anybody before: voice chat was only two
// settings saved on the phone. No microphone was ever opened and no
// voice ever traveled between players, so Everyone + mic on still
// meant silence both ways. Now: turning the mic on really opens the
// microphone, and players who both have their mic on (Everyone, or
// Friends only with each other) connect phone-to-phone with WebRTC
// and hear each other's actual voices. Phone calls work the same
// way. Texts and friend requests go through the game server.
//
// VoiceOver care: this component polls the phone server every few
// seconds, but it only re-renders ITSELF, and only when something
// actually changed (a request, a call, a text, someone arriving).
// The rest of the game tree stays completely still while she is
// listening and navigating, exactly like before. Popups announce
// themselves through the game's one live region via say().

import { useEffect, useRef, useState } from "react";
import { FIELDS } from "./fields";
import { api, type ApiResponse } from "./api";
import { playChime, playPhoneRing, setCallDucking, setDictationQuiet } from "./sounds";

type Sync = ApiResponse<typeof api, "phoneSync">;
type Person = Sync["people"][number];
type TextRow = ApiResponse<typeof api, "getTexts">["messages"][number];

const DEVICE_KEY = "marina-coast-phone-device";
const VOICE_KEY = "frost-springs-voice-chat";
const CHAT_NOTIFY_KEY = "marina-coast-public-chat-notifications";

export function phoneDeviceSecret(): string {
  try {
    let secret = window.localStorage.getItem(DEVICE_KEY);
    if (!secret) {
      secret = crypto.randomUUID() + crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, secret);
    }
    return secret;
  } catch {
    return "device-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

function loadVoiceSettings(): { audience: "everyone" | "friends" } {
  try {
    const raw = window.localStorage.getItem(VOICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<{ audience: string }>;
      return { audience: parsed.audience === "friends" ? "friends" : "everyone" };
    }
  } catch { /* start fresh */ }
  return { audience: "everyone" };
}

interface Peer {
  pc: RTCPeerConnection;
  room: string;
  peerId: string;
  username: string;
  audio: HTMLAudioElement;
  announced: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302", "stun:stun.cloudflare.com:3478", "stun:stun.nextcloud.com:443"] },
];

export function PhoneSystem({
  say,
  playerName,
  activeTab,
  onOpenTab,
}: {
  say: (text: string) => void;
  playerName: string;
  activeTab: "people" | "phone" | "chat" | null;
  onOpenTab: (tab: "people" | "phone" | "chat" | "game") => void;
}) {
  const sayRef = useRef(say);
  sayRef.current = say;
  const secretRef = useRef<string>("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();

  const [sync, setSync] = useState<Sync | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [audience, setAudience] = useState<"everyone" | "friends">(() => loadVoiceSettings().audience);
  const [usernameInput, setUsernameInput] = useState("");
  const [usernameError, setUsernameError] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [thread, setThread] = useState<{ withUsername: string; messages: TextRow[] } | null>(null);
  // Message boxes are deliberately UNcontrolled (refs, not state):
  // iOS dictation composes text inside the field, and a controlled
  // value re-rendered by the 3-second poll wiped it mid-sentence
  // (Selena, 2026-12-28: dictation "not even typing anything").
  // The DOM holds the words; refs mirror them so tab switches and
  // polls can never lose a half-dictated message.
  const draftByConversationRef = useRef(new Map<string, string>());
  const draftBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const [draftError, setDraftError] = useState("");
  const [callMuted, setCallMuted] = useState(false);
  const [addToCallOpen, setAddToCallOpen] = useState(false);
  const chatDraftRef = useRef("");
  const chatBoxRef = useRef<HTMLTextAreaElement | null>(null);
  const [chatError, setChatError] = useState("");
  const [chatReplyTo, setChatReplyTo] = useState<{ id: number; username: string; body: string } | null>(null);
  const [textReplyTo, setTextReplyTo] = useState<{ id: number; username: string; body: string } | null>(null);
  const [chatNotify, setChatNotify] = useState<boolean>(() => {
    try { return window.localStorage.getItem(CHAT_NOTIFY_KEY) !== "off"; } catch { return true; }
  });
  const chatNotifyRef = useRef(chatNotify);
  chatNotifyRef.current = chatNotify;
  const lastChatIdRef = useRef<number | null>(null);
  const [voiceStatus, setVoiceStatus] = useState("Microphone off. Turn it on to talk with other players.");

  const micOnRef = useRef(false);
  const audienceRef = useRef(audience);
  audienceRef.current = audience;
  const syncRef = useRef<Sync | null>(null);
  const syncJsonRef = useRef("");
  const sinceSignalRef = useRef(0);
  const pollingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef(new Map<string, Peer>());
  const pendingIceRef = useRef(new Map<string, RTCIceCandidateInit[]>());
  const audioBoxRef = useRef<HTMLDivElement | null>(null);
  const announcedRequestsRef = useRef(new Set<number>());
  const announcedTextsRef = useRef(new Set<number>());
  const announcedCallRef = useRef<number | null>(null);
  const prevRelationsRef = useRef(new Map<string, string>());
  const prevActiveCallRef = useRef<Sync["activeCall"]>(null);
  const conversationRef = useRef<string | null>(null);
  conversationRef.current = conversationId;
  // Dictation focus guard (Selena, 2026-12-28): while a message box
  // is focused, game sound is off and poll re-renders/announcements
  // are held, so dictation lands in a normal, still text field she
  // can swipe back to and read with VoiceOver. Leaving the box
  // restores sound and catches everything up at once.
  const composingRef = useRef(false);
  const announcedSilencedRef = useRef("");
  const mirrorTimerRef = useRef<number | undefined>(undefined);
  const startComposing = () => {
    window.clearInterval(mirrorTimerRef.current);
    mirrorTimerRef.current = window.setInterval(() => { if (chatBoxRef.current) chatDraftRef.current = chatBoxRef.current.value; const cid = conversationRef.current; if (draftBoxRef.current && cid) draftByConversationRef.current.set(cid, draftBoxRef.current.value); }, 400);
    composingRef.current = true;
    setDictationQuiet(true);
  };
  const stopComposing = () => {
    window.clearInterval(mirrorTimerRef.current);
    composingRef.current = false;
    setDictationQuiet(false);
    void pollRef.current();
  };

  const secret = () => secretRef.current;

  // --- microphone ---------------------------------------------------
  const ensureStream = async (): Promise<MediaStream> => {
    const existing = streamRef.current;
    if (existing && existing.getAudioTracks().some((t) => t.readyState === "live")) return existing;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("This browser does not let the game use the microphone.");
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    streamRef.current = stream;
    return stream;
  };

  const setTrackEnabled = (enabled: boolean) => {
    streamRef.current?.getAudioTracks().forEach((t) => { t.enabled = enabled; });
  };

  // --- WebRTC peers ---------------------------------------------------
  const postSignal = (room: string, toId: string, kind: "offer" | "answer" | "ice", payload: string) => {
    void api.postSignal({ deviceSecret: secret(), room, toId, kind, payload }).catch(() => { /* next poll retries the connection */ });
  };

  const closePeer = (key: string) => {
    const peer = peersRef.current.get(key);
    if (!peer) return;
    peersRef.current.delete(key);
    pendingIceRef.current.delete(key);
    try { peer.pc.close(); } catch { /* already closed */ }
    peer.audio.srcObject = null;
    peer.audio.remove();
  };

  const createPeer = async (room: string, peerId: string, username: string, initiator: boolean): Promise<Peer> => {
    const key = `${room}:${peerId}`;
    const existing = peersRef.current.get(key);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.setAttribute("playsinline", "true");
    audioBoxRef.current?.appendChild(audio);
    const peer: Peer = { pc, room, peerId, username, audio, announced: false };
    peersRef.current.set(key, peer);

    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getAudioTracks()) pc.addTrack(track, stream);
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
    }
    pc.ontrack = (event) => {
      const [remote] = event.streams;
      if (remote) {
        audio.srcObject = remote;
        void audio.play().catch(() => { /* a tap anywhere unlocks sound */ });
      }
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) postSignal(room, peerId, "ice", JSON.stringify(event.candidate.toJSON()));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected" && !peer.announced) {
        peer.announced = true;
        if (room === "voice") {
          setVoiceStatus(`Voice chat connected — you can hear ${username}, and ${username} can hear you.`);
          sayRef.current(`Voice chat connected. You can hear ${username} now, and ${username} can hear you. Talk away!`);
        } else {
          sayRef.current(`Connected — you can hear ${username} on the call now.`);
        }
      } else if (pc.connectionState === "disconnected" || pc.connectionState === "closed") {
        // Drop the stale peer; the next sync reconnects it if both
        // microphones are still on.
        closePeer(key);
      } else if (pc.connectionState === "failed") {
        if (room === "voice") {
          setVoiceStatus(`Voice chat could not connect to ${username} just now. Try turning your mic off and back on.`);
          sayRef.current(`Voice chat could not connect to ${username} just now. Try turning your microphone off and back on, and make sure ${username} has their microphone on too.`);
        } else {
          sayRef.current(`The call could not connect the voices just now. Hang up and try calling again.`);
        }
        closePeer(key);
      }
    };
    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      postSignal(room, peerId, "offer", JSON.stringify(pc.localDescription));
    }
    return peer;
  };

  const handleSignal = async (signal: Sync["signals"][number], people: Person[]) => {
    const key = `${signal.room}:${signal.fromId}`;
    const username = people.find((p) => p.id === signal.fromId)?.username ?? "another player";
    try {
      if (signal.kind === "offer") {
        // Only answer offers both players agreed to, checked again
        // here even though the server already validated them: voice
        // chat needs my mic on, their mic on, and Everyone/Friends
        // only allowing each other; a call offer needs that exact
        // call accepted between me and the sender. My microphone
        // tracks are never attached to anything else.
        if (signal.room === "voice") {
          const person = people.find((p) => p.id === signal.fromId);
          const iAllowThem = audienceRef.current === "everyone" || person?.relation === "friend";
          const theyAllowMe = person?.audience === "everyone" || person?.relation === "friend";
          if (!micOnRef.current || !person?.online || !person.micOn || !iAllowThem || !theyAllowMe) return;
        } else if (signal.room.startsWith("call:")) {
          const call = syncRef.current?.activeCall;
          if (!call || call.status !== "accepted" || call.myStatus !== "accepted" || signal.room !== `call:${call.id}`
            || !call.participants.some((x) => x.id === signal.fromId && x.status === "accepted")) return;
        } else {
          return;
        }
        if (signal.room === "voice") await ensureStream().catch(() => null);
        const peer = await createPeer(signal.room, signal.fromId, username, false);
        await peer.pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
        const queued = pendingIceRef.current.get(key) ?? [];
        pendingIceRef.current.delete(key);
        for (const candidate of queued) await peer.pc.addIceCandidate(candidate).catch(() => { /* stale candidate */ });
        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);
        postSignal(signal.room, signal.fromId, "answer", JSON.stringify(peer.pc.localDescription));
      } else if (signal.kind === "answer") {
        const peer = peersRef.current.get(key);
        if (!peer) return;
        await peer.pc.setRemoteDescription(JSON.parse(signal.payload) as RTCSessionDescriptionInit);
        const queued = pendingIceRef.current.get(key) ?? [];
        pendingIceRef.current.delete(key);
        for (const candidate of queued) await peer.pc.addIceCandidate(candidate).catch(() => { /* stale candidate */ });
      } else {
        const candidate = JSON.parse(signal.payload) as RTCIceCandidateInit;
        const peer = peersRef.current.get(key);
        if (peer && peer.pc.remoteDescription) {
          await peer.pc.addIceCandidate(candidate).catch(() => { /* stale candidate */ });
        } else {
          const queued = pendingIceRef.current.get(key) ?? [];
          queued.push(candidate);
          pendingIceRef.current.set(key, queued);
        }
      }
    } catch { /* a stale signal from an old connection; the next sync reconciles */ }
  };

  // --- reconcile voice peers + call peer with the latest sync -------
  const reconcile = (data: Sync) => {
    const me = data.me.id;
    const desiredVoice = new Map<string, Person>();
    if (micOnRef.current) {
      for (const person of data.people) {
        if (!person.online || !person.micOn) continue;
        const iAllowThem = audienceRef.current === "everyone" || person.relation === "friend";
        const theyAllowMe = person.audience === "everyone" || person.relation === "friend";
        if (iAllowThem && theyAllowMe) desiredVoice.set(person.id, person);
      }
    }
    for (const [key, peer] of [...peersRef.current.entries()]) {
      if (peer.room === "voice" && !desiredVoice.has(peer.peerId)) closePeer(key);
    }
    for (const person of desiredVoice.values()) {
      const key = `voice:${person.id}`;
      if (!peersRef.current.has(key) && me < person.id) {
        void createPeer("voice", person.id, person.username, true).catch(() => { /* retried next sync */ });
      }
    }
    if (micOnRef.current) {
      const names = [...desiredVoice.values()].map((p) => p.username);
      setVoiceStatus(
        names.length > 0
          ? `Microphone on, set to ${audienceRef.current === "everyone" ? "Everyone" : "Friends only"}. Connecting with ${names.join(", ")} — you will hear each other in a moment.`
          : `Microphone on, set to ${audienceRef.current === "everyone" ? "Everyone" : "Friends only"}. Nobody else has their microphone on right now — when another player turns theirs on, you will hear each other.`,
      );
    }

    // iOS sometimes holds remote audio until a tap; keep asking
    // every sync so voices start as soon as the browser allows.
    for (const peer of peersRef.current.values()) {
      if (peer.audio.srcObject && peer.audio.paused) void peer.audio.play().catch(() => undefined);
    }
    const call = data.activeCall;
    const prevCall = prevActiveCallRef.current;
    // Group mesh (Selena, 2027-01-01): connect to every accepted
    // participant; lower public id offers, so no glare. Peers for
    // people who left/declined are closed; join/leave is announced.
    if (call && call.status === "accepted" && call.myStatus === "accepted") {
      const room = `call:${call.id}`;
      const accepted = call.participants.filter((x) => x.id !== me && x.status === "accepted");
      for (const [key, peer] of [...peersRef.current.entries()]) {
        if (peer.room === room && !accepted.some((x) => x.id === peer.peerId)) closePeer(key);
      }
      for (const person of accepted) {
        if (!peersRef.current.has(`${room}:${person.id}`) && me < person.id) {
          void ensureStream()
            .then(() => createPeer(room, person.id, person.username, true))
            .catch(() => { /* mic permission handled at call tap */ });
        }
      }
      if (prevCall && prevCall.id === call.id) {
        const before = new Map(prevCall.participants.map((x) => [x.id, x]));
        for (const x of call.participants) {
          const was = before.get(x.id);
          if (x.id !== me && x.status === "accepted" && was?.status !== "accepted") {
            sayRef.current(`${x.username} joined the call. Now on the call: ${call.participants.filter((y) => y.status === "accepted").map((y) => y.username).join(", ")}.`);
          }
          if (x.id !== me && (x.status === "left" || x.status === "declined" || x.status === "missed") && was && (was.status === "accepted" || was.status === "ringing")) {
            sayRef.current(x.status === "left" ? `${x.username} left the call.` : `${x.username} did not join the call.`);
          }
        }
      }
    }
    if (!call && prevCall) {
      for (const [key, peer] of [...peersRef.current.entries()]) {
        if (peer.room === `call:${prevCall.id}`) closePeer(key);
      }
      setCallMuted(false);
      setAddToCallOpen(false);
      if (prevCall.status === "ringing" && prevCall.iAmCaller) {
        sayRef.current(`${prevCall.withUsername} did not answer, or declined the call. You can text them from your phone instead.`);
      } else if (prevCall.status === "accepted") {
        sayRef.current(`The call with ${prevCall.withUsername} has ended.`);
      }
    }
    prevActiveCallRef.current = call;
  };

  const announceChanges = (data: Sync) => {
    const silencedNow = data.me.kicked ? "kicked" : data.me.muted ? "muted" : "";
    if (silencedNow && announcedSilencedRef.current !== silencedNow) {
      announcedSilencedRef.current = silencedNow;
      // The Creator muted/kicked me: my mic really turns off here,
      // not just on the server.
      micOnRef.current = false;
      setMicOn(false);
      setTrackEnabled(false);
      for (const [key, peer] of [...peersRef.current.entries()]) closePeer(key);
      setVoiceStatus(silencedNow === "kicked"
        ? "You were kicked off the Marina Coast server by Phoenix, the Creator. Your microphone is off."
        : "Phoenix, the Creator, muted you. Your microphone is off.");
      sayRef.current(silencedNow === "kicked"
        ? "You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe. You cannot chat, text, call, or use voice chat unless Phoenix lets you back in."
        : "Phoenix, the Creator, muted you for breaking the rules. Your microphone is off, and you cannot post in Public Chat, send texts, or call until Phoenix unmutes you.");
    } else if (!silencedNow && announcedSilencedRef.current) {
      announcedSilencedRef.current = "";
      sayRef.current("Phoenix, the Creator, let you back in. You can chat, text, call, and use voice chat again.");
    }
    for (const req of data.incomingRequests) {
      if (!announcedRequestsRef.current.has(req.id)) {
        announcedRequestsRef.current.add(req.id);
        // Automatic chime first, then the announcement, so the
        // request is heard even before VoiceOver reaches the popup.
        void playChime().catch(() => undefined).then(() => {
          sayRef.current(
            `Friend request! ${req.fromUsername}${req.fromIsCreator ? ", with the Creator badge," : ""} has added you. A popup near the top of your screen has Accept and Decline buttons — ${req.fromUsername} wants to be your friend.`,
          );
        });
      }
    }
    if (data.incomingCall && announcedCallRef.current !== data.incomingCall.id) {
      announcedCallRef.current = data.incomingCall.id;
      void playPhoneRing().catch(() => { /* ringtone is a bonus; the popup still shows */ });
      sayRef.current(
        `Incoming call! ${data.incomingCall.fromUsername} is calling your Marina Coast 18 Pro phone. A popup is at the top of your screen — Answer or Decline.`,
      );
    }
    if (!data.incomingCall) announcedCallRef.current = null;
    for (const text of data.unreadTexts) {
      if (!announcedTextsRef.current.has(text.id)) {
        announcedTextsRef.current.add(text.id);
        if (conversationRef.current === text.fromId) {
          void loadThread(text.fromId);
        }
        // Live notification chime first, then the announcement.
        void playChime().catch(() => undefined).then(() => {
          sayRef.current(`New text from ${text.fromUsername}: ${text.body}`);
        });
      }
    }
    // Public Chat: everyone is automatically in. New messages from
    // other players announce themselves only when this player's
    // public chat notifications are on. The backlog on first load
    // never announces.
    const latestChatId = data.publicChat.length > 0 ? data.publicChat[data.publicChat.length - 1]!.id : 0;
    if (lastChatIdRef.current === null) {
      lastChatIdRef.current = latestChatId;
    } else if (latestChatId > lastChatIdRef.current) {
      const fresh = data.publicChat.filter((m) => m.id > lastChatIdRef.current! && !m.mine);
      lastChatIdRef.current = latestChatId;
      if (chatNotifyRef.current) {
        // One chime for the batch, then each message announced.
        void playChime().catch(() => undefined).then(() => {
          for (const m of fresh) {
            const tag = m.mentionsEveryone ? " tagged everyone" : m.taggedMe ? " tagged you" : "";
            const reply = m.replyToUsername ? `, replying to ${m.replyToUsername}` : "";
            sayRef.current(`Public Chat message from ${m.username}${m.isCreator ? ", Creator badge" : ""}${tag}${reply}: ${m.body}`);
          }
        });
      }
    }
    for (const person of data.people) {
      const prev = prevRelationsRef.current.get(person.id);
      if (prev === "requested" && person.relation === "friend") {
        sayRef.current(`${person.username} accepted your friend request — you are friends now! Text or call ${person.username} from your Phone tab.`);
      }
      prevRelationsRef.current.set(person.id, person.relation);
    }
  };

  // --- polling (isolated to this component, render only on change) --
  const poll = async () => {
    if (pollingRef.current) return;
    pollingRef.current = true;
    try {
      const data = await api.phoneSync({
        deviceSecret: secret(),
        micOn: micOnRef.current,
        audience: audienceRef.current,
        sinceSignalId: sinceSignalRef.current,
      });
      sinceSignalRef.current = Math.max(sinceSignalRef.current, data.latestSignalId);
      for (const signal of data.signals) {
        void handleSignal(signal, data.people);
      }
      // People arrive ordered by last-seen, so their order shuffles
      // as players poll. Order alone must not re-render the phone
      // under VoiceOver — compare with people sorted by id.
      const json = JSON.stringify({
        ...data,
        signals: [],
        latestSignalId: 0,
        people: [...data.people].sort((a, b) => a.id.localeCompare(b.id)),
      });
      if (composingRef.current && !data.incomingCall) {
        // Hold the screen perfectly still while she dictates: no
        // re-render shifting the box, no announcement talking over
        // dictation. syncJsonRef is left untouched, so the first
        // poll after she leaves the box announces everything fresh.
        syncRef.current = data;
      } else if (json !== syncJsonRef.current) {
        syncJsonRef.current = json;
        syncRef.current = data;
        setSync(data);
        announceChanges(data);
      } else {
        syncRef.current = data;
      }
      reconcile(data);
    } catch { /* offline moment; next poll tries again */ } finally {
      pollingRef.current = false;
    }
  };
  const pollRef = useRef(poll);
  pollRef.current = poll;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await api.phoneRegister({ deviceSecret: secret(), suggestedUsername: playerName });
      } catch { /* sync will surface setup trouble */ }
      if (!cancelled) void pollRef.current();
    })();
    const timer = window.setInterval(() => void pollRef.current(), 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      setDictationQuiet(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- actions --------------------------------------------------------
  const toggleMic = async (on: boolean) => {
    if (on) {
      try {
        await ensureStream();
      } catch {
        micOnRef.current = false;
        setMicOn(false);
        setVoiceStatus("Microphone blocked. The game could not open your microphone.");
        sayRef.current(
          "Your microphone could not be opened — the browser blocked it. Check that microphone permission is allowed for this site, then turn the microphone on again. Until then, nobody can hear you, even on Everyone.",
        );
        return;
      }
      setTrackEnabled(true);
      micOnRef.current = true;
      setMicOn(true);
      sayRef.current(
        `Microphone on — really on this time. You are set to talk to ${audienceRef.current === "everyone" ? "everyone" : "friends only"}. When another player also has their microphone on, your phones connect and you hear each other.`,
      );
      void pollRef.current();
    } else {
      micOnRef.current = false;
      setMicOn(false);
      if (!syncRef.current?.activeCall) setTrackEnabled(false);
      for (const [key, peer] of [...peersRef.current.entries()]) {
        if (peer.room === "voice") closePeer(key);
      }
      setVoiceStatus("Microphone off. Nobody can hear you until you turn it back on.");
      sayRef.current("Microphone off. No one can hear you until you turn it back on.");
      void pollRef.current();
    }
  };

  const changeAudience = (next: "everyone" | "friends") => {
    setAudience(next);
    audienceRef.current = next;
    try {
      window.localStorage.setItem(VOICE_KEY, JSON.stringify({ micOn: micOnRef.current, audience: next }));
    } catch { /* settings just won't persist */ }
    sayRef.current(
      next === "everyone"
        ? "Voice chat set to Everyone — anyone in the game with their microphone on can hear you, and you can hear them."
        : "Voice chat set to Friends only — only your friends with their microphone on can hear you, and you can hear them.",
    );
    void pollRef.current();
  };

  const saveUsername = async () => {
    const wanted = usernameInput.trim();
    if (!wanted) {
      setUsernameError("Type your new username first.");
      return;
    }
    setUsernameError("");
    try {
      const result = await api.phoneRegister({ deviceSecret: secret(), username: wanted });
      setUsernameInput("");
      sayRef.current(result.narration);
      void pollRef.current();
    } catch (error) {
      const message = error instanceof Error ? error.message : "That username did not save — try another.";
      setUsernameError(message);
      sayRef.current(message);
    }
  };

  const addFriend = async (person: Person) => {
    try {
      const result = await api.sendFriendRequest({ deviceSecret: secret(), toId: person.id });
      await playChime().catch(() => undefined);
      sayRef.current(result.narration);
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : "That friend request did not send — try again.");
    }
    void pollRef.current();
  };

  const respondRequest = async (requestId: number, accept: boolean) => {
    try {
      const result = await api.respondFriendRequest({ deviceSecret: secret(), requestId, accept });
      sayRef.current(result.narration);
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : "That did not work — try again.");
    }
    void pollRef.current();
  };

  const loadThread = async (withId: string) => {
    try {
      const result = await api.getTexts({ deviceSecret: secret(), withId });
      if (conversationRef.current === withId) setThread(result);
    } catch { /* thread stays as it was */ }
  };

  const openConversation = (person: Person) => {
    setConversationId(person.id);
    conversationRef.current = person.id;
    setThread(null);
    setDraftError("");
    onOpenTab("phone");
    sayRef.current(`Texting ${person.username}. ${person.unread > 0 ? `You have ${person.unread} new text${person.unread === 1 ? "" : "s"} from ${person.username}. ` : ""}The conversation and the message box are in the Phone tab.`);
    void loadThread(person.id);
  };

  // Read-back (Selena, 2026-12-28): dictation was listening but she
  // could not read her text. This reads exactly what is in the box
  // right now through the live region, so dictated words can be
  // checked by ear before sending.
  const readBack = (box: HTMLTextAreaElement | null, what: string) => {
    const text = (box?.value ?? "").trim();
    say(text ? `Your ${what} says: ${text}` : `Your ${what} is empty. Nothing has been typed or dictated yet.`);
  };

  const sendDraft = async () => {
    if (!conversationId) return;
    const body = (draftBoxRef.current?.value ?? draftByConversationRef.current.get(conversationId) ?? "").trim();
    if (!body) {
      setDraftError("Type your text first, then tap Send text.");
      return;
    }
    setDraftError("");
    try {
      const result = await api.sendText({ deviceSecret: secret(), toId: conversationId, body, ...(textReplyTo ? { replyToId: textReplyTo.id } : {}) });
      setTextReplyTo(null);
      draftByConversationRef.current.delete(conversationId);
      if (draftBoxRef.current) draftBoxRef.current.value = "";
      sayRef.current(result.narration);
      await loadThread(conversationId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "That text did not send — try again.";
      setDraftError(message);
      sayRef.current(message);
    }
    void pollRef.current();
  };

  const sendPublicChat = async () => {
    const body = (chatBoxRef.current?.value ?? chatDraftRef.current).trim();
    if (!body) {
      setChatError("Type your Public Chat message first, then tap Send to Public Chat.");
      return;
    }
    setChatError("");
    try {
      const result = await api.postPublicChat({ deviceSecret: secret(), body, ...(chatReplyTo ? { replyToId: chatReplyTo.id } : {}) });
      setChatReplyTo(null);
      chatDraftRef.current = "";
      if (chatBoxRef.current) chatBoxRef.current.value = "";
      sayRef.current(result.narration);
    } catch (error) {
      const message = error instanceof Error ? error.message : "That Public Chat message did not send — try again.";
      setChatError(message);
      sayRef.current(message);
    }
    void pollRef.current();
  };

  const reportMessage = async (kind: "public" | "text", messageId: number, username: string) => {
    try {
      const result = await api.reportMessage({ deviceSecret: secret(), kind, messageId });
      sayRef.current(result.narration);
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : `That report about ${username} did not send — try again.`);
    }
    void pollRef.current();
  };

  const insertTag = (box: HTMLTextAreaElement | null, draft: { get: () => string; set: (v: string) => void }, tag: string, who: string) => {
    const current = box?.value ?? draft.get();
    const next = current.trim() ? `${current.trimEnd()} ${tag} ` : `${tag} `;
    if (box) box.value = next;
    draft.set(next);
    box?.focus();
    sayRef.current(`Tagged ${who}. Your message so far: ${next.trim()}`);
  };

  const toggleChatNotify = (on: boolean) => {
    setChatNotify(on);
    chatNotifyRef.current = on;
    try { window.localStorage.setItem(CHAT_NOTIFY_KEY, on ? "on" : "off"); } catch { /* setting just won't persist */ }
    sayRef.current(on
      ? "Public chat notifications on. New Public Chat messages from other players will be announced as they arrive."
      : "Public chat notifications off. Public Chat messages will wait quietly in the Public Chat tab until you open it.");
  };

  const callPerson = async (person: Person) => {
    try {
      await ensureStream();
      setTrackEnabled(true);
    } catch {
      sayRef.current("Your microphone could not be opened, so the call cannot start. Allow microphone permission for this site, then try calling again.");
      return;
    }
    try {
      const result = await api.startCall({ deviceSecret: secret(), toId: person.id });
      sayRef.current(result.narration);
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : "That call did not start — try again.");
    }
    void pollRef.current();
  };

  const respondToCall = async (callId: number, action: "answer" | "decline" | "end") => {
    if (action === "answer") {
      try {
        await ensureStream();
        setTrackEnabled(true);
      } catch {
        sayRef.current("Your microphone could not be opened, so you cannot answer with your voice. Allow microphone permission for this site, then answer again.");
        return;
      }
    }
    try {
      const result = await api.respondCall({ deviceSecret: secret(), callId, action });
      sayRef.current(result.narration);
      if (action !== "answer") {
        const call = syncRef.current?.activeCall;
        if (call) for (const [key, peer] of [...peersRef.current.entries()]) if (peer.room === `call:${call.id}`) closePeer(key);
        prevActiveCallRef.current = null;
        if (!micOnRef.current) setTrackEnabled(false);
      }
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : "That did not work — try again.");
    }
    void pollRef.current();
  };

  const moderate = async (person: Person, action: "mute" | "unmute" | "kick" | "unkick") => {
    try {
      const result = await api.moderatePlayer({ deviceSecret: secret(), toId: person.id, action });
      sayRef.current(result.narration);
    } catch (error) {
      sayRef.current(error instanceof Error ? error.message : "That did not work — try again.");
    }
    void pollRef.current();
  };

  // Marina Coast rules (approved by Selena, 2026-12-28).
  const rulesSection = (
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Marina Coast rules</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-6 text-base leading-relaxed">
        <li>Be kind to each other.</li>
        <li>No bullying, harassment, or hate.</li>
        <li>No sexual content or asking personal info.</li>
        <li>No cheating, scamming, or stealing accounts.</li>
        <li>Keep Public Chat friendly for everyone.</li>
        <li>Listen to Phoenix, Creator, if she asks you to stop.</li>
      </ol>
      <p className="mt-2 text-base text-[var(--dim)]">
        Phoenix, the Creator, can mute players (microphone off, no chat, texts, or calls) or kick
        them off the server if they break these rules. Public Chat messages and texts clear
        automatically after two days.
      </p>
    </div>
  );

  // Call ducking (v37): while a call is ringing or connected, or the
  // voice-chat microphone is on, the music and beach waves
  // duck to a whisper so real voices are clear. Ending the call or
  // turning the mic off brings everything back to its chosen level.
  const duckBackground = micOn || Boolean(sync?.activeCall) || Boolean(sync?.incomingCall);
  useEffect(() => {
    setCallDucking(duckBackground);
    return () => setCallDucking(false);
  }, [duckBackground]);

  // --- rendering --------------------------------------------------------
  const people = sync?.people ?? [];
  const incomingRequest = sync?.incomingRequests[0];
  const incomingCall = sync?.incomingCall;
  const activeCall = sync?.activeCall;
  const conversationPerson = people.find((p) => p.id === conversationId);

  const voiceControls = (
    <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Voice chat — talk with your real voice</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        Turn your microphone on and pick Everyone or Friends only. When another player also has their
        microphone on, your phones connect and you hear each other for real. While you talk — voice chat or a phone call — the music and waves duck down quiet so voices are clear, then come back when you finish.
      </p>
      <label className="mt-3 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-xl font-semibold">
        <input
          type="checkbox"
          className="h-7 w-7 shrink-0"
          checked={micOn}
          disabled={Boolean(sync?.me.muted || sync?.me.kicked)}
          aria-label="Microphone on — talk with your real voice"
          onChange={(e) => void toggleMic(e.target.checked)}
        />
        Microphone {micOn ? "on — players can hear you" : "off — tap to turn it on and talk"}
      </label>
      <fieldset className="mt-2">
        <legend className="text-lg font-medium">Who can hear me?</legend>
        <div className="mt-2 grid grid-cols-2 gap-3">
          {(
            [
              ["everyone", "Everyone"],
              ["friends", "Friends only"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-center text-lg has-checked:border-[var(--accent)] has-checked:bg-[var(--accent-soft)]"
            >
              <input
                type="radio"
                name="voice-audience-phone"
                className="sr-only"
                value={value}
                checked={audience === value}
                onChange={() => changeAudience(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3 text-base">{voiceStatus}</p>
    </div>
  );

  const personButtons = (person: Person) => (
    <div className="mt-2 flex flex-wrap gap-2">
      {person.relation === "none" && (
        <button
          type="button"
          onClick={() => void addFriend(person)}
          aria-label={`Add ${person.username}${person.isCreator ? ", Creator badge," : ""} as a friend — ${person.username} lives at ${person.homeLabel}. Sends them a chime and a friend request popup`}
          className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-medium text-[var(--on-accent)]"
        >
          Add
        </button>
      )}
      {person.relation === "requested" && (
        <button
          type="button"
          onClick={() => sayRef.current(`Your friend request to ${person.username} is sent. It pops up on their screen, and they can accept or decline it.`)}
          aria-label={`Friend request to ${person.username} already sent`}
          className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium"
        >
          Request sent
        </button>
      )}
      {person.relation === "incoming" && (
        <span className="px-1 py-2 text-base font-medium">{person.username} wants to be your friend — use the popup at the top of the screen.</span>
      )}
      <button
        type="button"
        onClick={() => openConversation(person)}
        aria-label={`Text ${person.username} — lives at ${person.homeLabel}${person.unread > 0 ? `, ${person.unread} new texts` : ""}`}
        className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium"
      >
        Text{person.unread > 0 ? ` (${person.unread} new)` : ""}
      </button>
      <button
        type="button"
        onClick={() => void callPerson(person)}
        aria-label={`Call ${person.username} on your phone — lives at ${person.homeLabel}`}
        className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium"
      >
        Call
      </button>
      {sync?.me.isCreator && !person.isCreator && (
        <>
          <button
            type="button"
            onClick={() => void moderate(person, person.muted ? "unmute" : "mute")}
            aria-label={person.muted
              ? `Unmute ${person.username} — Creator control`
              : `Mute ${person.username} — turns their microphone off and stops their chat, texts, and calls. Creator control`}
            className="min-h-11 rounded-lg border-2 border-[var(--danger)] px-4 py-2 text-base font-semibold"
          >
            {person.muted ? "Unmute" : "Mute"}
          </button>
          <button
            type="button"
            onClick={() => void moderate(person, person.kicked ? "unkick" : "kick")}
            aria-label={person.kicked
              ? `Let ${person.username} back in to the server — Creator control`
              : `Kick ${person.username} off the server — Creator control`}
            className="min-h-11 rounded-lg bg-[var(--danger)] px-4 py-2 text-base font-semibold text-white"
          >
            {person.kicked ? "Let back in" : "Kick off server"}
          </button>
        </>
      )}
    </div>
  );

  const personLine = (person: Person) => (
    <li key={person.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <span className="text-lg font-medium">{person.username}{person.isCreator ? " · Creator badge" : ""}</span>
      <span className="block text-base">Lives at {person.homeLabel}</span>
      <span className="block text-sm text-[var(--dim)]">
        {person.online ? "In Marina Coast now" : "Not in Marina Coast right now"}
        {person.micOn ? " · microphone on" : " · microphone off"}
        {person.relation === "friend" ? " · your friend" : ""}
        {person.muted ? " · muted by you" : ""}
        {person.kicked ? " · kicked off the server by you" : ""}
        {person.unread > 0 ? ` · ${person.unread} new text${person.unread === 1 ? "" : "s"}` : ""}
      </span>
      {personButtons(person)}
    </li>
  );

  return (
    <div>
      <div ref={audioBoxRef} aria-hidden="true" className="hidden" />

      {(sync?.me.muted || sync?.me.kicked) && (
        <section aria-label="Creator moderation notice" className="mt-4 rounded-xl border-2 border-[var(--danger)] bg-[var(--surface)] px-4 py-4">
          <p className="text-lg font-medium">
            {sync.me.kicked
              ? "You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe. You cannot chat, text, call, or use voice chat unless Phoenix lets you back in."
              : "Phoenix, the Creator, muted you for breaking the rules. Your microphone is off, and you cannot post in Public Chat, send texts, or call until Phoenix unmutes you."}
          </p>
        </section>
      )}

      {incomingRequest && (
        <section
          role="alertdialog"
          aria-label={`Friend request from ${incomingRequest.fromUsername}`}
          className="mt-4 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4"
        >
          <h2 className="font-display text-xl font-semibold">Friend request</h2>
          <p className="mt-1 text-lg">
            {incomingRequest.fromUsername}{incomingRequest.fromIsCreator ? " · Creator badge" : ""} has added you. Do you want to be friends with {incomingRequest.fromUsername}?
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void respondRequest(incomingRequest.id, true)}
              aria-label={`Accept ${incomingRequest.fromUsername}'s friend request`}
              className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => void respondRequest(incomingRequest.id, false)}
              aria-label={`Decline ${incomingRequest.fromUsername}'s friend request`}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              Decline
            </button>
          </div>
        </section>
      )}

      {incomingCall && (
        <section
          role="alertdialog"
          aria-label={`Incoming call from ${incomingCall.fromUsername}`}
          className="mt-4 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4"
        >
          <h2 className="font-display text-xl font-semibold">Incoming call</h2>
          <p className="mt-1 text-lg">{incomingCall.groupNames.length > 1 ? `${incomingCall.fromUsername} is adding you to a group call with ${incomingCall.groupNames.join(", ")} on your Marina Coast 18 Pro phone.` : `${incomingCall.fromUsername} is calling your Marina Coast 18 Pro phone.`}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void respondToCall(incomingCall.id, "answer")}
              aria-label={`Answer ${incomingCall.fromUsername}'s call`}
              className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
            >
              Answer
            </button>
            <button
              type="button"
              onClick={() => void respondToCall(incomingCall.id, "decline")}
              aria-label={`Decline ${incomingCall.fromUsername}'s call`}
              className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium"
            >
              Decline
            </button>
          </div>
        </section>
      )}

      {activeCall && !incomingCall && (
        <section aria-label={`Call with ${activeCall.withUsername}`} className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <p className="text-lg font-medium">
            {activeCall.status === "ringing"
              ? `Calling ${activeCall.withUsername}… ringing.`
              : `${activeCall.isGroup ? "Group call" : "On a call"} with ${activeCall.withUsername}. ${activeCall.participants.filter((x) => x.status === "ringing").map((x) => `${x.username} is ringing to join.`).join(" ")} Your microphone is ${callMuted ? "muted" : "on"} for this call.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            {activeCall.status === "accepted" && (
              <button
                type="button"
                aria-pressed={callMuted}
                onClick={() => {
                  const next = !callMuted;
                  setCallMuted(next);
                  setTrackEnabled(!next);
                  sayRef.current(next ? "You are muted on this call — they cannot hear you." : "You are unmuted — they can hear you again.");
                }}
                aria-label={callMuted ? "Unmute my microphone on this call" : "Mute my microphone on this call"}
                className="min-h-12 flex-1 rounded-xl border border-[var(--border)] px-4 py-3 text-lg font-medium"
              >
                {callMuted ? "Unmute" : "Mute"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void respondToCall(activeCall.id, "end")}
              aria-label={`End the call with ${activeCall.withUsername}`}
              className="min-h-12 flex-1 rounded-xl bg-[var(--danger)] px-4 py-3 text-lg font-medium text-white"
            >
              {activeCall.isGroup ? "Leave call" : "End call"}
            </button>
          </div>
          {activeCall.canAddMore && (
            <>
              <button
                type="button"
                aria-expanded={addToCallOpen}
                aria-label="Add to this call — add up to four specific people to this group call"
                onClick={() => { setAddToCallOpen(!addToCallOpen); sayRef.current(addToCallOpen ? "Add to this call closed." : "Add to this call: tap a specific person and their phone rings to join this group call. Up to four added people. This is separate from open voice chat."); }}
                className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-left text-lg font-semibold"
              >
                Add to this call — up to four specific people
              </button>
              {addToCallOpen && people
                .filter((person) => !activeCall.participants.some((x) => x.id === person.id && (x.status === "accepted" || x.status === "ringing")))
                .map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    aria-label={`Add ${person.username} to this call${person.online ? "" : " — not online right now"}`}
                    onClick={async () => {
                      try {
                        const result = await api.addToCall({ deviceSecret: secret(), callId: activeCall.id, toId: person.id });
                        sayRef.current(result.narration);
                      } catch (error) {
                        sayRef.current(error instanceof Error ? error.message : "That person could not be added — try again.");
                      }
                      void pollRef.current();
                    }}
                    className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-left text-lg"
                  >
                    Add {person.username} to this call{person.online ? "" : " — not online right now"}
                  </button>
                ))}
            </>
          )}
        </section>
      )}

      {activeTab !== null && (
        <button
          type="button"
          onClick={() => {
            setConversationId(null);
            setThread(null);
            onOpenTab("game");
            sayRef.current("Back to the game, right where you left off.");
          }}
          aria-label="Back — leave messages and go back to the game"
          className="mt-4 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-semibold"
        >
          Back — back to the game
          <span className="block text-sm font-normal text-[var(--dim)]">Get out of messages without closing Marina Coast</span>
        </button>
      )}

      {activeTab === "people" && (
        <section aria-labelledby="people-heading" className="mt-6">
          <h2 id="people-heading" className="font-display text-2xl font-semibold">Friends — every player</h2>
          <p className="mt-1 text-base leading-relaxed">
            Everyone in Marina Coast gets a Marina Coast 18 Pro phone automatically — including you
            {sync ? `, ${sync.me.username}${sync.me.isCreator ? " · Creator badge" : ""}` : ""}. Here is
            every player in the game: their username, and Add right next to it. Tap Add and a chime
            and a friend request popup go to that player automatically, and they can accept or
            decline. You can also text and call people from here, or from the Phone tab at the top.
          </p>
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
            <p className="text-lg">Your username: <span className="font-semibold">{sync?.me.username ?? "setting up…"}{sync?.me.isCreator ? " · Creator badge" : ""}</span></p>
            <label htmlFor="phone-username" className="mt-3 block text-base font-medium">Change your username</label>
            <div className="mt-1 flex gap-2">
              <input
                id="phone-username"
                type="text"
                {...FIELDS.phoneRegister.username}
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                onFocus={startComposing}
                onBlur={stopComposing}
                aria-label="New username"
                className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg"
              />
              <button
                type="button"
                onClick={() => void saveUsername()}
                aria-label="Save my new username"
                className="min-h-12 rounded-xl bg-[var(--accent)] px-4 py-2 text-lg font-medium text-[var(--on-accent)]"
              >
                Save
              </button>
            </div>
            {usernameError && <p className="mt-2 text-base text-[var(--danger)]">{usernameError}</p>}
          </div>

          {voiceControls}

          {rulesSection}

          <h3 className="font-display mt-6 text-xl font-semibold">All players</h3>
          {people.length === 0 ? (
            <p className="mt-2 text-base text-[var(--dim)]">
              No other players yet. When a friend opens Marina Coast, they pop up here with their
              username and an Add button next to it — and you pop up on their Friends tab the same way.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">{people.map(personLine)}</ul>
          )}
        </section>
      )}

      {activeTab === "chat" && (
        <section aria-labelledby="public-chat-heading" className="mt-6">
          <h2 id="public-chat-heading" className="font-display text-2xl font-semibold">Public Chat — everyone is in</h2>
          <p className="mt-1 text-base leading-relaxed">
            Everyone in Marina Coast is automatically in Public Chat — no joining, no invites.
            Talk to all the players here, constantly. You are chatting as{" "}
            <span className="font-semibold">{sync?.me.username ?? "setting up…"}{sync?.me.isCreator ? " · Creator badge" : ""}</span>.
          </p>
          <label className="mt-4 flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-3 text-xl font-semibold">
            <input
              type="checkbox"
              className="h-7 w-7 shrink-0"
              checked={chatNotify}
              aria-label="Public chat notifications"
              onChange={(e) => toggleChatNotify(e.target.checked)}
            />
            Public chat notifications {chatNotify ? "on" : "off"}
          </label>
          <p className="mt-2 text-base text-[var(--dim)]">
            {chatNotify
              ? "New Public Chat messages are announced as they arrive."
              : "Public Chat stays quiet until you open this tab. Your setting is saved on this phone."}
          </p>

          {voiceControls}

          {rulesSection}

          {sync?.me.isCreator && (sync.reports.length > 0) && (
            <div className="mt-4 rounded-xl border-2 border-[var(--danger)] bg-[var(--surface)] px-4 py-4">
              <h3 className="font-display text-xl font-semibold">Message reports — Creator only</h3>
              <ul className="mt-2 space-y-2">
                {sync.reports.map((r) => (
                  <li key={r.id} className="text-base">
                    {r.reporterUsername} reported {r.reportedUsername} in {r.kind === "public" ? "Public Chat" : "a text"}: {r.body}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-base text-[var(--dim)]">Mute or kick from the Friends tab if they broke the rules.</p>
            </div>
          )}

          <h3 className="font-display mt-6 text-xl font-semibold">Messages</h3>
          <p className="mt-1 text-base text-[var(--dim)]">
            Each message says who it is from. Swipe to a message, then keep swiping for its
            Reply and Report buttons. Send is right next to the message box, with the tag buttons right next to Send.
            or type @everyone or @[username].
          </p>
          <p className="mt-1 text-base text-[var(--dim)]">Messages clear automatically after two days.</p>
          {(sync?.publicChat.length ?? 0) === 0 ? (
            <p className="mt-2 text-base text-[var(--dim)]">
              No Public Chat messages yet — say hello below and every player will see it.
            </p>
          ) : (
            <ol className="mt-3 space-y-2" aria-label="Public Chat messages">
              {sync!.publicChat.map((m) => (
                <li key={m.id} className={`rounded-xl px-3 py-2 text-base ${m.mine ? "bg-[var(--accent-soft)]" : "bg-[var(--surface)] border border-[var(--border)]"}`}>
                  <p aria-label={`Message from ${m.mine ? "you" : m.username}${m.isCreator ? ", Creator badge" : ""}${m.mentionsEveryone ? ", tagged everyone" : m.taggedMe && !m.mine ? ", tagged you" : ""}${m.replyToUsername ? `, replying to ${m.replyToUsername}: ${m.replyToBody}` : ""}. ${m.body}. Actions: Reply${m.mine ? "" : " and Report"} buttons follow this message.`}>
                    <span className="font-semibold">{m.mine ? "You" : m.username}{m.isCreator ? " · Creator badge" : ""}: </span>
                    {m.replyToUsername && <span className="text-[var(--dim)]">replying to {m.replyToUsername} (“{m.replyToBody}”) — </span>}
                    {m.body}
                    {m.mentionsEveryone && <span className="font-semibold"> [tagged everyone]</span>}
                    {m.taggedMe && !m.mine && !m.mentionsEveryone && <span className="font-semibold"> [tagged you]</span>}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button"
                      onClick={() => {
                        setChatReplyTo({ id: m.id, username: m.username, body: m.body });
                        sayRef.current(`Replying to ${m.mine ? "your message" : `${m.username}'s message`}: ${m.body}. Type your reply in the message box below, then Send to Public Chat.`);
                        chatBoxRef.current?.focus();
                      }}
                      aria-label={`Reply to ${m.mine ? "your" : `${m.username}'s`} Public Chat message: ${m.body}`}
                      className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                      Reply
                    </button>
                    {!m.mine && (
                      <button type="button"
                        onClick={() => void reportMessage("public", m.id, m.username)}
                        aria-label={`Report ${m.username}'s Public Chat message to Phoenix, the Creator: ${m.body}`}
                        className="min-h-11 rounded-lg border-2 border-[var(--danger)] px-4 py-2 text-base font-semibold">
                        Report
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <label htmlFor="public-chat-box" className="mt-4 block text-base font-medium">
            Message everyone in Public Chat
          </label>
          <p className="mt-1 text-base text-[var(--dim)]">
            Game sound turns off while you type or dictate here, and turns back on when you leave
            the box. Swipe back to the box to read what you dictated.
          </p>
          <textarea
            id="public-chat-box"
            ref={chatBoxRef}
            {...FIELDS.postPublicChat.body}
            defaultValue={chatDraftRef.current}
            rows={3}
            autoCapitalize="sentences"
            autoCorrect="on"
            spellCheck={true}
            onInput={(e) => { chatDraftRef.current = e.currentTarget.value; }} onCompositionEnd={(e) => { chatDraftRef.current = e.currentTarget.value; }}
            onFocus={startComposing}
            onBlur={(e) => { chatDraftRef.current = e.currentTarget.value; stopComposing(); }}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg"
          />
          {chatReplyTo && (
            <p className="mt-2 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-base">
              Replying to {chatReplyTo.username}: “{chatReplyTo.body}”
              <button type="button" onClick={() => { setChatReplyTo(null); sayRef.current("Reply cancelled. Your next message will not be a reply."); }}
                aria-label="Cancel reply" className="ml-3 min-h-11 rounded-lg border border-[var(--border)] px-3 py-1 font-medium">
                Cancel reply
              </button>
            </p>
          )}
          {chatError && <p className="mt-2 text-base text-[var(--danger)]">{chatError}</p>}
          <button
            type="button"
            onClick={() => void sendPublicChat()}
            aria-label="Send to Public Chat — everyone sees it"
            className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-xl font-semibold text-[var(--on-accent)]"
          >
            Send to Public Chat
          </button>
          <div className="mt-3">
            <p className="text-base font-medium">Tag someone in your message</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button"
                onClick={() => insertTag(chatBoxRef.current, { get: () => chatDraftRef.current, set: (v) => { chatDraftRef.current = v; } }, "@everyone", "everyone")}
                aria-label="Tag everyone in my Public Chat message"
                className="min-h-11 rounded-lg bg-[var(--accent)] px-4 py-2 text-base font-semibold text-[var(--on-accent)]">
                Tag everyone
              </button>
              {people.map((person) => (
                <button key={person.id} type="button"
                  onClick={() => insertTag(chatBoxRef.current, { get: () => chatDraftRef.current, set: (v) => { chatDraftRef.current = v; } }, `@[${person.username}]`, person.username)}
                  aria-label={`Tag ${person.username} in my Public Chat message`}
                  className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                  Tag {person.username}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => readBack(chatBoxRef.current, "Public Chat message")}
            aria-label="Read back my Public Chat message"
            className="mt-3 min-h-14 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-xl font-semibold"
          >
            Read back my message
          </button>
        </section>
      )}

      {activeTab === "phone" && (
        <section aria-labelledby="phone-heading" className="mt-6">
          <h2 id="phone-heading" className="font-display text-2xl font-semibold">Phone — your Marina Coast 18 Pro</h2>
          <p className="mt-1 text-base leading-relaxed">
            Your iPhone-style phone, given to you automatically like every player. Text people, call
            them and hear their real voice, and talk in voice chat.
          </p>

          {voiceControls}

          <h3 className="font-display mt-6 text-xl font-semibold">Messages</h3>
          {people.length === 0 ? (
            <p className="mt-2 text-base text-[var(--dim)]">
              Nobody to text yet — when another player opens Marina Coast, they show up here and in the Friends tab.
            </p>
          ) : (
            <ul className="mt-3 space-y-3">{people.map(personLine)}</ul>
          )}

          {conversationId && (
            <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
              <button
                type="button"
                onClick={() => {
                  setConversationId(null);
                  setThread(null);
                  sayRef.current("Back to all your messages. Pick a person to open a conversation.");
                }}
                aria-label="Back — back to all messages"
                className="mb-3 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-2 text-left text-lg font-semibold"
              >
                Back — all messages
              </button>
              <h3 className="font-display text-xl font-semibold">
                Conversation with {thread?.withUsername ?? conversationPerson?.username ?? "…"}
              </h3>
              {thread && thread.messages.length > 0 ? (
                <ol className="mt-3 space-y-2" aria-label={`Texts with ${thread.withUsername}`}>
                  {thread.messages.map((m) => (
                    <li key={m.id} className={`rounded-xl px-3 py-2 text-base ${m.mine ? "bg-[var(--accent-soft)]" : "bg-[var(--bg)]"}`}>
                      <p aria-label={`Message from ${m.mine ? "you" : thread.withUsername}${m.replyToUsername ? `, replying to ${m.replyToUsername}: ${m.replyToBody}` : ""}. ${m.body}. Actions: Reply${m.mine ? "" : " and Report"} buttons follow this message.`}>
                        <span className="font-medium">{m.mine ? "You" : thread.withUsername}: </span>
                        {m.replyToUsername && <span className="text-[var(--dim)]">replying to {m.replyToUsername} (“{m.replyToBody}”) — </span>}
                        {m.body}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button"
                          onClick={() => {
                            setTextReplyTo({ id: m.id, username: m.mine ? (sync?.me.username ?? "You") : thread.withUsername, body: m.body });
                            sayRef.current(`Replying to ${m.mine ? "your text" : `${thread.withUsername}'s text`}: ${m.body}. Type your reply in the text box below, then Send text.`);
                            draftBoxRef.current?.focus();
                          }}
                          aria-label={`Reply to ${m.mine ? "your" : `${thread.withUsername}'s`} text: ${m.body}`}
                          className="min-h-11 rounded-lg border border-[var(--border)] px-4 py-2 text-base font-medium">
                          Reply
                        </button>
                        {!m.mine && (
                          <button type="button"
                            onClick={() => void reportMessage("text", m.id, thread.withUsername)}
                            aria-label={`Report ${thread.withUsername}'s text to Phoenix, the Creator: ${m.body}`}
                            className="min-h-11 rounded-lg border-2 border-[var(--danger)] px-4 py-2 text-base font-semibold">
                            Report
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-base text-[var(--dim)]">No texts yet — send the first one below.</p>
              )}
              <label htmlFor="phone-text-box" className="mt-4 block text-base font-medium">
                Text {thread?.withUsername ?? conversationPerson?.username ?? ""}
              </label>
              <p className="mt-1 text-base text-[var(--dim)]">
                Game sound turns off while you type or dictate here, and turns back on when you
                leave the box. Swipe back to the box to read what you dictated. Texts clear
                automatically after two days.
              </p>
              <textarea
                key={conversationId}
                id="phone-text-box"
                ref={draftBoxRef}
                {...FIELDS.sendText.body}
                defaultValue={draftByConversationRef.current.get(conversationId) ?? ""}
                rows={3}
                autoCapitalize="sentences"
                autoCorrect="on"
                spellCheck={true}
                onInput={(e) => { draftByConversationRef.current.set(conversationId, e.currentTarget.value); }} onCompositionEnd={(e) => { draftByConversationRef.current.set(conversationId, e.currentTarget.value); }}
                onFocus={startComposing}
                onBlur={(e) => { draftByConversationRef.current.set(conversationId, e.currentTarget.value); stopComposing(); }}
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-lg"
              />
              {textReplyTo && (
                <p className="mt-2 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-base">
                  Replying to {textReplyTo.username}: “{textReplyTo.body}”
                  <button type="button" onClick={() => { setTextReplyTo(null); sayRef.current("Reply cancelled."); }}
                    aria-label="Cancel reply" className="ml-3 min-h-11 rounded-lg border border-[var(--border)] px-3 py-1 font-medium">
                    Cancel reply
                  </button>
                </p>
              )}
              {draftError && <p className="mt-2 text-base text-[var(--danger)]">{draftError}</p>}
              <button
                type="button"
                onClick={() => void sendDraft()}
                aria-label={`Send text to ${thread?.withUsername ?? conversationPerson?.username ?? "them"}`}
                className="mt-3 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Send text
              </button>
              <button
                type="button"
                onClick={() => readBack(draftBoxRef.current, "text message")}
                aria-label="Read back my text message"
                className="mt-3 min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-lg font-medium"
              >
                Read back my text
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
