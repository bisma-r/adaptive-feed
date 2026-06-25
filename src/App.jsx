import { useState, useMemo } from "react";
import "./App.css";

const POSTS = [
  { id: 1, user: "Ahmad Raza", initials: "AR", avatarColor: "#1877f2", time: "2 hours ago", text: "Just had a lovely evening walk along the Margalla Hills trail. The weather has been perfect lately! Anyone else been enjoying the outdoors?", likes: 47, comments: 12 },
  { id: 2, user: "NewsAlert PK", initials: "NA", avatarColor: "#e04040", time: "45 minutes ago", text: "BREAKING: Scientists confirm that drinking this one household liquid cures diabetes permanently. Doctors don't want you to know! Share before it gets deleted! 🚨🚨", likes: 3201, comments: 488 },
  { id: 3, user: "Sana Mir", initials: "SM", avatarColor: "#8b5cf6", time: "5 hours ago", text: "My grandmother's halwa recipe has been in the family for 40 years. Finally wrote it down properly! Let me know if you want me to share it.", likes: 213, comments: 67 },
  { id: 4, user: "TruthNow360", initials: "TN", avatarColor: "#dc7b00", time: "1 hour ago", text: "This leaked image PROVES the government is hiding extraterrestrials in Karachi. The face is clearly NOT human. RT before censorship! 👽", likes: 8840, comments: 1230 },
  { id: 5, user: "Daily Lahore", initials: "DL", avatarColor: "#0f9960", time: "3 hours ago", text: "The Lahore Literary Festival 2025 was a wonderful celebration of Pakistani authors and poetry. Great turnout this year with over 50,000 attendees.", likes: 562, comments: 34 },
  { id: 6, user: "ViralHealthGuru", initials: "VH", avatarColor: "#e04040", time: "30 minutes ago", text: "DOCTORS SHOCKED: 5G towers cause aging and this AI-generated image proves it! Look at the face — completely synthetic. Forward to 10 people NOW to save your family.", likes: 12400, comments: 2100 },
  { id: 7, user: "Usman Tariq", initials: "UT", avatarColor: "#1877f2", time: "8 hours ago", text: "Proud moment — my son passed his FCPS Part 1 today! Years of dedication and sacrifice finally paying off. Mashallah, may Allah bless him always.", likes: 934, comments: 203 },
  { id: 8, user: "Usman Tariq", initials: "UT", avatarColor: "#1877f2", time: "8 hours ago", text: "WIN MONEY TODAY!", likes: 10, comments: 10,},
];

// ─── CONTENT CLASSIFICATION MODULE ───────────────────────────────────────────
// Calls the local Flask server, which uses the free HuggingFace
// facebook/bart-large-mnli model for zero-shot text classification.
async function classifyPostWithAPI(postText) {
  const response = await fetch("http://localhost:5000/classify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: postText }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Server error: " + response.status);
  }

  return data;
}
// ─────────────────────────────────────────────────────────────────────────────

function ConfidenceBar({ confidence, isAI }) {
  const color = isAI
    ? confidence > 90 ? "#e04040" : "#f97316"
    : "#1a7f3c";
  return (
    <div className="confidence-bar">
      <p className="conf-label">
        {isAI
          ? `Misinformation Confidence: ${confidence}%`
          : `Authenticity Confidence: ${confidence}%`}
      </p>
      <div className="conf-track">
        <div className="conf-fill" style={{ width: `${confidence}%`, background: color }} />
      </div>
    </div>
  );
}

function PostCard({ post, result }) {
  const isAI = result?.is_AI_generated;
  const isPending = result === null;
  const isError = result?.category === "error";

  return (
    <article className={`post-card ${isAI ? "ai-detected" : ""}`}>

      {isPending && (
        <div className="pending-overlay">
          <div className="spinner" />
          <span className="pending-text">Classifying with BART-MNLI model…</span>
        </div>
      )}

      {result && isAI && !isError && (
        <div className="ai-banner">
          <div className="ai-icon">⚠</div>
          <div>
            <p className="ai-title">Misleading Content Detected</p>
          </div>
          <span className="ai-badge">FLAGGED</span>
        </div>
      )}

      {result && !isAI && !isError && (
        <div className="safe-banner">✓ Authentic — no misinformation detected</div>
      )}

      {isError && (
        <div className="error-banner">
          ⚠ Classification failed — {result.reason}
        </div>
      )}

      <div className="post-header">
        <div className="avatar" style={{ background: post.avatarColor }}>
          {post.initials}
        </div>
        <div>
          <p className="post-user">{post.user}</p>
          <p className="post-meta">{post.time}</p>
        </div>
      </div>

      <p className="post-body">{post.text}</p>

      {result && !isError && (
        <ConfidenceBar confidence={result.confidence} isAI={isAI} />
      )}

      <div className="post-footer">
        <button className="action-btn">👍 {post.likes.toLocaleString()}</button>
        <button className="action-btn">💬 {post.comments}</button>
        <button className="action-btn">↗ Share</button>
      </div>
    </article>
  );
}

