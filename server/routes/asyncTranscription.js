/**
 * Asynchronous transcription processing route
 * Solves HTTP timeout issues caused by long transcription
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const { processAudioWithOpenAI } = require('../services/openaiService');
const { saveTranscriptionResults } = require('../utils/fileSaver');

const router = express.Router();

// Store task status
const tasks = new Map();

/**
 * Start asynchronous transcription task
 * POST /api/transcription/start
 */
router.post('/start', async (req, res) => {
    try {
        const { filename, operation = 'transcribe_only', outputLanguage = 'zh' } = req.body;
        
        if (!filename) {
            return res.status(400).json({
                success: false,
                error: 'Missing filename parameter'
            });
        }
        
        const tempDir = path.join(__dirname, '..', 'temp');
        const filePath = path.join(tempDir, filename);
        
        // Safety check
        if (!filePath.startsWith(tempDir) || !fs.existsSync(filePath)) {
            return res.status(400).json({
                success: false,
                error: 'File does not exist or path is invalid'
            });
        }
        
        // Generate task ID
        const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(7)}`;
        
        // Initialize task status
        tasks.set(taskId, {
            id: taskId,
            status: 'queued', // queued, processing, completed, failed
            progress: 0,
            filename,
            operation,
            outputLanguage,
            startTime: new Date(),
            result: null,
            error: null,
            savedFiles: []
        });
        
        // Immediately return task ID, don’t wait for processing to finish
        res.json({
            success: true,
            taskId,
            message: 'Transcription task started, use task ID to check progress'
        });
        
        // Asynchronous transcription processing
        processTranscriptionAsync(taskId, filePath, operation === 'transcribe_summarize', outputLanguage);
        
    } catch (error) {
        console.error('Failed to start transcription task:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to start task'
        });
    }
});

/**
 * Query task status
 * GET /api/transcription/status/:taskId
 */
router.get('/status/:taskId', (req, res) => {
    const { taskId } = req.params;
    const task = tasks.get(taskId);
    
    if (!task) {
        return res.status(404).json({
            success: false,
            error: 'Task not found'
        });
    }
    
    // Return task status but not full result (to avoid oversized responses)
    const response = {
        success: true,
        task: {
            id: task.id,
            status: task.status,
            progress: task.progress,
            filename: task.filename,
            operation: task.operation,
            startTime: task.startTime,
            savedFiles: task.savedFiles
        }
    };
    
    // If completed, include partial result info
    if (task.status === 'completed' && task.result) {
        response.task.hasTranscript = !!task.result.transcript;
        response.task.hasSummary = !!task.result.summary;
        response.task.transcriptLength = task.result.transcript ? task.result.transcript.length : 0;
    }
    
    // If failed, include error info
    if (task.status === 'failed') {
        response.task.error = task.error;
    }
    
    res.json(response);
});

/**
 * Get task result
 * GET /api/transcription/result/:taskId
 */
router.get('/result/:taskId', (req, res) => {
    const { taskId } = req.params;
    const task = tasks.get(taskId);
    
    if (!task) {
        return res.status(404).json({
            success: false,
            error: 'Task not found'
        });
    }
    
    if (task.status !== 'completed') {
        return res.status(400).json({
            success: false,
            error: `Task not completed, current status: ${task.status}`
        });
    }
    
    // Return full result
    res.json({
        success: true,
        data: {
            ...task.result,
            savedFiles: task.savedFiles
        }
    });
});

/**
 * Delete task
 * DELETE /api/transcription/:taskId
 */
router.delete('/:taskId', (req, res) => {
    const { taskId } = req.params;
    const deleted = tasks.delete(taskId);
    
    res.json({
        success: deleted,
        message: deleted ? 'Task deleted' : 'Task not found'
    });
});

/**
 * Asynchronous transcription processing
 */
async function processTranscriptionAsync(taskId, filePath, shouldSummarize, outputLanguage) {
    const task = tasks.get(taskId);
    if (!task) return;
    
    try {
        console.log(`🚀 Start async transcription task: ${taskId}`);
        
        // Update task status
        task.status = 'processing';
        task.progress = 5;
        
        // Perform transcription
        console.log(`🎤 Processing file: ${task.filename}`);
        const result = await processAudioWithOpenAI([filePath], shouldSummarize, outputLanguage, null, audioLanguage);
        
        task.progress = 80;
        
        // Save result files
        console.log(`💾 Saving transcription results...`);
        const tempDir = path.dirname(filePath);
        const savedFiles = saveTranscriptionResults(result, tempDir, shouldSummarize);
        
        // Mark as completed
        task.status = 'completed';
        task.progress = 100;
        task.result = result;
        task.savedFiles = savedFiles;
        task.completedTime = new Date();
        
        console.log(`✅ Async transcription task completed: ${taskId}`);
        
    } catch (error) {
        console.error(`❌ Async transcription task failed: ${taskId}`, error);
        
        task.status = 'failed';
        task.error = error.message;
        task.failedTime = new Date();
    }
}

/**
 * Clean up expired tasks (optional periodic cleanup)
 */
function cleanupExpiredTasks() {
    const now = new Date();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    
    let cleanedCount = 0;
    for (const [taskId, task] of tasks.entries()) {
        const taskAge = now - task.startTime;
        if (taskAge > maxAge) {
            tasks.delete(taskId);
            cleanedCount++;
        }
    }
    
    if (cleanedCount > 0) {
        console.log(`🧹 Cleaned up ${cleanedCount} expired tasks`);
    }
}

// Cleanup expired tasks every hour
setInterval(cleanupExpiredTasks, 60 * 60 * 1000);

module.exports = router;
