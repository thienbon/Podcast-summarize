// Cấu hình nội dung đa ngôn ngữ
const translations = {
    en: {
        title: "Podcast Transcriber",
        subtitle: "Just provide a podcast audio link to get high-quality transcription and AI-powered summary",
        urlLabel: "Podcast Audio Link",
        urlHelper: "Supports Apple Podcasts, RSS feeds, Xiaoyuzhou, and direct audio links",
        operationLabel: "Operation Type",
        option1Title: "Transcribe & Summarize",
        option1Desc: "Get transcription and AI summary",
        option2Title: "Transcribe Only",
        option2Desc: "Get transcription text only",
        audioLangLabel: "Audio Language",
        outputLangLabel: "Summary Language",
        autoDetect: "Auto Detect",
        chineseOption: "Chinese",
        englishOption: "English",
        submitText: "🚀 Start Processing",
        resultsTitle: "Results",
        transcriptTitle: "Transcript",
        summaryTitle: "AI Summary",
        translationTitle: "Translation",
        loadingText: "Processing your podcast...",
        errorText: "An error occurred during processing",
        estimatedTime: "Estimated 3-8 minutes...",
        processingTips: "Processing, please wait patiently:",
        tipKeepOpen: "Keep this page open",
        tipLargeFile: "Large files require more processing time",
        tipAutoShow: "Results will display automatically when complete",
        stepDownload: "Download audio file",
        stepTranscribe: "AI transcription in progress...",
        stepSummarize: "Generate smart summary",
        processingComplete: "Processing complete!",
        remainingTime: "Estimated",
        minutes: "minutes remaining",
        almostDone: "Almost done...",
        langFlag: "🇺🇸",
        langText: "English"
    },
    vi: {
        title: "Podcast Trích xuất",
        subtitle: "Chỉ cần cung cấp liên kết âm thanh podcast để có được bản ghi chép văn bản chất lượng cao và tóm tắt thông minh AI",
        urlLabel: "Liên kết âm thanh Podcast",
        urlHelper: "Hỗ trợ Apple Podcasts, RSS feeds, Xiaoyuzhou và liên kết âm thanh trực tiếp",
        operationLabel: "Loại hoạt động",
        option1Title: "Ghi chép & Tóm tắt",
        option1Desc: "Nhận bản ghi chép và tóm tắt AI",
        option2Title: "Chỉ ghi chép",
        option2Desc: "Chỉ nhận văn bản ghi chép",
        audioLangLabel: "Ngôn ngữ âm thanh",
        outputLangLabel: "Ngôn ngữ tóm tắt",
        autoDetect: "Tự động phát hiện",
        chineseOption: "Tiếng Trung",
        englishOption: "English",
        submitText: "🚀 Bắt đầu xử lý",
        resultsTitle: "Kết quả",
        transcriptTitle: "Bản ghi chép",
        summaryTitle: "Tóm tắt AI",
        translationTitle: "Bản dịch",
        loadingText: "Đang xử lý podcast của bạn...",
        errorText: "Đã xảy ra lỗi trong quá trình xử lý",
        estimatedTime: "Ước tính 3-8 phút...",
        processingTips: "Đang xử lý, vui lòng chờ đợi:",
        tipKeepOpen: "Giữ trang này mở",
        tipLargeFile: "Tệp lớn cần thời gian xử lý lâu hơn",
        tipAutoShow: "Kết quả sẽ hiển thị tự động khi hoàn thành",
        stepDownload: "Tải xuống tệp âm thanh",
        stepTranscribe: "AI đang ghi chép...",
        stepSummarize: "Tạo tóm tắt thông minh",
        processingComplete: "Xử lý hoàn tất!",
        remainingTime: "Ước tính còn",
        minutes: "phút",
        almostDone: "Sắp hoàn thành...",
        langFlag: "🇻🇳",
        langText: "Tiếng Việt"
    }
};

// Phát hiện cài đặt ngôn ngữ trình duyệt
function detectBrowserLanguage() {
    // Thử lấy lựa chọn trước đó của người dùng từ localStorage
    const savedLang = localStorage.getItem('podcast-transcriber-language');
    if (savedLang && (savedLang === 'vi' || savedLang === 'en')) {
        return savedLang;
    }
    
    // Phát hiện ngôn ngữ trình duyệt
    const browserLang = navigator.language || navigator.userLanguage || 'en';
    
    // Nếu là tiếng Việt, trả về tiếng Việt
    if (browserLang.toLowerCase().startsWith('vi')) {
        return 'vi';
    }
    
    // Mặc định trả về tiếng Anh
    return 'en';
}

// Trạng thái ngôn ngữ hiện tại - Tự động phát hiện theo ngôn ngữ trình duyệt
let currentLang = detectBrowserLanguage();

// Chức năng chuyển đổi ngôn ngữ
function toggleLanguage() {
    // Chuyển đổi vòng lặp: vi -> en -> vi
    if (currentLang === 'vi') {
        currentLang = 'en';
    } else {
        currentLang = 'vi';
    }
    
    // Lưu lựa chọn ngôn ngữ của người dùng
    localStorage.setItem('podcast-transcriber-language', currentLang);
    
    updateUI();
    updateLanguageToggle();
    
    // Cập nhật thuộc tính HTML lang
    if (currentLang === 'vi') {
        document.documentElement.lang = 'vi-VN';
    } else {
        document.documentElement.lang = 'en';
    }
    
    // Khởi tạo lại hiệu ứng tiêu đề khi chuyển ngôn ngữ
    setTimeout(() => {
        initializeTitleAnimation();
    }, 100);
}

// Khởi tạo hiệu ứng tiêu đề
function initializeTitleAnimation() {
    const titleTexts = {
        vi: 'SMOOTH PODCASTINATOR!',
        en: 'SMOOTH PODCASTINATOR!'
    };
    
    const titleText = titleTexts[currentLang] || titleTexts['en'];
    createGradualSpacingAnimation(titleText, 'animated-title');
    
    // Thêm sự kiện click để khởi động lại hiệu ứng
    const animatedTitle = document.getElementById('animated-title');
    if (animatedTitle) {
        animatedTitle.addEventListener('click', () => {
            // Xóa hiệu ứng hiện tại
            const chars = animatedTitle.querySelectorAll('.gradual-spacing-char');
            chars.forEach(char => {
                char.classList.remove('animate');
            });
            
            // Khởi động lại hiệu ứng sau một chút
            setTimeout(() => {
                initializeTitleAnimation();
            }, 50);
        });
        
        // Thêm cursor pointer để người dùng biết có thể click
        animatedTitle.style.cursor = 'pointer';
        
        // Tự động lặp lại hiệu ứng sau khi hoàn thành
        scheduleNextAnimation(animatedTitle, titleText);
    }
}

