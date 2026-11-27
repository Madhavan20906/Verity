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
        <div className="rounded-xl bg-red-50 border border-red-100 p-6 text-sm text-red-700">
          <p className="font-semibold">Something went wrong</p>
          <p className="mt-1 text-xs opacity-75">{this.state.error.message}</p>
          <button
            className="mt-3 text-xs underline underline-offset-2"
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
