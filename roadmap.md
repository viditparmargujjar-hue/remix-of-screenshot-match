# Roadmap

- [x] Build the authorized-image upload, preview, validation, brush mask editor, and comparison workspace.
- [x] Add real AI watermark-region detection and masked inpainting through Lovable AI; show safe failures.
- [x] Add actual image exports, recent results, clear history, retention, and verify the user flow.
  - Verified end to end in a browser: sample image -> painted selection -> permission checkbox -> AI edit (200) -> PNG 2.96 MB and JPG 513 KB downloads -> history tile.
- [x] Clear the console warning where an image tag renders before its preview address exists (`img src=""`).
  - Guarded the canvas, comparison, full-screen and history-tile image tags; re-ran the flow with zero warnings and a successful edit + download.
- [ ] Diagnose why Vercel production watermark detection differs from Lovable Preview; fix only a verified cause and test detection on the deployed site.