// Lên lịch cho hiệu ứng tiếp theo
function scheduleNextAnimation(animatedTitle, titleText) {
    // Tính toán thời gian hoàn thành hiệu ứng (số ký tự * 80ms + thời gian hiệu ứng)
    const textLength = titleText.length;
    const animationDuration = textLength * 80 + 3500; // 80ms per character + 2s for effect duration
    
    // Lên lịch cho hiệu ứng tiếp theo
    currentAnimationSchedule = setTimeout(() => {
        // Kiểm tra xem element vẫn còn tồn tại
        if (document.getElementById('animated-title') === animatedTitle) {
            // Xóa hiệu ứng hiện tại
            const chars = animatedTitle.querySelectorAll('.gradual-spacing-char');
            chars.forEach(char => {
                char.classList.remove('animate');
            });
            
            // Khởi động lại hiệu ứng
            setTimeout(() => {
                createGradualSpacingAnimation(titleText, 'animated-title');
                // Lên lịch cho lần tiếp theo
                scheduleNextAnimation(animatedTitle, titleText);
            }, 100);
        }
    }, animationDuration);
}

let currentAnimationSchedule = null;

function updateUI() {
    const texts = translations[currentLang];
    
    if (currentAnimationSchedule) {
        clearTimeout(currentAnimationSchedule);
        currentAnimationSchedule = null;
    }
    
    // Cập nhật tiêu đề với hiệu ứng
    initializeTitleAnimation();
    
    // Cập nhật tất cả các phần tử văn bản
    Object.keys(texts).forEach(key => {
        const element = document.getElementById(key);
        if (element) {
            if (key === 'autoDetect' || key === 'chineseOption' || key === 'englishOption') {
                element.textContent = texts[key];
            } else {
                element.textContent = texts[key];
            }
        }
    });
    
    // Cập nhật placeholder
    const urlInput = document.getElementById('podcastUrl');
    if (currentLang === 'vi') {
        urlInput.placeholder = 'https://example.com/podcast/episode';
    } else {
        urlInput.placeholder = 'https://example.com/podcast/example';
    }
    
    // Cập nhật các phần tử văn bản trang tiến trình
    const progressElements = {
        'stepDownloadText': 'stepDownload',
        'stepTranscribeText': 'stepTranscribe', 
        'stepSummarizeText': 'stepSummarize',
        'processingTipsText': 'processingTips',
        'tipLargeFileText': 'tipLargeFile',
        'tipKeepOpenText': 'tipKeepOpen',
        'tipAutoShowText': 'tipAutoShow'
    };
    
    Object.keys(progressElements).forEach(elementId => {
        const element = document.getElementById(elementId);
        const textKey = progressElements[elementId];
        if (element && texts[textKey]) {
            element.textContent = texts[textKey];
        }
    });
    
    // Thanh tiến trình hiện được quản lý thống nhất bởi hệ thống thanh tiến trình thông minh, không cần cập nhật ở đây
    
    // Nếu có nút tải xuống hiển thị, tạo lại để cập nhật ngôn ngữ
    const downloadSection = document.getElementById('downloadSection');
    if (downloadSection && !downloadSection.classList.contains('hidden')) {
        // Lấy dữ liệu savedFiles hiện tại và tạo lại nút tải xuống
        updateDownloadButtonsLanguage();
    }
    

}

