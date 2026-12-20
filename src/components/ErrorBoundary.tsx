import type { ComponentProps, ReactNode } from 'react';
import { Component } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  detail: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, detail: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      detail: error?.message || 'Unexpected error',
    };
  }

  componentDidCatch(error: Error) {
    console.error('AuraMart ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF6F0] text-[#1E1420] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#EAE0D2] rounded-2xl p-6 text-center space-y-4 shadow-sm">
            <h1 className="font-display text-2xl font-semibold text-[#4A1942]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#5E525C] leading-relaxed">
              We hit a temporary problem loading AuraMart. Please refresh the page to continue.
            </p>
            <p className="text-xs text-[#8A7D88] break-words">
              {this.state.detail.slice(0, 140)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] px-6 py-2.5 rounded-[10px] bg-[#4A1942] hover:bg-[#381132] text-white text-sm font-semibold cursor-pointer"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export type ErrorBoundaryElement = ComponentProps<typeof ErrorBoundary>;
