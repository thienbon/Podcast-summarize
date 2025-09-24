#!/usr/bin/env python3
"""
Script phiên âm Faster-Whisper cục bộ
Hỗ trợ phiên âm một tệp và hàng loạt
"""

import sys
import json
import argparse
import time
from pathlib import Path
from faster_whisper import WhisperModel

class LocalWhisperTranscriber:
    def __init__(self, model_size="base", device="cpu", compute_type="int8"):
        """
        Khởi tạo mô hình Faster-Whisper
        
        Args:
            model_size: Kích thước mô hình ("tiny", "base", "small", "medium", "large-v3")
            device: Loại thiết bị ("cpu", "cuda")
            compute_type: Loại tính toán ("int8", "int16", "float16", "float32")
        """
        print(f"🔄 Đang tải mô hình Whisper: {model_size}", file=sys.stderr)
        self.model = WhisperModel(model_size, device=device, compute_type=compute_type)
        print(f"✅ Tải mô hình hoàn tất", file=sys.stderr)

    def transcribe_file(self, audio_path, language=None):
        """
        Phiên âm một tệp âm thanh
        
        Args:
            audio_path: Đường dẫn tệp âm thanh
            language: Ngôn ngữ chỉ định (None để tự động phát hiện)
        
        Returns:
            dict: Kết quả phiên âm
        """
        try:
            print(f"🎤 Bắt đầu phiên âm: {audio_path}", file=sys.stderr)
            start_time = time.time()
            
            # Thực hiện phiên âm
            segments, info = self.model.transcribe(
                audio_path, 
                language=language,
                vad_filter=True,  # Bật phát hiện hoạt động giọng nói
                vad_parameters=dict(min_silence_duration_ms=500)
            )
            
            # Thu thập tất cả các đoạn
            transcript_segments = []
            full_text = ""
            
            for segment in segments:
                segment_dict = {
                    "start": segment.start,
                    "end": segment.end,
                    "text": segment.text.strip()
                }
                transcript_segments.append(segment_dict)
                full_text += segment.text.strip() + " "
            
            duration = time.time() - start_time
            
            result = {
                "success": True,
                "file": str(audio_path),
                "text": full_text.strip(),
                "segments": transcript_segments,
                "language": info.language,
                "language_probability": info.language_probability,
                "duration": info.duration,
                "processing_time": round(duration, 2)
            }
            
            print(f"✅ Phiên âm hoàn tất: {duration:.1f} giây", file=sys.stderr)
            return result
            
        except Exception as e:
            error_result = {
                "success": False,
                "file": str(audio_path),
                "error": str(e),
                "text": ""
            }
            print(f"❌ Phiên âm thất bại: {e}", file=sys.stderr)
            return error_result

    def transcribe_multiple(self, audio_paths, language=None):
        """
        Phiên âm hàng loạt nhiều tệp âm thanh
        
        Args:
            audio_paths: Danh sách đường dẫn tệp âm thanh
            language: Ngôn ngữ chỉ định
        
        Returns:
            list: Danh sách kết quả phiên âm
        """
        results = []
        total_files = len(audio_paths)
        
        print(f"📄 Bắt đầu phiên âm hàng loạt {total_files} tệp", file=sys.stderr)
        
        for i, audio_path in enumerate(audio_paths, 1):
            print(f"🎵 Xử lý tệp {i}/{total_files}: {Path(audio_path).name}", file=sys.stderr)
            result = self.transcribe_file(audio_path, language)
            results.append(result)
        
        return results

def format_transcript_as_markdown(transcript_text, podcast_title=None, original_filename=None, source_url=None):
    """
    Định dạng văn bản phiên âm thành Markdown
    
    Args:
        transcript_text: Văn bản phiên âm gốc
        podcast_title: Tiêu đề podcast
        original_filename: Tên tệp âm thanh gốc
        source_url: Liên kết nguồn podcast
    
    Returns:
        str: Nội dung Markdown đã định dạng
    """
    from datetime import datetime
    
    # Lấy thời gian hiện tại
    current_time = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    
    # Ưu tiên sử dụng tiêu đề podcast, nếu không thì dùng tên tệp
    if podcast_title:
        title = f"# 📝 {podcast_title}"
    elif original_filename:
        audio_name = Path(original_filename).stem
        title = f"# 📝 {audio_name}"
    else:
        title = f"# 📝 Phiên âm Podcast"
    
    # Thêm liên kết nguồn (nếu được cung cấp)
    source_section = f"\n\n---\n\n**Source:** {source_url}" if source_url else ""
    
    markdown_content = f"""{title}

{transcript_text}{source_section}
"""
    
    return markdown_content

