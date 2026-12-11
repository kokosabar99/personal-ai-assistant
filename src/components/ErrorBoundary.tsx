import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen holo-canvas holo-grid text-[#F0F6FC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full holo-panel-bright rounded-2xl p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#38BDF8]">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-semibold">Workspace Recovery</h1>
            </div>
            <p className="text-sm text-[#94A3B8] leading-relaxed">
              The assistant encountered a protected boundary error while processing your request.
            </p>
            <div className="p-3 holo-subsurface rounded-xl text-xs font-mono text-[#F0F6FC]/80 break-words max-h-40 overflow-auto">
              {this.state.message}
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 holo-btn-primary text-sm rounded-xl cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Assistant
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
