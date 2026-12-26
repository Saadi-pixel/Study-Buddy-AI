# 🎓 StudyBuddy AI

<div align="center">

![StudyBuddy AI](https://ai.google.dev/static/site-assets/images/share-ais-513315318.png)

**Your friendly, patient AI study companion — powered by Google Gemini**

[![Live Demo](https://img.shields.io/badge/🚀_Live_Demo-Click_Here-blue?style=for-the-badge)](https://studybuddy-ai-8281.ai.studio)
[![Built with Gemini](https://img.shields.io/badge/Powered_by-Google_Gemini-orange?style=for-the-badge&logo=google)](https://ai.google.dev)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript)](https://typescriptlang.org)

</div>

---

## ✨ What is StudyBuddy AI?

StudyBuddy AI is an intelligent study companion that simplifies complex topics using Google Gemini's multimodal AI. Whether you learn by reading, listening, testing yourself, or teaching others — StudyBuddy adapts to your style.

**🌐 Try it live:** [studybuddy-ai-484613895592.asia-southeast1.run.app](https://studybuddy-ai-8281.ai.studio)

---

## 🚀 Features

| Feature | Description |
|---|---|
| 💬 **AI Chat** | Ask any question and get clear, simple explanations |
| 🃏 **Flashcards** | Auto-generate flashcards from any topic |
| 🧠 **Quiz Mode** | MCQ quizzes to test your understanding |
| 📝 **Text Quiz** | Written answer quizzes for deeper learning |
| 🎙️ **Voice Tutor** | Real-time voice tutoring with Gemini Live |
| 📄 **Summarizer** | Paste any text and get a clean summary |
| ✏️ **Simplifier** | Complex paragraphs made easy to understand |
| 🔑 **Key Points** | Extract the most important points from any content |
| 👨‍🏫 **Teach Me** | Feynman technique — AI teaches you step by step |

---

## 🛠️ Tech Stack

- **Frontend:** React 19 + TypeScript + Vite
- **AI Model:** Google Gemini 2.0 Flash (via `@google/genai`)
- **Voice:** Gemini Live API (real-time audio streaming)
- **Deployment:** Google Cloud Run
- **Auth:** Custom auth with localStorage persistence

---

## 🏃 Run Locally

### Prerequisites
- Node.js 18+
- A [Google Gemini API key](https://aistudio.google.com/apikey) (free)

### Steps

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/studybuddy-ai.git
cd studybuddy-ai

# 2. Install dependencies
npm install

# 3. Add your Gemini API key
echo "GEMINI_API_KEY=your_api_key_here" > .env.local

# 4. Run the development server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

### Build for Production

```bash
npm run build
npm run preview
```

---

## 📁 Project Structure

```
studybuddy-ai/
├── components/
│   ├── AuthScreen.tsx      # Login / signup screen
│   ├── ChatView.tsx        # AI chat interface
│   ├── FlashcardView.tsx   # Flashcard generator
│   ├── QuizView.tsx        # MCQ quiz mode
│   ├── TextQuizView.tsx    # Written answer quiz
│   ├── VoiceView.tsx       # Voice tutoring (Gemini Live)
│   ├── SummaryView.tsx     # Text summarizer
│   ├── SimplifyView.tsx    # Text simplifier
│   ├── KeyPointsView.tsx   # Key points extractor
│   ├── TeachMeView.tsx     # Feynman teaching mode
│   ├── Sidebar.tsx         # Navigation sidebar
│   ├── FormattedText.tsx   # Markdown renderer
│   └── ProfileModal.tsx    # User profile modal
├── App.tsx                 # Root component
├── geminiService.ts        # All Gemini API calls
├── types.ts                # TypeScript types
├── index.html              # Entry HTML
├── vite.config.ts          # Vite config
└── package.json
```

---

## 🔑 Environment Variables

Create a `.env.local` file in the root:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

Get your free API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey)

> ⚠️ Never commit your `.env.local` file — it's already in `.gitignore`

---

## 🙏 Acknowledgements

- Built with [Google AI Studio](https://aistudio.google.com)
- Powered by [Google Gemini API](https://ai.google.dev)
- Deployed on [Google Cloud Run](https://cloud.google.com/run)

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

<div align="center">
Made with ❤️ using Google Gemini AI