// Xử lý gửi biểu mẫu
async function processPodcast(event) {
    event.preventDefault();
    
    const form = event.target;
    const formData = new FormData(form);
    
    // Tạo ID phiên duy nhất
    const sessionId = 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    
    const urlValue = formData.get('podcastUrl') || document.getElementById('podcastUrl').value;
    const selectedFile = document.getElementById('localFileInput')?.files?.[0] || null;
    const operation = formData.get('operation');
    const audioLanguage = document.getElementById('audioLanguage').value;
    const outputLanguage = document.getElementById('outputLanguage').value;
    const data = { url: urlValue, operation, audioLanguage, outputLanguage, sessionId };

    // Require either a URL or a file
    if (!selectedFile && (!urlValue || !urlValue.trim())) {
        showError('Please provide a podcast URL or choose a local file');
        return;
    }
    
    console.log('Processing podcast with data:', data);
    
    // Hiển thị vùng kết quả và trạng thái tải
    showResults();
    showLoadingWithProgress();
    
    // Thiết lập kết nối SSE để nhận cập nhật tiến trình
    let eventSource = null;
    try {
        eventSource = new EventSource(`/api/progress/${sessionId}`);
        setupProgressListener(eventSource);
    } catch (sseError) {
        console.warn('Kết nối SSE thất bại, sử dụng tiến trình mô phỏng:', sseError);
    }
    
    try {
        // Gọi API backend, thiết lập timeout 15 phút
        const controller = new AbortController();
        // Loại bỏ giới hạn timeout để hỗ trợ xử lý âm thanh dài
        
        // Bước 1: Lấy ước tính thời lượng âm thanh trước, với phản hồi tiến trình
        let estimatedDuration = null;
        
        // Hiển thị tiến trình giai đoạn ước tính (sử dụng thanh tiến trình thông minh mới)
        
        // Bắt đầu ước tính: Sử dụng thanh tiến trình thông minh
        if (!smartProgressBar) initializeProgressBar();
        smartProgressBar.updateProgress(7, 'Analyzing audio...', false);
        
        try {
            console.log('🔍 Đang ước tính thời lượng âm thanh...');
            // Sử dụng kiểm soát timeout độc lập cho giao diện ước tính (30 giây)
            const estimateController = new AbortController();
            const estimateTimeoutId = setTimeout(() => estimateController.abort(), 30000);
            
            // Đang ước tính: Sử dụng thanh tiến trình thông minh
            if (smartProgressBar) {
                smartProgressBar.updateProgress(8, 'Estimating duration...', false);
            }
            
            const estimateResponse = await fetch('/api/estimate-duration', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ url: data.url }),
                signal: estimateController.signal
            });
            
            clearTimeout(estimateTimeoutId);
            
            if (estimateResponse.ok) {
                const estimateResult = await estimateResponse.json();
                if (estimateResult.success) {
                    estimatedDuration = estimateResult.estimatedDuration;
                    console.log(`📊 Đã lấy ước tính thời lượng âm thanh: ${Math.round(estimatedDuration / 60)} phút`);
                    
                    // Hoàn thành ước tính: Sử dụng thanh tiến trình thông minh
                    if (smartProgressBar) {
                        smartProgressBar.updateProgress(9, 'Duration estimated', false);
                    }
                }
            }
        } catch (estimateError) {
            console.warn('⚠️ Ước tính thời lượng âm thanh thất bại, sử dụng ước tính mặc định:', estimateError.message);
            // Ước tính thất bại: Sử dụng thanh tiến trình thông minh
            if (smartProgressBar) {
                smartProgressBar.updateProgress(8, 'Using default estimation', false);
            }
        }
        
        // Bước 2: Khởi động mô phỏng tiến trình (sử dụng thời lượng âm thanh thực)
        startProgressSimulation(estimatedDuration);

        let apiResult;
        if (selectedFile) {
            // 统一流：先上传文件，再走本地处理端点
            const uploadFd = new FormData();
            uploadFd.append('file', selectedFile);
            const uploadResp = await fetch('/api/upload-audio', { method: 'POST', body: uploadFd });
            if (!uploadResp.ok) throw new Error(`Upload failed: ${uploadResp.status}`);
            const uploadJson = await uploadResp.json();
            if (!uploadJson.success || !uploadJson.filename) throw new Error(uploadJson.error || 'Upload failed');

            const processResp = await fetch('/api/process-local-file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename: uploadJson.filename, operation, outputLanguage, audioLanguage, sessionId })
            });
            if (!processResp.ok) throw new Error(`Process failed: ${processResp.status}`);
            apiResult = await processResp.json();
        } else {
            const response = await fetch('/api/process-podcast', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
                signal: controller.signal
            });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            apiResult = await response.json();
        }
        
        // Đã loại bỏ giới hạn timeout

        // Dừng mô phỏng tiến trình
        stopProgressSimulation();
        
        if (apiResult.success) {
            // Xử lý thông tin thời lượng (hỗ trợ thời lượng ước tính và thực tế)
            const processingMinutes = smartProgressBar ? 
                (Date.now() - smartProgressBar.smartProgress.startTime) / 1000 / 60 : 0;
            
            if (apiResult.data.actualDuration) {
                // Có thời lượng thực tế, cập nhật dữ liệu học tập
                const audioMinutes = apiResult.data.actualDuration / 60;
                const actualRatio = processingMinutes / audioMinutes;
                
                console.log(`✅ Thời lượng âm thanh thực tế: ${audioMinutes.toFixed(1)} phút`);
                console.log(`⏱️ Thời gian xử lý thực tế: ${processingMinutes.toFixed(1)} phút`);
                console.log(`📊 Tỷ lệ xử lý thực tế: ${actualRatio.toFixed(2)}x`);
                
                // Lưu tỷ lệ xử lý, để cải thiện ước tính trong tương lai
                localStorage.setItem('audioProcessingRatio', actualRatio.toString());
                
                // Hiển thị thông tin so sánh thời lượng
                if (apiResult.data.estimatedDuration) {
                    const estimatedMinutes = apiResult.data.estimatedDuration / 60;
                    console.log(`📏 Ước tính ban đầu: ${estimatedMinutes.toFixed(1)} phút | Thời lượng thực tế: ${audioMinutes.toFixed(1)} phút`);
                }
            } else if (apiResult.data.estimatedDuration) {
                // Chỉ có thời lượng ước tính
                const estimatedMinutes = apiResult.data.estimatedDuration / 60;
                console.log(`📊 Ước tính dựa trên kích thước tệp: ${estimatedMinutes.toFixed(1)} phút`);
            }
            
            showResultsContent(apiResult.data, operation);
        } else {
            showError(apiResult.error || 'Unknown error occurred');
        }
        
        // Đóng kết nối SSE
        if (eventSource) {
            eventSource.close();
            console.log('🔌 Kết nối SSE đã đóng');
        }
        
    } catch (error) {
        console.error('Error processing podcast:', error);
        stopProgressSimulation();
        
        // Đóng kết nối SSE
        if (eventSource) {
            eventSource.close();
            console.log('🔌 Kết nối SSE đã đóng (lỗi)');
        }
        
        if (error.name === 'AbortError') {
            // Kiểm tra xem có tệp nào đã được tạo sau khi timeout
            console.log('🔄 Phát hiện timeout, đang kiểm tra kết quả xử lý...');
            await checkForCompletedFiles();
        } else {
            showError(error.message);
        }
    }
}

// 上传并处理本地文件
async function uploadAndProcessLocal() {
    try {
        const fileInput = document.getElementById('localFileInput');
        if (!fileInput || !fileInput.files || fileInput.files.length === 0) {
            showError('Vui lòng chọn tệp âm thanh / Please select a file');
            return;
        }

        // 显示结果和加载
        showResults();
        showLoadingWithProgress();

        // 构造表单并上传
        const formData = new FormData();
        formData.append('file', fileInput.files[0]);

        // 上传
        const uploadResp = await fetch('/api/upload-audio', {
            method: 'POST',
            body: formData
        });

        if (!uploadResp.ok) {
            throw new Error(`Upload failed: ${uploadResp.status}`);
        }

        const uploadResult = await uploadResp.json();
        if (!uploadResult.success || !uploadResult.filename) {
            throw new Error(uploadResult.error || 'Upload failed');
        }

        // 读取设置
        const operation = document.querySelector('input[name="operation"]:checked')?.value || 'transcribe_summarize';
        const outputLanguage = document.getElementById('outputLanguage').value;

        // 处理本地文件
        const processResp = await fetch('/api/process-local-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filename: uploadResult.filename,
                operation,
                outputLanguage
            })
        });

        if (!processResp.ok) {
            throw new Error(`Process failed: ${processResp.status}`);
        }

        const processResult = await processResp.json();
        if (!processResult.success) {
            throw new Error(processResult.error || 'Process failed');
        }

        stopProgressSimulation();
        showResultsContent(processResult.data, operation);

    } catch (err) {
        console.error('Upload/process local error:', err);
        stopProgressSimulation();
        showError(err.message || 'Upload/process failed');
    }
}

