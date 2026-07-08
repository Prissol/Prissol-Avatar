"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#050508] p-8 text-center">
      <span className="text-5xl">⚠️</span>
      <h1 className="text-xl font-bold text-white">App failed to load</h1>
      <p className="max-w-md text-sm text-slate-400">
        {error.message || "A temporary build error occurred."}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full border border-domino-blue/40 bg-domino-blue/20 px-5 py-2 text-sm font-semibold text-domino-blue-light hover:bg-domino-blue/30"
        >
          Try again
        </button>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full border border-slate-600 px-5 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
        >
          Reload page
        </button>
      </div>
      <p className="max-w-lg text-xs text-slate-500">
        Dev fix: stop frontend, run <code className="text-domino-blue-light">npm run dev:clean</code>, then open
        http://localhost:3000 again.
      </p>
    </div>
  );
}
