
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const Flashcard = require("../models/Flashcard");
const auth = require("../middleware/auth");
const calculateNextReview = require("../utils/scheduler");
const generateFlashcards = require("../config/gemini");
const mongoose = require("mongoose");
const Review = require("../models/Review");

const router = express.Router();
// Limit expensive AI generation requests per authenticated user.
const generateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes

    limit: 10,

    // Identify users by their authenticated user ID.
    keyGenerator: (req) => req.userId.toString(),

    standardHeaders: true,
    legacyHeaders: false,

    message: {
        message: "You've reached the AI generation limit. Please try again after 15 minutes."
    }
});

// Allowed flashcard categories.
const CARD_CATEGORIES = [
    "definition",
    "concept",
    "formula",
    "law",
    "process",
    "example",
    "comparison",
    "exam_tip",
    "common_mistake"
];

const ALLOWED_IMPORTANCE = ["high", "medium"];


// ======================================================
// 1. GENERATE FLASHCARDS USING GEMINI AI
// POST /api/cards/generate
// ======================================================

// Check the request before the rate limiter runs,
// so that invalid requests do not use up the AI limit.
const validateGenerateRequest = (req, res, next) => {

    const body = req.body || {};

    const {
        subject,
        topic,
        notes,
        mode,
        difficulty = "mixed"
    } = body;

    // Automatically select generation mode.
    // If notes are supplied without a mode, use notes mode.
    // Otherwise, use topic mode.
    const generationMode = mode ||
        (typeof notes === "string" && notes.trim()
            ? "notes"
            : "topic");

    // Subject is optional.
    const cleanSubject =
        typeof subject === "string" && subject.trim()
            ? subject.trim()
            : "General";

    // Validate topic.
    if (
        typeof topic !== "string" ||
        !topic.trim() ||
        topic.trim().length > 150
    ) {
        return res.status(400).json({
            message: "Please provide a valid topic."
        });
    }

    // Validate generation mode.
    if (!["topic", "notes"].includes(generationMode)) {
        return res.status(400).json({
            message: "Invalid generation mode."
        });
    }

    // Notes are mandatory only in notes mode.
    if (generationMode === "notes") {

        if (
            typeof notes !== "string" ||
            notes.trim().length < 30 ||
            notes.length > 12000
        ) {
            return res.status(400).json({
                message: "Study notes must contain between 30 and 12000 characters."
            });
        }
    }

    // Validate difficulty.
    const allowedDifficulties = [
        "beginner",
        "intermediate",
        "advanced",
        "mixed"
    ];

    if (!allowedDifficulties.includes(difficulty)) {
        return res.status(400).json({
            message: "Invalid difficulty selection."
        });
    }

    // Topic mode generates 12 cards by default.
    // Notes mode generates 5 cards by default.
    const count = body.count ??
        (generationMode === "topic" ? 12 : 5);

    if (
        !Number.isInteger(count) ||
        count < 3 ||
        count > 20
    ) {
        return res.status(400).json({
            message: "Card count must be between 3 and 20."
        });
    }

    // Pass the checked values to the route handler.
    req.generation = {
        mode: generationMode,
        subject: cleanSubject,
        topic: topic.trim(),
        notes: generationMode === "notes"
            ? notes.trim()
            : "",
        count,
        difficulty
    };

    next();
};

router.post("/generate", auth, validateGenerateRequest, generateLimiter, async (req, res) => {

    const { mode, subject, topic } = req.generation;

    try {

        const cards = await generateFlashcards(req.generation);

        // Return generated cards for preview.
        // These are NOT saved to MongoDB yet.
        return res.status(200).json({
            message: "Flashcards generated successfully.",
            mode,
            subject,
            topic,
            cards
        });

    } catch (error) {

        console.error("Flashcard generation failed:", error);

        if (
            error.message &&
            error.message.includes("GEMINI_API_KEY")
        ) {
            return res.status(503).json({
                message: "AI generation is not configured."
            });
        }

        return res.status(502).json({
            message: "AI generation failed. Please try again."
        });
    }
});


// ======================================================
// 2. CREATE A FLASHCARD
// POST /api/cards
// ======================================================