// Kiểm tra xem có tệp nào đã hoàn thành
async function checkForCompletedFiles() {
    try {
        // Hiển thị trạng thái kiểm tra
        showLoadingWithProgress();
        
        // Lấy danh sách tệp trong thư mục temp
        const response = await fetch('/api/temp-files');
        if (!response.ok) {
            throw new Error('Không thể lấy danh sách tệp');
        }
        
        const result = await response.json();
        
        // Tìm tệp ghi chép và tóm tắt mới nhất
        const allFiles = result.files || [];
        const transcriptFiles = allFiles.filter(f => f.filename.includes('_transcript.md'));
        const summaryFiles = allFiles.filter(f => f.filename.includes('_summary.md'));
        
        if (transcriptFiles.length > 0) {
            // Tìm thấy tệp ghi chép, tạo phản hồi thành công
            const latestTranscript = transcriptFiles[transcriptFiles.length - 1];
            const latestSummary = summaryFiles.find(f => 
                f.filename.startsWith(latestTranscript.filename.split('_transcript')[0])
            );
            
            // Đọc nội dung tệp
            const transcriptContent = await fetchFileContent(latestTranscript.filename);
            
            const mockResult = {
                transcript: transcriptContent,
                summary: latestSummary ? await fetchFileContent(latestSummary.filename) : null,
                language: 'zh',
                savedFiles: [
                    {
                        type: 'transcript',
                        filename: latestTranscript.filename,
                        size: latestTranscript.size
                    }
                ]
            };
            
            if (latestSummary) {
                mockResult.savedFiles.push({
                    type: 'summary', 
                    filename: latestSummary.filename,
                    size: latestSummary.size
                });
            }
            
            stopProgressSimulation();
            
            // Hiển thị kết quả thành công
            const operation = latestSummary ? 'transcribe_summarize' : 'transcribe_only';
            showResultsContent(mockResult, operation);
            
            // Hiển thị thông báo thành công
            const successMsg = currentLang === 'vi' ? 
                '✅ Phát hiện xử lý đã hoàn thành! Tệp đã được tạo thành công.' : 
                '✅ Processing completed! Files generated successfully.';
            console.log(successMsg);
            
        } else {
            // Không tìm thấy tệp, hiển thị lỗi timeout thực sự
            showError('Xử lý timeout, vui lòng kiểm tra kết nối mạng hoặc thử lại sau / Processing timeout, please check network or retry later');
        }
        
    } catch (error) {
        console.error('Lỗi khi kiểm tra tệp:', error);
        showError('Xử lý timeout, vui lòng kiểm tra kết nối mạng hoặc thử lại sau / Processing timeout, please check network or retry later');
    }
}

// Lấy nội dung tệp
async function fetchFileContent(filename) {
    try {
        const response = await fetch(`/api/download/${filename}`);
        if (!response.ok) {
            throw new Error(`Không thể đọc tệp: ${filename}`);
        }
        return await response.text();
    } catch (error) {
        console.error(`Đọc tệp ${filename} thất bại:`, error);
        return 'Đọc nội dung tệp thất bại';
    }
}

// Hiển thị vùng kết quả
function showResults() {
    const resultsSection = document.getElementById('resultsSection');
    resultsSection.classList.remove('hidden');
    resultsSection.scrollIntoView({ behavior: 'smooth' });
}

// Hiển thị trạng thái tải
function showLoading() {
    document.getElementById('loadingState').classList.remove('hidden');
    document.getElementById('resultsContent').classList.add('hidden');
    document.getElementById('errorState').classList.add('hidden');
    
    // Vô hiệu hóa nút gửi
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    
    // Tạm dừng animation khi đang xử lý
    const animatedButton = submitBtn.closest('.animated-gradient-button');
    if (animatedButton) {
        animatedButton.style.animationPlayState = 'paused';
    }
}

// Hiển thị trạng thái tải với tiến trình
function showLoadingWithProgress() {
    showLoading();
    
    // Đặt lại thanh tiến trình (sử dụng thanh tiến trình thông minh mới)
    
    // Đặt lại thanh tiến trình thông minh
    if (!smartProgressBar) initializeProgressBar();
    smartProgressBar.reset();
}

// ========================================
// Hệ thống thanh tiến trình thông minh - Phiên bản viết lại hoàn toàn
// ========================================

class SmartProgressBar {
    constructor() {
        // Các phần tử DOM
        this.progressSection = document.getElementById('progressSection');
        this.progressTitle = document.getElementById('progressTitle');
        this.progressStatus = document.getElementById('progressStatus');
        this.progressFill = document.getElementById('progressFill');
        this.progressMessage = document.getElementById('progressMessage');
        
        // Trạng thái tiến trình
        this.currentProgress = 5;
        this.serverProgress = 0;
        this.currentStage = 'preparing';
        this.isActive = false;
        
        // Mô phỏng thông minh
        this.smartProgress = {
            interval: null,
            startTime: null,
            estimatedDuration: null,
            lastServerUpdate: 0
        };
        
        // Cấu hình giai đoạn
        this.stageConfig = {
            'preparing': { speed: 0.5, maxProgress: 5, message: 'Preparing...' },
            'parsing': { speed: 0.8, maxProgress: 15, message: 'Parsing audio information...' },
            'downloading': { speed: 0.3, maxProgress: 35, message: 'Downloading audio...' },
            'transcribing': { speed: 0.2, maxProgress: 55, message: 'Transcribing audio...' },
            'optimizing': { speed: 0.5, maxProgress: 75, message: 'Optimizing transcript...' },
            'summarizing': { speed: 0.4, maxProgress: 95, message: 'Generating summary...' },
            'translating': { speed: 0.3, maxProgress: 98, message: 'Translating content...' },
            'complete': { speed: 0, maxProgress: 100, message: 'Processing complete!' }
        };
        
        // Hỗ trợ đa ngôn ngữ
        this.translations = {
            en: {
                title: 'Processing Progress',
                preparing: 'Preparing...',
                parsing: 'Parsing audio information...',
                downloading: 'Downloading audio...',
                transcribing: 'Transcribing audio...',
                optimizing: 'Optimizing transcript...',
                summarizing: 'Generating summary...',
                translating: 'Translating content...',
                complete: 'Processing complete!'
            },
            vi: {
                title: 'Tiến trình xử lý',
                preparing: 'Đang chuẩn bị...',
                parsing: 'Phân tích thông tin âm thanh...',
                downloading: 'Tải xuống âm thanh...',
                transcribing: 'Ghi chép âm thanh...',
                optimizing: 'Tối ưu hóa văn bản ghi chép...',
                summarizing: 'Tạo tóm tắt...',
                translating: 'Dịch nội dung...',
                complete: 'Xử lý hoàn tất!'
            }
        };
    }
    
