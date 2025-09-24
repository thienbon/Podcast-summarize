const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const axios = require('axios');
require('dotenv').config();

const { processAudioWithOpenAI } = require('./services/openaiService');
const { downloadPodcastAudio } = require('./services/podcastService');
const { getAudioFiles, estimateAudioDuration } = require('./services/audioInfoService');
const { cleanupAudioFiles } = require('./utils/fileSaver');
const { formatSizeKB, formatSizeMB, estimateAudioDurationFromSize } = require('./utils/formatUtils');

const app = express();
const DEFAULT_PORT = Number(process.env.PORT) || 3000;

// Middleware configuration
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Static file service
app.use(express.static(path.join(__dirname, '../public')));

// Create temp folder
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
}

// File upload configuration (keep original extension, generate unique filename)
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, tempDir);
    },
    filename: function (req, file, cb) {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const safeBase = (path.basename(file.originalname || 'upload', ext) || 'upload')
            .replace(/[^\w\-.]+/g, '_')
            .substring(0, 60);
        const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        cb(null, `${unique}_${safeBase}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: {
        fileSize: (process.env.MAX_FILE_SIZE || 50) * 1024 * 1024 // Default 50MB
    }
});

// Progress client storage
const progressClients = new Map();

// SSE progress endpoint
app.get('/api/progress/:sessionId', (req, res) => {
    const sessionId = req.params.sessionId;
    console.log(`🔌 New SSE connection: sessionId=${sessionId}`);

    // Set SSE headers
    res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control'
    });

    // Store client connection
    progressClients.set(sessionId, res);
    console.log(`📝 Stored client connection, current connections: ${progressClients.size}`);

    // Send initial connection confirmation
    res.write(`data: ${JSON.stringify({ type: 'connected', sessionId })}\n\n`);

    // Clean up when client disconnects
    req.on('close', () => {
        console.log(`🔌 SSE connection closed: sessionId=${sessionId}`);
        progressClients.delete(sessionId);
    });
});

// Helper function to send progress updates
function sendProgress(sessionId, progress, stage, stageText) {
    console.log(`📊 Sending progress: sessionId=${sessionId}, progress=${progress}%, stage=${stage}, text=${stageText}`);
    const client = progressClients.get(sessionId);
    if (client) {
        const data = {
            type: 'progress',
            progress: Math.round(progress),
            stage,
            stageText
        };
        console.log(`✅ Progress update sent: ${JSON.stringify(data)}`);
        client.write(`data: ${JSON.stringify(data)}\n\n`);
    } else {
        console.log(`❌ No client found for sessionId=${sessionId}`);
    }
}

// API routes
app.post('/api/process-podcast', async (req, res) => {
    try {
        const { url, operation, audioLanguage, outputLanguage, sessionId } = req.body;

        console.log('Processing podcast request:', {
            url,
            operation,
            audioLanguage,
            outputLanguage,
            sessionId
        });

        // Validate input
        if (!url) {
            return res.status(400).json({
                success: false,
                error: 'Podcast URL is required'
            });
        }

        if (!['transcribe_only', 'transcribe_summarize'].includes(operation)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid operation type'
            });
        }

        // Step 1: Download audio file
        console.log('Downloading audio file...');
        if (sessionId) {
            const stageText = outputLanguage === 'zh' ? 'Processing Audio' : 'Processing Audio';
            sendProgress(sessionId, 10, 'download', stageText);
        }

        const podcastInfo = await downloadPodcastAudio(url);

        if (!podcastInfo || !podcastInfo.audioFilePath) {
            return res.status(400).json({
                success: false,
                error: 'Unable to download audio file, please check if the link is valid'
            });
        }

        const originalAudioPath = podcastInfo.audioFilePath;
        const podcastTitle = podcastInfo.title || 'Untitled Podcast';

        // Step 2: Estimate duration based on file size (for initial estimate)
        console.log('📊 Estimating audio duration...');
        if (sessionId) {
            const stageText = outputLanguage === 'zh' ? 'Processing Audio' : 'Processing Audio';
            sendProgress(sessionId, 20, 'download', stageText);
        }

        const estimatedDuration = await estimateAudioDuration(originalAudioPath);
        console.log(`🎯 Estimated duration: ${Math.round(estimatedDuration / 60)} minutes ${Math.round(estimatedDuration % 60)} seconds`);

        // Step 3: Get audio file info
        console.log('🔍 Getting audio file info...');
        const audioFiles = await getAudioFiles(originalAudioPath);

        const shouldSummarize = operation === 'transcribe_summarize';
        console.log(`📋 Processing mode: ${shouldSummarize ? 'Transcribe + Summarize' : 'Transcribe Only'}`);

        // Step 4: Transcribe with Whisper
        console.log(`🤖 Transcribing ${audioFiles.length} audio file(s)...`);
        if (sessionId) {
            const stageText = outputLanguage === 'zh' ? 'Transcription' : 'Transcription';
            sendProgress(sessionId, 30, 'transcription', stageText);
        }

        const result = await processAudioWithOpenAI(
            audioFiles,
            shouldSummarize,
            outputLanguage,
            tempDir,
            audioLanguage,
            url,
            sessionId,
            sendProgress,
            podcastTitle
        );

        // Step 5: Get saved file info
        const savedFiles = result.savedFiles || [];
        console.log(`✅ Processing complete, saved ${savedFiles.length} files`);

        savedFiles.forEach(file => {
            console.log(`📁 ${file.type}: ${file.filename} (${formatSizeKB(file.size)})`);
        });

        // Step 6: Clean up temp audio files
        cleanupAudioFiles(originalAudioPath, audioFiles);

        if (sessionId) {
            const stageText = outputLanguage === 'zh' ? 'Complete' : 'Complete';
            sendProgress(sessionId, 100, 'complete', stageText);
        }

        res.json({
            success: true,
            data: {
                ...result,
                podcastTitle: podcastTitle,
                estimatedDuration: estimatedDuration,
                actualDuration: result.audioDuration || result.duration,
                savedFiles: savedFiles
            }
        });

    } catch (error) {
        console.error('Error processing podcast:', error);

        res.status(500).json({
            success: false,
            error: error.message || 'Internal server error'
        });
    }
});

// Upload audio file endpoint (save to temp dir)
app.post('/api/upload-audio', upload.single('file'), (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ success: false, error: 'Missing file' });
        }

        // Only allow common audio/video formats
        const allowed = ['.mp3', '.m4a', '.wav', '.aac', '.flac', '.ogg', '.opus', '.mp4', '.mkv', '.webm'];
        const ext = path.extname(req.file.originalname || '').toLowerCase();
        if (ext && !allowed.includes(ext)) {
            console.warn(`⚠️ Uploaded extension not in whitelist: ${ext}`);
        }

        return res.json({
            success: true,
            filename: path.basename(req.file.filename),
            originalName: req.file.originalname,
            size: req.file.size
        });
    } catch (error) {
        console.error('Audio upload failed:', error);
        return res.status(500).json({ success: false, error: 'Audio upload failed' });
    }
});

// Local file processing endpoint
app.post('/api/process-local-file', async (req, res) => {
    try {
        const { filename, operation = 'transcribe_only', outputLanguage = 'zh' } = req.body;
        const requestedAudioLanguage = (req.body && req.body.audioLanguage) || 'auto';
        const sessionId = (req.body && req.body.sessionId) || null;

        if (!filename) {
            return res.status(400).json({
                success: false,
                error: 'Missing filename parameter'
            });
        }

        const filePath = path.join(tempDir, filename);

        // Security check: file must be in temp dir
        if (!filePath.startsWith(tempDir)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid file path'
            });
        }

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                error: 'File not found'
            });
        }

        console.log(`📂 Processing local file: ${filename}`);
        console.log(`📋 Mode: ${operation === 'transcribe_summarize' ? 'Transcribe + Summarize' : 'Transcribe Only'}`);

        const shouldSummarize = operation === 'transcribe_summarize';

        console.log(`🤖 Transcribing local file: ${filename}`);
        const result = await processAudioWithOpenAI([filePath], shouldSummarize, outputLanguage, tempDir, requestedAudioLanguage, null, sessionId);

        const savedFiles = result.savedFiles || [];
        console.log(`✅ Processing complete, saved ${savedFiles.length} files`);

        savedFiles.forEach(file => {
            console.log(`📁 ${file.type}: ${file.filename} (${formatSizeKB(file.size)})`);
        });

        res.json({
            success: true,
            data: {
                ...result,
                savedFiles: savedFiles
            }
        });

    } catch (error) {
        console.error('Local file processing failed:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Local file processing failed'
        });
    }
});

// Get file list in temp dir
app.get('/api/temp-files', (req, res) => {
    try {
        const files = fs.readdirSync(tempDir)
            .filter(file =>
                file.endsWith('.m4a') || file.endsWith('.mp3') || file.endsWith('.wav') ||
                file.endsWith('_transcript.md') || file.endsWith('_summary.md') ||
                file.endsWith('.txt') || file.endsWith('.md')
            )
            .map(file => {
                const filePath = path.join(tempDir, file);
                const stats = fs.statSync(filePath);
                return {
                    filename: file,
                    size: stats.size,
                    created: stats.ctime,
                    modified: stats.mtime
                };
            })
            .sort((a, b) => b.modified - a.modified);

        res.json({
            success: true,
            files: files
        });

    } catch (error) {
        console.error('Failed to get file list:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to get file list'
        });
    }
});

// File download endpoint
app.get('/api/download/:filename', (req, res) => {
    try {
        const filename = req.params.filename;
        const filePath = path.join(tempDir, filename);

        if (!filePath.startsWith(tempDir)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid file path'
            });
        }

        if (!fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                error: 'File not found'
            });
        }

        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');

        res.sendFile(filePath);

    } catch (error) {
        console.error('File download failed:', error);
        res.status(500).json({
            success: false,
            error: 'File download failed'
        });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// Estimate audio duration endpoint (lightweight, only checks file size)
app.post('/api/estimate-duration', async (req, res) => {
    try {
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({
                success: false,
                error: 'Please provide an audio URL'
            });
        }

        console.log(`🔍 Estimating audio duration (lightweight): ${url}`);

        const headResponse = await axios.head(url, {
            timeout: 10000,
            maxRedirects: 5
        });

        const contentLength = parseInt(headResponse.headers['content-length'] || '0');
        if (contentLength > 0) {
            const estimatedDuration = estimateAudioDurationFromSize(contentLength);

            console.log(`📊 File size: ${formatSizeMB(contentLength)}, estimated duration: ${Math.round(estimatedDuration / 60)} minutes`);

            res.json({
                success: true,
                estimatedDuration: estimatedDuration
            });
        } else {
            console.log(`⚠️ Unable to get file size, using default estimate`);
            res.json({
                success: true,
                estimatedDuration: 600
            });
        }

    } catch (error) {
        console.error('❌ Failed to estimate audio duration:', error);
        res.json({
            success: true,
            estimatedDuration: 600
        });
    }
});

// Error handler
app.use((error, req, res, next) => {
    console.error('Unhandled error:', error);
    res.status(500).json({
        success: false,
        error: 'Internal server error'
    });
});

// 404 handler
app.use((req, res) => {
    if (req.url.startsWith('/api/')) {
        res.status(404).json({
            success: false,
            error: 'API endpoint not found'
        });
    } else {
        res.sendFile(path.join(__dirname, '../public/index.html'));
    }
});

// Start server (with fallback ports)
function startServer() {
    const server = app.listen(DEFAULT_PORT, () => {
        console.log(`🎙️ Podcast Transcriber server running on http://localhost:${DEFAULT_PORT}`);
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.log(`Port ${DEFAULT_PORT} is in use, trying ${DEFAULT_PORT + 1}...`);
            const altServer = app.listen(DEFAULT_PORT + 1, () => {
                console.log(`🎙️ Podcast Transcriber server running on http://localhost:${DEFAULT_PORT + 1}`);
            });

            altServer.on('error', (altErr) => {
                if (altErr.code === 'EADDRINUSE') {
                    console.log(`Port ${DEFAULT_PORT + 1} also in use, trying ${DEFAULT_PORT + 2}...`);
                    app.listen(DEFAULT_PORT + 2, () => {
                        console.log(`🎙️ Podcast Transcriber server running on http://localhost:${DEFAULT_PORT + 2}`);
                    });
                } else {
                    console.error('Failed to start server:', altErr);
                    process.exit(1);
                }
            });
        } else {
            console.error('Failed to start server:', err);
            process.exit(1);
        }
    });
}

startServer();
