// Topic in, finished 9:16 short out.   node make.mjs "why Parle-G kept the same price"
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const fresh = args.includes("--fresh");
const topic = args.filter((a) => !a.startsWith("--")).join(" ").trim();
if (!topic) { console.error('Usage: node make.mjs "your topic" [--fresh]'); process.exit(1); }
const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const root = import.meta.dirname;
const work = path.join(root, "work", slug);
for (const d of [work, path.join(root, "output"), path.join(root, "scripts")]) fs.mkdirSync(d, { recursive: true });
const FPS = 30, VOICE = process.env.VOICE || "en-IN-NeerjaNeural";

function run(cmd, a, opts = {}) {
  const r = spawnSync(cmd, a, { cwd: work, encoding: "utf8", maxBuffer: 1 << 28, ...opts });
  if (r.error || r.status !== 0) throw new Error(`${cmd} failed: ${r.error?.message || (r.stderr + r.stdout).slice(-1500)}`);
  return r.stdout;
}

// 1. SCRIPT: Claude writes it (a saved, fact-checked script is reused unless --fresh)
function getScript() {
  const file = path.join(root, "scripts", `${slug}.json`);
  if (fs.existsSync(file) && !fresh) { console.log("1/5 script: using", path.relative(root, file)); return JSON.parse(fs.readFileSync(file, "utf8")); }
  console.log("1/5 script: asking Claude");
  const prompt = `Write a 35 second vertical video script for "Brands with Preethi": one brand, one business lesson, for a wide Indian audience. Simple English only.
Topic: ${topic}
Rules: 7 or 8 scenes, one short spoken sentence or two each (max 14 words). Scene 1 is a hook that lands in 2 seconds. One idea only. The second last scene starts "The lesson?". The last scene asks people to follow Brands with Preethi. Use only facts you are sure of; leave out any number you doubt.
Reply with ONLY JSON: {"title":"","scenes":[{"say":"spoken words","big":"on-screen text, max 3 words, or empty","search":"2 word stock photo search"}],"caption":"Instagram caption with hashtags, saying it was made with AI"}`;
  const out = run("claude", ["-p"], { input: prompt, shell: process.platform === "win32" });
  const s = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
  if (!Array.isArray(s.scenes) || s.scenes.length < 4 || s.scenes.some((x) => !x.say)) throw new Error("Claude returned an incomplete script, run again");
  fs.writeFileSync(file, JSON.stringify(s, null, 2));
  return s;
}

// 2. VOICE: free Edge neural voice, with the time of every word
async function speak(text, i) {
  const tts = new MsEdgeTTS();
  await tts.setMetadata(VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, { wordBoundaryEnabled: true });
  const { audioStream, metadataStream } = tts.toStream(text, { rate: "+6%" });
  const audio = [], words = [];
  audioStream.on("data", (d) => audio.push(d));
  metadataStream?.on("data", (d) => {
    try { for (const x of JSON.parse(d.toString()).Metadata || []) if (x.Type === "WordBoundary") words.push({ t: x.Data.Offset / 1e7, d: x.Data.Duration / 1e7, w: x.Data.text.Text }); } catch {}
  });
  await new Promise((ok, no) => { audioStream.on("close", ok); audioStream.on("error", no); });
  tts.close();
  if (!audio.length) throw new Error("No audio came back from the voice service");
  fs.writeFileSync(path.join(work, `v${i}.mp3`), Buffer.concat(audio));
  const dur = +run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", `v${i}.mp3`]);
  const last = words.at(-1); // trim the silence the voice service adds at the end
  return { words, dur: last ? Math.min(dur, last.t + last.d + 0.18) : dur };
}