    // Điểm vào cập nhật tiến trình chính
    updateProgress(progress, message, fromServer = false) {
        if (fromServer) {
            this.serverProgress = progress;
            this.smartProgress.lastServerUpdate = Date.now();
            
            // Nhận diện giai đoạn
            this.detectStage(message, progress);
            
            console.log(`📊 Cập nhật tiến trình server: ${progress}% - ${message}`);
            
            // Cập nhật tiến trình server: Luôn nhảy đến tiến trình server (tiến hoặc lùi)
            if (this.serverProgress !== this.currentProgress) {
                const direction = this.serverProgress > this.currentProgress ? 'tiến' : 'lùi';
                console.log(`🔄 Tiến trình ${direction}: ${this.currentProgress}% → ${this.serverProgress}%`);
                this.currentProgress = this.serverProgress;
            }
        }
        
        // Cập nhật hiển thị
        this.updateProgressDisplay(this.currentProgress, message);
    }
    
    // Phát hiện giai đoạn xử lý
    detectStage(message, progress) {
        const lowerMessage = message.toLowerCase();
        
        if (lowerMessage.includes('download') || lowerMessage.includes('tải xuống')) {
            this.currentStage = 'downloading';
        } else if (lowerMessage.includes('transcrib') || lowerMessage.includes('ghi chép')) {
            this.currentStage = 'transcribing';
        } else if (lowerMessage.includes('optim') || lowerMessage.includes('tối ưu')) {
            this.currentStage = 'optimizing';
        } else if (lowerMessage.includes('summar') || lowerMessage.includes('tóm tắt')) {
            this.currentStage = 'summarizing';
        } else if (lowerMessage.includes('translat') || lowerMessage.includes('dịch')) {
            this.currentStage = 'translating';
        } else if (lowerMessage.includes('complete') || lowerMessage.includes('hoàn thành')) {
            this.currentStage = 'complete';
        } else if (progress >= 95) {
            this.currentStage = 'complete';
        } else if (progress >= 10) {
            // Nếu tiến trình vượt quá 10% nhưng không có giai đoạn rõ ràng, ít nhất chuyển sang giai đoạn parsing
            if (this.currentStage === 'preparing') {
                this.currentStage = 'parsing';
            }
        }
    }
    
    // Cập nhật hiển thị tiến trình
    updateProgressDisplay(progress, message = null) {
        const roundedProgress = Math.round(progress * 10) / 10;
        const lang = currentLang || 'en';
        
        // Cập nhật phần trăm
        if (this.progressStatus) {
            this.progressStatus.textContent = `${roundedProgress}%`;
        }
        
        // Cập nhật thanh tiến trình
        if (this.progressFill) {
            this.progressFill.style.width = `${roundedProgress}%`;
            this.progressFill.setAttribute('aria-valuenow', roundedProgress);
        }
        
        // Cập nhật tiêu đề
        if (this.progressTitle) {
            this.progressTitle.textContent = this.translations[lang].title;
        }
        
        // Cập nhật tin nhắn - Luôn sử dụng văn bản địa phương hóa, bỏ qua văn bản server
        if (this.progressMessage) {
            let displayMessage;
            if (this.currentStage) {
                displayMessage = this.translations[lang][this.currentStage] || 
                                this.stageConfig[this.currentStage].message;
            } else {
                displayMessage = this.translations[lang].preparing;
            }
            this.progressMessage.textContent = displayMessage;
        }
    }
    
    // Khởi động mô phỏng tiến trình thông minh
    startSmartProgress(estimatedDuration = null) {
        this.isActive = true;
        this.smartProgress.startTime = Date.now();
        this.smartProgress.estimatedDuration = estimatedDuration;
        this.currentProgress = Math.max(this.currentProgress, 5);
        
        console.log('🚀 Khởi động mô phỏng tiến trình thông minh');
        
        this.smartProgress.interval = setInterval(() => {
            this.simulateProgress();
        }, 500); // Cập nhật mỗi 500ms, mượt mà hơn
        
        // Hiển thị ban đầu
        this.updateProgressDisplay(this.currentProgress);
    }
    
    // Mô phỏng tiến trình thông minh
    simulateProgress() {
        if (!this.isActive || this.currentProgress >= 100) return;
        
        // Tính toán gia số
        const increment = this.calculateProgressIncrement();
        const newProgress = this.currentProgress + increment;
        
        // Thiết lập giới hạn trên: Nếu có tiến trình server, không vượt quá tiến trình server + 25%; nếu không thì thiết lập giới hạn hợp lý theo giai đoạn
        let maxAllowed = 95;
        if (this.serverProgress > 0) {
            maxAllowed = Math.min(this.serverProgress + 25, 95);
        } else {
            // Khi không có tiến trình server, thiết lập giới hạn ban đầu hợp lý theo giai đoạn
            const stageMaxLimits = {
                'preparing': 8,      // Giai đoạn chuẩn bị tối đa 8%
                'parsing': 15,       // Giai đoạn phân tích tối đa 15%
                'downloading': 25,   // Giai đoạn tải xuống tối đa 25%
                'transcribing': 35,  // Giai đoạn ghi chép tối đa 35%
                'optimizing': 55,    // Giai đoạn tối ưu tối đa 55%
                'summarizing': 75,   // Giai đoạn tóm tắt tối đa 75%
                'translating': 85,   // Giai đoạn dịch tối đa 85%
                'complete': 100      // Giai đoạn hoàn thành 100%
            };
            maxAllowed = stageMaxLimits[this.currentStage] || 95;
        }
        
        this.currentProgress = Math.min(newProgress, maxAllowed);
        
        // Cập nhật hiển thị
        this.updateProgressDisplay(this.currentProgress);
    }
    
