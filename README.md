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

## You need

- Node 20.11 or newer, and ffmpeg
- Claude Code, signed in (`claude auth login`), for new topics
- Windows for the exact caption font (Segoe UI Black). Other systems use a fallback.

No API keys are used.

## Good to know

- A saved script is reused, so a checked story never changes. Add `--fresh` to write a new one.
- The Diet Coke script was written and fact-checked in Claude Code. Its 3D frames were made with Claude Code and the Figma connector, then saved in `assets/`. A new topic does not get 3D frames automatically.
- Check the facts in a new script before you post.
- Posting to Instagram is done by hand. Automatic posting is the next step.
