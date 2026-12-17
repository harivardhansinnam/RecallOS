
const mongoose = require("mongoose");

const flashcardSchema = new mongoose.Schema({

    // User who owns this flashcard
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    subject: {
        type: String,
        required: true,
        trim: true
    },

    topic: {
        type: String,
        required: true,
        trim: true
    },

    question: {
        type: String,
        required: true,
        trim: true
    },

    answer: {
        type: String,
        required: true,
        trim: true
    },

        category: {
        type: String,
        enum: [
            "definition",
            "concept",
            "formula",
            "law",
            "process",
            "example",
            "comparison",
            "exam_tip",
            "common_mistake"
        ],
        default: "concept"
    },

    importance: {
        type: String,
        enum: ["high", "medium"],
        default: "medium"
    },

    // Next revision date
    nextReviewAt: {
        type: Date,
        default: Date.now
    },

    // Learning statistics
    totalReviews: {
        type: Number,
        default: 0
    },

    successfulReviews: {
        type: Number,
        default: 0
    },

    overconfidenceMisses: {
        type: Number,
        default: 0
    },

    lastReviewedAt: {
        type: Date,
        default: null
    }

}, {
    timestamps: true
});

// Helps retrieve a user's due flashcards efficiently
flashcardSchema.index({ userId: 1, nextReviewAt: 1 });

const Flashcard = mongoose.model("Flashcard", flashcardSchema);

module.exports = Flashcard;
