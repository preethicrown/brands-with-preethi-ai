# Brands with Preethi: AI video maker

One topic in, one finished 9:16 short out. The page tells one brand story with one business lesson, for a wide Indian audience.

```
npm install
node make.mjs "diet coke"
```

The video lands in `output/diet-coke.mp4`, with its Instagram caption in `output/diet-coke.txt`.

## How it works

| Step | What does it |
|---|---|
| Script | Claude, through `claude -p`. Saved in `scripts/`. |
| Voice | Edge neural voice (Indian English), with the time of every word |
| Visuals | AI frames in `assets/<topic>/` if they exist. If not, free-licence photos from Openverse, credited in the caption file |
| Music and sound | Made in code, so nothing is copyrighted |
| Captions and edit | ffmpeg, 1080x1920, spoken word in violet |

## Runs by itself

`.github/workflows/daily.yml` runs every day at 6 PM India time, on GitHub's computers:

1. Takes the next topic from `topics.txt`
2. Claude writes the script
3. The code makes the video and saves it in `output/`
4. Posts it to Instagram and YouTube through their official APIs
5. Records the links in `posted.json`, so nothing is posted twice

An account that is not connected is skipped. Connect them with GitHub secrets:

| Secret | What it is |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | From `claude setup-token` |
| `IG_ACCESS_TOKEN` | From a Meta app, Instagram API with Instagram login |
| `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN` | From a Google Cloud project with the YouTube Data API |

YouTube keeps uploads from new, unaudited API projects private until Google approves the project. Instagram tokens last 60 days and then need renewing.

## You need

- Node 20.11 or newer, and ffmpeg
- Claude Code, signed in (`claude auth login`), for new topics
- Windows for the exact caption font (Segoe UI Black). Other systems use a fallback.

Making a video needs no API keys. Posting uses the GitHub secrets above.

## Good to know

- A saved script is reused, so a checked story never changes. Add `--fresh` to write a new one.
- The Diet Coke script was written and fact-checked in Claude Code. Its 3D frames were made with Claude Code and the Figma connector, then saved in `assets/`. A new topic does not get 3D frames automatically.
- The daily run posts without a person checking it. Add only topics you are happy for Claude to write, or save a checked script in `scripts/` first.
