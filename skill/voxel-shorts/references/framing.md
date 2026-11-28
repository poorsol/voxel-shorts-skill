# 9:16 Vertical Framing and Safe Zones

Target canvas is `1080x1920` (aspect ratio 9:16).

## Platform UI Safe Zones

Both YouTube Shorts and TikTok overlay interface elements over the edges of the video:

- **Top 0% - 12%:** Status bar, search/following tabs, channel header. Keep clear of text.
- **Right 86% - 100% (lower half):** Like, comment, share, and audio buttons. Keep captions and banners padded by at least `10%-14%` on the right.
- **Bottom 78% - 100%:** Channel handle, caption description, progress bar. Place burned-in or React captions above `bottom: 22%-26%`.
- **Primary visual band (22% - 70% vertical):** Keep the main character, focal prop, and action centered inside this window.

## Camera Guidelines

- **Field of view:** `fov: 48` to `52` keeps voxel blocks crisp without heavy corner distortion on tall portrait viewports.
- **Shot scale:** Stand closer than in 16:9. Because horizontal width is narrow (`1080px`), pull the camera roughly `20-30%` closer or frame characters diagonally (`3/4` view) so limbs and faces read clearly on phone screens.
- **Cut rhythm:** Change camera position, angle, or subject action every `2.5` to `4.5` seconds (roughly every beat). Use subtle continuous dolly or pan during dialogue beats so no shot looks static.
- **Frame 0 rule:** Start with the subject lit and visible on frame 0 with the hook title already at full opacity. Avoid fade-ins from black on short-form feeds.
