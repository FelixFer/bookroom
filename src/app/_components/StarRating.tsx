export const MAX_RATING = 5

export const StarRating = ({ rating }: { rating: number }) => (
  <>
    {'★'.repeat(rating)}
    {'☆'.repeat(MAX_RATING - rating)}
  </>
)
