// Picks the next topic, makes its video if needed, and (with --post) posts it.
//   node auto.mjs prepare     make the next video
//   node auto.mjs post        post it to every connected account
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { postInstagram, postYouTube } from "./post.mjs";

const slugOf = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const posted = JSON.parse(fs.readFileSync("posted.json", "utf8"));
const topics = fs.readFileSync("topics.txt", "utf8").split("\n").map((s) => s.trim()).filter(Boolean);
const topic = process.env.TOPIC?.trim() || topics.find((t) => !posted[slugOf(t)]);
if (!topic) { console.log("Every topic is posted. Add more lines to topics.txt."); process.exit(0); }
const slug = slugOf(topic), video = `output/${slug}.mp4`;

if (process.argv[2] === "prepare") {
  console.log("Topic:", topic);
  if (fs.existsSync(video) && process.env.RERENDER !== "true") console.log("Video already made:", video);
  else if (spawnSync(process.execPath, ["make.mjs", topic], { stdio: "inherit" }).status !== 0) process.exit(1);
} else if (process.argv[2] === "post") {
  if (posted[slug]?.instagram && posted[slug]?.youtube) { console.log("Already posted"); process.exit(0); }
  const caption = fs.readFileSync(`output/${slug}.txt`, "utf8").trim();
  const title = JSON.parse(fs.readFileSync(`scripts/${slug}.json`, "utf8")).title;
  const done = posted[slug] || {}; let failed = false;
  for (const [name, fn] of [["instagram", postInstagram], ["youtube", postYouTube]]) {
    if (done[name]) continue;
    try { const link = await fn({ video, caption, title }); if (link) { done[name] = link; console.log(`${name}: posted ${link}`); } else console.log(`${name}: not connected yet, skipped`); }
    catch (e) { failed = true; console.error(`${name}: FAILED ${e.message}`); }
  }
  if (Object.keys(done).length) { posted[slug] = { ...done, date: done.date || new Date().toISOString().slice(0, 10) }; fs.writeFileSync("posted.json", JSON.stringify(posted, null, 2) + "\n"); }
  if (failed) process.exit(1);
} else { console.error("Use: node auto.mjs prepare | post"); process.exit(1); }
