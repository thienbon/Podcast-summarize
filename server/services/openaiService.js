const { GoogleGenAI } = require('@google/genai');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

// Cross-platform way to get virtual environment Python path (Windows uses Scripts/python.exe, Unix-like uses bin/python)
function getVenvPythonPath() {
    if (process.env.WHISPER_PYTHON && fs.existsSync(process.env.WHISPER_PYTHON)) {
        return process.env.WHISPER_PYTHON;
    }
    const isWin = process.platform === 'win32';
    const winCandidate = path.join(__dirname, '..', '..', 'venv', 'Scripts', 'python.exe');
    const nixCandidate = path.join(__dirname, '..', '..', 'venv', 'bin', 'python');
    const candidate = isWin ? winCandidate : nixCandidate;
    if (fs.existsSync(candidate)) return candidate;
    // Try the other style just in case
    if (fs.existsSync(isWin ? nixCandidate : winCandidate)) return isWin ? nixCandidate : winCandidate;
    // Fall back to system python (already in PATH)
    return 'python';
}

/**
 * Generate standardized filename
 * @param {string} type - File type (raw, transcript, summary, translation)
 * @param {string} title - Podcast title
 * @returns {string} - Standardized file prefix
 */
function generateFilePrefix(type, title) {
    // Clean the title, keep important punctuation, convert special symbols to filename-safe characters
    let cleanTitle = title
        .replace(/\s*\|\s*/g, '-')  // | converted to -
        .replace(/\s*:\s*/g, '-')  // : converted to -
        .replace(/[<>:"/\\|?*]/g, '')  // Remove invalid filename characters
        .replace(/\s+/g, '_')  // Spaces converted to underscores
        .replace(/[^\w\u4e00-\u9fa5\-_.]/g, '');  // Only keep alphanumeric, Chinese, and safe symbols
    
    // If too long, keep the first 30 characters to ensure filename conciseness
    if (cleanTitle.length > 30) {
        cleanTitle = cleanTitle.substring(0, 30);
    }
    
    // Generate 6-digit UUID
    const uuid = Math.random().toString(36).substr(2, 6).toUpperCase();
    
    return `${type}_${cleanTitle}_${uuid}`;
}

/**
 * Format translated content as Markdown
 */
function formatTranslationAsMarkdown(translatedText, podcastTitle, targetLanguage = 'zh', sourceUrl = null) {
    // Use the actual podcast title instead of the filename
    const finalTitle = podcastTitle ? `# 🌍 ${podcastTitle}` : `# 🌍 Podcast Translation`;
    
    // Add source link (if provided)
    const sourceSection = sourceUrl ? `\n\n---\n\n**Source:** ${sourceUrl}` : '';
    
    return `${finalTitle}

${translatedText}${sourceSection}
`;
}

/**
 * Format summary as Markdown - Concise version
 */
function formatSummaryAsMarkdown(summary, podcastTitle, outputLanguage = 'zh', sourceUrl = null) {
    // Use the actual podcast title instead of the filename
    const finalTitle = podcastTitle ? `# 🎙️ ${podcastTitle}` : `# 🎙️ Podcast Summary`;
    
    // Add source link (if provided)
    const sourceSection = sourceUrl ? `\n\n---\n\n**Source:** ${sourceUrl}` : '';
    
    return `${finalTitle}

${summary}${sourceSection}
`;
}

// Local Whisper transcription configuration
const WHISPER_MODEL = process.env.WHISPER_MODEL || 'base'; // Whisper model size
console.log(`🎤 Transcription mode: Local Faster-Whisper`);

// Initialize Gemini client (for summarization and text optimization)
const ai = new GoogleGenAI({
    apiKey: process.env.GOOGLE_API_KEY
});

async function generateWithGemini(content, model = 'gemini-2.5-flash') {
    const response = await ai.models.generateContent({ model, contents: content });
    // Avoid mixing ?? and || priority issues
    let text = '';
    if (response) {
        const rText = response.text;
        if (typeof rText === 'function') {
            text = rText();
        } else if (typeof rText === 'string' && rText) {
            text = rText;
        } else if (response.candidates && response.candidates[0] && response.candidates[0].content && Array.isArray(response.candidates[0].content.parts)) {
            text = response.candidates[0].content.parts.map(p => p.text || '').join('');
        }
    }
    return (typeof text === 'function' ? text() : text) || '';
}

/**
 * Process audio files (single or multiple segments)
 * @param {Array|string} audioFiles - Audio file paths array or single path
 * @param {boolean} shouldSummarize - Whether summarization is needed
 * @param {string} outputLanguage - Output language
 * @returns {Promise<Object>} - Processing result
 */
async function processAudioWithOpenAI(audioFiles, shouldSummarize = false, outputLanguage = 'zh', tempDir = null, audioLanguage = 'auto', originalUrl = null, sessionId = null, sendProgressCallback = null, podcastTitle = null) {
    try {
        console.log(`🤖 Starting audio processing - Gemini`);
        
        // Ensure audioFiles is an array
        const files = Array.isArray(audioFiles) ? audioFiles : [audioFiles];
        console.log(`📄 Number of files to process: ${files.length}`);

        let transcript = '';
        let savedFiles = [];

        if (files.length === 1) {
            console.log(`🎵 Single file processing mode`);
            
            // Python script transcribes and directly saves transcription text
            const scriptPath = path.join(__dirname, '..', 'whisper_transcribe.py');
            const filePrefix = generateFilePrefix('raw', podcastTitle || 'Untitled');
            const venvPython = getVenvPythonPath();
            const command = `"${venvPython}" "${scriptPath}" "${files[0]}" --model ${process.env.WHISPER_MODEL || 'base'} --save-transcript "${tempDir}" --file-prefix "${filePrefix}" --podcast-title "${podcastTitle || 'Untitled'}" --source-url "${originalUrl || ''}"`;
            
            console.log(`🎤 Python script transcribing and saving: ${path.basename(files[0])}`);
            console.log(`⚙️ Executing command: ${command}`);
            console.log(`🐍 Using Python: ${venvPython}`);
            
            const { stdout, stderr } = await execAsync(command, {
                cwd: path.join(__dirname, '..'),
                maxBuffer: 1024 * 1024 * 20,
                timeout: 3600000 // 1 hour timeout, supports long audio
            });
            
            if (stderr && stderr.trim()) {
                console.log(`🔧 Whisper log: ${stderr.trim()}`);
            }
            
            const result = JSON.parse(stdout);
            
            if (!result.success) {
                throw new Error(result.error || 'Transcription failed');
            }
            
            transcript = result.text || '';
            savedFiles = result.savedFiles || [];
            
            // Get detected language information
            result.detectedLanguage = result.language || audioLanguage || 'auto';
            
            console.log(`✅ Python script transcription complete: ${transcript.length} characters`);
            console.log(`🌐 Detected language: ${result.detectedLanguage}`);
            console.log(`💾 Python script saved ${savedFiles.length} files`);

            // Intelligently optimize transcription text (fix typos + format)
            let optimizedTranscript = transcript; // Default to original text
            let optimizationSuccess = false;
            
            // Send optimization stage progress
            if (sendProgressCallback) {
                sendProgressCallback(50, 'optimizing', outputLanguage === 'zh' ? 'Optimizing transcription text' : 'Optimizing transcript');
            }
            
            for (let retryCount = 0; retryCount < 3; retryCount++) {
                try {
                    console.log(`📝 Starting intelligent optimization of transcription text${retryCount > 0 ? ` (retry ${retryCount}/3)` : ''}...`);
                    // Detect the actual language of the transcription text for optimization prompt
                    const detectedLanguage = detectTranscriptLanguage(transcript, audioLanguage);
                    optimizedTranscript = await formatTranscriptText(transcript, detectedLanguage);
                    optimizationSuccess = true;
                    break;
                } catch (optimizationError) {
                    console.error(`❌ Text optimization failed (attempt ${retryCount + 1}/3): ${optimizationError.message}`);
                    if (retryCount < 2) {
                        console.log(`⏳ Waiting ${(retryCount + 1) * 3} seconds before retrying...`);
                        await new Promise(resolve => setTimeout(resolve, (retryCount + 1) * 3000));
                    }
                }
            }
            
            if (optimizationSuccess) {
                // Save original transcription backup and optimized text
                if (savedFiles.length > 0) {
                    const transcriptFile = savedFiles.find(f => f.type === 'transcript');
                    if (transcriptFile && fs.existsSync(transcriptFile.path)) {
                        // Backup original transcription file
                        const originalBackupPath = transcriptFile.path.replace('.md', '_original.md');
                        if (!fs.existsSync(originalBackupPath)) {
                            fs.copyFileSync(transcriptFile.path, originalBackupPath);
                            console.log(`💾 Original transcription backed up: ${path.basename(originalBackupPath)}`);
                        }
                        
                        // Save optimized text
                        fs.writeFileSync(transcriptFile.path, optimizedTranscript, 'utf8');
                        console.log(`📄 Optimized text saved: ${transcriptFile.filename}`);
                        
                        // Add backup file to result
                        savedFiles.push({
                            type: 'original_transcript',
                            filename: path.basename(originalBackupPath),
                            path: originalBackupPath,
                            size: fs.statSync(originalBackupPath).size
                        });
                    }
                }
                // Update result
                transcript = optimizedTranscript;
            } else {
                console.warn(`🔄 AI optimization failed, keeping original transcription text`);
                // Keep original transcript unchanged to ensure transcription result is not lost
            }
            
            // If summarization is needed, use optimized transcription text for AI summarization
            if (shouldSummarize) {
                console.log(`📝 Starting to generate summary...`);
                if (sessionId && sendProgressCallback) {
                    const stageText = outputLanguage === 'zh' ? 'Summary' : 'Summary';
                    sendProgressCallback(sessionId, 70, 'summary', stageText);
                }
                const summary = await generateSummary(transcript, outputLanguage);
                
                // Save AI summary (Markdown format)
                const summaryPrefix = generateFilePrefix('summary', podcastTitle || 'Untitled');
                const summaryFileName = `${summaryPrefix}.md`;
                const summaryPath = path.join(tempDir, summaryFileName);
                const markdownSummary = formatSummaryAsMarkdown(summary, podcastTitle, outputLanguage, originalUrl);
                fs.writeFileSync(summaryPath, markdownSummary, 'utf8');
                
                savedFiles.push({
                    type: 'summary',
                    filename: summaryFileName,
                    path: summaryPath,
                    size: fs.statSync(summaryPath).size
                });
                
                console.log(`📋 AI summary saved: ${summaryFileName}`);
                
                // Update summary in result
                result.summary = summary;
            }
            
            // Check if translation is needed
            if (result.detectedLanguage && needsTranslation(result.detectedLanguage, outputLanguage)) {
                console.log(`🌍 Detected language difference (${result.detectedLanguage} ≠ ${outputLanguage}), starting translation...`);
                
                try {
                    const translatedTranscript = await translateTranscript(transcript, result.detectedLanguage, outputLanguage);
                    
                    // Save translation result (Markdown format)
                    const translationPrefix = generateFilePrefix('translation', podcastTitle || 'Untitled');
                    const translationFileName = `${translationPrefix}.md`;
                    const translationPath = path.join(tempDir, translationFileName);
                    const markdownTranslation = formatTranslationAsMarkdown(translatedTranscript, podcastTitle, outputLanguage, originalUrl);
                    fs.writeFileSync(translationPath, markdownTranslation, 'utf8');
                    
                    savedFiles.push({
                        type: 'translation',
                        filename: translationFileName,
                        path: translationPath,
                        size: fs.statSync(translationPath).size
                    });
                    
                    console.log(`🌍 Translation saved: ${translationFileName}`);
                    
                    // Update translation information in result
                    result.translation = translatedTranscript;
                    result.needsTranslation = true;
                } catch (error) {
                    console.error('❌ Translation process failed:', error.message);
                    result.needsTranslation = false;
                }
            } else {
                console.log(`✅ No translation needed (languages match: ${result.detectedLanguage} = ${outputLanguage})`);
                result.needsTranslation = false;
            }
            // Return processed result
            return {
                transcript: transcript,
                summary: result.summary || null, // Include if there is a summary
                translation: result.translation || null, // Include if there is a translation
                language: outputLanguage,
                detectedLanguage: result.detectedLanguage,
                needsTranslation: result.needsTranslation || false,
                audioDuration: result.audioDuration, // Actual audio duration from Whisper
                savedFiles: savedFiles
            };
            
        } else {
            // Multi-file concurrent processing
            console.log(`🎬 Multi-file concurrent processing mode`);
            const transcribeResult = await transcribeMultipleAudios(files, outputLanguage, !shouldSummarize && tempDir, tempDir);
            
            // Handle return value (may be string or object)
            let transcript;
            let savedFiles = [];
            
            if (typeof transcribeResult === 'object' && transcribeResult.text) {
                transcript = transcribeResult.text;
                savedFiles = transcribeResult.savedFiles || [];
            } else {
                transcript = transcribeResult;
            }
            
            let finalResult = {
                transcript: transcript,
                language: outputLanguage,
                savedFiles: savedFiles
            };

            if (shouldSummarize) {
                console.log(`📝 Starting to generate summary...`);
                const summary = await generateSummary(transcript, outputLanguage);
                finalResult.summary = summary;
            }
            
            return finalResult;
        }

    } catch (error) {
        console.error('❌ Gemini processing failed:', error);
        throw error;
    }
}

/**
 * Concurrently transcribe multiple audio files and optimize concatenation
 * @param {Array} audioFiles - Audio file paths array
 * @param {string} outputLanguage - Summary output language (does not affect transcription language)
 * @returns {Promise<string>} - Optimized complete transcription text
 */
async function transcribeMultipleAudios(audioFiles, outputLanguage, shouldSaveDirectly = false, tempDir = null) {
    try {
        console.log(`🔄 Starting serial transcription of ${audioFiles.length} audio segments (to avoid API overload)...`);
        
        // Process audio segments in batches to avoid concurrent overload, use retry mechanism
        const batchSize = 1; // Maximum 1 file per batch - fully serial processing
        const transcriptions = [];
        let allSavedFiles = []; // Collect all saved files
        
        for (let i = 0; i < audioFiles.length; i += batchSize) {
            const batch = audioFiles.slice(i, i + batchSize);
            console.log(`🔄 Processing batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(audioFiles.length/batchSize)}: ${batch.length} files`);
            
            const batchPromises = batch.map(async (file, batchIndex) => {
                const index = i + batchIndex;
                let retryCount = 0;
                const maxRetries = 2;
                
                while (retryCount <= maxRetries) {
                    try {
                        console.log(`   🎵 Starting transcription of segment ${index + 1}/${audioFiles.length}: ${path.basename(file)} ${retryCount > 0 ? `(retry ${retryCount})` : ''}`);
                        
                        // Use new local transcription function, support save parameter
                        const result = await transcribeAudioLocal(file, null, shouldSaveDirectly, tempDir, originalUrl);
                        const transcript = typeof result === 'string' ? result : result.text || '';
                        
                        console.log(`   ✅ Segment ${index + 1} transcription complete (${transcript.length} characters)`);
                        
                        // If there is saved file information, collect it
                        if (typeof result === 'object' && result.savedFiles) {
                            allSavedFiles = allSavedFiles.concat(result.savedFiles);
                        }
                        
                        return {
                            index,
                            text: transcript,
                            filename: path.basename(file),
                            success: true
                        };
                    } catch (error) {
                        retryCount++;
                        if (retryCount <= maxRetries) {
                            console.log(`   ⚠️ Segment ${index + 1} transcription failed, preparing to retry ${retryCount}/${maxRetries}: ${error.message}`);
                            // Wait for a while before retrying - increase delay to prevent connection reset
                            await new Promise(resolve => setTimeout(resolve, 3000 * retryCount));
                        } else {
                            console.error(`   ❌ Segment ${index + 1} transcription ultimately failed:`, error);
                            return {
                                index,
                                text: null, // Mark as failed, do not provide error text
                                filename: path.basename(file),
                                success: false,
                                error: error.message
                            };
                        }
                    }
                }
            });
            
            // Wait for current batch to complete
            const batchResults = await Promise.all(batchPromises);
            transcriptions.push(...batchResults);
            
            // Add short delay between batches to avoid API pressure
            if (i + batchSize < audioFiles.length) {
                console.log(`⏳ Resting 5 seconds between batches to avoid API overload...`);
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }

        // Sort transcription results by order
        transcriptions.sort((a, b) => a.index - b.index);
        
        // Count successful and failed segments
        const successfulTranscriptions = transcriptions.filter(t => t.success && t.text);
        const failedCount = transcriptions.length - successfulTranscriptions.length;
        
        console.log(`📋 Transcription completion statistics: ${successfulTranscriptions.length}/${transcriptions.length} successful, ${failedCount} failed`);
        
        if (successfulTranscriptions.length === 0) {
            throw new Error('All audio segment transcriptions failed. Please check network connection and API configuration, or try again later.');
        }
        
        if (failedCount > 0) {
            console.warn(`⚠️ ${failedCount} segments transcription failed, continuing based on ${successfulTranscriptions.length} successful segments`);
        }
        
        // Concatenate only successful transcription texts
        const rawTranscript = successfulTranscriptions
            .map(t => t.text)
            .join('\n\n');

        console.log(`📊 Valid transcription content: ${rawTranscript.length} characters`);
        
        // Check if there is enough content for optimization
        if (rawTranscript.length < 50) {
            console.warn('⚠️ Transcription content too short, skipping AI optimization');
            return rawTranscript;
        }
        
        // Use AI to optimize the concatenated text
        const optimizedTranscript = await optimizeTranscriptContinuity(rawTranscript, outputLanguage);
        
        console.log(`✨ Text optimization complete: ${optimizedTranscript.length} characters`);
        
        // If there are saved files, return object; otherwise return string (maintain backward compatibility)
        if (allSavedFiles.length > 0) {
            return {
                text: optimizedTranscript,
                savedFiles: allSavedFiles
            };
        }
        
        return optimizedTranscript;

    } catch (error) {
        console.error('❌ Multi-file transcription failed:', error);
        throw error;
    }
}

/**
 * Transcribe audio using local Faster-Whisper
 * @param {string} audioPath - Audio file path
 * @param {string} language - Language code (optional)
 * @returns {Promise<string>} - Transcription text
 */
async function transcribeAudioLocal(audioPath, language = null, shouldSaveDirectly = false, tempDir = null, originalUrl = null) {
    try {
        console.log(`🎤 Local transcription: ${path.basename(audioPath)}`);
        
        // Build Python command
        const scriptPath = path.join(__dirname, '..', 'whisper_transcribe.py');
        const venvPython = getVenvPythonPath();
        let command = `"${venvPython}" "${scriptPath}" "${audioPath}" --model ${WHISPER_MODEL}`;
        
        if (language) {
            command += ` --language ${language}`;
        }
        
        // If direct saving of transcription text is needed
        if (shouldSaveDirectly && tempDir) {
            const timestamp = Date.now();
            const filePrefix = `podcast_${timestamp}`;
            command += ` --save-transcript "${tempDir}" --file-prefix "${filePrefix}"`;
            console.log(`💾 Will directly save transcription text to: ${tempDir}`);
        }
        
        // Add source URL (if provided)
        if (originalUrl) {
            command += ` --source-url "${originalUrl}"`;
        }
        
        console.log(`⚙️ Executing command: ${command}`);
        console.log(`🐍 Using Python: ${venvPython}`);
        
        // Execute transcription script
        const { stdout, stderr } = await execAsync(command, {
            cwd: path.join(__dirname, '..'),
            maxBuffer: 1024 * 1024 * 20,
            timeout: 1200000
        });
        
        if (stderr && stderr.trim()) {
            console.log(`🔧 Whisper log: ${stderr.trim()}`);
        }
        
        // Parse JSON result
        const result = JSON.parse(stdout);
        
        if (!result.success) {
            throw new Error(result.error || 'Local transcription failed');
        }
        
        const transcript = result.text || '';
        console.log(`✅ Local transcription complete: ${transcript.length} characters`);
        console.log(`📊 Processing time: ${result.processing_time} seconds, detected language: ${result.language} (${(result.language_probability * 100).toFixed(1)}%)`);
        
        // If files were saved, return full result object; otherwise return transcription text only
        if (shouldSaveDirectly && result.savedFiles && result.savedFiles.length > 0) {
            return {
                text: transcript,
                savedFiles: result.savedFiles,
                language: result.language,
                processing_time: result.processing_time,
                audioDuration: result.duration, // Actual audio duration from Whisper
                whisperInfo: {
                    duration: result.duration,
                    language: result.language,
                    language_probability: result.language_probability
                }
            };
        }
        
        return transcript;
        
    } catch (error) {
        console.error(`❌ Local transcription failed:`, error);
        
        // Provide more detailed error information
        if (error.message.includes('ENOENT')) {
            throw new Error('Python3 or Whisper script not found, please check installation');
        } else if (error.message.includes('timeout')) {
            throw new Error('Local transcription timed out, please check audio file size');
        } else if (error.message.includes('JSON')) {
            throw new Error('Local transcription output format error, please check script');
        } else {
            throw new Error(`Local transcription failed: ${error.message}`);
        }
    }
}

/**
 * Transcribe single audio file (local Faster-Whisper)
 * @param {string} audioPath - Audio file path
 * @param {string} autoDetect - Whether to auto-detect language (transcription always keeps original language)
 * @returns {Promise<string>} - Transcription text
 */
async function transcribeAudio(audioPath, autoDetect = true) {
    return await transcribeAudioLocal(audioPath, autoDetect ? null : 'zh');
}



/**
 * Optimize transcription text: correct errors, improve fluency, and intelligently segment
 * @param {string} rawTranscript - Original transcription text
 * @param {string} transcriptLanguage - Actual language of transcription text (used to select optimization prompt language, does not change content language)
 * @returns {Promise<string>} - Optimized transcription text (keeps original language)
 */
async function formatTranscriptText(rawTranscript, transcriptLanguage = 'zh') {
    try {
        console.log(`📝 Starting intelligent optimization of transcription text: ${rawTranscript.length} characters (error correction + formatting)`);

        // Check text length, process in chunks if exceeds limit
        const maxCharsPerChunk = 4000; // About 2000-4000 tokens, suitable for GPT-3.5/GPT-4
        
        if (rawTranscript.length > maxCharsPerChunk) {
            console.log(`📄 Text too long (${rawTranscript.length} characters), using chunk processing`);
            return await formatLongTranscriptInChunks(rawTranscript, transcriptLanguage, maxCharsPerChunk);
        }

        let prompt;
        if (transcriptLanguage === 'zh') {
            prompt = `Please intelligently optimize and format the following audio transcription text, requirements:

**Content Optimization (Accuracy First):**
1. **Error Correction**: Transcription errors, typos, homophone confusions, brand names/proper noun transliteration errors
2. **Expression Enhancement**: Moderately improve grammar, complete incomplete sentences, preserve original meaning and language unchanged
3. **Speech Processing**: Keep natural filler words (um, ah, like), remove excessive repetitions, add appropriate punctuation

**Segmentation Rules (By Priority):**
1. **Mandatory Segmentation Boundaries**:
   - Commercial content transitions: ads→main content, different brand switches
   - Program segment transitions: opening→main content→ending
   - Speaker changes: host↔guest, question-answer boundaries
2. **Topic Transition Segmentation**:
   - Content types: technical details→business achievements→data statistics→industry challenges→future outlook
   - Perspective shifts: product introduction→company development→environmental impact→solutions
   - Timeline: past experiences→current achievements→future plans
3. **Length Control**: Single paragraph no more than 200 words, long content must be segmented by complete thoughts

**Format Requirements**: Markdown format, double line breaks between paragraphs, maintain natural conversational flow

**Important Reminder**: Do not add extra separators (like ---) or excessive blank lines, use only standard double line breaks between paragraphs

**Core Principle**: Optimize readability while preserving original meaning, segment long monologues by topic transitions

Original transcription text:
${rawTranscript}`;
        } else if (transcriptLanguage === 'vi') {
            prompt = `Hãy tối ưu hóa và định dạng thông minh văn bản ghi chép âm thanh sau đây với các yêu cầu:

**Tối ưu hóa nội dung (Ưu tiên tính chính xác):**
1. **Sửa lỗi**: Lỗi ghi chép, lỗi chính tả, nhầm lẫn từ đồng âm, lỗi phiên âm tên thương hiệu/danh từ riêng
2. **Cải thiện diễn đạt**: Cải thiện ngữ pháp vừa phải, hoàn thiện câu chưa đầy đủ, giữ nguyên ý nghĩa và ngôn ngữ gốc
3. **Xử lý ngôn ngữ nói**: Giữ lại các từ đệm tự nhiên (ừm, à, ấy), xóa bỏ lặp lại quá mức, thêm dấu câu phù hợp

**Quy tắc phân đoạn (theo thứ tự ưu tiên):**
1. **Ranh giới phân đoạn bắt buộc**:
   - Chuyển đổi nội dung thương mại: quảng cáo→nội dung chính, chuyển đổi thương hiệu khác nhau
   - Chuyển đổi phân đoạn chương trình: mở đầu→nội dung chính→kết thúc
   - Thay đổi người nói: người dẫn chương trình↔khách mời, ranh giới hỏi đáp
2. **Phân đoạn theo chuyển đổi chủ đề**:
   - Loại nội dung: chi tiết kỹ thuật→thành tựu kinh doanh→thống kê dữ liệu→thách thức ngành→triển vọng tương lai
   - Góc độ thảo luận: giới thiệu sản phẩm→phát triển công ty→tác động môi trường→giải pháp
   - Dòng thời gian: kinh nghiệm quá khứ→thành tựu hiện tại→kế hoạch tương lai
3. **Kiểm soát độ dài**: Mỗi đoạn không quá 200 từ, nội dung dài phải phân đoạn theo ý tưởng hoàn chỉnh

**Yêu cầu định dạng**: Định dạng Markdown, phân cách đoạn bằng dòng trống kép, duy trì tính tự nhiên của cuộc trò chuyện

**Lưu ý quan trọng**: Không thêm dấu phân cách bổ sung (như ---) hoặc dòng trống thừa, chỉ cần phân cách đoạn bằng dòng trống kép tiêu chuẩn

**Nguyên tắc cốt lõi**: Tối ưu hóa khả năng đọc hiểu đồng thời giữ nguyên ý nghĩa gốc, phân đoạn bài thuyết trình dài theo chuyển đổi chủ đề

Văn bản ghi chép gốc:
${rawTranscript}`;
        } else {
            prompt = `Please intelligently optimize and format the following audio transcript text:

**Content Optimization (Accuracy First):**
1. **Error Correction**: Transcription errors, typos, homophone confusions, brand names/proper noun errors
2. **Expression Enhancement**: Moderate grammar improvement, complete incomplete sentences, preserve original meaning and language
3. **Speech Processing**: Keep natural filler words (um, ah, like, you know), remove excessive repetitions, add appropriate punctuation

**Segmentation Rules (By Priority):**
1. **Mandatory Segmentation Boundaries**:
   - Commercial content transitions: ads→main content, brand switching
   - Program segment transitions: opening→main content→ending
   - Speaker changes: host↔guest, question-answer boundaries
2. **Topic Transition Segmentation**:
   - Content types: technical details→business achievements→data statistics→industry challenges→future outlook
   - Perspective shifts: product introduction→company development→environmental impact→solutions
   - Timeline: past experiences→current achievements→future plans
3. **Length Control**: Single paragraphs should not exceed 300 words, long content must be segmented by complete thoughts

**Format Requirements**: Markdown format, double line breaks between paragraphs, maintain natural conversational flow

**Important Reminder**: Do not add extra separators (like ---) or excessive blank lines, use only standard double line breaks between paragraphs

**Core Principle**: Optimize readability while preserving original meaning, segment long monologues by topic transitions

Original transcript text:
${rawTranscript}`;
        }

        const optimizedText = (await generateWithGemini(prompt)).trim();
        
        // Debug: Check segmentation after Gemini optimization
        console.log('🔍 Gemini optimized text first 500 characters:', JSON.stringify(optimizedText.substring(0, 500)));
        console.log('🔍 Number of line breaks after Gemini optimization:', (optimizedText.match(/\n/g) || []).length);
        
        const formattedText = ensureMarkdownParagraphs(optimizedText);
        
        console.log('🔍 Text first 500 characters after ensureMarkdownParagraphs:', JSON.stringify(formattedText.substring(0, 500)));
        console.log(`✅ Text optimization complete: ${rawTranscript.length} → ${formattedText.length} characters`);
        
        return formattedText;
        
    } catch (error) {
        console.error('❌ Text optimization failed:', error.message);
        console.warn('🔄 Applying basic formatting');
        return applyBasicFormatting(rawTranscript); // Use basic formatting on failure
    }
}

/**
 * Optimize transcription text continuity and fluency
 * @param {string} rawTranscript - Original concatenated transcription text
 * @param {string} outputLanguage - Output language (only affects optimization prompt language, does not change content language)
 * @returns {Promise<string>} - Optimized transcription text
 */
async function optimizeTranscriptContinuity(rawTranscript, outputLanguage) {
    try {
        console.log(`🔧 Starting text continuity optimization...`);
        
        // Check text quality, avoid processing error information
        if (rawTranscript.includes('[Transcription failed') || rawTranscript.includes('error') || rawTranscript.length < 20) {
            console.log('📄 Skipping optimization: Insufficient text quality or contains error information');
            return rawTranscript;
        }
        
        const systemPrompt = outputLanguage === 'zh' 
            ? `You are a professional text editing assistant. Please optimize the following transcription text to make it more fluent and natural:

Task requirements:
1. Maintain the complete meaning and language of the original text, do not change or remove content
2. Optimize transitions between segments for better coherence
3. Clean up excessive filler words (um, uh, like, etc.), but keep necessary expressions
4. Fix obvious sentence break errors
5. Maintain the speaker's original language style and expression habits
6. Do not translate or change the original language
7. Do not add information not present in the original text

Please output the optimized text directly, keep the original language, do not add any explanations or annotations.`

            : `You are a professional text editing assistant. Please optimize the following transcript to make it more fluent and natural:

Requirements:
1. Maintain the complete meaning and language of the original text, do not change or remove content
2. Optimize transitions between segments for better coherence
3. Clean up excessive filler words (um, uh, like, etc.) while keeping necessary expressions
4. Fix obvious sentence breaks
5. Maintain the speaker's original language style and expression habits
6. Do not translate or change the original language
7. Do not add information not present in the original text

Please output the optimized text directly in the original language without any explanations or annotations.`;

        const combined = `${systemPrompt}\n\n${rawTranscript}`;
        const optimizedText = (await generateWithGemini(combined)).trim();
        console.log(`✨ Text optimization complete`);
        
        return optimizedText;

    } catch (error) {
        console.error('❌ Text optimization failed:', error);
        console.log('📄 Applying basic formatting');
        return applyBasicFormatting(rawTranscript); // Use basic formatting on failure
    }
}

/**
 * Generate podcast content summary
 * @param {string} transcript - Podcast transcription text
 * @param {string} outputLanguage - Output language
 * @returns {Promise<string>} - Podcast content summary
 */
async function generateSummary(transcript, outputLanguage = 'zh') {
    try {
        console.log(`📋 Generating summary (${outputLanguage})...`);
        
        // Intelligently handle texts of different lengths
        // Consider token limit: GPT-4 about 8000 tokens, Chinese 1-2 characters=1 token, use 6000 characters for safety
        const maxCharsForDirectSummary = 6000; // About 3000-6000 tokens, suitable for GPT-4
        
        if (transcript.length <= maxCharsForDirectSummary) {
            // For medium-length text, generate summary directly
            return await generateDirectSummary(transcript, outputLanguage);
        } else {
            // For extra-long text, use intelligent chunking strategy
            console.log(`📄 Text too long (${transcript.length} characters), using intelligent chunked summary strategy`);
            return await generateSmartChunkedSummary(transcript, outputLanguage);
        }
    } catch (error) {
        console.error('❌ Summary generation failed:', error);
        throw new Error(`Summary generation failed: ${error.message}`);
    }
}

/**
 * Get system prompt by language
 */
function getSystemPromptByLanguage(outputLanguage) {
    const prompts = {
        zh: `You are a professional podcast content analyst. Please generate a comprehensive, structured summary for the following podcast episode:

Summary requirements:
1. Extract the main topics and core viewpoints of the podcast
2. Maintain clear logical structure, highlighting the core value of the podcast
3. Include important discussion content, viewpoints, and conclusions
4. Use concise and clear language
5. Appropriately retain the guests'/hosts' expression style and important viewpoints

**Important: Strictly exclude the following non-valuable content (this is a core requirement):**
- Podcast production information (production team, editors, sound engineers, production companies, etc.)
- **Sponsor advertisements and commercial promotional content** (any company, product, or service promotion, including but not limited to insurance companies, mobile service providers, investment platforms, SaaS services, etc.)
- **Program sponsorship information** (such as "this show is sponsored by...", "thanks to... for their support", etc.)
- Standard podcast opening/closing statements (like "welcome to", "thanks for listening", etc.)
- Technical production details and podcast platform information
- Host introductions about the podcast itself (meta-information)
- **Any form of commercial advertising content**, even if packaged as part of the program content

**Important reminder: If a segment is primarily promoting a product or service, even if related to the topic, it should be completely excluded. Only retain purely knowledge-based, informational, and opinion-based content.**

Paragraph organization requirements (core):
1. **Segment by semantic and logical themes** - Start a new paragraph whenever the topic shifts, discussion focus changes, or when moving from one viewpoint to another
2. **Each paragraph focuses on one main viewpoint or theme**
3. **Paragraphs must be separated by blank lines (double line breaks \\n\\n)** 
4. **Think about the logical flow of content, reasonably divide paragraph boundaries**

Format requirements:
1. Use Markdown format, double line breaks between paragraphs
2. Each paragraph should be a complete logical unit

Please carefully analyze the semantic structure of the content, reasonably segment by logical themes. **Must output in Chinese.**`,

        vi: `Bạn là một nhà phân tích nội dung podcast chuyên nghiệp. Hãy tạo một bản tóm tắt toàn diện và có cấu trúc cho chương trình podcast sau:

Yêu cầu tóm tắt:
1. Trích xuất các chủ đề chính và quan điểm cốt lõi của podcast
2. Duy trì cấu trúc logic rõ ràng, nổi bật giá trị cốt lõi của podcast
3. Bao gồm nội dung thảo luận quan trọng, quan điểm và kết luận
4. Sử dụng ngôn ngữ ngắn gọn và rõ ràng
5. Giữ lại phong cách diễn đạt và quan điểm quan trọng của khách mời/người dẫn chương trình

**Quan trọng: Loại bỏ nghiêm ngặt các nội dung không có giá trị sau (đây là yêu cầu cốt lõi):**
- Thông tin sản xuất podcast (đội ngũ sản xuất, biên tập viên, kỹ thuật viên âm thanh, công ty sản xuất, v.v.)
- **Nội dung quảng cáo tài trợ và quảng bá thương mại** (bất kỳ quảng cáo công ty, sản phẩm, dịch vụ nào, bao gồm nhưng không giới hạn ở các công ty bảo hiểm, nhà cung cấp dịch vụ di động, nền tảng đầu tư, dịch vụ SaaS, v.v.)
- **Thông tin tài trợ chương trình** (như "chương trình này được tài trợ bởi...", "cảm ơn... đã hỗ trợ", v.v.)
- Câu mở đầu/kết thúc tiêu chuẩn của podcast (như "chào mừng đến với", "cảm ơn đã lắng nghe", v.v.)
- Chi tiết kỹ thuật sản xuất và thông tin nền tảng podcast
- Thông tin meta về chính podcast do người dẫn chương trình giới thiệu
- **Bất kỳ hình thức nội dung quảng cáo thương mại nào**, ngay cả khi được đóng gói như một phần của nội dung chương trình

**Lưu ý quan trọng: Nếu một đoạn nội dung chủ yếu là quảng bá sản phẩm hoặc dịch vụ, ngay cả khi liên quan đến chủ đề, cũng nên loại bỏ hoàn toàn. Chỉ giữ lại nội dung thuần túy mang tính kiến thức, thông tin và quan điểm.**

Yêu cầu tổ chức đoạn văn (cốt lõi):
1. **Phân đoạn theo chủ đề ngữ nghĩa và logic** - Bắt đầu đoạn mới bất cứ khi nào chủ đề chuyển đổi, trọng tâm thảo luận thay đổi, hoặc chuyển từ quan điểm này sang quan điểm khác
2. **Mỗi đoạn tập trung vào một quan điểm hoặc chủ đề chính**
3. **Các đoạn phải được phân cách bằng dòng trống (ký tự xuống dòng kép \\n\\n)**
4. **Suy nghĩ về luồng logic của nội dung và phân chia ranh giới đoạn một cách hợp lý**

Yêu cầu định dạng:
1. Sử dụng định dạng Markdown với dòng trống kép giữa các đoạn
2. Mỗi đoạn phải là một đơn vị logic hoàn chỉnh

Hãy phân tích cẩn thận cấu trúc ngữ nghĩa của nội dung và tổ chức các đoạn một cách logic theo chủ đề. **Phải xuất ra bằng tiếng Việt.**`,

        en: `You are a professional podcast content analyst. Please generate a comprehensive, structured summary for the following podcast episode:

Summary requirements:
1. Extract main topics and core viewpoints from the podcast
2. Maintain clear logical structure highlighting the podcast's core value
3. Include important discussions, viewpoints, and conclusions
4. Use concise and clear language
5. Appropriately retain the hosts'/guests' expression style and important viewpoints

**Important: Strictly exclude the following non-valuable content (this is a core requirement):**
- Podcast production information (production team, editors, sound engineers, production companies, etc.)
- **Sponsor advertisements and commercial promotional content** (any company, product, or service promotion, including but not limited to insurance companies, mobile service providers, investment platforms, SaaS services, etc.)
- **Program sponsorship information** (such as "this show is sponsored by...", "thanks to... for their support", etc.)
- Standard podcast opening/closing statements (like "welcome to", "thanks for listening", etc.)
- Technical production details and podcast platform information
- Host introductions about the podcast itself (meta-information)
- **Any form of commercial advertising content**, even if packaged as part of the program content

**Important reminder: If a segment is primarily promoting a product or service, even if related to the topic, it should be completely excluded. Only retain purely knowledge-based, informational, and opinion-based content.**

Paragraph Organization Requirements (Core):
1. **Organize by semantic and logical themes** - Start a new paragraph whenever the topic shifts, discussion focus changes, or when moving from one viewpoint to another
2. **Each paragraph should focus on one main viewpoint or theme**
3. **Paragraphs must be separated by double line breaks (\n\n)**
4. **Think about the logical flow of content and reasonably divide paragraph boundaries**

Format requirements:
1. Use Markdown format with double line breaks between paragraphs
2. Each paragraph should be a complete logical unit

Please carefully analyze the semantic structure of the content and organize paragraphs logically by themes. **Must output in English.**`,

        es: `Eres un analista profesional de contenido de podcasts. Por favor, genera un resumen integral y estructurado para el siguiente episodio de podcast:

Requisitos del resumen:
1. Extraer los temas principales y puntos de vista centrales del podcast
2. Mantener una estructura lógica clara destacando el valor central del podcast
3. Incluir discusiones importantes, puntos de vista y conclusiones
4. Usar un lenguaje conciso y claro
5. Retener apropiadamente el estilo de expresión y puntos de vista importantes de los anfitriones/invitados

Requisitos de formato (Importante):
1. Usar formato Markdown, con doble salto de línea entre párrafos
2. Cada párrafo debe ser una unidad lógica completa

Por favor, genera un resumen estructurado del contenido del podcast con puntos clave y contenido esencial. La salida debe seguir los requisitos de formato markdown. **Debe generar la salida en español.**`,

        fr: `Vous êtes un analyste professionnel de contenu de podcasts. Veuillez générer un résumé complet et structuré pour l'épisode de podcast suivant :

Exigences du résumé :
1. Extraire les sujets principaux et les points de vue centraux du podcast
2. Maintenir une structure logique claire mettant en évidence la valeur centrale du podcast
3. Inclure les discussions importantes, les points de vue et les conclusions
4. Utiliser un langage concis et clair
5. Conserver de manière appropriée le style d'expression et les points de vue importants des hôtes/invités

Exigences de format (Important) :
1. Utiliser le format Markdown, avec un double saut de ligne entre les paragraphes
2. Chaque paragraphe doit être une unité logique complète

Veuillez générer un résumé structuré du contenu du podcast avec les points clés et le contenu essentiel. La sortie doit suivre les exigences de format markdown. **Doit générer la sortie en français.**`,

        de: `Sie sind ein professioneller Podcast-Content-Analyst. Bitte erstellen Sie eine umfassende, strukturierte Zusammenfassung für die folgende Podcast-Episode:

Zusammenfassungsanforderungen:
1. Hauptthemen und zentrale Standpunkte des Podcasts extrahieren
2. Klare logische Struktur beibehalten, die den zentralen Wert des Podcasts hervorhebt
3. Wichtige Diskussionen, Standpunkte und Schlussfolgerungen einbeziehen
4. Präzise und klare Sprache verwenden
5. Ausdrucksstil und wichtige Standpunkte der Moderatoren/Gäste angemessen bewahren

Formatanforderungen (Wichtig):
1. Markdown-Format verwenden, mit doppeltem Zeilenumbruch zwischen Absätzen
2. Jeder Absatz sollte eine vollständige logische Einheit sein

Bitte erstellen Sie eine strukturierte Zusammenfassung des Podcast-Inhalts mit Schlüsselpunkten und wesentlichen Inhalten. Die Ausgabe muss den Markdown-Formatanforderungen entsprechen. **Muss die Ausgabe auf Deutsch generieren.**`,

        vi: `Bạn là một chuyên gia phân tích nội dung podcast chuyên nghiệp. Vui lòng tạo một bản tóm tắt toàn diện và có cấu trúc cho tập podcast sau:

Yêu cầu tóm tắt:
1. Trích xuất các chủ đề chính và quan điểm cốt lõi của podcast
2. Duy trì cấu trúc logic rõ ràng, làm nổi bật giá trị cốt lõi của podcast
3. Bao gồm các cuộc thảo luận quan trọng, quan điểm và kết luận
4. Sử dụng ngôn ngữ súc tích và rõ ràng
5. Giữ lại phong cách diễn đạt và quan điểm quan trọng của người dẫn chương trình/khách mời một cách phù hợp

**Quan trọng: Loại bỏ nghiêm ngặt các nội dung không có giá trị sau (đây là yêu cầu cốt lõi):**
- Thông tin sản xuất podcast (đội ngũ sản xuất, biên tập viên, kỹ thuật viên âm thanh, công ty sản xuất, v.v.)
- **Nội dung quảng cáo tài trợ và thương mại** (bất kỳ quảng cáo công ty, sản phẩm, dịch vụ nào, bao gồm nhưng không giới hạn ở các công ty bảo hiểm, nhà cung cấp dịch vụ di động, nền tảng đầu tư, dịch vụ SaaS, v.v.)
- **Thông tin tài trợ chương trình** (như "chương trình này được tài trợ bởi...", "cảm ơn... đã hỗ trợ", v.v.)
- Lời mở đầu/kết thúc tiêu chuẩn của podcast (như "chào mừng đến với", "cảm ơn đã lắng nghe", v.v.)
- Chi tiết sản xuất kỹ thuật và thông tin nền tảng podcast
- Giới thiệu của người dẫn về bản thân podcast (thông tin meta)
- **Bất kỳ hình thức nội dung quảng cáo thương mại nào**, ngay cả khi được đóng gói như một phần của nội dung chương trình

**Lưu ý quan trọng: Nếu một đoạn nội dung chủ yếu là quảng bá sản phẩm hoặc dịch vụ, ngay cả khi liên quan đến chủ đề, cũng nên loại bỏ hoàn toàn. Chỉ giữ lại nội dung thuần túy mang tính kiến thức, thông tin và quan điểm.**

Yêu cầu tổ chức đoạn văn (Cốt lõi):
1. **Tổ chức theo chủ đề ngữ nghĩa và logic** - Bắt đầu đoạn văn mới bất cứ khi nào chủ đề chuyển đổi, trọng tâm thảo luận thay đổi, hoặc khi chuyển từ quan điểm này sang quan điểm khác
2. **Mỗi đoạn văn tập trung vào một quan điểm hoặc chủ đề chính**
3. **Các đoạn văn phải được phân cách bằng dòng trống (ký tự xuống dòng kép \\n\\n)**
4. **Suy nghĩ về luồng logic của nội dung và phân chia ranh giới đoạn văn một cách hợp lý**

Yêu cầu định dạng:
1. Sử dụng định dạng Markdown, với dòng xuống dòng kép giữa các đoạn văn
2. Mỗi đoạn văn phải là một đơn vị logic hoàn chỉnh

Vui lòng phân tích cẩn thận cấu trúc ngữ nghĩa của nội dung và tổ chức các đoạn văn theo chủ đề một cách logic. **Phải tạo đầu ra bằng tiếng Việt.**`
    };

    return prompts[outputLanguage] || prompts.en;
}

/**
 * Directly generate summary (for medium-length text)
 */
async function generateDirectSummary(transcript, outputLanguage) {
    const systemPrompt = getSystemPromptByLanguage(outputLanguage);

        const combined = `${systemPrompt}\n\n${transcript}`;
        const summary = (await generateWithGemini(combined)).trim();
    const formattedSummary = ensureMarkdownParagraphs(summary);
    console.log(`📄 Summary generation complete: ${formattedSummary.length} characters`);
    
    return formattedSummary;
}

/**
 * Intelligent chunked summary (for extra-long text)
 */
async function generateSmartChunkedSummary(transcript, outputLanguage) {
    try {
        const maxCharsPerChunk = 4000; // Maximum characters per chunk
        
        // Intelligent chunking: Split by paragraph and sentence boundaries
        const chunks = smartChunkText(transcript, maxCharsPerChunk);
        console.log(`📊 Text divided into ${chunks.length} chunks for summarization`);
        
        // Generate brief summary for each chunk
        const chunkSummaries = [];
        for (let i = 0; i < chunks.length; i++) {
            console.log(`🔄 Summarizing chunk ${i + 1}/${chunks.length} (${chunks[i].length} characters)`);
            
            try {
                // Directly call OpenAI to generate chunk summary, avoid recursion
                const chunkSummary = await generateChunkSummary(chunks[i], outputLanguage);
                chunkSummaries.push(chunkSummary);
                
                // Add delay to avoid API limits
                if (i < chunks.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            } catch (chunkError) {
                console.warn(`⚠️ Chunk ${i + 1} summarization failed: ${chunkError.message}`);
                chunkSummaries.push(`[Chunk ${i + 1} summarization failed]`);
            }
        }
        
        // Combine all chunk summaries (separate with blank lines, no dividers)
        const combinedSummary = chunkSummaries.join('\n\n');
        
        // Finally integrate into complete summary
        const finalSummary = await generateFinalSummary(combinedSummary, outputLanguage);
        console.log(`✅ Intelligent chunked summarization complete: ${transcript.length} → ${finalSummary.length} characters`);
        
        return finalSummary;

    } catch (error) {
        console.error('❌ Intelligent chunked summarization failed:', error.message);
        throw error;
    }
}

/**
 * Intelligent text chunking function
 */
function smartChunkText(text, maxCharsPerChunk) {
    const chunks = [];
    
    // First split by paragraphs
    const paragraphs = text.split(/\n\s*\n/).filter(p => p.trim());
        let currentChunk = '';
        
    for (const paragraph of paragraphs) {
        const testChunk = currentChunk + (currentChunk ? '\n\n' : '') + paragraph;
        
            if (testChunk.length > maxCharsPerChunk && currentChunk) {
            // Current chunk is full, save and start new chunk
                chunks.push(currentChunk.trim());
            currentChunk = paragraph;
            } else {
                currentChunk = testChunk;
            }
        }
        
    // Add last chunk
        if (currentChunk.trim()) {
            chunks.push(currentChunk.trim());
        }
        
    // If some chunks are still too large, further split by sentences
        const finalChunks = [];
        for (const chunk of chunks) {
            if (chunk.length <= maxCharsPerChunk) {
                finalChunks.push(chunk);
            } else {
            // Split by sentences
            const sentences = chunk.split(/[。！？.!?]+/).filter(s => s.trim());
            let sentenceChunk = '';
            
            for (const sentence of sentences) {
                const testSentenceChunk = sentenceChunk + (sentenceChunk ? '。' : '') + sentence;
                if (testSentenceChunk.length > maxCharsPerChunk && sentenceChunk) {
                    finalChunks.push(sentenceChunk.trim());
                    sentenceChunk = sentence;
                } else {
                    sentenceChunk = testSentenceChunk;
                }
            }
            
            if (sentenceChunk.trim()) {
                finalChunks.push(sentenceChunk.trim());
            }
        }
    }
    
    return finalChunks;
}

/**
 * Get chunk summary prompt
 */
function getChunkSummaryPrompt(outputLanguage) {
    const prompts = {
        zh: `Please generate a brief summary for this podcast segment, requirements:
1. Extract main viewpoints and key information
2. Keep concise but don't miss important content
3. Output in Chinese
4. Maintain clear logic
5. **Strictly exclude advertisements, sponsor content, production information, podcast meta-information and other non-valuable content**

This is part of a podcast, please generate key points summary for this segment:`,
        en: `Please generate a brief summary for this podcast segment, requirements:
1. Extract main viewpoints and key information
2. Keep concise but don't miss important content
3. Output in English
4. Maintain clear logic
5. **Strictly exclude advertisements, sponsor content, production information, podcast meta-information and other non-valuable content**

This is part of a podcast, please generate key points summary for this segment:`,
        es: `Por favor, genera un resumen breve para este segmento del podcast, requisitos:
1. Extraer los puntos de vista principales e información clave
2. Mantener conciso pero no perder contenido importante
3. Generar salida en español
4. Mantener lógica clara

Esta es parte de un podcast, por favor genera un resumen de puntos clave para este segmento:`,
        fr: `Veuillez générer un résumé bref pour ce segment de podcast, exigences :
1. Extraire les points de vue principaux et informations clés
2. Rester concis mais ne pas manquer de contenu important
3. Générer la sortie en français
4. Maintenir une logique claire

Ceci est une partie d'un podcast, veuillez générer un résumé des points clés pour ce segment :`,
        de: `Bitte erstellen Sie eine kurze Zusammenfassung für dieses Podcast-Segment, Anforderungen:
1. Hauptstandpunkte und Schlüsselinformationen extrahieren
2. Prägnant bleiben, aber keine wichtigen Inhalte verpassen
3. Ausgabe auf Deutsch generieren
4. Klare Logik beibehalten

Dies ist ein Teil eines Podcasts, bitte erstellen Sie eine Zusammenfassung der Schlüsselpunkte für dieses Segment:`,

        vi: `Vui lòng tạo một bản tóm tắt ngắn gọn cho đoạn podcast này, yêu cầu:
1. Trích xuất các quan điểm chính và thông tin quan trọng
2. Giữ ngắn gọn nhưng không bỏ lỡ nội dung quan trọng
3. Tạo đầu ra bằng tiếng Việt
4. Duy trì logic rõ ràng
5. **Loại bỏ nghiêm ngặt quảng cáo, nội dung tài trợ, thông tin sản xuất, thông tin meta của podcast và các nội dung không có giá trị khác**

Đây là một phần của podcast, vui lòng tạo bản tóm tắt các điểm chính cho đoạn này:`
    };
    
    return prompts[outputLanguage] || prompts.en;
}

/**
 * Generate summary for a single chunk
 */
async function generateChunkSummary(chunkText, outputLanguage) {
    const systemPrompt = getChunkSummaryPrompt(outputLanguage);

    const combined = `${systemPrompt}\n\n${chunkText}`;
    const chunkSummary = (await generateWithGemini(combined)).trim();
    return ensureMarkdownParagraphs(chunkSummary);
}

/**
 * Get final integrated summary prompt
 */
function getFinalSummaryPrompt(outputLanguage) {
    const prompts = {
        zh: `Please integrate the following segmented summaries into a complete, coherent podcast summary:

Requirements:
1. Remove duplicate content, maintain clear logic
2. Reorganize content by themes or chronological order
3. Each paragraph must be separated by a blank line (two line breaks)
4. Ensure output is in Markdown format, with blank lines between paragraphs
5. Use concise and clear Chinese
6. **Must output in Chinese**
7. Form a complete podcast content summary
8. **Must strictly exclude advertisements, sponsor content, production information, podcast meta-information and all other non-valuable content**

Please organize into a structured podcast summary:`,
        en: `Please integrate the following segmented summaries into a complete, coherent podcast summary:

Requirements:
1. Remove duplicate content and maintain clear logic
2. Reorganize content by themes or chronological order
3. Each paragraph must be separated by double line breaks
4. Ensure output is in Markdown format with double line breaks between paragraphs
5. Use concise and clear English
6. **Must output in English**
7. Form a complete podcast content summary
8. **Must strictly exclude advertisements, sponsor content, production information, podcast meta-information and all other non-valuable content**

Please organize into a structured podcast summary:`,
        es: `Por favor, integra los siguientes resúmenes segmentados en un resumen completo y coherente del podcast:

Requisitos:
1. Eliminar contenido duplicado y mantener lógica clara
2. Reorganizar contenido por temas u orden cronológico
3. Cada párrafo debe estar separado por una línea en blanco (doble salto de línea)
4. Asegurar que la salida esté en formato Markdown con líneas en blanco entre párrafos
5. Usar español conciso y claro
6. **Debe generar la salida en español**
7. Formar un resumen completo del contenido del podcast

Por favor, organiza en un resumen estructurado del podcast:`,
        fr: `Veuillez intégrer les résumés segmentés suivants en un résumé complet et cohérent du podcast :

Exigences :
1. Supprimer le contenu dupliqué et maintenir une logique claire
2. Réorganiser le contenu par thèmes ou ordre chronologique
3. Chaque paragraphe doit être séparé par une ligne vide (double saut de ligne)
4. S'assurer que la sortie soit en format Markdown avec des lignes vides entre les paragraphes
5. Utiliser un français concis et clair
6. **Doit générer la sortie en français**
7. Former un résumé complet du contenu du podcast

Veuillez organiser en un résumé structuré du podcast :`,
        de: `Bitte integrieren Sie die folgenden segmentierten Zusammenfassungen in eine vollständige, kohärente Podcast-Zusammenfassung:

Anforderungen:
1. Doppelte Inhalte entfernen und klare Logik beibehalten
2. Inhalte nach Themen oder chronologischer Reihenfolge neu organisieren
3. Jeder Absatz muss durch eine Leerzeile getrennt sein (doppelter Zeilenumbruch)
4. Sicherstellen, dass die Ausgabe im Klartext-Absatzformat mit Leerzeilen zwischen Absätzen ist, ohne Überschriften, Listen oder andere Markdown-Elemente
5. Prägnantes und klares Deutsch verwenden
6. **Muss die Ausgabe auf Deutsch generieren**
7. Eine vollständige Podcast-Inhaltszusammenfassung bilden

Bitte organisieren Sie als strukturierte Podcast-Zusammenfassung:`,

        vi: `Vui lòng tích hợp các bản tóm tắt phân đoạn sau thành một bản tóm tắt podcast hoàn chỉnh và mạch lạc:

Yêu cầu:
1. Loại bỏ nội dung trùng lặp và duy trì logic rõ ràng
2. Tổ chức lại nội dung theo chủ đề hoặc thứ tự thời gian
3. Mỗi đoạn văn phải được phân cách bằng một dòng trống (dòng xuống dòng kép)
4. Đảm bảo đầu ra ở định dạng đoạn văn thuần túy với dòng trống giữa các đoạn văn, không có tiêu đề, danh sách hoặc các phần tử Markdown khác
5. Sử dụng tiếng Việt súc tích và rõ ràng
6. **Phải tạo đầu ra bằng tiếng Việt**
7. Tạo thành một bản tóm tắt nội dung podcast hoàn chỉnh
8. **Phải loại bỏ nghiêm ngặt quảng cáo, nội dung tài trợ, thông tin sản xuất, thông tin meta của podcast và tất cả các nội dung không có giá trị khác**

Vui lòng tổ chức thành bản tóm tắt podcast có cấu trúc:`
    };
    
    return prompts[outputLanguage] || prompts.en;
}

/**
 * Generate final integrated summary
 */
async function generateFinalSummary(combinedSummary, outputLanguage) {
    const systemPrompt = getFinalSummaryPrompt(outputLanguage);

    const combined = `${systemPrompt}\n\n${combinedSummary}`;
    const finalSummary = (await generateWithGemini(combined)).trim();
    return ensureMarkdownParagraphs(finalSummary);
}

/**
 * Format single text chunk (no chunk check, avoid recursion)
 */
async function formatSingleChunk(chunkText, transcriptLanguage = 'zh') {
    try {
        let prompt;
        if (transcriptLanguage === 'zh') {
            prompt = `Please intelligently optimize and format the following audio transcription text, requirements:

**Content Optimization (Accuracy First):**
1. **Error Correction**: Transcription errors, typos, homophone confusions, brand names/proper noun transliteration errors
2. **Expression Enhancement**: Moderately improve grammar, complete incomplete sentences, preserve original meaning and language unchanged
3. **Speech Processing**: Keep natural filler words (um, ah, like), remove excessive repetitions, add appropriate punctuation

**Segmentation Rules (By Priority):**
1. **Mandatory Segmentation Boundaries**:
   - Commercial content transitions: ads→main content, different brand switches
   - Program segment transitions: opening→main content→ending
   - Speaker changes: host↔guest, question-answer boundaries
2. **Topic Transition Segmentation**:
   - Content types: technical details→business achievements→data statistics→industry challenges→future outlook
   - Perspective shifts: product introduction→company development→environmental impact→solutions
   - Timeline: past experiences→current achievements→future plans
3. **Length Control**: Single paragraph no more than 200 words, long content must be segmented by complete thoughts

**Format Requirements**: Markdown format, double line breaks between paragraphs, maintain natural conversational flow

**Important Reminder**: Do not add extra separators (like ---) or excessive blank lines, use only standard double line breaks between paragraphs

**Core Principle**: Optimize readability while preserving original meaning, segment long monologues by topic transitions

**Context Handling**: If there is [Continued from previous: ...] marker, use context to understand complete meaning, but do not include marker in output, do not repeat context content, only output new content part

Original transcription text:
${chunkText}`;
        } else if (transcriptLanguage === 'vi') {
            prompt = `Hãy tối ưu hóa và định dạng thông minh văn bản ghi chép âm thanh sau đây với các yêu cầu:

**Tối ưu hóa nội dung (Ưu tiên tính chính xác):**
1. **Sửa lỗi**: Lỗi ghi chép, lỗi chính tả, nhầm lẫn từ đồng âm, lỗi phiên âm tên thương hiệu/danh từ riêng
2. **Cải thiện diễn đạt**: Cải thiện ngữ pháp vừa phải, hoàn thiện câu chưa đầy đủ, giữ nguyên ý nghĩa và ngôn ngữ gốc
3. **Xử lý ngôn ngữ nói**: Giữ lại các từ đệm tự nhiên (ừm, à, ấy), xóa bỏ lặp lại quá mức, thêm dấu câu phù hợp

**Quy tắc phân đoạn (theo thứ tự ưu tiên):**
1. **Ranh giới phân đoạn bắt buộc**:
   - Chuyển đổi nội dung thương mại: quảng cáo→nội dung chính, chuyển đổi thương hiệu khác nhau
   - Chuyển đổi phân đoạn chương trình: mở đầu→nội dung chính→kết thúc
   - Thay đổi người nói: người dẫn chương trình↔khách mời, ranh giới hỏi đáp
2. **Phân đoạn theo chuyển đổi chủ đề**:
   - Loại nội dung: chi tiết kỹ thuật→thành tựu kinh doanh→thống kê dữ liệu→thách thức ngành→triển vọng tương lai
   - Góc độ thảo luận: giới thiệu sản phẩm→phát triển công ty→tác động môi trường→giải pháp
   - Dòng thời gian: kinh nghiệm quá khứ→thành tựu hiện tại→kế hoạch tương lai
3. **Kiểm soát độ dài**: Mỗi đoạn không quá 200 từ, nội dung dài phải phân đoạn theo ý tưởng hoàn chỉnh

**Yêu cầu định dạng**: Định dạng Markdown, phân cách đoạn bằng dòng trống kép, duy trì tính tự nhiên của cuộc trò chuyện

**Lưu ý quan trọng**: Không thêm dấu phân cách bổ sung (như ---) hoặc dòng trống thừa, chỉ cần phân cách đoạn bằng dòng trống kép tiêu chuẩn

**Nguyên tắc cốt lõi**: Tối ưu hóa khả năng đọc hiểu đồng thời giữ nguyên ý nghĩa gốc, phân đoạn bài thuyết trình dài theo chuyển đổi chủ đề

**Xử lý ngữ cảnh**: Nếu có dấu [Tiếp theo: ...], sử dụng ngữ cảnh để hiểu ý nghĩa hoàn chỉnh, nhưng không bao gồm dấu trong đầu ra, không lặp lại nội dung ngữ cảnh, chỉ xuất phần nội dung mới

Văn bản ghi chép gốc:
${chunkText}`;
        } else {
            prompt = `Please intelligently optimize and format the following audio transcript text:

**Content Optimization (Accuracy First):**
1. **Error Correction**: Transcription errors, typos, homophone confusions, brand names/proper noun errors
2. **Expression Enhancement**: Moderate grammar improvement, complete incomplete sentences, preserve original meaning and language
3. **Speech Processing**: Keep natural filler words (um, ah, like, you know), remove excessive repetitions, add appropriate punctuation

**Segmentation Rules (By Priority):**
1. **Mandatory Segmentation Boundaries**:
   - Commercial content transitions: ads→main content, brand switching
   - Program segment transitions: opening→main content→ending
   - Speaker changes: host↔guest, question-answer boundaries
2. **Topic Transition Segmentation**:
   - Content types: technical details→business achievements→data statistics→industry challenges→future outlook
   - Perspective shifts: product introduction→company development→environmental impact→solutions
   - Timeline: past experiences→current achievements→future plans
3. **Length Control**: Single paragraphs should not exceed 300 words, long content must be segmented by complete thoughts

**Format Requirements**: Markdown format, double line breaks between paragraphs, maintain natural conversational flow

**Important Reminder**: Do not add extra separators (like ---) or excessive blank lines, use only standard double line breaks between paragraphs

**Core Principle**: Optimize readability while preserving original meaning, segment long monologues by topic transitions

**Context Handling**: If [Context continued: ...] markers exist, use context to understand complete meaning but do not include markers in output, do not repeat context content, only output new content parts

Original transcript text:
${chunkText}`;
        }

        const optimizedText = (await generateWithGemini(prompt)).trim();
        return ensureMarkdownParagraphs(optimizedText);
        
    } catch (error) {
        console.error('❌ Single chunk text optimization failed:', error.message);
        return applyBasicFormatting(chunkText); // Use basic formatting on failure
    }
}

/**
 * Detect the actual language of the transcription text to select appropriate optimization prompt
 * @param {string} transcript - Transcription text
 * @param {string} audioLanguage - User-specified audio language
 * @returns {string} - Detected language code
 */
function detectTranscriptLanguage(transcript, audioLanguage) {
    // If user explicitly specified audio language, use it directly
    if (audioLanguage && audioLanguage !== 'auto') {
        return audioLanguage;
    }
    
    // Simple language detection logic
    const text = transcript.substring(0, 1000); // Take first 1000 characters for detection
    
    // Detect Chinese character ratio
    const chineseChars = text.match(/[\u4e00-\u9fff]/g) || [];
    const chineseRatio = chineseChars.length / text.length;
    
    // Detect Latin character ratio (including English, Spanish, French, German, etc.)
    const latinChars = text.match(/[a-zA-ZÀ-ÿ]/g) || [];
    const latinRatio = latinChars.length / text.length;
    
    // Detect Japanese characters
    const japaneseChars = text.match(/[\u3040-\u309f\u30a0-\u30ff]/g) || [];
    const japaneseRatio = japaneseChars.length / text.length;
    
    // Detect Korean characters
    const koreanChars = text.match(/[\uac00-\ud7af]/g) || [];
    const koreanRatio = koreanChars.length / text.length;
    
    // Detect Cyrillic characters
    const cyrillicChars = text.match(/[\u0400-\u04ff]/g) || [];
    const cyrillicRatio = cyrillicChars.length / text.length;
    
    // Detect Vietnamese characters - More comprehensive Vietnamese character range
    const vietnameseChars = text.match(/[\u00c0-\u024f\u1e00-\u1eff\u0100-\u017f\u0180-\u024f\u1ea0-\u1ef9]/g) || [];
    const vietnameseRatio = vietnameseChars.length / text.length;
    
    // Determine language based on character ratios
    if (chineseRatio > 0.3) {
        console.log(`🔍 Detected Chinese content, using Chinese optimization prompt (Chinese character ratio: ${(chineseRatio * 100).toFixed(1)}%)`);
        return 'zh';
    } else if (vietnameseRatio > 0.15) {
        console.log(`🔍 Detected Vietnamese content, using Vietnamese optimization prompt (Vietnamese character ratio: ${(vietnameseRatio * 100).toFixed(1)}%)`);
        return 'vi';
    } else if (japaneseRatio > 0.1) {
        console.log(`🔍 Detected Japanese content, using English optimization prompt (Japanese character ratio: ${(japaneseRatio * 100).toFixed(1)}%)`);
        return 'en';
    } else if (koreanRatio > 0.1) {
        console.log(`🔍 Detected Korean content, using English optimization prompt (Korean character ratio: ${(koreanRatio * 100).toFixed(1)}%)`);
        return 'en';
    } else if (cyrillicRatio > 0.3) {
        console.log(`🔍 Detected Russian content, using English optimization prompt (Cyrillic character ratio: ${(cyrillicRatio * 100).toFixed(1)}%)`);
        return 'en';
    } else if (latinRatio > 0.5) {
        console.log(`🔍 Detected Latin character content (English/Spanish/French etc.), using English optimization prompt (Latin character ratio: ${(latinRatio * 100).toFixed(1)}%)`);
        return 'en';
    } else {
        // Default to English prompt, but do not change transcription content language
        console.log(`🔍 Language detection uncertain, defaulting to English optimization prompt`);
        return 'en';
    }
}

/**
 * Ensure text paragraph format is correct, add necessary blank lines
 * @param {string} text - Text to format
 * @returns {string} - Formatted text
 */
function ensureMarkdownParagraphs(text) {
    if (!text) return text;
    
    let formatted = text;
    
    // Step 1: Standardize line breaks
    formatted = formatted.replace(/\r\n/g, '\n'); // Unify line breaks
    
    // Step 2: Ensure correct paragraph separation after Markdown elements
    // Ensure double line break after headings
    formatted = formatted.replace(/(^#{1,6}\s+.*)\n([^\n#])/gm, '$1\n\n$2');
    
    // Ensure paragraph separation after list items
    formatted = formatted.replace(/(\n[-*+]\s+.*)\n([^\n\-*+\s])/g, '$1\n\n$2');
    
    // Ensure paragraph separation after quote blocks
    formatted = formatted.replace(/(\n>.*)\n([^\n>])/g, '$1\n\n$2');
    
    // Step 3: Clean format
    // Remove leading/trailing spaces from lines
    const lines = formatted.split('\n');
    const cleanedLines = lines.map(line => line.trim());
    formatted = cleanedLines.join('\n');
    
    // Standardize paragraph spacing: Retain at most double line breaks
    formatted = formatted.replace(/\n{3,}/g, '\n\n');
    
    // Remove leading and trailing blank lines
    formatted = formatted.replace(/^\n+/, '').replace(/\n+$/, '');
    
    return formatted;
}

/**
 * Intelligently split extra-long text chunks, avoid splitting in the middle of sentences
 */
function smartSplitLongChunk(text, maxCharsPerChunk) {
    const chunks = [];
    let currentPos = 0;
    
    while (currentPos < text.length) {
        let endPos = Math.min(currentPos + maxCharsPerChunk, text.length);
        
        // If not the last chunk, find safe split point
        if (endPos < text.length) {
            // Prioritize splitting at sentence boundaries
            const sentenceEnd = text.lastIndexOf('.', endPos);
            const questionEnd = text.lastIndexOf('?', endPos);
            const exclamationEnd = text.lastIndexOf('!', endPos);
            const chinesePeriod = text.lastIndexOf('。', endPos);
            const chineseQuestion = text.lastIndexOf('？', endPos);
            const chineseExclamation = text.lastIndexOf('！', endPos);
            
            const sentenceBoundary = Math.max(sentenceEnd, questionEnd, exclamationEnd, 
                                            chinesePeriod, chineseQuestion, chineseExclamation);
            
            if (sentenceBoundary > currentPos + maxCharsPerChunk * 0.7) {
                endPos = sentenceBoundary + 1;
            } else {
                // Split at word boundaries (spaces)
                const spaceBoundary = text.lastIndexOf(' ', endPos);
                if (spaceBoundary > currentPos + maxCharsPerChunk * 0.8) {
                    endPos = spaceBoundary;
                }
                // If no good split point found, keep original endPos (rare case)
            }
        }
        
        chunks.push(text.substring(currentPos, endPos).trim());
        currentPos = endPos;
    }
    
    return chunks.filter(chunk => chunk.length > 0);
}

/**
 * Detect duplicate content between two texts
 */
function findOverlapBetweenTexts(text1, text2) {
    let overlap = '';
    const maxLength = Math.min(text1.length, text2.length);
    
    // Check from longest possible duplicate, gradually reduce length
    for (let length = maxLength; length >= 20; length--) {
        const suffix = text1.slice(-length);
        const prefix = text2.slice(0, length);
        
        if (suffix === prefix) {
            // After finding duplicate, find safe cut point
            const safeCutPoint = findSafeCutPoint(prefix);
            if (safeCutPoint > 20) { // Ensure sufficient length of duplicate
                overlap = prefix.slice(0, safeCutPoint);
            } else {
                overlap = suffix; // If no safe cut point, use original logic
            }
            break;
        }
    }
    
    return overlap;
}

/**
 * Find safe text cut point, avoid cutting in the middle of sentences
 */
function findSafeCutPoint(text) {
    // Priority: Paragraph boundaries > Sentence boundaries > Phrase boundaries
    
    // 1. Find position before paragraph separator
    const paragraphMatch = text.lastIndexOf('\n\n');
    if (paragraphMatch > 0) {
        return paragraphMatch + 2; // Include paragraph separator
    }
    
    // 2. Find sentence boundaries (Chinese and English punctuation)
    const sentenceEndings = /[。！？\.!?]\s*/g;
    let lastSentenceEnd = -1;
    let match;
    while ((match = sentenceEndings.exec(text)) !== null) {
        lastSentenceEnd = match.index + match[0].length;
    }
    if (lastSentenceEnd > 20) {
        return lastSentenceEnd;
    }
    
    // 3. Find phrase boundaries (commas, semicolons, etc.)
    const phraseEndings = /[，；,;]\s*/g;
    let lastPhraseEnd = -1;
    while ((match = phraseEndings.exec(text)) !== null) {
        lastPhraseEnd = match.index + match[0].length;
    }
    if (lastPhraseEnd > 20) {
        return lastPhraseEnd;
    }
    
    // 4. If none found, return original length (use original logic)
    return text.length;
}

/**
 * Apply basic formatting (fallback when AI optimization fails)
 * @param {string} text - Text to format
 * @returns {string} - Basic formatted text
 */
function applyBasicFormatting(text) {
    if (!text || text.trim().length === 0) {
        return text;
    }
    
    console.log(`📝 Applying basic formatting: ${text.length} characters`);
    
    // Split by sentences (support Chinese and English punctuation)
    const sentences = text.split(/([。！？\.!?]+\s*)/).filter(s => s.trim());
    const paragraphs = [];
    let currentParagraph = '';
    const maxParagraphLength = 200; // Max characters per paragraph
    
    for (let i = 0; i < sentences.length; i += 2) {
        const sentence = sentences[i] + (sentences[i + 1] || '');
        const testParagraph = currentParagraph + sentence;
        
        if (testParagraph.length > maxParagraphLength && currentParagraph) {
            // Current paragraph is long enough, start new paragraph
            paragraphs.push(currentParagraph.trim());
            currentParagraph = sentence;
        } else {
            currentParagraph = testParagraph;
        }
    }
    
    // Add last paragraph
    if (currentParagraph.trim()) {
        paragraphs.push(currentParagraph.trim());
    }
    
    // Join paragraphs with double line breaks
    const formatted = paragraphs.join('\n\n');
    
    // Apply Markdown paragraph formatting
    const result = ensureMarkdownParagraphs(formatted);
    
    console.log(`✅ Basic formatting complete: ${text.length} → ${result.length} characters, ${paragraphs.length} paragraphs`);
    
    return result;
}

/**
 * Process extra-long transcription text in chunks
 */
async function formatLongTranscriptInChunks(rawTranscript, transcriptLanguage, maxCharsPerChunk) {
    try {
        // Intelligent chunking: Ensure not splitting in middle of sentences, maintain context integrity
        let chunks = [];
        
        // Use more intelligent sentence splitting, support Chinese and English punctuation
        const sentences = rawTranscript.split(/([。！？\.!?]+\s*)/).filter(s => s.trim());
        let currentChunk = '';
        
        for (let i = 0; i < sentences.length; i += 2) {
            const sentence = sentences[i] + (sentences[i + 1] || '');
            const testChunk = currentChunk + sentence;
            
            if (testChunk.length > maxCharsPerChunk && currentChunk) {
                chunks.push(currentChunk.trim());
                currentChunk = sentence;
            } else {
                currentChunk = testChunk;
            }
        }
        
        if (currentChunk.trim()) {
            chunks.push(currentChunk.trim());
        }
        
        // For still overlong chunks, use safer splitting method
        const finalChunks = [];
        for (const chunk of chunks) {
            if (chunk.length <= maxCharsPerChunk) {
                finalChunks.push(chunk);
            } else {
                // Find safe split points (spaces, punctuation)
                const safeChunks = smartSplitLongChunk(chunk, maxCharsPerChunk);
                finalChunks.push(...safeChunks);
            }
        }
        
        chunks = finalChunks;
        
        console.log(`📊 Text divided into ${chunks.length} chunks for processing`);
        
        const optimizedChunks = [];
        for (let i = 0; i < chunks.length; i++) {
            console.log(`🔄 Processing chunk ${i + 1}/${chunks.length} (${chunks[i].length} characters)`);
            
            try {
                // Add previous context for non-first chunks to avoid broken sentences
                let chunkWithContext = chunks[i];
                let contextMarker = '';
                if (i > 0) {
                    // Take last 100 characters of previous chunk as context
                    const prevContext = chunks[i - 1].slice(-100);
                    
                    // Use corresponding context marker based on language
                    if (transcriptLanguage === 'zh') {
                        contextMarker = `[Continued from previous: ${prevContext}]`;
                    } else {
                        contextMarker = `[Context continued: ${prevContext}]`;
                    }
                    
                    chunkWithContext = `${contextMarker}\n\n${chunks[i]}`;
                    console.log(`📎 Chunk ${i + 1} added context (${prevContext.length} characters)`);
                }
                
                // Call optimization function
                let optimizedChunk = await formatSingleChunk(chunkWithContext, transcriptLanguage);
                
                // If context added, remove context marker part
                if (i > 0) {
                    // Remove Chinese or English context marker
                    optimizedChunk = optimizedChunk.replace(/^\[(Continued from previous|Context continued)：?:?.*?\]\s*/s, '');
                }
                
                optimizedChunks.push(optimizedChunk);
                
                // Add delay to avoid API limits
                if (i < chunks.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            } catch (chunkError) {
                console.warn(`⚠️ Chunk ${i + 1} optimization failed, using original text: ${chunkError.message}`);
                // Apply basic formatting instead of using original text directly
                const basicFormatted = applyBasicFormatting(chunks[i]);
                optimizedChunks.push(basicFormatted);
            }
        }
        
        // Intelligent deduplication: Detect duplicate content between adjacent chunks
        const deduplicatedChunks = [];
        for (let i = 0; i < optimizedChunks.length; i++) {
            let currentChunk = optimizedChunks[i];
            
            if (i > 0 && deduplicatedChunks.length > 0) {
                // Check if start of current chunk duplicates end of previous chunk
                const prevChunk = deduplicatedChunks[deduplicatedChunks.length - 1];
                const prevEnd = prevChunk.slice(-200); // Take last 200 characters of previous chunk
                const currentStart = currentChunk.slice(0, 200); // Take first 200 characters of current chunk
                
                // Find duplicate sentences or segments
                const overlapMatch = findOverlapBetweenTexts(prevEnd, currentStart);
                if (overlapMatch.length > 20) { // If duplicate exceeds 20 characters
                    console.log(`🔍 Detected duplicate content, auto-deduplicating: ${overlapMatch.length} characters`);
                    currentChunk = currentChunk.substring(overlapMatch.length).trim(); // Remove leading spaces
                    
                    // If after deduplication text is empty or too short, skip this chunk
                    if (currentChunk.length < 10) {
                        continue;
                    }
                }
            }
            
            if (currentChunk.trim()) {
                deduplicatedChunks.push(currentChunk);
            }
        }
        
        const combinedText = deduplicatedChunks.join('\n\n');
        const result = ensureMarkdownParagraphs(combinedText);
        console.log(`✅ Chunked optimization complete: ${rawTranscript.length} → ${result.length} characters`);
        
        return result;
        
    } catch (error) {
        console.error('❌ Chunked optimization failed:', error.message);
        return applyBasicFormatting(rawTranscript);
    }
}

/**
 * Translate transcription content
 * @param {string} transcript - Original transcription content
 * @param {string} sourceLanguage - Source language
 * @param {string} targetLanguage - Target language
 * @returns {Promise<string>} - Translated content
 */
async function translateTranscript(transcript, sourceLanguage, targetLanguage) {
    try {
        console.log(`🌍 Translating transcription content (${sourceLanguage} → ${targetLanguage})...`);
        
        // Language mapping
        const languageNames = {
            zh: 'Chinese',
            en: 'English',
            es: 'Spanish',
            fr: 'French',
            de: 'German',
            vi: 'Vietnamese'
        };
        
        const sourceName = languageNames[sourceLanguage] || sourceLanguage;
        const targetName = languageNames[targetLanguage] || targetLanguage;
        
        // Intelligently handle texts of different lengths
        const maxCharsForDirectTranslation = 6000;
        
        if (transcript.length <= maxCharsForDirectTranslation) {
            // For medium-length text, translate directly
            return await translateDirect(transcript, sourceName, targetName);
        } else {
            // For long text, use chunked translation strategy
            return await translateInChunks(transcript, sourceName, targetName);
        }
        
    } catch (error) {
        console.error('❌ Translation failed:', error.message);
        throw error;
    }
}

/**
 * Direct translation (for medium-length text)
 */
async function translateDirect(transcript, sourceName, targetName) {
    const prompt = `You are a professional podcast content translation expert. Please translate the following ${sourceName} podcast transcription content into ${targetName}:

Translation requirements:
1. Maintain the original language style and expression habits
2. Accurately convey the original meaning and context
3. Maintain paragraph structure and format
4. For technical terms and proper names, use standard translation conventions
5. Keep the language natural and fluent

Please output the translation result directly, without adding extra explanations.

Original content:
${transcript}`;

    const translated = (await generateWithGemini(prompt)).trim();
    return translated;
}

/**
 * Chunked translation (for long text)
 */
async function translateInChunks(transcript, sourceName, targetName) {
    console.log(`📄 Text too long (${transcript.length} characters), using intelligent chunked translation strategy`);
    
    // Intelligently chunk text by paragraphs and sentences
    const chunkSize = 3500; // Conservative chunk size
    const chunks = smartSplitLongChunk(transcript, chunkSize);
    
    console.log(`📊 Text divided into ${chunks.length} chunks for translation`);
    
    const translatedChunks = [];
    
    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        console.log(`🔄 Translating chunk ${i + 1}/${chunks.length} (${chunk.length} characters)`);
        
        try {
            const translatedChunk = await translateDirect(chunk, sourceName, targetName);
            translatedChunks.push(translatedChunk);
            
            // Add delay to avoid API limits
            if (i < chunks.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        } catch (error) {
            console.error(`❌ Translating chunk ${i + 1} failed:`, error.message);
            // If translation fails, keep original
            translatedChunks.push(chunk);
        }
    }
    
    const finalTranslation = translatedChunks.join('\n\n');
    console.log(`✅ Intelligent chunked translation complete: ${transcript.length} → ${finalTranslation.length} characters`);
    
    return finalTranslation;
}

/**
 * Detect if language needs translation
 * @param {string} detectedLanguage - Language detected by Whisper
 * @param {string} targetLanguage - User-selected output language
 * @returns {boolean} - Whether translation is needed
 */
function needsTranslation(detectedLanguage, targetLanguage) {
    // Standardize language codes
    const normalizeLanguage = (lang) => {
        if (!lang) return 'unknown';
        const langMap = {
            'en': 'en',
            'english': 'en',
            'zh': 'zh',
            'chinese': 'zh',
            'zh-cn': 'zh',
            'zh-hans': 'zh',
            'es': 'es',
            'spanish': 'es',
            'fr': 'fr',
            'french': 'fr',
            'de': 'de',
            'german': 'de',
            'vi': 'vi',
            'vietnamese': 'vi',
            'vi-vn': 'vi'
        };
        return langMap[lang.toLowerCase()] || lang.toLowerCase();
    };
    
    const normalizedDetected = normalizeLanguage(detectedLanguage);
    const normalizedTarget = normalizeLanguage(targetLanguage);
    
    return normalizedDetected !== normalizedTarget && normalizedDetected !== 'unknown';
}

module.exports = {
    processAudioWithOpenAI,
    transcribeAudio,
    transcribeAudioLocal,
    transcribeMultipleAudios,
    formatTranscriptText,
    formatSummaryAsMarkdown,
    formatTranslationAsMarkdown,
    optimizeTranscriptContinuity,
    generateSummary,
    translateTranscript,
    needsTranslation
};