def save_transcript_to_file(transcript_text, save_dir, file_prefix=None, original_filename=None, source_url=None, podcast_title=None):
    """
    Lưu văn bản phiên âm vào tệp
    
    Args:
        transcript_text: Văn bản phiên âm
        save_dir: Thư mục lưu
        file_prefix: Tiền tố tệp
        original_filename: Tên tệp âm thanh gốc
        source_url: Liên kết nguồn podcast
    
    Returns:
        dict: Thông tin tệp đã lưu
    """
    try:
        save_path = Path(save_dir)
        save_path.mkdir(parents=True, exist_ok=True)
        
        # Tạo tên tệp
        if file_prefix:
            filename = f"{file_prefix}_transcript.md"
        elif original_filename:
            audio_name = Path(original_filename).stem
            timestamp = int(time.time())
            filename = f"{audio_name}_transcript_{timestamp}.md"
        else:
            timestamp = int(time.time())
            filename = f"transcript_{timestamp}.md"
        
        file_path = save_path / filename
        
        # Định dạng thành Markdown
        markdown_content = format_transcript_as_markdown(transcript_text, podcast_title, original_filename, source_url)
        
        # Lưu tệp
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(markdown_content)
        
        # Lấy thông tin tệp
        file_size = file_path.stat().st_size
        
        file_info = {
            "type": "transcript",
            "filename": filename,
            "path": str(file_path),
            "size": file_size
        }
        
        print(f"📄 Văn bản phiên âm đã được lưu: {file_path} ({file_size/1024:.1f}KB)", file=sys.stderr)
        return file_info
        
    except Exception as e:
        print(f"❌ Lưu tệp phiên âm thất bại: {e}", file=sys.stderr)
        return None

def main():
    parser = argparse.ArgumentParser(description="Phiên âm âm thanh Faster-Whisper cục bộ")
    parser.add_argument("files", nargs="+", help="Đường dẫn tệp âm thanh")
    parser.add_argument("--model", default="base", 
                       choices=["tiny", "base", "small", "medium", "large-v3"],
                       help="Kích thước mô hình Whisper (mặc định: base)")
    parser.add_argument("--language", help="Mã ngôn ngữ chỉ định (ví dụ: zh, en)")
    parser.add_argument("--device", default="cpu", 
                       choices=["cpu", "cuda"], help="Thiết bị tính toán")
    parser.add_argument("--compute-type", default="int8",
                       choices=["int8", "int16", "float16", "float32"],
                       help="Độ chính xác tính toán")
    parser.add_argument("--output", help="Đường dẫn tệp JSON đầu ra")
    parser.add_argument("--save-transcript", help="Lưu trực tiếp văn bản phiên âm vào thư mục chỉ định")
    parser.add_argument("--file-prefix", help="Tên tiền tố cho tệp lưu")
    parser.add_argument("--source-url", help="Liên kết nguồn podcast")
    parser.add_argument("--podcast-title", help="Tiêu đề podcast")
    
    args = parser.parse_args()
    
    # Xác minh tệp tồn tại
    audio_files = []
    for file_path in args.files:
        path = Path(file_path)
        if not path.exists():
            print(f"❌ Tệp không tồn tại: {file_path}", file=sys.stderr)
            sys.exit(1)
        audio_files.append(str(path.absolute()))
    
    try:
        # Khởi tạo bộ phiên âm
        transcriber = LocalWhisperTranscriber(
            model_size=args.model,
            device=args.device,
            compute_type=args.compute_type.replace("-", "_")
        )
        
        # Thực hiện phiên âm
        if len(audio_files) == 1:
            result = transcriber.transcribe_file(audio_files[0], args.language)
        else:
            result = transcriber.transcribe_multiple(audio_files, args.language)
        
        # Xử lý lưu văn bản phiên âm
        saved_files = []
        if args.save_transcript and isinstance(result, dict) and result.get('success') and result.get('text'):
            file_info = save_transcript_to_file(
                transcript_text=result['text'],
                save_dir=args.save_transcript,
                file_prefix=args.file_prefix,
                original_filename=audio_files[0] if len(audio_files) == 1 else None,
                source_url=args.source_url,
                podcast_title=args.podcast_title
            )
            if file_info:
                saved_files.append(file_info)
        
        # Thêm thông tin tệp đã lưu vào kết quả
        if isinstance(result, dict):
            result['savedFiles'] = saved_files
        
        # Xuất kết quả
        if args.output:
            with open(args.output, 'w', encoding='utf-8') as f:
                json.dump(result, f, ensure_ascii=False, indent=2)
            print(f"📁 Kết quả đã được lưu vào: {args.output}", file=sys.stderr)
        else:
            # Xuất ra stdout
            print(json.dumps(result, ensure_ascii=False))
    
    except KeyboardInterrupt:
        print("\n⚠️ Phiên âm bị người dùng ngắt", file=sys.stderr)
        sys.exit(1)
    except Exception as e:
        print(f"❌ Lỗi chương trình: {e}", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
