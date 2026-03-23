const express = require("express");
const https = require("https");
const path = require("path");

const app = express();

// 1. Static File Serving
// Vercel puts the 'api' folder inside the root.
// This tells Express to look one level up for index.html.
app.use(express.static(path.join(__dirname, "../")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../index.html"));
});

// 2. The Download Logic
app.get("/download", (req, res) => {
  const videoUrlInput = req.query.url;

  if (!videoUrlInput) {
    return res.status(400).send("Error: No URL provided.");
  }

  // Generate a unique filename using a timestamp
  const filename = `TikGlide_${Date.now()}.mp4`;

  // Construct the TikWM API URL
  const apiTarget = `https://tikwm.com/api/?url=${encodeURIComponent(videoUrlInput)}`;

  // Step A: Ask the TikWM API for the direct video link
  https
    .get(apiTarget, (apiRes) => {
      let body = "";
      apiRes.on("data", (chunk) => (body += chunk));
      apiRes.on("end", () => {
        try {
          const json = JSON.parse(body);

          if (!json.data || !json.data.play) {
            return res
              .status(404)
              .send("Could not find video. Is the link private?");
          }

          const directVideoLink = json.data.play;

          // Step B: Fetch the actual .mp4 stream from the TikWM CDN
          https.get(directVideoLink, (videoStream) => {
            // CRITICAL HEADERS: These stop the ".txt" download issue
            res.setHeader("Content-Type", "video/mp4");
            res.setHeader(
              "Content-Disposition",
              `attachment; filename="${filename}"`,
            );
            res.setHeader("Cache-Control", "no-cache");

            // Pipe the data directly from the API to the user's browser
            videoStream.pipe(res);

            videoStream.on("error", (e) => {
              console.error("Streaming error:", e);
              res.end();
            });
          });
        } catch (e) {
          res.status(500).send("Server Error: Failed to parse API response.");
        }
      });
    })
    .on("error", (err) => {
      res.status(500).send("Connection Error: " + err.message);
    });
});

// 3. Export for Vercel
// This is required for Vercel to recognize the Express app
module.exports = app;

// 4. Local Testing Support
// This allows you to run 'node api/server.js' on your computer
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`✅ Server live at http://localhost:${PORT}`);
  });
}
