
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";

import {
    ResponsiveContainer,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    PieChart,
    Pie,
    Cell
} from "recharts";

import api from "../api";
import "./Dashboard.css";

const categoryLabels = {
    definition: "Definitions",
    concept: "Concepts",
    formula: "Formulas",
    law: "Laws",
    process: "Processes",
    example: "Examples",
    comparison: "Comparisons",
    exam_tip: "Exam tips",
    common_mistake: "Common mistakes"
};

const ratingInfo = [
    { name: "Again", value: "again", color: "#bd7154" },
    { name: "Hard", value: "hard", color: "#d9ad6f" },
    { name: "Good", value: "good", color: "#78917b" },
    { name: "Easy", value: "easy", color: "#29483a" }
];

const chartColors = [
    "#29483a",
    "#bd7154",
    "#d9ad6f",
    "#78917b",
    "#9b806c",
    "#a9b5a2",
    "#c7a6a0",
    "#788b9b",
    "#c4bd9f"
];

function getDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function Dashboard() {
    const navigate = useNavigate();

    const [cards, setCards] = useState([]);
    const [dueCards, setDueCards] = useState([]);
    const [reviews, setReviews] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [historyError, setHistoryError] = useState("");

    // Load cards, due cards and review history.
    useEffect(() => {
        const fetchDashboard = async () => {
            try {
                const results = await Promise.allSettled([
                    api.get("/cards"),
                    api.get("/cards/due"),
                    api.get("/cards/review-history?limit=100")
                ]);

                // Flashcard data is essential for the dashboard.
                if (results[0].status === "rejected") {
                    const status = results[0].reason?.response?.status;

                    if (status === 401) {
                        localStorage.removeItem("token");
                        navigate("/");
                        return;
                    }

                    throw new Error("Unable to load flashcards.");
                }

                const allCards = Array.isArray(results[0].value.data)
                    ? results[0].value.data
                    : results[0].value.data.cards || [];

                setCards(allCards);

                // Due cards.
                if (results[1].status === "fulfilled") {
                    const dueData = results[1].value.data;

                    setDueCards(
                        Array.isArray(dueData)
                            ? dueData
                            : dueData.cards || []
                    );
                } else {
                    if (results[1].reason?.response?.status === 401) {
                        localStorage.removeItem("token");
                        navigate("/");
                        return;
                    }

                    setDueCards([]);
                    setError("Your revision queue could not be loaded.");
                }

                // Review history.
                if (results[2].status === "fulfilled") {
                    const historyData = results[2].value.data;

                    setReviews(historyData.reviews || []);
                    setHistoryError("");
                } else {
                    if (results[2].reason?.response?.status === 401) {
                        localStorage.removeItem("token");
                        navigate("/");
                        return;
                    }

                    setReviews([]);
                    setHistoryError(
                        "Review history is unavailable. Complete a review and check that the history endpoint is working."
                    );
                }

            } catch (err) {
                setError(
                    err.message || "Unable to load your learning statistics."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchDashboard();
    }, [navigate]);

    // Cumulative statistics from Flashcard documents.
    const totalReviews = cards.reduce(
        (sum, card) => sum + (card.totalReviews || 0),
        0
    );

    const successfulReviews = cards.reduce(
        (sum, card) => sum + (card.successfulReviews || 0),
        0
    );

    const overconfidenceMisses = cards.reduce(
        (sum, card) => sum + (card.overconfidenceMisses || 0),
        0
    );

    const reviewedCards = cards.filter(
        (card) => (card.totalReviews || 0) > 0
    ).length;

    const successRate = totalReviews > 0
        ? Math.round((successfulReviews / totalReviews) * 100)
        : 0;

    const highPriorityCards = cards.filter(
        (card) => card.importance === "high"
    ).length;

    // Group flashcards by subject.
    const subjectData = useMemo(() => {
        const subjectCounts = {};

        cards.forEach((card) => {
            const subject = card.subject || "Other";

            subjectCounts[subject] =
                (subjectCounts[subject] || 0) + 1;
        });

        return Object.entries(subjectCounts)
            .map(([subject, count]) => ({
                subject,
                count
            }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 6);
    }, [cards]);

    // Group flashcards by category.
    const categoryData = useMemo(() => {
        const categoryCounts = {};

        cards.forEach((card) => {
            const category = card.category || "concept";

            categoryCounts[category] =
                (categoryCounts[category] || 0) + 1;
        });

        return Object.entries(categoryCounts).map(
            ([category, count]) => ({
                name: categoryLabels[category] || "Concepts",
                value: count
            })
        );
    }, [cards]);

    // Prepare the last seven days of review activity.
    const weeklyActivity = useMemo(() => {
        const today = new Date();

        const days = Array.from({ length: 7 }, (_, index) => {
            const date = new Date(today);
            date.setHours(0, 0, 0, 0);
            date.setDate(today.getDate() - (6 - index));

            return {
                dateKey: getDateKey(date),
                day: date.toLocaleDateString("en-IN", {
                    weekday: "short"
                }),
                reviews: 0
            };
        });

        const dayLookup = new Map(
            days.map((day) => [day.dateKey, day])
        );

        reviews.forEach((review) => {
            const date = new Date(review.reviewedAt);

            if (Number.isNaN(date.getTime())) return;

            const key = getDateKey(date);
            const matchingDay = dayLookup.get(key);

            if (matchingDay) {
                matchingDay.reviews++;
            }
        });

        return days;
    }, [reviews]);

    const lastSevenDayReviews = weeklyActivity.reduce(
        (sum, day) => sum + day.reviews,
        0
    );

    // Count ratings in the returned review history.
    const ratingData = useMemo(() => {
        return ratingInfo.map((rating) => ({
            name: rating.name,
            value: reviews.filter(
                (review) => review.rating === rating.value
            ).length,
            color: rating.color
        }));
    }, [reviews]);

    // Identify the most frequently missed topics.
    const difficultTopics = useMemo(() => {
        const topicStats = {};

        reviews.forEach((review) => {
            if (review.rating !== "again") return;

            const key = `${review.subject}|||${review.topic}`;

            if (!topicStats[key]) {
                topicStats[key] = {
                    subject: review.subject,
                    topic: review.topic,
                    againCount: 0
                };
            }

            topicStats[key].againCount++;
        });

        return Object.values(topicStats)
            .sort((a, b) => b.againCount - a.againCount)
            .slice(0, 5);
    }, [reviews]);

    // Cards with recorded overconfidence misses.
    const attentionCards = useMemo(() => {
        return cards
            .filter(
                (card) => (card.overconfidenceMisses || 0) > 0
            )
            .sort(
                (a, b) =>
                    b.overconfidenceMisses - a.overconfidenceMisses
            )
            .slice(0, 5);
    }, [cards]);

    const hour = new Date().getHours();

    const greeting = hour < 12
        ? "Good morning"
        : hour < 17
            ? "Good afternoon"
            : "Good evening";

    const today = new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long"
    }).format(new Date());

    const handleLogout = () => {
        localStorage.removeItem("token");
        navigate("/");
    };

    if (loading) {
        return (
            <div className="dashboard-loading">
                <p>Getting your learning space ready...</p>
            </div>
        );
    }

    return (
        <div className="dashboard-page">

            {/* Navigation */}

            <header className="dashboard-header">

                <Link to="/dashboard" className="dashboard-brand">
                    <span className="dashboard-brand-mark">r.</span>
                    <span>recallos</span>
                </Link>

                <nav className="dashboard-nav">
                    <Link to="/dashboard" className="active">
                        Overview
                    </Link>

                    <Link to="/library">
                        My Library
                    </Link>

                    <Link to="/revision">
                        Revision
                    </Link>
                </nav>

                <button
                    className="dashboard-logout"
                    onClick={handleLogout}
                >
                    Sign out ↗
                </button>

            </header>

            <main className="dashboard-main">

                {/* Welcome */}

                <section className="dashboard-welcome">

                    <div>
                        <p className="dashboard-kicker">
                            YOUR PERSONAL LEARNING SPACE
                        </p>

                        <h1>
                            {greeting}, learner<span>.</span>
                        </h1>

                        <p>
                            Here's a look at what you've learned,
                            what you've retained and what needs another look.
                        </p>
                    </div>

                    <div className="dashboard-date">
                        {today}
                    </div>

                </section>

                {error && (
                    <div className="dashboard-error">{error}</div>
                )}

                {/* Focus panel */}

                <section className="dashboard-focus">

                    <div>
                        <p className="dashboard-focus-kicker">
                            YOUR NEXT STEP
                        </p>

                        <h2>
                            {dueCards.length > 0
                                ? "Some knowledge is waiting to be revisited."
                                : "Keep building what you know."}
                        </h2>

                        <p>
                            {dueCards.length > 0
                                ? `${dueCards.length} cards are currently in your revision queue.`
                                : "No cards are currently due in your revision queue. Add new knowledge or revisit your library."}
                        </p>

                        <Link
                            to={dueCards.length > 0 ? "/revision" : "/library"}
                            className="dashboard-focus-button"
                        >
                            {dueCards.length > 0
                                ? "Start revision"
                                : "Explore my library"}
                            <span>↗</span>
                        </Link>
                    </div>

                    <div className="dashboard-focus-art" aria-hidden="true">
                        <div className="focus-ring ring-one"></div>
                        <div className="focus-ring ring-two"></div>

                        <div className="focus-emblem">
                            <span>R</span>
                            <small>REMEMBER<br />MORE</small>
                        </div>
                    </div>

                </section>

                {/* Main metrics */}

                <section className="dashboard-metrics">

                    <div className="dashboard-section-heading">
                        <div>
                            <p className="dashboard-kicker">
                                YOUR LEARNING AT A GLANCE
                            </p>

                            <h2>The numbers that matter.</h2>
                        </div>
                    </div>

                    <div className="metrics-grid">

                        <article className="metric-card">
                            <span className="metric-label">
                                TOTAL FLASHCARDS
                            </span>

                            <strong>{cards.length}</strong>

                            <span className="metric-description">
                                Cards in your collection
                            </span>
                        </article>

                        <article className="metric-card">
                            <span className="metric-label">
                                REVIEWS COMPLETED
                            </span>

                            <strong>{totalReviews}</strong>

                            <span className="metric-description">
                                {reviewedCards} cards reviewed at least once
                            </span>
                        </article>

                        <article className="metric-card">
                            <span className="metric-label">
                                SUCCESSFUL RECALL
                            </span>

                            <strong>{successRate}<small>%</small></strong>

                            <span className="metric-description">
                                Reviews rated Hard, Good or Easy
                            </span>
                        </article>

                        <article className="metric-card">
                            <span className="metric-label">
                                OVERCONFIDENCE MISSES
                            </span>

                            <strong>{overconfidenceMisses}</strong>

                            <span className="metric-description">
                                Confident answers rated Again
                            </span>
                        </article>

                    </div>

                </section>

                {/* Review history analytics */}

                <section className="history-analytics">

                    <div className="dashboard-section-heading">
                        <div>
                            <p className="dashboard-kicker">
                                YOUR REVISION HISTORY
                            </p>

                            <h2>Consistency matters.</h2>
                        </div>

                        <span className="analytics-note">
                            Latest {reviews.length} review records
                        </span>
                    </div>

                    {historyError && (
                        <div className="dashboard-error">
                            {historyError}
                        </div>
                    )}

                    <div className="history-metric">
                        <div>
                            <span>REVIEWS IN THE LAST 7 DAYS</span>
                            <strong>{lastSevenDayReviews}</strong>
                        </div>

                        <p>
                            Based on the review records currently loaded.
                        </p>
                    </div>

                    <div className="analytics-grid">

                        {/* Weekly activity */}

                        <article className="analytics-card">

                            <div className="analytics-card-heading">
                                <div>
                                    <h3>Revision activity</h3>
                                    <p>Reviews completed over the last seven days</p>
                                </div>
                            </div>

                            <div className="subject-chart">
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart
                                        data={weeklyActivity}
                                        margin={{
                                            top: 10,
                                            right: 10,
                                            left: -18,
                                            bottom: 5
                                        }}
                                    >
                                        <CartesianGrid
                                            strokeDasharray="3 3"
                                            vertical={false}
                                            stroke="#e9e6dc"
                                        />

                                        <XAxis
                                            dataKey="day"
                                            tick={{
                                                fontSize: 10,
                                                fill: "#81857c"
                                            }}
                                            axisLine={false}
                                            tickLine={false}
                                        />

                                        <YAxis
                                            allowDecimals={false}
                                            tick={{
                                                fontSize: 10,
                                                fill: "#81857c"
                                            }}
                                            axisLine={false}
                                            tickLine={false}
                                        />

                                        <Tooltip
                                            contentStyle={{
                                                borderRadius: "7px",
                                                border: "1px solid #e7e4da",
                                                fontSize: "12px"
                                            }}
                                        />

                                        <Bar
                                            dataKey="reviews"
                                            name="Reviews"
                                            fill="#29483a"
                                            radius={[5, 5, 0, 0]}
                                            maxBarSize={42}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>

                        </article>

                        {/* Rating distribution */}

                        <article className="analytics-card">

                            <div className="analytics-card-heading">
                                <div>
                                    <h3>How well are you recalling?</h3>
                                    <p>Rating distribution in recent reviews</p>
                                </div>
                            </div>

                            {reviews.length === 0 ? (

                                <div className="chart-empty">
                                    Complete a revision to see your rating distribution.
                                </div>

                            ) : (

                                <div className="category-chart-layout">

                                    <div className="category-chart">
                                        <ResponsiveContainer width="100%" height={205}>
                                            <PieChart>
                                                <Pie
                                                    data={ratingData.filter(
                                                        (item) => item.value > 0
                                                    )}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    innerRadius={55}
                                                    outerRadius={82}
                                                    paddingAngle={3}
                                                    stroke="none"
                                                >
                                                    {ratingData
                                                        .filter((item) => item.value > 0)
                                                        .map((item) => (
                                                            <Cell
                                                                key={item.name}
                                                                fill={item.color}
                                                            />
                                                        ))}
                                                </Pie>

                                                <Tooltip
                                                    contentStyle={{
                                                        borderRadius: "7px",
                                                        border: "1px solid #e7e4da",
                                                        fontSize: "12px"
                                                    }}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>

                                    <div className="category-legend">
                                        {ratingData.map((item) => (
                                            <div
                                                className="legend-item"
                                                key={item.name}
                                            >
                                                <span
                                                    className="legend-dot"
                                                    style={{
                                                        backgroundColor: item.color
                                                    }}
                                                />

                                                <span>{item.name}</span>

                                                <strong>{item.value}</strong>
                                            </div>
                                        ))}
                                    </div>

                                </div>
                            )}

                        </article>

                    </div>

                    <p className="history-footnote">
                        Historical charts use the latest 100 review records returned by the API.
                        The cumulative totals above use your flashcard counters.
                    </p>

                </section>

                {/* Knowledge composition */}

                <section className="analytics-section">

                    <div className="dashboard-section-heading">
                        <div>
                            <p className="dashboard-kicker">
                                UNDERSTAND YOUR STUDY MATERIAL
                            </p>

                            <h2>Your knowledge, broken down.</h2>
                        </div>

                        <span className="analytics-note">
                            Based on saved flashcards
                        </span>
                    </div>

                    <div className="analytics-grid">

                        <article className="analytics-card">

                            <div className="analytics-card-heading">
                                <div>
                                    <h3>Subjects you're studying</h3>
                                    <p>Flashcards organised by subject</p>
                                </div>
                            </div>

                            {subjectData.length === 0 ? (
                                <div className="chart-empty">
                                    Add flashcards to see your subject breakdown.
                                </div>
                            ) : (
                                <div className="subject-chart">
                                    <ResponsiveContainer width="100%" height={250}>
                                        <BarChart
                                            data={subjectData}
                                            margin={{
                                                top: 10,
                                                right: 10,
                                                left: -18,
                                                bottom: 5
                                            }}
                                        >
                                            <CartesianGrid
                                                strokeDasharray="3 3"
                                                vertical={false}
                                                stroke="#e9e6dc"
                                            />

                                            <XAxis
                                                dataKey="subject"
                                                tick={{
                                                    fontSize: 10,
                                                    fill: "#81857c"
                                                }}
                                                axisLine={false}
                                                tickLine={false}
                                            />

                                            <YAxis
                                                allowDecimals={false}
                                                tick={{
                                                    fontSize: 10,
                                                    fill: "#81857c"
                                                }}
                                                axisLine={false}
                                                tickLine={false}
                                            />

                                            <Tooltip
                                                contentStyle={{
                                                    borderRadius: "7px",
                                                    border: "1px solid #e7e4da",
                                                    fontSize: "12px"
                                                }}
                                            />

                                            <Bar
                                                dataKey="count"
                                                name="Flashcards"
                                                fill="#29483a"
                                                radius={[5, 5, 0, 0]}
                                                maxBarSize={48}
                                            />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            )}

                        </article>

                        <article className="analytics-card">

                            <div className="analytics-card-heading">
                                <div>
                                    <h3>What's in your library?</h3>
                                    <p>Flashcard categories</p>
                                </div>
                            </div>

                            {categoryData.length === 0 ? (
                                <div className="chart-empty">
                                    Your category breakdown will appear here.
                                </div>
                            ) : (
                                <div className="category-chart-layout">

                                    <div className="category-chart">
                                        <ResponsiveContainer width="100%" height={205}>
                                            <PieChart>
                                                <Pie
                                                    data={categoryData}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    innerRadius={55}
                                                    outerRadius={82}
                                                    paddingAngle={3}
                                                    stroke="none"
                                                >
                                                    {categoryData.map((item, index) => (
                                                        <Cell
                                                            key={item.name}
                                                            fill={chartColors[index % chartColors.length]}
                                                        />
                                                    ))}
                                                </Pie>

                                                <Tooltip
                                                    contentStyle={{
                                                        borderRadius: "7px",
                                                        border: "1px solid #e7e4da",
                                                        fontSize: "12px"
                                                    }}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>

                                    <div className="category-legend">
                                        {categoryData.map((item, index) => (
                                            <div
                                                className="legend-item"
                                                key={item.name}
                                            >
                                                <span
                                                    className="legend-dot"
                                                    style={{
                                                        backgroundColor: chartColors[index % chartColors.length]
                                                    }}
                                                />

                                                <span>{item.name}</span>

                                                <strong>{item.value}</strong>
                                            </div>
                                        ))}
                                    </div>

                                </div>
                            )}

                        </article>

                    </div>

                </section>

                {/* Topics to revisit */}

                <section className="dashboard-bottom-grid">

                    <article className="dashboard-content-card">

                        <div className="dashboard-section-heading">
                            <div>
                                <p className="dashboard-kicker">
                                    YOUR NEXT REVISION
                                </p>

                                <h2>Due for revision.</h2>
                            </div>

                            <Link to="/revision">
                                Open revision ↗
                            </Link>
                        </div>

                        {dueCards.length === 0 ? (

                            <div className="dashboard-empty">
                                <span>✳</span>
                                <h3>Nothing due right now.</h3>
                                <p>
                                    Your revision queue is clear.
                                    Keep adding useful study material.
                                </p>
                                <Link to="/library">
                                    Add flashcards →
                                </Link>
                            </div>

                        ) : (

                            <div className="dashboard-due-list">

                                {dueCards.slice(0, 5).map((card, index) => (
                                    <div
                                        className="dashboard-due-item"
                                        key={card._id}
                                    >
                                        <span className="due-index">
                                            {String(index + 1).padStart(2, "0")}
                                        </span>

                                        <div>
                                            <span>
                                                {card.subject} / {card.topic}
                                            </span>

                                            <h3>{card.question}</h3>
                                        </div>

                                        <span className="due-status">DUE</span>
                                    </div>
                                ))}

                            </div>
                        )}

                    </article>

                    <article className="dashboard-attention-card">

                        <p className="dashboard-kicker">
                            LEARN FROM YOUR MISTAKES
                        </p>

                        <h2>Needs another look.</h2>

                        <p className="attention-description">
                            Topics with the most Again ratings in your
                            available review history.
                        </p>

                        {difficultTopics.length === 0 ? (

                            <div className="attention-empty">
                                <span>✳</span>
                                <p>
                                    No Again ratings in the available review
                                    history yet.
                                </p>
                            </div>

                        ) : (

                            <div className="attention-list">

                                {difficultTopics.map((item) => (
                                    <div
                                        className="attention-item"
                                        key={`${item.subject}-${item.topic}`}
                                    >
                                        <div>
                                            <span>{item.subject}</span>
                                            <h3>{item.topic}</h3>
                                        </div>

                                        <strong>
                                            {item.againCount}×
                                        </strong>
                                    </div>
                                ))}

                            </div>
                        )}

                        <div className="attention-subsection">
                            <h3>Confident but missed</h3>

                            {attentionCards.length === 0 ? (
                                <p>No overconfidence misses recorded.</p>
                            ) : (
                                attentionCards.slice(0, 3).map((card) => (
                                    <div
                                        className="attention-card-item"
                                        key={card._id}
                                    >
                                        <span>
                                            {card.subject} / {card.topic}
                                        </span>
                                        <strong>
                                            {card.overconfidenceMisses}×
                                        </strong>
                                    </div>
                                ))
                            )}
                        </div>

                    </article>

                </section>

                <footer className="dashboard-footer">
                    <span>recallos — built for better remembering.</span>
                    <span>
                        {highPriorityCards} high-priority cards in your library
                    </span>
                </footer>

            </main>

        </div>
    );
}

export default Dashboard;
