'use client'

import { Button } from '@/app/_components/Button'

type Props = {
  message: string;
  onRetry?: () => void;
};

export const ErrorState = ({ message, onRetry }: Props) => (
  <div className="flex flex-col items-center gap-4 pt-8 text-center" role="alert">
    <span className="text-4xl" aria-hidden="true">⚠️</span>
    <p className="form-error">{message}</p>
    {onRetry && (
      <Button variant="outline" onClick={onRetry}>Try again</Button>
    )}
  </div>
)
