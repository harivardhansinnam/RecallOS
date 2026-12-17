
const calculateNextReview = (rating) => {
    const intervals = {
        again: 10,       // 10 minutes
        hard: 1440,      // 1 day
        good: 4320,      // 3 days
        easy: 10080      // 7 days
    };

    const minutes = intervals[rating];

    if (!minutes) {
        throw new Error("Invalid review rating");
    }

    const nextReviewAt = new Date(
        Date.now() + minutes * 60 * 1000
    );

    return nextReviewAt;
};

module.exports = calculateNextReview;