router.post("/", auth, async (req, res) => {

    try {

        const {
            subject,
            topic,
            question,
            answer,
            category = "concept",
            importance = "medium"
        } = req.body || {};

        // Validate required fields.
        if (
            typeof subject !== "string" || !subject.trim() ||
            typeof topic !== "string" || !topic.trim() ||
            typeof question !== "string" || !question.trim() ||
            typeof answer !== "string" || !answer.trim()
        ) {
            return res.status(400).json({
                message: "Subject, topic, question and answer are required."
            });
        }

        // Validate category.
        if (!CARD_CATEGORIES.includes(category)) {
            return res.status(400).json({
                message: "Invalid flashcard category."
            });
        }

        // Validate importance.
        if (!ALLOWED_IMPORTANCE.includes(importance)) {
            return res.status(400).json({
                message: "Invalid flashcard importance."
            });
        }

        const card = await Flashcard.create({
            userId: req.userId,
            subject: subject.trim(),
            topic: topic.trim(),
            question: question.trim(),
            answer: answer.trim(),
            category,
            importance
        });

        return res.status(201).json({
            message: "Flashcard created successfully.",
            card
        });

    } catch (error) {

        if (error.name === "ValidationError") {
            return res.status(400).json({
                message: "Invalid flashcard data."
            });
        }

        console.error("Flashcard creation failed:", error);

        return res.status(500).json({
            message: "Failed to create flashcard."
        });
    }
});


// ======================================================
// 3. GET ALL FLASHCARDS
// GET /api/cards
// ======================================================

router.get("/", auth, async (req, res) => {

    try {

        const cards = await Flashcard.find({
            userId: req.userId
        }).sort({
            createdAt: -1
        });

        return res.status(200).json(cards);

    } catch (error) {

        console.error("Flashcard retrieval failed:", error);

        return res.status(500).json({
            message: "Failed to retrieve flashcards."
        });
    }
});


// ======================================================
// 4. GET FLASHCARDS DUE FOR REVISION
// GET /api/cards/due
// ======================================================

router.get("/due", auth, async (req, res) => {

    try {

        const dueFilter = {
            userId: req.userId,
            nextReviewAt: {
                $lte: new Date()
            }
        };

        // Send at most 20 cards at a time.
        const cards = await Flashcard.find(dueFilter)
            .sort({
                nextReviewAt: 1
            })
            .limit(20);

        // Count every due card, so the client knows if more are waiting.
        const totalDue = await Flashcard.countDocuments(dueFilter);

        return res.status(200).json({
            cards,
            totalDue
        });

    } catch (error) {

        console.error("Due flashcard retrieval failed:", error);

        return res.status(500).json({
            message: "Failed to retrieve due flashcards."
        });
    }
});


// ======================================================
// 5. UPDATE A FLASHCARD
// PUT /api/cards/:id
// ======================================================

router.put("/:id", auth, async (req, res) => {

    try {

        const {
            subject,
            topic,
            question,
            answer,
            category,
            importance
        } = req.body || {};

        const updates = {};

        // Only update fields provided by the client.
        if (subject !== undefined) {
            updates.subject = subject;
        }

        if (topic !== undefined) {
            updates.topic = topic;
        }

        if (question !== undefined) {
            updates.question = question;
        }

        if (answer !== undefined) {
            updates.answer = answer;
        }

        if (category !== undefined) {

            if (!CARD_CATEGORIES.includes(category)) {
                return res.status(400).json({
                    message: "Invalid flashcard category."
                });
            }

            updates.category = category;
        }

        if (importance !== undefined) {

            if (!ALLOWED_IMPORTANCE.includes(importance)) {
                return res.status(400).json({
                    message: "Invalid flashcard importance."
                });
            }

            updates.importance = importance;
        }

        // Check that at least one field was provided.
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                message: "No fields provided for update."
            });
        }

        const card = await Flashcard.findOneAndUpdate(
            {
                _id: req.params.id,
                userId: req.userId
            },
            {
                $set: updates
            },
            {
                new: true,
                runValidators: true
            }
        );

        if (!card) {
            return res.status(404).json({
                message: "Flashcard not found."
            });
        }

        return res.status(200).json({
            message: "Flashcard updated successfully.",
            card
        });

    } catch (error) {

        if (error.name === "CastError") {
            return res.status(400).json({
                message: "Invalid flashcard ID."
            });
        }

        if (error.name === "ValidationError") {
            return res.status(400).json({
                message: "Invalid flashcard data."
            });
        }

        console.error("Flashcard update failed:", error);

        return res.status(500).json({
            message: "Failed to update flashcard."
        });
    }
});


// ======================================================
// 6. DELETE A FLASHCARD
// DELETE /api/cards/:id
// ======================================================

router.delete("/:id", auth, async (req, res) => {

    try {

        const card = await Flashcard.findOneAndDelete({
            _id: req.params.id,
            userId: req.userId
        });

        if (!card) {
            return res.status(404).json({
                message: "Flashcard not found."
            });
        }

        return res.status(200).json({
            message: "Flashcard deleted successfully."
        });

    } catch (error) {

        if (error.name === "CastError") {
            return res.status(400).json({
                message: "Invalid flashcard ID."
            });
        }

        console.error("Flashcard deletion failed:", error);

        return res.status(500).json({
            message: "Failed to delete flashcard."
        });
    }
});


