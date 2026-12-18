
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import api from "../api";
import "./Library.css";

const emptyCard = {
    subject: "",
    topic: "",
    question: "",
    answer: "",
    category: "concept",
    importance: "medium"
};

const categoryLabels = {
    definition: "Definition",
    concept: "Concept",
    formula: "Formula",
    law: "Law",
    process: "Process",
    example: "Example",
    comparison: "Comparison",
    exam_tip: "Exam tip",
    common_mistake: "Common mistake"
};

function Library() {
    const navigate = useNavigate();

    // Existing library data
    const [cards, setCards] = useState([]);
    const [loadingLibrary, setLoadingLibrary] = useState(true);

    // AI generation settings
    const [mode, setMode] = useState("topic");
    const [subject, setSubject] = useState("");
    const [topic, setTopic] = useState("");
    const [notes, setNotes] = useState("");
    const [difficulty, setDifficulty] = useState("mixed");
    const [cardCount, setCardCount] = useState("12");

    // AI generation results
    const [generatedCards, setGeneratedCards] = useState([]);

    // The subject and topic these cards were generated for. The form
    // can change before saving, so do not read them from the form.
    const [generatedFor, setGeneratedFor] = useState({ subject: "", topic: "" });

    const [generating, setGenerating] = useState(false);
    const [savingGenerated, setSavingGenerated] = useState(false);
    const [generationError, setGenerationError] = useState("");
    const [generationMessage, setGenerationMessage] = useState("");

    // Library search and filtering
    const [search, setSearch] = useState("");
    const [selectedSubject, setSelectedSubject] = useState("All");

    // Manual creation and editing
    const [showManualForm, setShowManualForm] = useState(false);
    const [manualForm, setManualForm] = useState(emptyCard);
    const [editingId, setEditingId] = useState(null);
    const [manualSaving, setManualSaving] = useState(false);

    // Used to bring the edit form into view.
    const savedLibraryRef = useRef(null);

    const [libraryError, setLibraryError] = useState("");
    const [notice, setNotice] = useState("");

    // Load saved flashcards.
    const fetchCards = useCallback(async () => {
        const response = await api.get("/cards");

        const data = Array.isArray(response.data)
            ? response.data
            : response.data.cards || [];

        setCards(data);
    }, []);

    useEffect(() => {
        const loadLibrary = async () => {
            try {
                await fetchCards();
            } catch (err) {
                if (err.response?.status === 401) {
                    localStorage.removeItem("token");
                    navigate("/");
                    return;
                }

                setLibraryError("Unable to load your library.");
            } finally {
                setLoadingLibrary(false);
            }
        };

        loadLibrary();
    }, [fetchCards, navigate]);

    // Generate cards using Gemini.
    const handleGenerate = async (e) => {
        e.preventDefault();

        setGenerationError("");
        setGenerationMessage("");
        setGeneratedCards([]);
        setGenerating(true);

        try {
            const payload = {
                mode,
                subject: subject.trim() || "General",
                topic: topic.trim(),
                difficulty,
                count: Number(cardCount)
            };

            if (mode === "notes") {
                payload.notes = notes.trim();
            }

            const response = await api.post(
                "/cards/generate",
                payload
            );

            if (!Array.isArray(response.data.cards)) {
                throw new Error("Invalid response from AI.");
            }

            const previewCards = response.data.cards.map(
                (card, index) => ({
                    ...card,
                    previewId: index,
                    selected: true
                })
            );

            setGeneratedCards(previewCards);
            setGeneratedFor({
                subject: response.data.subject,
                topic: response.data.topic
            });

            setGenerationMessage(
                `${previewCards.length} flashcards generated. Review them before saving.`
            );

        } catch (err) {
            if (err.response?.status === 401) {
                localStorage.removeItem("token");
                navigate("/");
                return;
            }

            setGenerationError(
                err.response?.data?.message ||
                err.message ||
                "Flashcard generation failed."
            );
        } finally {
            setGenerating(false);
        }
    };

    // Select or deselect one generated card.
    const toggleGeneratedCard = (previewId) => {
        setGeneratedCards((previous) =>
            previous.map((card) =>
                card.previewId === previewId
                    ? { ...card, selected: !card.selected }
                    : card
            )
        );
    };

    // Edit an AI-generated card before saving.
    const updateGeneratedCard = (previewId, field, value) => {
        setGeneratedCards((previous) =>
            previous.map((card) =>
                card.previewId === previewId
                    ? { ...card, [field]: value }
                    : card
            )
        );
    };

    // Remove one generated card from the preview.
    const removeGeneratedCard = (previewId) => {
        setGeneratedCards((previous) =>
            previous.filter(
                (card) => card.previewId !== previewId
            )
        );
    };

    // Save selected generated cards to MongoDB.
    const handleSaveGenerated = async () => {
        const selectedCards = generatedCards.filter(
            (card) => card.selected
        );

        if (selectedCards.length === 0) {
            setGenerationError("Select at least one card to save.");
            return;
        }

        if (selectedCards.some(
            (card) => !card.question.trim() || !card.answer.trim()
        )) {
            setGenerationError(
                "Every selected card must have a question and answer."
            );
            return;
        }

        setSavingGenerated(true);
        setGenerationError("");

        try {
            // Send each selected card to the existing create endpoint.
            const results = await Promise.allSettled(
                selectedCards.map((card) =>
                    api.post("/cards", {
                        subject: generatedFor.subject,
                        topic: generatedFor.topic,
                        question: card.question.trim(),
                        answer: card.answer.trim(),
                        category: card.category,
                        importance: card.importance
                    })
                )
            );

            const failedIds = new Set();

            let savedCount = 0;

            results.forEach((result, index) => {
                if (result.status === "fulfilled") {
                    savedCount++;
                } else {
                    failedIds.add(selectedCards[index].previewId);
                }
            });

            // Remove only the saved cards. Unselected cards stay, and
            // failed cards stay so they can be retried.
            setGeneratedCards((previous) =>
                previous.filter((card) =>
                    !card.selected || failedIds.has(card.previewId)
                )
            );

            await fetchCards();

            setGenerationMessage(
                `${savedCount} card${savedCount === 1 ? "" : "s"} saved successfully.` +
                (failedIds.size > 0
                    ? ` ${failedIds.size} card(s) could not be saved.`
                    : "")
            );

        } catch (err) {
            setGenerationError(
                "Unable to refresh your library. Check the saved cards and try again."
            );
        } finally {
            setSavingGenerated(false);
        }
    };

    // Toggle between generation modes.
    const changeMode = (nextMode) => {
        setMode(nextMode);
        setGenerationError("");
        setGenerationMessage("");
        setGeneratedCards([]);
    };

    // Manual card creation.
    const handleManualChange = (e) => {
        const { name, value } = e.target;

        setManualForm((previous) => ({
            ...previous,
            [name]: value
        }));
    };

    const resetManualForm = () => {
        setManualForm(emptyCard);
        setEditingId(null);
        setShowManualForm(false);
    };

    const handleManualSubmit = async (e) => {
        e.preventDefault();

        setManualSaving(true);
        setLibraryError("");
        setNotice("");

        try {
            const payload = {
                ...manualForm,
                subject: manualForm.subject.trim(),
                topic: manualForm.topic.trim(),
                question: manualForm.question.trim(),
                answer: manualForm.answer.trim()
            };

            if (editingId) {
                const response = await api.put(
                    `/cards/${editingId}`,
                    payload
                );

                setNotice("Flashcard updated successfully.");

                setCards((previous) =>
                    previous.map((card) =>
                        card._id === editingId
                            ? response.data.card
                            : card
                    )
                );
            } else {
                await api.post("/cards", payload);

                setNotice("Flashcard added successfully.");

                await fetchCards();
            }

            resetManualForm();

        } catch (err) {
            setLibraryError(
                err.response?.data?.message ||
                "Unable to save flashcard."
            );
        } finally {
            setManualSaving(false);
        }
    };

    // Open existing card in editing form.
    const handleEdit = (card) => {
        setManualForm({
            subject: card.subject || "",
            topic: card.topic || "",
            question: card.question || "",
            answer: card.answer || "",
            category: card.category || "concept",
            importance: card.importance || "medium"
        });

        setEditingId(card._id);
        setShowManualForm(true);

        savedLibraryRef.current.scrollIntoView({
            behavior: "smooth"
        });
    };

    // Delete saved card.
    const handleDelete = async (id) => {
        if (!window.confirm("Delete this flashcard?")) {
            return;
        }

        setLibraryError("");

        try {
            await api.delete(`/cards/${id}`);

            setCards((previous) =>
                previous.filter((card) => card._id !== id)
            );

            setNotice("Flashcard deleted successfully.");

            // If that was the last card in the chosen subject, show all subjects.
            const subjectStillExists = cards.some(
                (card) => card._id !== id && card.subject === selectedSubject
            );

            if (!subjectStillExists) {
                setSelectedSubject("All");
            }

        } catch (err) {
            setLibraryError(
                err.response?.data?.message ||
                "Unable to delete flashcard."
            );
        }
    };

    // Logout.
    const handleLogout = () => {
        localStorage.removeItem("token");
        navigate("/");
    };

    // Available subjects.
    const subjects = useMemo(
        () => [
            "All",
            ...new Set(
                cards.map((card) => card.subject).filter(Boolean)
            )
        ],
        [cards]
    );

    // Search and filter saved cards.
    const filteredCards = useMemo(() => {
        return cards.filter((card) => {
            const query = search.toLowerCase();

            const matchesSearch = [
                card.subject,
                card.topic,
                card.question,
                card.answer,
                card.category
            ].some((value) =>
                value?.toLowerCase().includes(query)
            );

            const matchesSubject =
                selectedSubject === "All" ||
                card.subject === selectedSubject;

            return matchesSearch && matchesSubject;
        });
    }, [cards, search, selectedSubject]);

    const selectedCount = generatedCards.filter(
        (card) => card.selected
    ).length;

    return (
        <div className="library-page">

            {/* Top navigation */}

            <header className="library-header">

                <Link to="/dashboard" className="library-brand">
                    <span className="library-brand-mark">r.</span>
                    <span>recallos</span>
                </Link>

                <nav className="library-nav">
                    <Link to="/dashboard">Overview</Link>
                    <Link to="/library" className="active">My Library</Link>
                    <Link to="/revision">Revision</Link>
                </nav>

                <button
                    className="library-logout"
                    onClick={handleLogout}
                >
                    Sign out ↗
                </button>

            </header>

            <main className="library-main">

                {/* Page introduction */}

                <section className="library-intro">
                    <div>
                        <p className="library-kicker">
                            YOUR PERSONAL KNOWLEDGE SPACE
                        </p>

                        <h1>My library<span>.</span></h1>

                        <p>
                            Turn what you study into questions worth remembering.
                            Let AI do the preparation; you focus on learning.
                        </p>
                    </div>

                    <div className="library-intro-stat">
                        <strong>{cards.length}</strong>
                        <span>cards in your library</span>
                    </div>
                </section>

                {/* AI Card Studio */}

                <section className="ai-studio">

                    <div className="studio-heading">
                        <div>
                            <p className="library-kicker">
                                YOUR AI STUDY ASSISTANT
                            </p>

                            <h2>
                                Create your next
                                <br />
                                set of flashcards<span>.</span>
                            </h2>

                            <p>
                                Start with a topic or give AI your own notes.
                                We'll turn them into a structured revision set.
                            </p>
                        </div>

                        <div className="studio-symbol">
                            <span>✳</span>
                            <small>AI<br />STUDIO</small>
                        </div>
                    </div>

                    <div className="mode-selector">

                        <button
                            type="button"
                            className={mode === "topic" ? "mode-button active" : "mode-button"}
                            onClick={() => changeMode("topic")}
                        >
                            <span>✦</span>
                            Generate from a topic
                            <small>Recommended</small>
                        </button>

                        <button
                            type="button"
                            className={mode === "notes" ? "mode-button active" : "mode-button"}
                            onClick={() => changeMode("notes")}
                        >
                            <span>▤</span>
                            Generate from notes
                        </button>

                    </div>

                    <form onSubmit={handleGenerate}>

                        <div className="generator-fields">

                            <div className="studio-field">
                                <label htmlFor="ai-subject">
                                    Subject
                                    <span>Optional</span>
                                </label>

                                <input
                                    id="ai-subject"
                                    value={subject}
                                    onChange={(e) => setSubject(e.target.value)}
                                    placeholder="e.g. Physics, Operating Systems"
                                    maxLength={100}
                                />
                            </div>

                            <div className="studio-field">
                                <label htmlFor="ai-topic">
                                    Topic <span className="required">*</span>
                                </label>

                                <input
                                    id="ai-topic"
                                    value={topic}
                                    onChange={(e) => setTopic(e.target.value)}
                                    placeholder="e.g. Electrostatics, Deadlocks"
                                    maxLength={150}
                                    required
                                />
                            </div>

                        </div>

                        {mode === "notes" && (
                            <div className="studio-field notes-field">
                                <label htmlFor="ai-notes">
                                    Your study material
                                    <span>30–12,000 characters</span>
                                </label>

                                <textarea
                                    id="ai-notes"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Paste your lecture notes, textbook content or study material here..."
                                    rows={6}
                                    minLength={30}
                                    maxLength={12000}
                                    required
                                />

                                <div className="character-count">
                                    {notes.length.toLocaleString("en-IN")} / 12,000 characters
                                </div>
                            </div>
                        )}

                        <div className="generator-options">

                            <div className="studio-field">
                                <label htmlFor="card-count">
                                    Number of cards
                                </label>

                                <select
                                    id="card-count"
                                    value={cardCount}
                                    onChange={(e) => setCardCount(e.target.value)}
                                >
                                    <option value="5">5 cards</option>
                                    <option value="8">8 cards</option>
                                    <option value="12">12 cards</option>
                                    <option value="16">16 cards</option>
                                    <option value="20">20 cards</option>
                                </select>
                            </div>

                            <div className="studio-field">
                                <label htmlFor="difficulty">
                                    Difficulty
                                </label>

                                <select
                                    id="difficulty"
                                    value={difficulty}
                                    onChange={(e) => setDifficulty(e.target.value)}
                                >
                                    <option value="beginner">Beginner</option>
                                    <option value="intermediate">Intermediate</option>
                                    <option value="advanced">Advanced</option>
                                    <option value="mixed">Mixed difficulty</option>
                                </select>
                            </div>

                            <button
                                type="submit"
                                className="generate-button"
                                disabled={generating}
                            >
                                {generating
                                    ? "Generating..."
                                    : "✦ Generate flashcards"}
                            </button>

                        </div>

                    </form>

                    <div className="generation-hint">
                        <span>✳</span>
                        AI will identify important concepts, formulas, definitions,
                        laws and common mistakes where relevant.
                    </div>

                    {generationError && (
                        <div className="library-error">
                            {generationError}
                        </div>
                    )}

                    {generationMessage && (
                        <div className="library-message">
                            {generationMessage}
                        </div>
                    )}

                </section>

                {/* Generated card preview */}

                {generatedCards.length > 0 && (
                    <section className="generated-section">

                        <div className="generated-heading">
                            <div>
                                <p className="library-kicker">
                                    AI GENERATED CONTENT
                                </p>

                                <h2>Review your flashcards.</h2>

                                <p>
                                    Edit anything that needs improvement.
                                    Only selected cards will be saved.
                                </p>
                            </div>

                            <div className="generated-total">
                                <strong>{selectedCount}</strong>
                                <span>selected</span>
                            </div>
                        </div>

                        <div className="generated-actions">
                            <button
                                type="button"
                                onClick={() => {
                                    setGeneratedCards((previous) =>
                                        previous.map((card) => ({
                                            ...card,
                                            selected: true
                                        }))
                                    );
                                }}
                            >
                                Select all
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setGeneratedCards((previous) =>
                                        previous.map((card) => ({
                                            ...card,
                                            selected: false
                                        }))
                                    );
                                }}
                            >
                                Deselect all
                            </button>
                        </div>

                        <div className="generated-grid">

                            {generatedCards.map((card) => (
                                <article
                                    className="generated-card"
                                    key={card.previewId}
                                >

                                    <div className="generated-card-top">

                                        <label className="card-select">
                                            <input
                                                type="checkbox"
                                                checked={card.selected}
                                                onChange={() =>
                                                    toggleGeneratedCard(card.previewId)
                                                }
                                            />
                                            <span>Include in library</span>
                                        </label>

                                        <button
                                            type="button"
                                            className="remove-generated"
                                            onClick={() =>
                                                removeGeneratedCard(card.previewId)
                                            }
                                        >
                                            Remove
                                        </button>

                                    </div>

                                    <div className="generated-tags">

                                        <span className="category-tag">
                                            {categoryLabels[card.category] || "Concept"}
                                        </span>

                                        <span className={
                                            card.importance === "high"
                                                ? "importance-tag high"
                                                : "importance-tag"
                                        }>
                                            {card.importance === "high"
                                                ? "High priority"
                                                : "Medium priority"}
                                        </span>

                                    </div>

                                    <div className="generated-field">
                                        <label>Question</label>

                                        <textarea
                                            value={card.question}
                                            rows={3}
                                            onChange={(e) =>
                                                updateGeneratedCard(
                                                    card.previewId,
                                                    "question",
                                                    e.target.value
                                                )
                                            }
                                        />
                                    </div>

                                    <div className="generated-field">
                                        <label>Answer</label>

                                        <textarea
                                            value={card.answer}
                                            rows={3}
                                            onChange={(e) =>
                                                updateGeneratedCard(
                                                    card.previewId,
                                                    "answer",
                                                    e.target.value
                                                )
                                            }
                                        />
                                    </div>

                                    <div className="generated-card-controls">

                                        <select
                                            value={card.category}
                                            onChange={(e) =>
                                                updateGeneratedCard(
                                                    card.previewId,
                                                    "category",
                                                    e.target.value
                                                )
                                            }
                                            aria-label="Card category"
                                        >
                                            {Object.entries(categoryLabels).map(
                                                ([value, label]) => (
                                                    <option
                                                        key={value}
                                                        value={value}
                                                    >
                                                        {label}
                                                    </option>
                                                )
                                            )}
                                        </select>

                                        <select
                                            value={card.importance}
                                            onChange={(e) =>
                                                updateGeneratedCard(
                                                    card.previewId,
                                                    "importance",
                                                    e.target.value
                                                )
                                            }
                                            aria-label="Card importance"
                                        >
                                            <option value="high">High</option>
                                            <option value="medium">Medium</option>
                                        </select>

                                    </div>

                                </article>
                            ))}

                        </div>

                        <div className="save-generated-bar">
                            <div>
                                <strong>{selectedCount} cards selected</strong>
                                <span>These will be added to your Library.</span>
                            </div>

                            <button
                                type="button"
                                className="save-generated-button"
                                onClick={handleSaveGenerated}
                                disabled={savingGenerated || selectedCount === 0}
                            >
                                {savingGenerated
                                    ? "Saving cards..."
                                    : "Save selected cards →"}
                            </button>
                        </div>

                    </section>
                )}

                {/* Existing library */}

                <section className="saved-library" ref={savedLibraryRef}>

                    <div className="saved-library-heading">
                        <div>
                            <p className="library-kicker">
                                YOUR COLLECTION
                            </p>

                            <h2>Saved flashcards.</h2>

                            <p>
                                All your previously generated and manually
                                created cards in one place.
                            </p>
                        </div>

                        <button
                            type="button"
                            className="manual-add-button"
                            onClick={() => {
                                setEditingId(null);
                                setManualForm(emptyCard);
                                setShowManualForm(!showManualForm);
                            }}
                        >
                            + Add manually
                        </button>
                    </div>

                    {/* Manual form */}

                    {showManualForm && (
                        <form
                            className="manual-form"
                            onSubmit={handleManualSubmit}
                        >

                            <div className="manual-form-heading">
                                <h3>
                                    {editingId ? "Edit flashcard" : "Add a flashcard manually"}
                                </h3>

                                <button
                                    type="button"
                                    onClick={resetManualForm}
                                >
                                    ✕
                                </button>
                            </div>

                            <div className="manual-fields">

                                <input
                                    name="subject"
                                    placeholder="Subject"
                                    value={manualForm.subject}
                                    onChange={handleManualChange}
                                    required
                                />

                                <input
                                    name="topic"
                                    placeholder="Topic"
                                    value={manualForm.topic}
                                    onChange={handleManualChange}
                                    required
                                />

                                <textarea
                                    name="question"
                                    placeholder="Question"
                                    value={manualForm.question}
                                    onChange={handleManualChange}
                                    rows={2}
                                    required
                                />

                                <textarea
                                    name="answer"
                                    placeholder="Answer"
                                    value={manualForm.answer}
                                    onChange={handleManualChange}
                                    rows={2}
                                    required
                                />

                                <select
                                    name="category"
                                    value={manualForm.category}
                                    onChange={handleManualChange}
                                >
                                    {Object.entries(categoryLabels).map(
                                        ([value, label]) => (
                                            <option key={value} value={value}>
                                                {label}
                                            </option>
                                        )
                                    )}
                                </select>

                                <select
                                    name="importance"
                                    value={manualForm.importance}
                                    onChange={handleManualChange}
                                >
                                    <option value="high">High priority</option>
                                    <option value="medium">Medium priority</option>
                                </select>

                            </div>

                            <div className="manual-actions">
                                <button
                                    type="button"
                                    onClick={resetManualForm}
                                    className="manual-cancel"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="manual-save"
                                    disabled={manualSaving}
                                >
                                    {manualSaving
                                        ? "Saving..."
                                        : editingId
                                            ? "Update card"
                                            : "Create card"}
                                </button>
                            </div>

                        </form>
                    )}

                    {libraryError && (
                        <div className="library-error">{libraryError}</div>
                    )}

                    {notice && (
                        <div className="library-message">{notice}</div>
                    )}

                    {/* Search and subject filter */}

                    <div className="library-toolbar">

                        <input
                            type="search"
                            placeholder="Search questions, answers, topics..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />

                        <select
                            value={selectedSubject}
                            onChange={(e) => setSelectedSubject(e.target.value)}
                        >
                            {subjects.map((item) => (
                                <option key={item} value={item}>
                                    {item === "All" ? "All subjects" : item}
                                </option>
                            ))}
                        </select>

                    </div>

                    <div className="library-list-heading">
                        <h3>
                            {filteredCards.length} saved flashcards
                        </h3>
                    </div>

                    {loadingLibrary ? (
                        <div className="library-empty">
                            Loading your collection...
                        </div>
                    ) : cards.length > 0 && filteredCards.length === 0 ? (
                        <div className="library-empty">
                            <span>✳</span>
                            <h3>No matching flashcards.</h3>
                            <p>Try a different search or subject.</p>
                        </div>
                    ) : filteredCards.length === 0 ? (
                        <div className="library-empty">
                            <span>✳</span>
                            <h3>Your collection starts here.</h3>
                            <p>
                                Generate your first flashcards using AI
                                or create one manually.
                            </p>
                        </div>
                    ) : (

                        <div className="library-card-grid">

                            {filteredCards.map((card) => (
                                <article
                                    className="saved-card"
                                    key={card._id}
                                >

                                    <div className="saved-card-tags">
                                        <span>
                                            {card.subject}
                                        </span>

                                        <span>
                                            {categoryLabels[card.category] || "Concept"}
                                        </span>

                                        {card.importance === "high" && (
                                            <span className="high-tag">
                                                HIGH
                                            </span>
                                        )}
                                    </div>

                                    <p className="saved-card-topic">
                                        {card.topic}
                                    </p>

                                    <h3>{card.question}</h3>

                                    <details>
                                        <summary>Reveal answer</summary>
                                        <p>{card.answer}</p>
                                    </details>

                                    <div className="saved-card-footer">
                                        <span>
                                            {card.totalReviews || 0} reviews
                                        </span>

                                        <div>
                                            <button
                                                onClick={() => handleEdit(card)}
                                            >
                                                Edit
                                            </button>

                                            <button
                                                onClick={() => handleDelete(card._id)}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>

                                </article>
                            ))}

                        </div>
                    )}

                </section>

            </main>

            <footer className="library-footer">
                <span>recallos — built for better remembering.</span>
                <span>One card at a time.</span>
            </footer>

        </div>
    );
}

export default Library;
