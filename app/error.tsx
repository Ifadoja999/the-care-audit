'use client';

import Link from 'next/link';

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center bg-warm-50 px-6 text-center">
      <h1 className="text-3xl font-bold text-navy" style={{ fontFamily: 'var(--font-heading)' }}>
        We&apos;re having trouble loading this page
      </h1>
      <p className="mt-4 max-w-md text-gray-600">
        Our inspection data is temporarily unavailable. Please try again in a few minutes.
      </p>
      <div className="mt-8 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-navy px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-light"
        >
          Try again
        </button>
        <Link href="/" className="rounded-full border border-gray-300 px-6 py-2.5 text-sm font-medium text-gray-700 hover:bg-white">
          Go home
        </Link>
      </div>
    </main>
  );
}