// ======================================================
// 7. SUBMIT A FLASHCARD REVIEW
// POST /api/cards/:id/review
// ======================================================

// ======================================================
// GET REVIEW HISTORY
// GET /api/cards/review-history
// ======================================================

router.get("/review-history", auth, async (req, res) => {
    try {
        // Default to 30 records.
        // Never return more than 100 in one request.
        const requestedLimit = Number(req.query.limit || 30);

        if (
            !Number.isInteger(requestedLimit) ||
            requestedLimit < 1 ||
            requestedLimit > 100
        ) {
            return res.status(400).json({
                message: "Limit must be between 1 and 100."
            });
        }

        const reviews = await Review.find({
            userId: req.userId
        })
            .sort({ reviewedAt: -1 })
            .limit(requestedLimit)
            .lean();

        const totalReviews = await Review.countDocuments({
            userId: req.userId
        });

        return res.status(200).json({
            totalReviews,
            returnedReviews: reviews.length,
            reviews
        });

    } catch (error) {
        console.error("Review history retrieval failed:", error);

        return res.status(500).json({
            message: "Failed to retrieve review history."
        });
    }
});


// ======================================================
// SUBMIT FLASHCARD REVIEW AND SAVE REVIEW HISTORY
// POST /api/cards/:id/review
// ======================================================

router.post("/:id/review", auth, async (req, res) => {

    const { confidence, rating } = req.body || {};

    // Validate confidence.
    if (!["sure", "not_sure"].includes(confidence)) {
        return res.status(400).json({
            message: "Invalid confidence value."
        });
    }

    // Validate rating.
    if (!["again", "hard", "good", "easy"].includes(rating)) {
        return res.status(400).json({
            message: "Invalid review rating."
        });
    }

    // Calculate timestamps once for this review request.
    const reviewedAt = new Date();
    const nextReviewAt = calculateNextReview(rating);

    // Create a database session for an atomic transaction.
    const session = await mongoose.startSession();

    try {

        let updatedCard = null;
        let savedReview = null;

        await session.withTransaction(async () => {

            // Find the flashcard belonging to this user.
            const card = await Flashcard.findOne({
                _id: req.params.id,
                userId: req.userId
            }).session(session);

            if (!card) {
                const error = new Error("Flashcard not found.");
                error.statusCode = 404;
                throw error;
            }

            // Check whether the card is due.
            if (card.nextReviewAt > reviewedAt) {
                const error = new Error(
                    "This flashcard is not due for review."
                );

                error.statusCode = 409;
                throw error;
            }

            // Atomically update the card and prevent duplicate reviews.
            updatedCard = await Flashcard.findOneAndUpdate(
                {
                    _id: card._id,
                    userId: req.userId,
                    nextReviewAt: {
                        $lte: reviewedAt
                    }
                },
                {
                    $set: {
                        nextReviewAt,
                        lastReviewedAt: reviewedAt
                    },

                    $inc: {
                        totalReviews: 1,

                        successfulReviews:
                            rating === "again" ? 0 : 1,

                        overconfidenceMisses:
                            confidence === "sure" && rating === "again"
                                ? 1
                                : 0
                    }
                },
                {
                    new: true,
                    session
                }
            );

            if (!updatedCard) {
                const error = new Error(
                    "This flashcard has already been reviewed."
                );

                error.statusCode = 409;
                throw error;
            }

            // Create an individual review-history record.
            const reviewDocuments = await Review.create(
                [
                    {
                        userId: req.userId,
                        cardId: card._id,

                        subject: card.subject,
                        topic: card.topic,
                        question: card.question,

                        confidence,
                        rating,

                        reviewedAt,
                        previousNextReviewAt: card.nextReviewAt,
                        nextReviewAt
                    }
                ],
                {
                    session
                }
            );

            savedReview = reviewDocuments[0];

        });

        return res.status(200).json({
            message: "Review submitted and history saved successfully.",
            card: updatedCard,
            review: savedReview
        });

    } catch (error) {

        if (error.name === "CastError") {
            return res.status(400).json({
                message: "Invalid flashcard ID."
            });
        }

        if (error.statusCode) {
            return res.status(error.statusCode).json({
                message: error.message
            });
        }

        console.error("Review submission failed:", error);

        return res.status(500).json({
            message: "Failed to submit review."
        });

    } finally {
        await session.endSession();
    }
});


// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;
