"use client";
import React from "react";

interface State { error: Error | null }

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return this.props.fallback ?? (
        <div role="alert" className="border-l-2 border-accent pl-4 font-serif text-md text-ink">
          <p>Something on this page failed to draw.</p>
          <p className="mono mt-1 text-xs text-graphite">{this.state.error.message}</p>
          <button
            className="btn-text mt-3 text-sm"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
