import { useState, useRef, useEffect } from "react";
import * as pdfjsLib from "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";

pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const MODEL = "llama-3.3-70b-versatile";

const systemPrompt = (context) =>
    `You are a precise document assistant. Answer questions ONLY using the content from the provided PDF document. If the answer is not found in the document, say so clearly. Be concise and cite relevant parts.\n\nPDF CONTENT:\n${context}`;

export default function ChatWithPDF() {
    const [apiKey, setApiKey] = useState("");
    const [apiKeySaved, setApiKeySaved] = useState(false);
    const [apiKeyInput, setApiKeyInput] = useState("");
    const [keyError, setKeyError] = useState("");
    const [pdfText, setPdfText] = useState("");
    const [pdfName, setPdfName] = useState("");
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [extracting, setExtracting] = useState(false);
    const [dragOver, setDragOver] = useState(false);
    const fileRef = useRef();
    const chatRef = useRef();
    const inputRef = useRef();

    useEffect(() => {
        if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }, [messages, loading]);

    const saveApiKey = () => {
        const trimmed = apiKeyInput.trim();
        if (!trimmed) { setKeyError("Please enter your Groq API key."); return; }
        if (!trimmed.startsWith("gsk_")) { setKeyError("Invalid key — Groq keys start with gsk_..."); return; }
        setApiKey(trimmed);
        setApiKeySaved(true);
        setKeyError("");
    };

    const extractPDF = async (file) => {
        setExtracting(true);
        setPdfName(file.name);
        setMessages([]);
        try {
            const arrayBuffer = await file.arrayBuffer();
            const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
            let fullText = "";
            for (let i = 1; i <= pdf.numPages; i++) {
                const page = await pdf.getPage(i);
                const content = await page.getTextContent();
                fullText += content.items.map((s) => s.str).join(" ") + "\n";
            }
            setPdfText(fullText.trim());
            setMessages([{
                role: "assistant",
                content: `📄 ${file.name} loaded (${pdf.numPages} page${pdf.numPages > 1 ? "s" : ""}). Ask me anything about its contents!`,
            }]);
        } catch {
            setMessages([{ role: "assistant", content: "⚠️ Failed to extract PDF. Please try another file." }]);
        }
        setExtracting(false);
    };

    const handleFile = (file) => {
        if (file && file.type === "application/pdf") extractPDF(file);
    };

    const sendMessage = async () => {
        if (!input.trim() || !pdfText || loading) return;
        const userMsg = input.trim();
        setInput("");
        const newMessages = [...messages, { role: "user", content: userMsg }];
        setMessages(newMessages);
        setLoading(true);

        try {
            const groqMessages = [
                { role: "system", content: systemPrompt(pdfText.slice(0, 24000)) },
                ...newMessages.map((m) => ({ role: m.role, content: m.content })),
            ];

            const res = await fetch(GROQ_API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    model: MODEL,
                    messages: groqMessages,
                    max_tokens: 1024,
                    temperature: 0.3,
                }),
            });

            const data = await res.json();

            if (data.error) {
                setMessages([...newMessages, { role: "assistant", content: `⚠️ Groq Error: ${data.error.message}` }]);
            } else {
                const reply = data.choices?.[0]?.message?.content || "No response.";
                setMessages([...newMessages, { role: "assistant", content: reply }]);
            }
        } catch {
            setMessages([...newMessages, { role: "assistant", content: "⚠️ Network error. Check your API key and connection." }]);
        }

        setLoading(false);
        setTimeout(() => inputRef.current?.focus(), 50);
    };

    const handleKey = (e) => {
        if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    };

    // ── API Key Screen ──────────────────────────────────────────────
    if (!apiKeySaved) {
        return (
            <div style={{
                minHeight: "100vh", background: "#0a0f1e",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "'Segoe UI', sans-serif", color: "#e2e8f0", padding: 16,
            }}>
                <div style={{
                    background: "#0f172a", border: "1px solid #1e293b", borderRadius: 20,
                    padding: "48px 40px", width: "100%", maxWidth: 420, textAlign: "center",
                    boxShadow: "0 0 60px #f97316 18",
                }}>
                    <div style={{ fontSize: 48, marginBottom: 16 }}>⚡</div>
                    <h2 style={{ margin: "0 0 6px", fontSize: 24, color: "#f8fafc", fontWeight: 700 }}>
                        Groq API Key
                    </h2>
                    <p style={{ margin: "0 0 6px", fontSize: 13, color: "#64748b", lineHeight: 1.7 }}>
                        Get your <b style={{ color: "#f97316" }}>free</b> key from{" "}
                        <a href="https://console.groq.com" target="_blank" rel="noreferrer"
                            style={{ color: "#f97316", textDecoration: "none", fontWeight: 600 }}>
                            console.groq.com
                        </a>
                    </p>
                    <p style={{ margin: "0 0 24px", fontSize: 12, color: "#475569" }}>
                        Sign up → API Keys → Create → Copy &nbsp;|&nbsp; No credit card needed
                    </p>

                    <input
                        type="password"
                        placeholder="gsk_..."
                        value={apiKeyInput}
                        onChange={(e) => { setApiKeyInput(e.target.value); setKeyError(""); }}
                        onKeyDown={(e) => e.key === "Enter" && saveApiKey()}
                        autoFocus
                        style={{
                            width: "100%", boxSizing: "border-box",
                            background: "#1e293b", border: `1px solid ${keyError ? "#ef4444" : "#334155"}`,
                            borderRadius: 10, padding: "13px 16px",
                            color: "#f1f5f9", fontSize: 14, fontFamily: "monospace",
                            outline: "none", marginBottom: keyError ? 8 : 20,
                            transition: "border-color 0.2s",
                        }}
                    />
                    {keyError && (
                        <div style={{ color: "#ef4444", fontSize: 12, marginBottom: 16, textAlign: "left" }}>
                            {keyError}
                        </div>
                    )}

                    <button
                        onClick={saveApiKey}
                        style={{
                            width: "100%",
                            background: "linear-gradient(135deg, #f97316, #ea580c)",
                            border: "none", borderRadius: 10, padding: "13px 0",
                            cursor: "pointer", color: "#fff", fontWeight: 700,
                            fontSize: 15, letterSpacing: "0.05em", fontFamily: "inherit",
                            transition: "opacity 0.2s",
                        }}
                        onMouseOver={(e) => e.target.style.opacity = 0.9}
                        onMouseOut={(e) => e.target.style.opacity = 1}
                    >
                        START CHATTING →
                    </button>

                    <p style={{ marginTop: 20, fontSize: 11, color: "#334155", lineHeight: 1.6 }}>
                        Key stays in memory only — never stored or sent anywhere except Groq's API.
                    </p>
                </div>
                <style>{`input::placeholder { color: #334155; }`}</style>
            </div>
        );
    }

    // ── Main App ────────────────────────────────────────────────────
    return (
        <div style={{
            minHeight: "100vh", background: "#0a0f1e",
            fontFamily: "'Segoe UI', sans-serif",
            display: "flex", flexDirection: "column", alignItems: "center",
            color: "#e2e8f0",
        }}>
            {/* Header */}
            <header style={{
                width: "100%", borderBottom: "1px solid #1e293b",
                padding: "16px 32px", display: "flex", alignItems: "center", gap: 14,
                background: "#0f172a", boxSizing: "border-box",
            }}>
                <div style={{
                    width: 38, height: 38,
                    background: "linear-gradient(135deg, #f97316, #ea580c)",
                    borderRadius: 8, display: "flex", alignItems: "center",
                    justifyContent: "center", fontSize: 20, flexShrink: 0,
                }}>⚡</div>
                <div>
                    <div style={{ fontSize: 17, fontWeight: 700, color: "#f8fafc", letterSpacing: "0.02em" }}>
                        PDF Chat
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", letterSpacing: "0.1em", textTransform: "uppercase" }}>
                        Powered by Groq · Free
                    </div>
                </div>

                {pdfName && (
                    <div style={{
                        marginLeft: "auto", background: "#1e293b", border: "1px solid #334155",
                        borderRadius: 20, padding: "5px 14px", fontSize: 12, color: "#f97316",
                        maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                    }}>
                        📄 {pdfName}
                    </div>
                )}

                <button
                    onClick={() => { setApiKeySaved(false); setApiKeyInput(""); setApiKey(""); }}
                    title="Change API Key"
                    style={{
                        marginLeft: pdfName ? 8 : "auto",
                        background: "transparent", border: "1px solid #1e293b",
                        borderRadius: 8, padding: "5px 12px", cursor: "pointer",
                        color: "#475569", fontSize: 11, letterSpacing: "0.08em", fontFamily: "inherit",
                    }}
                >
                    🔑 KEY
                </button>
            </header>

            <div style={{
                flex: 1, width: "100%", maxWidth: 780,
                display: "flex", flexDirection: "column",
                padding: "0 16px", boxSizing: "border-box",
                height: "calc(100vh - 71px)",
            }}>

                {/* Upload Zone */}
                {!pdfText && !extracting && (
                    <div
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files[0]); }}
                        onClick={() => fileRef.current.click()}
                        style={{
                            margin: "48px auto", width: "100%", maxWidth: 480,
                            border: `2px dashed ${dragOver ? "#f97316" : "#1e293b"}`,
                            borderRadius: 16, padding: "56px 32px", textAlign: "center",
                            cursor: "pointer", background: dragOver ? "#1a0f00" : "#0f172a",
                            transition: "all 0.2s",
                        }}
                    >
                        <div style={{ fontSize: 52, marginBottom: 16 }}>📄</div>
                        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8, color: "#f8fafc" }}>
                            Drop your PDF here
                        </div>
                        <div style={{ fontSize: 14, color: "#475569", marginBottom: 28 }}>or click to browse</div>
                        <div style={{
                            display: "inline-block",
                            background: "linear-gradient(135deg, #f97316, #ea580c)",
                            color: "#fff", padding: "11px 32px", borderRadius: 8,
                            fontSize: 14, fontWeight: 700, letterSpacing: "0.06em",
                        }}>CHOOSE FILE</div>
                    </div>
                )}

                {extracting && (
                    <div style={{ textAlign: "center", padding: "80px 0", color: "#f97316" }}>
                        <div style={{ fontSize: 40, marginBottom: 16 }}>⚙️</div>
                        <div style={{ fontSize: 16 }}>Extracting text from PDF…</div>
                    </div>
                )}

                {/* Chat */}
                {pdfText && (
                    <>
                        <div ref={chatRef} style={{
                            flex: 1, overflowY: "auto", padding: "24px 0 16px",
                            display: "flex", flexDirection: "column", gap: 16,
                        }}>
                            {messages.map((m, i) => (
                                <div key={i} style={{
                                    display: "flex",
                                    justifyContent: m.role === "user" ? "flex-end" : "flex-start",
                                }}>
                                    {m.role === "assistant" && (
                                        <div style={{
                                            width: 30, height: 30, borderRadius: 8,
                                            background: "linear-gradient(135deg, #f97316, #ea580c)",
                                            display: "flex", alignItems: "center", justifyContent: "center",
                                            fontSize: 15, marginRight: 10, flexShrink: 0, marginTop: 2,
                                        }}>⚡</div>
                                    )}
                                    <div style={{
                                        maxWidth: "74%",
                                        background: m.role === "user" ? "#1e293b" : "#0f172a",
                                        border: m.role === "user" ? "1px solid #334155" : "1px solid #1e293b",
                                        borderRadius: m.role === "user" ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                                        padding: "12px 16px", fontSize: 14, lineHeight: 1.7,
                                        color: "#e2e8f0", whiteSpace: "pre-wrap",
                                    }}>
                                        {m.content}
                                    </div>
                                </div>
                            ))}
                            {loading && (
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                    <div style={{
                                        width: 30, height: 30, borderRadius: 8,
                                        background: "linear-gradient(135deg, #f97316, #ea580c)",
                                        display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15,
                                    }}>⚡</div>
                                    <div style={{
                                        background: "#0f172a", border: "1px solid #1e293b",
                                        borderRadius: "18px 18px 18px 4px",
                                        padding: "14px 20px", display: "flex", gap: 6, alignItems: "center",
                                    }}>
                                        {[0, 1, 2].map((n) => (
                                            <div key={n} style={{
                                                width: 7, height: 7, borderRadius: "50%", background: "#f97316",
                                                animation: `bounce 1s ease-in-out ${n * 0.15}s infinite`,
                                            }} />
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Input bar */}
                        <div style={{ padding: "12px 0 20px", display: "flex", gap: 10, alignItems: "flex-end" }}>
                            <textarea
                                ref={inputRef}
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKey}
                                placeholder="Ask a question about the document…"
                                rows={1}
                                style={{
                                    flex: 1, background: "#0f172a", border: "1px solid #1e293b",
                                    borderRadius: 12, padding: "12px 16px", color: "#e2e8f0",
                                    fontSize: 14, fontFamily: "inherit", resize: "none", outline: "none",
                                    lineHeight: 1.5, maxHeight: 120, overflowY: "auto", transition: "border-color 0.2s",
                                }}
                                onFocus={(e) => (e.target.style.borderColor = "#f97316")}
                                onBlur={(e) => (e.target.style.borderColor = "#1e293b")}
                            />
                            <button
                                onClick={sendMessage}
                                disabled={!input.trim() || loading}
                                style={{
                                    background: input.trim() && !loading
                                        ? "linear-gradient(135deg, #f97316, #ea580c)" : "#1e293b",
                                    border: "none", borderRadius: 12, width: 46, height: 46,
                                    cursor: input.trim() && !loading ? "pointer" : "not-allowed",
                                    fontSize: 18, display: "flex", alignItems: "center",
                                    justifyContent: "center", transition: "all 0.2s", flexShrink: 0, color: "#fff",
                                }}
                            >➤</button>
                            <button
                                onClick={() => fileRef.current.click()}
                                title="Upload new PDF"
                                style={{
                                    background: "#0f172a", border: "1px solid #1e293b", borderRadius: 12,
                                    width: 46, height: 46, cursor: "pointer", fontSize: 17,
                                    display: "flex", alignItems: "center", justifyContent: "center",
                                    flexShrink: 0, color: "#475569",
                                }}
                            >📎</button>
                        </div>
                    </>
                )}
            </div>

            <input ref={fileRef} type="file" accept="application/pdf"
                style={{ display: "none" }} onChange={(e) => handleFile(e.target.files[0])} />

            <style>{`
        @keyframes bounce {
          0%, 100% { transform: translateY(0); opacity: 0.4; }
          50% { transform: translateY(-6px); opacity: 1; }
        }
        textarea::placeholder { color: #334155; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #0a0f1e; }
        ::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 3px; }
      `}</style>
        </div>
    );
}