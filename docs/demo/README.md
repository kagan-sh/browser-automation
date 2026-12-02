# Demo media

This folder builds `docs/assets/demo.gif` and `docs/assets/social-preview.png`.

The frames are the real panel: `ui/index.html`, `ui/panel.css`, and
`ui/panel.js`. The build inlines them into one file and answers the panel like
the plugin does. The person and the session in the frames are fixture data.
This is not a screen recording, and no window opens.

## Build

You need Google Chrome or Chromium, and ffmpeg.

```sh
node docs/demo/build.mjs
```

Set `CHROME` to a Chrome executable if the build cannot find one. Set
`DEMO_KEEP=1` to keep the frames in the temporary folder.

## What the GIF shows

1. The panel with no session.
2. A click on Open.
3. The page in the frame.
4. An address in the Type field.
5. The page after the form sends.
