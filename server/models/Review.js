
const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        cardId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Flashcard",
            required: true
        },

        // Keep snapshots so history remains meaningful
        // even if the original flashcard is deleted.
        subject: {
            type: String,
            required: true
        },

        topic: {
            type: String,
            required: true
        },

        question: {
            type: String,
            required: true
        },

        confidence: {
            type: String,
            enum: ["sure", "not_sure"],
            required: true
        },

        rating: {
            type: String,
            enum: ["again", "hard", "good", "easy"],
            required: true
        },

        reviewedAt: {
            type: Date,
            required: true,
            default: Date.now
        },

        previousNextReviewAt: {
            type: Date,
            default: null
        },

        nextReviewAt: {
            type: Date,
            required: true
        }
    },
    {
        timestamps: true
    }
);

// Efficiently retrieve a user's recent review history.
reviewSchema.index({ userId: 1, reviewedAt: -1 });

// Efficiently retrieve the history of an individual card.
reviewSchema.index({ cardId: 1, reviewedAt: -1 });

const Review = mongoose.model("Review", reviewSchema);

module.exports = Review;
