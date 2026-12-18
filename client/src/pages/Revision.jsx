
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import api from "../api";
import "./Revision.css";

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

const ratings = [
    {
        value: "again",
        label: "Again",
        description: "Couldn't remember",
        interval: "10 minutes",
        symbol: "↻"
    },
    {
        value: "hard",
        label: "Hard",
        description: "Remembered with difficulty",
        interval: "1 day",
        symbol: "◷"
    },
    {
        value: "good",
        label: "Good",
        description: "Remembered correctly",
        interval: "3 days",
        symbol: "✓"
    },
    {
        value: "easy",
        label: "Easy",
        description: "Remembered effortlessly",
        interval: "7 days",
        symbol: "✦"
    }
];

function Revision() {
    const navigate = useNavigate();

    const [dueCards, setDueCards] = useState([]);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [confidence, setConfidence] = useState(null);
    const [answerRevealed, setAnswerRevealed] = useState(false);

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [sessionTotal, setSessionTotal] = useState(0);
    const [reviewedCount, setReviewedCount] = useState(0);

    // The first card in the due list is the current card.
    const currentCard = dueCards[0];

    // Load cards that are due for revision.
    // The server sends up to 20 cards at a time. alreadyReviewed keeps
    // the session progress when the next batch is loaded.
    const fetchDueCards = useCallback(async (alreadyReviewed = 0) => {
        setLoading(true);
        setError("");

        try {
            const response = await api.get("/cards/due");

            const { cards, totalDue } = response.data;

            setDueCards(cards);
            setSessionTotal(alreadyReviewed + totalDue);
            setReviewedCount(alreadyReviewed);
            setConfidence(null);
            setAnswerRevealed(false);

        } catch (err) {
            if (err.response?.status === 401) {
                localStorage.removeItem("token");
                navigate("/");
                return;
            }

            setError("Unable to load cards for revision.");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        fetchDueCards();
    }, [fetchDueCards]);

    // Record confidence before revealing the answer.
    const handleConfidence = (value) => {
        if (answerRevealed || submitting) return;

        setConfidence(value);
        setError("");
    };

    // Reveal the answer.
    const handleReveal = () => {
        if (!confidence) {
            setError(
                "First tell us how confident you are. Then reveal the answer."
            );
            return;
        }

        setAnswerRevealed(true);
        setError("");
    };

    // Submit the review and update the schedule.
    const handleRating = async (rating) => {
        if (!currentCard || !confidence || !answerRevealed) {
            return;
        }

        setSubmitting(true);
        setError("");
        setNotice("");

        try {
            await api.post(
                `/cards/${currentCard._id}/review`,
                {
                    confidence,
                    rating
                }
            );

            // Remove the reviewed card from the current session.
            setDueCards((previous) =>
                previous.filter(
                    (card) => card._id !== currentCard._id
                )
            );

            const newReviewedCount = reviewedCount + 1;
            setReviewedCount(newReviewedCount);

            setConfidence(null);
            setAnswerRevealed(false);

            const selectedRating = ratings.find(
                (item) => item.value === rating
            );

            setNotice(
                `Review recorded. Your next revision is scheduled in ${selectedRating.interval}.`
            );

            // That was the last card in this batch, so check for more.
            if (dueCards.length === 1) {
                await fetchDueCards(newReviewedCount);
            }

        } catch (err) {

            if (err.response?.status === 401) {
                localStorage.removeItem("token");
                navigate("/");
                return;
            }

            if (err.response?.status === 409) {
                setNotice(
                    "This card may already have been reviewed. Refreshing your session."
                );

                await fetchDueCards(reviewedCount);
            } else {
                setError(
                    err.response?.data?.message ||
                    "Unable to submit your review. Please try again."
                );
            }

        } finally {
            setSubmitting(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("token");
        navigate("/");
    };

    const progress = sessionTotal > 0
        ? Math.min(
            100,
            Math.round((reviewedCount / sessionTotal) * 100)
        )
        : 0;

    return (
        <div className="revision-page">

            {/* Navigation */}

            <header className="revision-header">

                <Link to="/dashboard" className="revision-brand">
                    <span className="revision-brand-mark">r.</span>
                    <span>recallos</span>
                </Link>

                <nav className="revision-nav">
                    <Link to="/dashboard">Overview</Link>
                    <Link to="/library">My Library</Link>
                    <Link to="/revision" className="active">
                        Revision
                    </Link>
                </nav>

                <button
                    className="revision-logout"
                    onClick={handleLogout}
                >
                    Sign out ↗
                </button>

            </header>

            <main className="revision-main">

                {/* Page heading */}

                <section className="revision-intro">
                    <div>
                        <p className="revision-kicker">
                            YOUR DAILY PRACTICE
                        </p>

                        <h1>
                            Time to remember<span>.</span>
                        </h1>

                        <p>
                            Don't just reread. Try to remember.
                            Your brain learns through retrieval.
                        </p>
                    </div>

                    <button
                        className="refresh-revision"
                        onClick={() => fetchDueCards()}
                        disabled={loading}
                    >
                        ↻ Refresh cards
                    </button>
                </section>

                {error && (
                    <div className="revision-error">{error}</div>
                )}

                {notice && (
                    <div className="revision-notice">{notice}</div>
                )}

                {loading ? (

                    <div className="revision-empty">
                        <h2>Preparing your revision session...</h2>
                        <p>Getting your due flashcards.</p>
                    </div>

                ) : dueCards.length === 0 && error ? (

                    /* Cards could not be loaded, so do not say "complete" */

                    <div className="revision-empty">
                        <h2>We couldn't load your cards.</h2>
                        <p>Check your connection, then press Refresh cards.</p>
                    </div>

                ) : sessionTotal === 0 ? (

                    /* Nothing was due when the page opened */

                    <div className="revision-empty">
                        <h2>Nothing to revise right now.</h2>
                        <p>
                            Add flashcards in your library, or come back
                            when your next revision is due.
                        </p>
                    </div>

                ) : dueCards.length === 0 ? (

                    /* All caught up */

                    <section className="revision-complete">

                        <div className="complete-symbol">✳</div>

                        <p className="revision-kicker">
                            SESSION COMPLETE
                        </p>

                        <h2>
                            That's a good day's work.
                        </h2>

                        <p>
                            You've reviewed all the cards currently due.
                            Come back when your next revision is scheduled.
                        </p>

                        <div className="complete-stats">

                            <div>
                                <strong>{reviewedCount}</strong>
                                <span>Cards reviewed</span>
                            </div>

                            <div>
                                <strong>{sessionTotal}</strong>
                                <span>Cards in session</span>
                            </div>

                        </div>

                        <div className="complete-actions">
                            <Link to="/library">
                                Explore my library
                            </Link>

                            <Link to="/dashboard">
                                Return to overview
                            </Link>
                        </div>

                    </section>

                ) : (

                    <div className="revision-layout">

                        {/* Main revision card */}

                        <section className="revision-workspace">

                            <div className="session-topline">

                                <div>
                                    <span className="session-label">
                                        CURRENT SESSION
                                    </span>

                                    <strong>
                                        {reviewedCount + 1} of {sessionTotal}
                                    </strong>
                                </div>

                                <span className="remaining-label">
                                    {sessionTotal - reviewedCount} remaining
                                </span>

                            </div>

                            <div className="session-progress">
                                <div
                                    className="session-progress-fill"
                                    style={{ width: `${progress}%` }}
                                />
                            </div>

                            <article className="recall-card">

                                <div className="recall-card-meta">

                                    <div>
                                        <span className="recall-subject">
                                            {currentCard.subject}
                                        </span>

                                        <span className="meta-divider">/</span>

                                        <span>{currentCard.topic}</span>
                                    </div>

                                    {currentCard.importance === "high" && (
                                        <span className="priority-label">
                                            HIGH PRIORITY
                                        </span>
                                    )}

                                </div>

                                <div className="recall-card-category">
                                    {categoryLabels[currentCard.category] || "Concept"}
                                </div>

                                <div className="question-area">

                                    <p className="question-label">
                                        QUESTION
                                    </p>

                                    <h2>{currentCard.question}</h2>

                                </div>

                                {/* Confidence selection */}

                                <section className="confidence-section">

                                    <p className="confidence-question">
                                        Before seeing the answer, how confident are you?
                                    </p>

                                    <div className="confidence-options">

                                        <button
                                            type="button"
                                            className={
                                                confidence === "sure"
                                                    ? "confidence-option selected"
                                                    : "confidence-option"
                                            }
                                            onClick={() =>
                                                handleConfidence("sure")
                                            }
                                            disabled={answerRevealed || submitting}
                                        >
                                            <span>✓</span>

                                            <div>
                                                <strong>I'm confident</strong>
                                                <small>I think I know this</small>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            className={
                                                confidence === "not_sure"
                                                    ? "confidence-option selected"
                                                    : "confidence-option"
                                            }
                                            onClick={() =>
                                                handleConfidence("not_sure")
                                            }
                                            disabled={answerRevealed || submitting}
                                        >
                                            <span>?</span>

                                            <div>
                                                <strong>Not sure</strong>
                                                <small>I might need a hint</small>
                                            </div>
                                        </button>

                                    </div>

                                </section>

                                {/* Answer */}

                                {!answerRevealed ? (

                                    <button
                                        className="reveal-answer-button"
                                        onClick={handleReveal}
                                        disabled={submitting}
                                    >
                                        Reveal answer
                                        <span>↓</span>
                                    </button>

                                ) : (

                                    <section className="answer-section">

                                        <div className="answer-heading">
                                            <span>THE ANSWER</span>
                                            <span>Take a moment to compare</span>
                                        </div>

                                        <p>{currentCard.answer}</p>

                                    </section>

                                )}

                                {/* Rating buttons */}

                                {answerRevealed && (

                                    <section className="rating-section">

                                        <p>
                                            How well did you remember?
                                        </p>

                                        <div className="rating-options">

                                            {ratings.map((item) => (

                                                <button
                                                    key={item.value}
                                                    type="button"
                                                    className={`rating-button rating-${item.value}`}
                                                    onClick={() =>
                                                        handleRating(item.value)
                                                    }
                                                    disabled={submitting}
                                                >

                                                    <span className="rating-symbol">
                                                        {item.symbol}
                                                    </span>

                                                    <strong>{item.label}</strong>

                                                    <small>
                                                        {item.interval}
                                                    </small>

                                                </button>

                                            ))}

                                        </div>

                                        {submitting && (
                                            <p className="submitting-message">
                                                Saving your review...
                                            </p>
                                        )}

                                    </section>

                                )}

                            </article>

                        </section>

                        {/* Side information */}

                        <aside className="revision-sidebar">

                            <div className="session-summary">

                                <p className="revision-kicker">
                                    YOUR PROGRESS
                                </p>

                                <div className="progress-number">
                                    {progress}<small>%</small>
                                </div>

                                <p>
                                    Of this session completed
                                </p>

                                <div className="summary-divider" />

                                <div className="summary-stat">
                                    <span>Reviewed</span>
                                    <strong>{reviewedCount}</strong>
                                </div>

                                <div className="summary-stat">
                                    <span>Remaining</span>
                                    <strong>{sessionTotal - reviewedCount}</strong>
                                </div>

                            </div>

                            <div className="revision-tip">

                                <span className="tip-symbol">✳</span>

                                <h3>A little reminder</h3>

                                <p>
                                    Don't rate yourself based on how familiar
                                    the answer looks. Rate yourself based on
                                    what you could recall before revealing it.
                                </p>

                            </div>

                            <div className="confidence-note">

                                <h3>Why confidence matters</h3>

                                <p>
                                    When you're confident but cannot recall
                                    the correct answer, RecallOS records
                                    an overconfidence miss.
                                </p>

                            </div>

                        </aside>

                    </div>
                )}

            </main>

            <footer className="revision-footer">
                <span>recallos — built for better remembering.</span>
                <span>One card at a time.</span>
            </footer>

        </div>
    );
}

export default Revision;