// 3. VISUALS: AI frames in assets/<slug>/1.png.. if present, else free-licence photos from Openverse (no key)
const credits = [];
async function getImage(scene, i) {
  for (const ext of ["png", "jpg"]) {
    const f = path.join(root, "assets", slug, `${i + 1}.${ext}`);
    if (fs.existsSync(f)) return f;
  }
  for (const q of [scene.search, scene.search?.split(" ").pop(), "india market"].filter(Boolean)) {
    const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm,by&size=large&page_size=10`);
    if (!r.ok) continue;
    for (const p of (await r.json()).results || []) {
      if (credits.some((c) => c.url === p.url)) continue;
      try {
        const img = await fetch(p.url, { signal: AbortSignal.timeout(15000) });
        if (!img.ok || !(img.headers.get("content-type") || "").startsWith("image/")) continue;
        const f = path.join(work, `img${i}`);
        fs.writeFileSync(f, Buffer.from(await img.arrayBuffer()));
        credits.push({ url: p.url, text: `${p.title} by ${p.creator} (${p.license} ${p.license_version || ""}) ${p.foreign_landing_url}` });
        return f;
      } catch {}
    }
  }
  throw new Error(`No image found for scene ${i + 1}`);
}

// 4. MUSIC: a soft original loop made from sine waves, so there is no copyright issue
function makeMusic(seconds, cuts) {
  const sr = 44100, n = Math.ceil(seconds * sr), buf = Buffer.alloc(44 + n * 2);
  const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [130.81, 196, 329.63], [196, 246.94, 293.66]];
  const beat = 60 / 92;
  for (let i = 0; i < n; i++) {
    const t = i / sr, bar = Math.floor(t / (beat * 4)), ch = chords[bar % 4], inBar = t % (beat * 4), b = t % beat, h = t % (beat / 2);
    let s = 0;
    for (const f of ch) s += Math.sin(2 * Math.PI * f * t) * 0.07 * Math.min(1, inBar * 4) * Math.min(1, (beat * 4 - inBar) * 4);
    s += Math.sin(2 * Math.PI * ch[Math.floor(t / (beat / 2)) % 3] * 2 * t) * Math.exp(-h * 7) * 0.16;
    s += Math.sin(2 * Math.PI * (48 * b + 6 * (1 - Math.exp(-b * 30)))) * Math.exp(-b * 9) * 0.3;
    // fizz when the can opens, then a short whoosh on every cut
    const c = cuts.findLast((x) => x <= t), since = t - c;
    s += (Math.random() * 2 - 1) * (c === 0 ? 0.5 * Math.exp(-since * 3.5) : 0.22 * Math.exp(-since * 14));
    buf.writeInt16LE(Math.max(-1, Math.min(1, s)) * 32000, 44 + i * 2);
  }
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  fs.writeFileSync(path.join(work, "music.wav"), buf);
}

// 5. CAPTIONS: big, three words at a time, spoken word in violet
const ts = (s) => { const c = Math.max(0, Math.round(s * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, "0")}:${String(Math.floor(c / 100) % 60).padStart(2, "0")}.${String(c % 100).padStart(2, "0")}`; };
function makeCaptions(scenes, total) {
  const font = process.env.FONT || "Segoe UI Black", ev = [];
  ev.push(`Dialogue: 0,${ts(0)},${ts(total)},Tag,,0,0,0,,BRANDS WITH PREETHI`);
  for (const s of scenes) {
    const end = s.start + s.len;
    if (s.big) ev.push(`Dialogue: 1,${ts(s.start)},${ts(end)},Big,,0,0,0,,{${s.low ? "\\an2\\pos(540,1290)" : ""}\\fscx70\\fscy70\\t(0,160,\\fscx106\\fscy106)\\t(160,260,\\fscx100\\fscy100)}${s.big}`);
    for (let i = 0; i < s.words.length; i += 3) {
      const g = s.words.slice(i, i + 3), next = s.words[i + 3];
      g.forEach((w, k) => {
        const a = s.start + w.t, b = k < g.length - 1 ? s.start + g[k + 1].t : next ? s.start + next.t : end;
        const line = g.map((x, j) => (j === k ? `{\\c&HFF6BA0&}${x.w}{\\c&HFFFFFF&}` : x.w)).join(" ").toUpperCase().replace(/\\C&HFF6BA0&/g, "\\c&HFF6BA0&").replace(/\\C&HFFFFFF&/g, "\\c&HFFFFFF&");
        ev.push(`Dialogue: 2,${ts(a)},${ts(b)},Cap,,0,0,0,,${line}`);
      });
    }
  }
  fs.writeFileSync(path.join(work, "cap.ass"), `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Tag,${font},36,&H00FFFFFF,&H00FFFFFF,&H00D92F6B,&H00000000,0,0,0,0,100,100,3,0,3,14,0,8,60,60,150,1
Style: Big,${font},124,&H00FFFFFF,&H00FFFFFF,&H00B8235A,&H80000000,0,0,0,0,100,100,0,0,1,10,5,8,60,60,300,1
Style: Cap,${font},92,&H00FFFFFF,&H00FFFFFF,&H00200A14,&H80000000,0,0,0,0,100,100,0,0,1,9,4,2,90,90,480,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join("\n")}
`);
}

const script = getScript();
console.log("2/5 voice:", VOICE);
let t = 0; const scenes = [];
for (const [i, s] of script.scenes.entries()) {
  const v = await speak(s.say, i);
  const frames = Math.ceil((v.dur + (i === script.scenes.length - 1 ? 0.7 : 0.05)) * FPS);
  scenes.push({ ...s, ...v, start: t, len: frames / FPS, frames }); t += frames / FPS;
}
console.log("3/5 visuals");
for (const [i, s] of scenes.entries()) {
  const img = await getImage(s, i), z = i % 2 ? `1.20-0.12*on/${s.frames}+0.22*exp(-on/3)` : `1.03+0.14*on/${s.frames}+0.22*exp(-on/3)`;
  run("ffmpeg", ["-y", "-v", "error", "-i", img, "-vf", `scale=1620:2880:force_original_aspect_ratio=increase,crop=1620:2880,zoompan=z='${z}':x='(iw-iw/zoom)/2':y='(ih-ih/zoom)/2':d=${s.frames}:s=1080x1920:fps=${FPS},format=yuv420p`, "-frames:v", String(s.frames), "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", `s${i}.mp4`]);
  run("ffmpeg", ["-y", "-v", "error", "-i", `v${i}.mp3`, "-af", "apad", "-t", String(s.len), "-ar", "44100", "-ac", "1", `a${i}.wav`]);
}
console.log("4/5 music and captions");
makeMusic(t, scenes.map((s) => s.start)); makeCaptions(scenes, t);
fs.writeFileSync(path.join(work, "v.txt"), scenes.map((_, i) => `file 's${i}.mp4'`).join("\n"));
fs.writeFileSync(path.join(work, "a.txt"), scenes.map((_, i) => `file 'a${i}.wav'`).join("\n"));
console.log("5/5 final render");
const out = path.join(root, "output", `${slug}.mp4`);
run("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-i", "v.txt", "-f", "concat", "-i", "a.txt", "-i", "music.wav", "-filter_complex",
  `[0:v]ass=cap.ass[v];[1:a]loudnorm=I=-15:TP=-2,aresample=44100[vo];[2:a]volume=0.22,afade=t=in:d=0.4,afade=t=out:st=${(t - 1).toFixed(2)}:d=1[m];[vo][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]`,
  "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out]);
fs.writeFileSync(path.join(root, "output", `${slug}.txt`), script.caption + (credits.length ? "\n\nPhoto credits:\n" + credits.map((c) => c.text).join("\n") : "") + "\n");
console.log(`Done: ${path.relative(root, out)} (${t.toFixed(1)}s)`);
