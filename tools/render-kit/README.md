# Render kit

Renders the launch film to an MP4 on a Windows PC with a graphics card.
`PROMPT.md` is the instruction for the agent on that PC.

To pack it, copy these files and the built `starship-viewer.html` into a folder
called `starship-render` and zip that folder. When the picture changes, raise the
version in the frames folder name in `render.mjs`, so old frames are not reused.