    // Tính toán gia số tiến trình
    calculateProgressIncrement() {
        const stageMultipliers = {
            'preparing': 0.6,     // Giai đoạn chuẩn bị tốc độ trung bình
            'parsing': 0.8,       // Giai đoạn phân tích nhanh hơn
            'downloading': 0.3,   // Giai đoạn tải xuống chậm hơn
            'transcribing': 0.2,  // Giai đoạn ghi chép chậm nhất
            'optimizing': 0.5,    // Giai đoạn tối ưu trung bình
            'summarizing': 0.4,   // Giai đoạn tóm tắt trung bình
            'translating': 0.3,   // Giai đoạn dịch chậm hơn
            'complete': 0         // Giai đoạn hoàn thành không tăng
        };
        
        const baseIncrement = 0.5; // Gia số cơ bản
        const multiplier = stageMultipliers[this.currentStage] || 0.3;
        const randomFactor = 0.5 + Math.random() * 0.5; // Hệ số ngẫu nhiên 0.5-1.0
        
        return baseIncrement * multiplier * randomFactor;
}

// Dừng mô phỏng tiến trình
    stopSmartProgress() {
        this.isActive = false;
        
        if (this.smartProgress.interval) {
            clearInterval(this.smartProgress.interval);
            this.smartProgress.interval = null;
        }
        
        // Thiết lập trạng thái hoàn thành
        this.currentProgress = 100;
        this.currentStage = 'complete';
        this.updateProgressDisplay(100);
        
        console.log('🏁 Mô phỏng tiến trình đã dừng');
    }
    
    // Đặt lại thanh tiến trình
    reset() {
        this.stopSmartProgress();
        this.currentProgress = 5;
        this.serverProgress = 0;
        this.currentStage = 'preparing';
        this.smartProgress.lastServerUpdate = 0;
        this.updateProgressDisplay(5);
    }
}

// Phiên bản thanh tiến trình toàn cục
let smartProgressBar = null;

// Khởi tạo thanh tiến trình
function initializeProgressBar() {
    smartProgressBar = new SmartProgressBar();
}

// Hàm tương thích - Duy trì giao diện với mã hiện có
function startProgressSimulation(audioDuration = null) {
    if (!smartProgressBar) initializeProgressBar();
    smartProgressBar.startSmartProgress(audioDuration);
}

function stopProgressSimulation() {
    if (smartProgressBar) {
        smartProgressBar.stopSmartProgress();
    }
}

// Hiển thị nội dung kết quả
function showResultsContent(data, operation = 'transcribe_only') {
    document.getElementById('loadingState').classList.add('hidden');
    document.getElementById('errorState').classList.add('hidden');
    document.getElementById('resultsContent').classList.remove('hidden');
    
    // Hiển thị tiêu đề podcast (nếu có)
    if (data.podcastTitle) {
        const podcastTitleSection = document.getElementById('podcastTitleSection');
        const podcastTitleText = document.getElementById('podcastTitleText');
        
        podcastTitleText.textContent = data.podcastTitle;
        podcastTitleSection.classList.remove('hidden');
    }
    
    // Chuẩn bị dữ liệu tab
    const tabs = [];
    
    // Tab tóm tắt AI (nếu có)
    if (data.summary) {
        let summaryTitle;
        if (currentLang === 'vi') {
            summaryTitle = 'Tóm tắt AI';
        } else {
            summaryTitle = 'AI Summary';
        }
        
        tabs.push({
            id: 'summary',
            icon: '🤖',
            title: summaryTitle,
            content: data.summary,
            contentId: 'summaryTabContent'
        });
    }
    
    // Tab văn bản ghi chép (luôn có)
    let transcriptTitle;
    if (currentLang === 'vi') {
        transcriptTitle = 'Bản ghi chép';
    } else {
        transcriptTitle = 'Transcript';
    }
    
    tabs.push({
        id: 'transcript',
        icon: '📝',
        title: transcriptTitle,
        content: data.transcript || 'No transcript available',
        contentId: 'transcriptTabContent'
    });
    
    // Tab dịch (nếu cần và có nội dung dịch)
    if (data.needsTranslation && data.translation) {
        let translationTitle;
        if (currentLang === 'vi') {
            translationTitle = 'Bản dịch';
        } else {
            translationTitle = 'Translation';
        }
        
        tabs.push({
            id: 'translation',
            icon: '🌍',
            title: translationTitle,
            content: data.translation,
            contentId: 'translationTabContent'
        });
        console.log('🌍 Hiển thị nội dung dịch');
    } else {
        console.log('✅ Không cần hiển thị dịch');
    }
    
    // Tạo điều hướng tab
    createTabNavigation(tabs);
    
    // Điền nội dung tab
    populateTabContent(tabs);
    
    // Kích hoạt tab đầu tiên
    if (tabs.length > 0) {
        activateTab(tabs[0].id);
    }
    
    // Hiển thị nút tải xuống (nếu có tệp đã lưu)
    showDownloadButtons(data.savedFiles || []);
    
    // Thêm nút lưu dạng TXT từ nội dung transcript hiện có
    addSaveAsTxtButton(data.transcript || '', data.podcastTitle || 'transcript');
    
    // Kích hoạt lại nút gửi
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = false;
    submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    
    // Khởi động lại animation
    const animatedButton = submitBtn.closest('.animated-gradient-button');
    if (animatedButton) {
        animatedButton.style.animationPlayState = 'running';
    }
}

