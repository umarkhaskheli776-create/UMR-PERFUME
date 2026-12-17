import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = error.message;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && parsed.error) {
        readable = `${parsed.error} (${parsed.operationType || 'operation'} on ${parsed.path || 'database'})`;
      }
    } catch {
      // keep raw message
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#080708] p-6 text-[#FAF6EE]">
          <div className="max-w-md rounded-xl border border-[#D4AF37]/30 bg-[#121011] p-8 shadow-2xl">
            <p className="text-xs font-semibold text-[#E6C453]">UMR PERFUME</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-[#FAF6EE]">
              Something went wrong
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#FAF6EE]/75">
              {this.state.message || 'An unexpected application error occurred.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-bold text-[#080708] hover:bg-[#E6C453] cursor-pointer"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
