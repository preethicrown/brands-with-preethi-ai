// Official APIs only. Keys come from environment variables (GitHub secrets), never from the code.
import fs from "node:fs";
const { IG_ACCESS_TOKEN, YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN, GITHUB_REPOSITORY, VIDEO_REF = "main" } = process.env;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

async function ig(path, params, method = "GET") {
  const body = new URLSearchParams(params), url = `https://graph.instagram.com/v23.0/${path}`;
  const headers = { Authorization: `Bearer ${IG_ACCESS_TOKEN}` };
  const r = await fetch(method === "GET" ? `${url}?${body}` : url, { method, headers, ...(method === "POST" && { body }) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error?.message || `Instagram error ${r.status}`);
  return j;
}

export async function postInstagram({ video, caption }) {
  if (!IG_ACCESS_TOKEN) return null;
  const me = await ig("me", { fields: "user_id,username" });
  // Instagram downloads the video from this public repo
  const video_url = `https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/${VIDEO_REF}/${video}`;
  const { id } = await ig(`${me.user_id}/media`, { media_type: "REELS", video_url, caption: caption.slice(0, 2200) }, "POST");
  for (let i = 0; ; i++) {
    const s = await ig(id, { fields: "status_code,status" });
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED" || i > 40) throw new Error(`Instagram could not process the video: ${s.status || s.status_code}`);
    await wait(10);
  }
  const p = await ig(`${me.user_id}/media_publish`, { creation_id: id }, "POST");
  try { return (await ig(p.id, { fields: "permalink" })).permalink; } catch { return `instagram media ${p.id}`; }
}

export async function postYouTube({ video, caption, title }) {
  if (!YT_CLIENT_ID || !YT_CLIENT_SECRET || !YT_REFRESH_TOKEN) return null;
  const t = await (await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ client_id: YT_CLIENT_ID, client_secret: YT_CLIENT_SECRET, refresh_token: YT_REFRESH_TOKEN, grant_type: "refresh_token" }) })).json();
  if (!t.access_token) throw new Error(`Google sign-in failed: ${t.error_description || t.error}`);
  const start = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
    method: "POST",
    headers: { Authorization: `Bearer ${t.access_token}`, "Content-Type": "application/json", "X-Upload-Content-Type": "video/mp4" },
    body: JSON.stringify({ snippet: { title: `${title} #Shorts`.slice(0, 100), description: caption.replace(/[<>]/g, "").slice(0, 4900), categoryId: "27" }, status: { privacyStatus: "public", selfDeclaredMadeForKids: false, containsSyntheticMedia: true } }),
  });
  if (!start.ok) throw new Error(`YouTube refused the upload: ${(await start.text()).slice(0, 300)}`);
  const up = await fetch(start.headers.get("location"), { method: "PUT", headers: { "Content-Type": "video/mp4" }, body: fs.readFileSync(video) });
  const j = await up.json();
  if (!up.ok) throw new Error(`YouTube upload failed: ${JSON.stringify(j).slice(0, 300)}`);
  if (j.status?.privacyStatus !== "public") console.warn("YouTube kept this video", j.status?.privacyStatus);
  return `https://youtube.com/shorts/${j.id}`;
}