// Hiển thị trạng thái lỗi
function showError(errorMessage) {
    document.getElementById('loadingState').classList.add('hidden');
    document.getElementById('resultsContent').classList.add('hidden');
    document.getElementById('errorState').classList.remove('hidden');
    
    const errorDetails = document.getElementById('errorDetails');
    errorDetails.textContent = errorMessage;
    
    // Kích hoạt lại nút gửi
    const submitBtn = document.getElementById('submitBtn');
    submitBtn.disabled = false;
    submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    
    // Khởi động lại animation
    const animatedButton = submitBtn.closest('.animated-gradient-button');
    if (animatedButton) {
        animatedButton.style.animationPlayState = 'running';
    }
}

// Xác thực định dạng liên kết podcast
function validatePodcastUrl(url) {
    // Apple Podcasts URL pattern
    const applePodcastsPattern = /^https:\/\/podcasts\.apple\.com\//;
    // Mẫu URL 小宇宙 (sửa tên miền)
    const xiaoyuzhouPattern = /^https:\/\/(www\.)?xiaoyuzhoufm\.com\//;
    // URL tệp âm thanh chung
    const audioFilePattern = /\.(mp3|wav|m4a|aac|ogg)(\?.*)?$/i;
    
    return applePodcastsPattern.test(url) || 
           xiaoyuzhouPattern.test(url) || 
           audioFilePattern.test(url) ||
           url.includes('podcast') ||
           url.includes('audio');
}

// Xác thực biểu mẫu
document.getElementById('podcastUrl').addEventListener('input', function(e) {
    const url = e.target.value;
    if (url && !validatePodcastUrl(url)) {
        e.target.setCustomValidity(currentLang === 'vi' 
            ? 'Vui lòng nhập liên kết podcast hợp lệ' 
            : 'Please enter a valid podcast link');
    } else {
        e.target.setCustomValidity('');
    }
});

// Hàm lắng nghe thay đổi loại hoạt động (sẽ được gọi trong khởi tạo chính)
function setupOperationTypeListeners() {
    const operationRadios = document.querySelectorAll('input[name="operation"]');
    operationRadios.forEach(radio => {
        radio.addEventListener('change', function() {
            const outputLanguageContainer = document.getElementById('outputLanguage').closest('div');
            if (this.value === 'transcribe_only') {
                outputLanguageContainer.style.opacity = '0.5';
                document.getElementById('outputLanguage').disabled = true;
            } else {
                outputLanguageContainer.style.opacity = '1';
                document.getElementById('outputLanguage').disabled = false;
            }
        });
    });
}

// Hiển thị nút tải xuống
function showDownloadButtons(savedFiles) {
    const downloadSection = document.getElementById('downloadSection');
    const downloadButtons = document.getElementById('downloadButtons');
    
    if (!savedFiles || savedFiles.length === 0) {
        downloadSection.classList.add('hidden');
        return;
    }
    
    // Xóa các liên kết trước đó
    downloadButtons.innerHTML = '';
    
    // Tạo liên kết tải xuống cho mỗi tệp đã lưu (lọc bỏ ghi chép gốc)
    savedFiles.forEach(file => {
        // Chỉ hiển thị ghi chép đã tối ưu và tóm tắt AI, không hiển thị ghi chép gốc
        if (file.type === 'original_transcript') {
            return; // Bỏ qua tệp ghi chép gốc
        }
        
        const link = document.createElement('a');
        link.href = `/api/download/${file.filename}`;
        link.download = file.filename;
        link.className = 'bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2 no-underline';
        
        const buttonTextMap = {
            'transcript': currentLang === 'vi' ? 'Tải xuống bản ghi chép' : 'Download Transcript',
            'summary': currentLang === 'vi' ? 'Tải xuống tóm tắt' : 'Download Summary',
            'translation': currentLang === 'vi' ? 'Tải xuống bản dịch' : 'Download Translation'
        };
        
        const buttonText = buttonTextMap[file.type] || `Download ${file.type}`;
        
        // 创建文本内容
        const textSpan = document.createElement('span');
        textSpan.textContent = buttonText;
        
        // Thêm vào liên kết
        link.appendChild(textSpan);
        
        downloadButtons.appendChild(link);
    });
    
    // Hiển thị vùng tải xuống
    downloadSection.classList.remove('hidden');
}

