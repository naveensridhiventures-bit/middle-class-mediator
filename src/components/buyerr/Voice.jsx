import { useEffect, useRef, useState } from "react";
import { Mic, Square, X, Play, Pause, Trash2, Cloud, Smartphone, Loader2 } from "lucide-react";
import { parseVoice, stringifyVoice, saveClip, getClip, dropClip, pickMime, canRecord, fmtDur, MAX_SECONDS } from "../../lib/voiceNotes";

// only one clip plays at a time
let playing = null;

function ClipRow({ clip, index, onDelete, compact = false }) {
  const audio = useRef(null);
  const [state, setState] = useState("idle"); // idle | loading | playing | paused
  const [pos, setPos] = useState(0);
  const [err, setErr] = useState("");
  const [armed, setArmed] = useState(false);
  const objUrl = useRef("");

  useEffect(() => () => {
    audio.current?.pause();
    if (objUrl.current) URL.revokeObjectURL(objUrl.current);
  }, []);

  async function toggle() {
    setErr("");
    if (state === "playing") {
      audio.current.pause();
      return;
    }
    if (!audio.current) {
      setState("loading");
      let src = "";
      const blob = await getClip(clip.id);
      if (blob) {
        objUrl.current = URL.createObjectURL(blob);
        src = objUrl.current;
      } else if (clip.url) {
        src = clip.url;
      }
      if (!src) {
        setState("idle");
        setErr("This clip is still on the phone that recorded it.");
        return;
      }
      const a = new Audio(src);
      a.ontimeupdate = () => setPos(a.currentTime);
      a.onplay = () => setState("playing");
      a.onpause = () => setState("paused");
      a.onended = () => {
        setState("idle");
        setPos(0);
      };
      a.onerror = () => {
        setState("idle");
        setErr("Couldn't play this clip.");
      };
      audio.current = a;
    }
    if (playing && playing !== audio.current) playing.pause();
    playing = audio.current;
    audio.current.play().catch(() => setState("idle"));
  }

  const pct = clip.dur ? Math.min(100, (pos / clip.dur) * 100) : 0;
  const bars = [5, 9, 14, 8, 12, 17, 10, 6, 13, 16, 9, 12, 7, 15, 11, 6, 10, 14, 8, 12, 5, 9];

  return (
    <div className={`rounded-2xl bg-white ring-1 ring-ink/[0.07] ${compact ? "p-2 pr-3" : "p-2.5 pr-3"}`}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          aria-label={state === "playing" ? `Pause voice note ${index + 1}` : `Play voice note ${index + 1}`}
          className="shrink-0 w-10 h-10 rounded-full bg-[#1F6F5C] text-white flex items-center justify-center active:scale-90 transition shadow-[0_8px_18px_-10px_rgba(31,111,92,0.9)]"
        >
          {state === "loading" ? <Loader2 size={17} className="animate-spin" /> : state === "playing" ? <Pause size={17} /> : <Play size={17} className="ml-0.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-end gap-[3px] h-[18px]" aria-hidden="true">
            {bars.map((h, i) => (
              <span key={i} className="w-[3px] rounded-full transition-colors" style={{ height: h, background: (i / bars.length) * 100 < pct ? "#1F6F5C" : "rgba(27,42,74,0.18)" }} />
            ))}
          </div>
          <div className="mt-1 flex items-center gap-2 text-[11.5px] font-semibold text-ink/50">
            <span className="tabular-nums">{state === "idle" ? fmtDur(clip.dur) : `${fmtDur(pos)} / ${fmtDur(clip.dur)}`}</span>
            <span>·</span>
            <span>{new Date(clip.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
            {clip.url ? (
              <span className="inline-flex items-center gap-0.5 text-[#1F6F5C]" title="Saved online"><Cloud size={12} /></span>
            ) : (
              <span className="inline-flex items-center gap-0.5 text-[#A8782A]" title="Only on this phone until it uploads"><Smartphone size={12} /> uploading</span>
            )}
          </div>
        </div>
        {onDelete && (
          <button
            type="button"
            onClick={() => {
              if (!armed) {
                setArmed(true);
                setTimeout(() => setArmed(false), 3000);
                return;
              }
              audio.current?.pause();
              onDelete(clip.id);
            }}
            aria-label={armed ? "Confirm delete voice note" : "Delete voice note"}
            className={`shrink-0 h-9 rounded-xl flex items-center justify-center gap-1 text-[12px] font-bold transition ${armed ? "bg-coral text-white px-2.5" : "w-9 bg-coral/10 text-coral"}`}
          >
            <Trash2 size={15} /> {armed && "Sure?"}
          </button>
        )}
      </div>
      {err && <p className="mt-1.5 text-[12px] font-semibold text-coral">{err}</p>}
    </div>
  );
}

/** Voice notes in a buyer card (play only). */
export function VoiceList({ value }) {
  const list = parseVoice(value);
  if (!list.length) return null;
  return (
    <div className="mt-3 grid gap-2">
      {list.map((c, i) => <ClipRow key={c.id} clip={c} index={i} compact />)}
    </div>
  );
}

/** Record / play / delete voice notes inside the buyer form. */
export function VoiceRecorder({ value, onChange, compact = false }) {
  const list = parseVoice(value);
  const latest = useRef(value);
  latest.current = value;
  const [recording, setRecording] = useState(false);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState("");
  const rec = useRef(null);
  const stream = useRef(null);
  const chunks = useRef([]);
  const timer = useRef(null);
  const started = useRef(0);
  const discard = useRef(false);

  useEffect(() => () => stopAll(), []);

  function stopAll() {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  async function start() {
    setErr("");
    if (!canRecord()) {
      setErr("This browser can't record. Open the site in Chrome or Safari.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setErr("Microphone permission is needed. Allow the mic for this site and try again.");
      return;
    }
    const mime = pickMime();
    const mr = new MediaRecorder(stream.current, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
    chunks.current = [];
    discard.current = false;
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = async () => {
      const dur = (Date.now() - started.current) / 1000;
      stopAll();
      setRecording(false);
      if (discard.current || dur < 0.8) return;
      const blob = new Blob(chunks.current, { type: mr.mimeType || mime || "audio/webm" });
      const id = `v-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
      await saveClip(id, blob);
      const next = [...parseVoice(latest.current), { id, at: Date.now(), dur: Math.round(dur), url: "" }];
      onChange(stringifyVoice(next));
    };
    rec.current = mr;
    started.current = Date.now();
    mr.start(1000);
    setSecs(0);
    setRecording(true);
    timer.current = setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSecs(s);
      if (s >= MAX_SECONDS) stop();
    }, 250);
  }
  function stop() {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }
  function cancel() {
    discard.current = true;
    stop();
  }
  function remove(id) {
    dropClip(id);
    onChange(stringifyVoice(parseVoice(latest.current).filter((c) => c.id !== id)));
  }

  return (
    <div>
      {list.length > 0 && (
        <div className="grid gap-2 mb-2.5">
          {list.map((c, i) => <ClipRow key={c.id} clip={c} index={i} onDelete={remove} compact={compact} />)}
        </div>
      )}

      {recording ? (
        <div className="rounded-2xl p-3 flex items-center gap-3 text-white" style={{ background: "linear-gradient(110deg,#B23A2E,#D2553F)" }} role="status">
          <span className="relative shrink-0 w-11 h-11 rounded-full bg-white/15 flex items-center justify-center">
            <span className="absolute inset-0 rounded-full bg-white/25 animate-ping" />
            <Mic size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-[15px] tabular-nums">Recording… {fmtDur(secs)}</p>
            <div className="mt-1 h-1.5 rounded-full bg-white/25 overflow-hidden">
              <div className="h-full bg-white rounded-full transition-[width] duration-200" style={{ width: `${(secs / MAX_SECONDS) * 100}%` }} />
            </div>
            <p className="text-[11px] text-white/75 mt-1">Up to {MAX_SECONDS / 60} minutes</p>
          </div>
          <button type="button" onClick={cancel} aria-label="Discard recording" className="shrink-0 w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center active:scale-90 transition"><X size={18} /></button>
          <button type="button" onClick={stop} className="shrink-0 h-10 px-3.5 rounded-xl bg-white text-[#B23A2E] font-bold text-[13.5px] flex items-center gap-1.5 active:scale-95 transition"><Square size={13} fill="currentColor" /> Save</button>
        </div>
      ) : (
        compact ? (
          <button
            type="button"
            onClick={start}
            className="rip h-10 px-3.5 rounded-full bg-[#FCF1EE] ring-1 ring-[#D2553F]/30 text-[#B23A2E] font-bold text-[13px] inline-flex items-center gap-2 active:scale-95 transition"
          >
            <span className="w-6 h-6 rounded-full bg-[#D2553F] text-white flex items-center justify-center"><Mic size={13} /></span>
            {list.length ? "Add another voice note" : "Add voice note"}
          </button>
        ) : (
          <button
            type="button"
            onClick={start}
            className="rip w-full h-[3.3rem] rounded-2xl border-2 border-dashed border-[#D2553F]/45 bg-[#FCF1EE] text-[#B23A2E] font-bold text-[14.5px] flex items-center justify-center gap-2 active:scale-[0.98] transition"
          >
            <span className="w-8 h-8 rounded-full bg-[#D2553F] text-white flex items-center justify-center"><Mic size={16} /></span>
            {list.length ? "Record another voice note" : "Tap to record a voice note"}
          </button>
        )
      )}
      {err && <p className="mt-2 text-[12.5px] font-semibold text-coral">{err}</p>}
    </div>
  );
}
