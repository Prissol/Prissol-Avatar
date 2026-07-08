"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  title?: string;
}

interface State {
  hasError: boolean;
}

export class KioskErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[KioskErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 rounded-xl border border-domino-red/30 bg-black/40 p-6 text-center">
          <p className="text-sm font-semibold text-white">{this.props.title ?? "Something went wrong"}</p>
          <p className="text-xs text-slate-400">
            Refresh the page. If this keeps happening, run{" "}
            <code className="text-domino-blue-light">npm run dev:clean</code> in the frontend folder.
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="rounded-full border border-domino-blue/40 bg-domino-blue/20 px-4 py-1.5 text-xs font-semibold text-domino-blue-light hover:bg-domino-blue/30"
          >
            Try again
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