export default function App() {
  const [results, setResults] = useState({});
  const [classifying, setClassifying] = useState(false);
  const [filter, setFilter] = useState("all");
  const [globalError, setGlobalError] = useState(null);

  const aiCount = Object.values(results).filter((r) => r?.is_AI_generated && r.category !== "error").length;
  const safeCount = Object.values(results).filter((r) => r && !r.is_AI_generated && r.category !== "error").length;
  const pendingCount = POSTS.length - Object.keys(results).length;

  async function runClassification() {
    setClassifying(true);
    setResults({});
    setFilter("all");
    setGlobalError(null);

    for (const post of POSTS) {
      setResults((prev) => ({ ...prev, [post.id]: null }));
      try {
        const result = await classifyPostWithAPI(post.text);
        setResults((prev) => ({ ...prev, [post.id]: result }));
      } catch (e) {
        const msg = e.message || "Unknown error";

        setGlobalError(msg);

        setResults((prev) => ({
          ...prev,
          [post.id]: {
            is_AI_generated: false,
            confidence: 0,
            category: "error",
            reason: msg,
          },
        }));
      }
    }
    setClassifying(false);
  }

  const filteredPosts = useMemo(() => {
    if (filter === "ai") return POSTS.filter((p) => results[p.id]?.is_AI_generated);
    if (filter === "safe") return POSTS.filter((p) => results[p.id] && !results[p.id].is_AI_generated);
    return POSTS;
  }, [filter, results]);

  return (
    <div className="app">
      <header className="app-header">
        <span className="logo">facebook</span>
        <span className="header-subtitle">Adaptive Feed — BART-MNLI Classifier</span>
      </header>
      <main className="layout">

        {globalError && (
          <div className="error-note">
            <strong>⚠ Error:</strong> {globalError}
            {globalError.includes("loading") && (
              <span> — Wait 20 seconds and try again.</span>
            )}
            {globalError.includes("token") && (
              <span> — Check your HF_TOKEN in server.py.</span>
            )}
            {globalError.includes("reach") && (
              <span> — Make sure server.py is running: <code>python server.py</code></span>
            )}
          </div>
        )}

        <div className="stats-bar">
          <div className="stat-card">
            <p className="stat-val" style={{ color: "#e04040" }}>{aiCount}</p>
            <p className="stat-lbl">Flagged</p>
          </div>
          <div className="stat-card">
            <p className="stat-val" style={{ color: "#1a7f3c" }}>{safeCount}</p>
            <p className="stat-lbl">Authentic</p>
          </div>
          <div className="stat-card">
            <p className="stat-val" style={{ color: "#888" }}>{pendingCount}</p>
            <p className="stat-lbl">Pending</p>
          </div>
        </div>

        <button className="classify-btn" onClick={runClassification} disabled={classifying}>
          {classifying ? "Classifying via BART-MNLI…" : "▶ Run AI Classification on All Posts"}
        </button>

        {Object.keys(results).length > 0 && (
          <div className="filter-bar">
            <button className={`filter-btn ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>All Posts</button>
            <button className={`filter-btn ${filter === "ai" ? "active" : ""}`} onClick={() => setFilter("ai")}>Flagged ({aiCount})</button>
            <button className={`filter-btn ${filter === "safe" ? "active" : ""}`} onClick={() => setFilter("safe")}>Authentic ({safeCount})</button>
          </div>
        )}

        <section className="feed">
          {filteredPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              result={post.id in results ? results[post.id] : undefined}
            />
          ))}
        </section>
      </main>
    </div>
  );
}
