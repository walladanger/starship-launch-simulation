# Render the Starship launch video on this PC

You are working in the unzipped `starship-render` folder on my Windows PC. Render the whole launch to a video using this PC's graphics card. There are two endings: the barge landing (the default) and the double tower catch (`--landing tower`). Ask me which one I want, or both, before step 5. Everything needed is in this folder except two npm packages.

## Files
- `starship-viewer.html`: the finished 3D launch. Don't edit or rebuild it.
- `render.mjs`: draws each frame in Chrome or Edge, then makes the MP4. Finished frames are kept, so running the same command again resumes.
- `package.json`: the two packages, `playwright-core` and `ffmpeg-static`.

## Steps
0. If this folder already has a `frames/` folder from an earlier version of the kit, rename it to `frames-old/` first. Those frames show an older version.
1. Check that `node -v` is 20 or newer, and that Chrome or Edge is installed. If Node is missing, ask me before installing it.
2. Run `npm install` in this folder. Don't run `playwright install`, because the script uses the Chrome or Edge that is already here.
3. Run `node render.mjs --check`. The "Graphics" line must name the NVIDIA card. If it names an Intel or AMD built-in chip, tell me to set Chrome to "High performance" under Windows Settings > System > Display > Graphics, then check again. Open the four pictures in `check/` and confirm that they show the rocket on the pad, liftoff smoke, the ship glowing during re-entry, and the ship on a barge at sea. With `--landing tower`, the last one shows the ship between the tower's arms.
   Then run `nvidia-smi`. If another program, such as a local AI model, is using much of the memory or power of that card, tell me and ask before you stop anything. It would make the render slow, or make the graphics reset.
4. Run a short test: `node render.mjs --from 0 --to 6`. Look at a few of its frames.
5. Work out the time for the full video from the seconds per frame in step 4. The whole film is 12 min 22 s: 44,520 frames at 60 fps, or 22,260 at 30 fps. The tower ending is 12 min 37 s: 45,420 or 22,710 frames. Speed changes a lot between scenes, so also try `--from 200 --to 203` and `--from 712 --to 715` and use the average. Tell me the estimate. If it is over 4 hours, ask me whether to use `--fps 30`, or to render only a part with `--from` and `--to`: liftoff to stage separation is `--from -12 --to 200`, booster return `--from 200 --to 420`, re-entry and barge landing `--from 545 --to 730` (`--to 745` for the tower ending). Otherwise carry on.
6. Check free disk space. Allow 50 GB at 60 fps, or 25 GB at 30 fps, for each ending.
7. Run the full render in the background: `node render.mjs`, with `--landing tower` for the double catch. Make sure the PC won't go to sleep while it runs, and put any power setting you change back afterwards. Check on it now and then instead of watching constantly.
8. When it prints `DONE`, read the lines just above it:
   - The frame count must match.
   - If it lists sudden jumps, open those frames and the ones on either side. Delete any that are black or broken, and run the same command again. If a frame breaks again, tell me which one.
9. Look at frames from the countdown, liftoff, stage separation, re-entry and the landing. In the barge ending, also check the booster's return and catch.

## Options
- `--landing tower` for the double tower catch. The barge ending and the tower ending keep separate frames and videos. Use the same option every time you resume.
- `--debris` to include the rocks and concrete thrown out at liftoff. They are left out otherwise. Frames with and without them are kept apart.
- `--size 3840x2160 --fps 30` for 4K. Only do this if I ask.
- `--fxq 0.6` if the card runs out of memory or the graphics keep resetting. It makes the smoke slightly softer.
- `--show` opens a visible browser window, if the hidden one can't use the graphics card.

## Finish
Give me the full path of the MP4 in `out/`, its length (it should be 12 min 22 s for the whole film, or 12 min 37 s for the tower ending) and size, how long the render took, and anything that looked wrong. Keep the `frames/` folder until I say it can go. Don't upload or share the video, the viewer or the frames anywhere, because the source of the tower model hasn't been confirmed.
