<div align="center">
  
# 🎙️ AI Podcast Transcriber

Podcast Transcription & Summarization Web App
A full-stack web application that transcribes podcast episodes from RSS feeds or uploaded audio files and generates concise summaries using advanced AI tools. Built with Node.js, Express, Python Whisper, and OpenAI, this app automates the process with an async pipeline, offering a lightweight web UI for ease of use.
Overview
This project provides an end-to-end solution for podcast transcription and summarization:

Fetches episodes via RSS or accepts audio uploads.
Transcribes audio with high-accuracy using Python Whisper.
Generates concise summaries via OpenAI.
Implements an async job pipeline for handling large audio files, including progress updates and temporary file management.
Saves raw and summarized transcripts for reuse and auditing.

Installation
Prerequisites

Node.js (v18 or later)
Python 3.9+
npm or yarn
OpenAI API key
Whisper (installed via Python)

Steps

Clone the repository:git clone https://github.com/[your-username]/podcast-transcription-app.git
cd podcast-transcription-app


Install dependencies:
For Node.js:npm install


For Python:pip install -r requirements.txt




Set up environment variables:
Create a .env file in the root directory with your OpenAI API key:OPENAI_API_KEY=your_api_key_here




Build and run the app:npm start

The app will be available at http://localhost:3000.

Usage

Upload Audio: Use the web UI to upload an audio file or provide an RSS feed URL.
Transcription & Summarization: The async pipeline processes the audio, transcribes it with Whisper, and generates a summary with OpenAI.
View Results: Access raw and summarized transcripts via the UI, saved automatically for future reference.
Interact: Monitor progress updates and manage temporary files through the interface.

Tech Stack

Backend: Node.js, Express
server/index.js: Entry point
routes/asyncTranscription.js: Handles async job pipeline


AI/ML: Python Whisper (server/whisper_transcribe.py), OpenAI summarization (services/openaiService.js)
Data Ingestion: RSS parsing (services/rssParser.js)
Frontend: Vanilla JS UI (public/index.html, public/script.js)
Utilities: Audio metadata, file save/format helpers (utils/), temp artifact management (server/temp/)

Features

Async processing for large audio files with progress tracking.
High-accuracy transcription with Python Whisper.
Automated summarization using OpenAI.
RSS feed integration for podcast episode fetching.
Persistent storage of transcripts for auditing and reuse.

Contributing
Feel free to fork this repository and submit pull requests. For major changes, please open an issue first to discuss what you would like to change.
License
[Insert License, e.g., MIT] - See the LICENSE file for details.
Acknowledgments

OpenAI for the summarization API.
Whisper by OpenAI for transcription capabilities.
SFML community for inspiration on async handling.
