const express = require('express');
const cors = require('cors');
const youtubedl = require('youtube-dl-exec');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/info', async (req, res) => {
  const url = req.query.url;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    const info = await youtubedl(url, {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      preferFreeFormats: true,
      addHeader: ['referer:youtube.com', 'user-agent:Mozilla/5.0'],
    });

    const formats = info.formats
      .filter((format) => format.ext === 'mp4' && format.url)
      .map((format) => ({
        formatId: format.format_id,
        quality: format.format_note || format.resolution || 'unknown',
        ext: format.ext,
        hasAudio: format.acodec !== 'none',
        hasVideo: format.vcodec !== 'none',
        filesize: format.filesize || format.filesize_approx || null,
        url: format.url,
      }));

    return res.json({
      title: info.title,
      thumbnail: info.thumbnail,
      duration: info.duration,
      uploader: info.uploader,
      formats,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Failed to fetch video info' });
  }
});

app.get('/api/download', async (req, res) => {
  const { url, formatId, title } = req.query;

  if (!url || !formatId) {
    return res.status(400).json({ error: 'url and formatId are required' });
  }

  try {
    const safeTitle = (title || 'video').replace(/[^\w\s-]/g, '').trim() || 'video';

    const isMp3 = formatId === 'mp3';
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}.${isMp3 ? 'mp3' : 'mp4'}"`);

    const options = {
      noCheckCertificates: true,
      noWarnings: true,
      output: '-',
    };

    if (isMp3) {
      options.extractAudio = true;
      options.audioFormat = 'mp3';
      options.audioQuality = 0;
      options.format = 'bestaudio';
    } else {
      options.format = formatId;
    }

    const dl = youtubedl.exec(url, options);

    dl.stdout.pipe(res);

    dl.on('error', (error) => {
      console.error('Download error:', error.message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Download failed' });
      }
    });
  } catch (error) {
    console.error(error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Download failed' });
    }
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