// Tạo và thêm nút lưu transcript thành tệp TXT (client-side)
function addSaveAsTxtButton(transcriptText, baseFilename = 'transcript') {
    const downloadButtons = document.getElementById('downloadButtons');
    if (!downloadButtons) return;
    
    // Xóa nút TXT cũ nếu tồn tại để tránh trùng lặp
    const existing = downloadButtons.querySelector('a[data-kind="client-txt"]');
    if (existing) existing.remove();
    
    // Nếu không có nội dung, không hiển thị nút
    if (!transcriptText || !transcriptText.trim()) return;
    
    // Tạo blob TXT
    const blob = new Blob([transcriptText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    // Tạo tên tệp
    const safeBase = String(baseFilename || 'transcript').replace(/[^\w\-]+/g, '_');
    const filename = `${safeBase}.txt`;
    
    // Xác định nhãn theo ngôn ngữ
    const label = currentLang === 'vi' ? 'Tải xuống TXT' : 'Download TXT';
    
    // Tạo nút
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.setAttribute('data-kind', 'client-txt');
    link.className = 'bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-700 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-2 no-underline';
    link.textContent = label;
    
    // Dọn tài nguyên URL khi bấm tải
    link.addEventListener('click', () => {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    
    // Thêm vào cuối danh sách nút
    downloadButtons.appendChild(link);
}

// Cập nhật ngôn ngữ nút tải xuống
function updateDownloadButtonsLanguage() {
    const downloadButtons = document.getElementById('downloadButtons');
    if (!downloadButtons) return;
    
    // Trích xuất thông tin tệp từ liên kết hiện có
    const links = downloadButtons.querySelectorAll('a[download]');
    const savedFiles = [];
    
    links.forEach(link => {
        const filename = link.getAttribute('download');
        const linkText = link.textContent;
        
        // Xác định loại dựa trên tên tệp
        let type = 'unknown';
        if (filename.includes('_transcript.')) {
            type = 'transcript';
        } else if (filename.includes('_summary.')) {
            type = 'summary';
        } else if (filename.includes('_translation.')) {
            type = 'translation';
        }
        
        // Trích xuất kích thước tệp từ văn bản liên kết (trích xuất nội dung trong ngoặc)
        let size = 0;
        const sizeMatch = linkText.match(/\((\d+\.?\d*)\s*(KB|MB|GB)\)/);
        if (sizeMatch) {
            const value = parseFloat(sizeMatch[1]);
            const unit = sizeMatch[2];
            if (unit === 'KB') size = value * 1024;
            else if (unit === 'MB') size = value * 1024 * 1024;
            else if (unit === 'GB') size = value * 1024 * 1024 * 1024;
        }
        
        savedFiles.push({
            filename: filename,
            type: type,
            size: size
        });
    });
    
    // Tạo lại liên kết tải xuống
    if (savedFiles.length > 0) {
        showDownloadButtons(savedFiles);
    }

    // Cập nhật lại nhãn cho nút TXT client-side (nếu có)
    const txtButton = downloadButtons.querySelector('a[data-kind="client-txt"]');
    if (txtButton) {
        txtButton.textContent = currentLang === 'vi' ? 'Tải xuống TXT' : 'Download TXT';
    }
}

// Định dạng kích thước tệp
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// Chức năng chuyển đổi ngôn ngữ đã được định nghĩa ở trên, loại bỏ trùng lặp ở đây

// Cập nhật nút chuyển đổi ngôn ngữ
function updateLanguageToggle() {
    const toggle = document.getElementById('languageToggle');
    const texts = translations[currentLang];
    if (toggle && texts) {
        toggle.innerHTML = `<span class="mr-2">${texts.langFlag}</span>${texts.langText}`;
    }
}

// Hàm tạo hiệu ứng tiêu đề dần dần
function createGradualSpacingAnimation(text, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    // Xóa nội dung hiện tại
    container.innerHTML = '';
    
    // Tách từng ký tự
    const characters = text.split('');
    
    characters.forEach((char, index) => {
        const charElement = document.createElement('span');
        charElement.className = 'gradual-spacing-char';
        
        if (char === ' ') {
            charElement.className += ' space';
            charElement.innerHTML = '&nbsp;';
        } else {
            charElement.textContent = char;
        }
        
        container.appendChild(charElement);
        
        // Tạo hiệu ứng dần dần với độ trễ
        setTimeout(() => {
            charElement.classList.add('animate');
        }, index * 80); // 80ms delay giữa mỗi ký tự để mượt mà hơn
    });
}

// Khởi tạo sau khi trang tải xong
document.addEventListener('DOMContentLoaded', function() {
    // Thiết lập thuộc tính ngôn ngữ đúng
    if (currentLang === 'vi') {
        document.documentElement.lang = 'vi-VN';
    } else {
        document.documentElement.lang = 'en';
    }
    
    // Thiết lập giá trị mặc định cho ngôn ngữ tóm tắt dựa trên ngôn ngữ trình duyệt
    const outputLanguageSelect = document.getElementById('outputLanguage');
    if (outputLanguageSelect) {
        outputLanguageSelect.value = currentLang; // Sử dụng ngôn ngữ phát hiện từ trình duyệt
    }
    
    updateUI();
    updateLanguageToggle();
    
    // Khởi tạo hiệu ứng tiêu đề
    initializeTitleAnimation();
    
    // Thiết lập bộ lắng nghe loại hoạt động
    setupOperationTypeListeners();
});

// Đã loại bỏ chức năng tự động kiểm tra tệp đã hoàn thành, để người dùng có khởi đầu sạch mỗi lần

// Các hàm liên quan đến tab
function createTabNavigation(tabs) {
    const tabNavigation = document.getElementById('tabNavigation');
    tabNavigation.innerHTML = '';
    
    tabs.forEach(tab => {
        const tabButton = document.createElement('button');
        tabButton.className = 'tab-button';
        tabButton.setAttribute('data-tab', tab.id);
        tabButton.innerHTML = `
            <span>${tab.icon}</span>
            <span>${tab.title}</span>
        `;
        
        tabButton.addEventListener('click', () => activateTab(tab.id));
        tabNavigation.appendChild(tabButton);
    });
}

function populateTabContent(tabs) {
    tabs.forEach(tab => {
        const contentElement = document.getElementById(tab.contentId);
        if (contentElement) {
            const textElement = contentElement.querySelector('.prose');
            if (textElement) {
                textElement.innerHTML = marked.parse(tab.content);
            }
        }
    });
}

function activateTab(tabId) {
    // 移除所有活动状态
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });
    
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.add('hidden');
    });
    
    // 激活选中的标签页
    const activeButton = document.querySelector(`[data-tab="${tabId}"]`);
    const activeContent = document.getElementById(`${tabId}TabContent`);
    
    if (activeButton && activeContent) {
        activeButton.classList.add('active');
        activeContent.classList.remove('hidden');
    }
    
    // 显示下载区域
    const downloadSection = document.getElementById('downloadSection');
    if (downloadSection) {
        downloadSection.classList.remove('hidden');
    }
}

// SSE 进度监听函数
function setupProgressListener(eventSource) {
    eventSource.onmessage = function(event) {
        try {
            const data = JSON.parse(event.data);
            
            if (data.type === 'progress') {
                // 使用新的智能进度条系统
                if (smartProgressBar) {
                    smartProgressBar.updateProgress(data.progress, data.stageText, true);
                }
                
                console.log(`📊 收到进度更新: ${data.progress}% - ${data.stageText}`);
            } else if (data.type === 'connected') {
                console.log('✅ SSE连接已建立:', data.sessionId);
            }
        } catch (error) {
            console.error('解析SSE数据失败:', error);
        }
    };
    
    eventSource.onerror = function(error) {
        console.error('SSE连接错误:', error);
        eventSource.close();
    };
}

// 兼容性函数 - 更新进度显示
function updateProgressDisplay() {
    // 新系统中由 SmartProgressBar 内部处理
    if (smartProgressBar) {
        smartProgressBar.updateProgressDisplay(smartProgressBar.currentProgress);
    }
}
