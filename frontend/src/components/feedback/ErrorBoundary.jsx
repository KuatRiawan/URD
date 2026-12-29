import React from 'react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) {
      console.error('UI ErrorBoundary caught error:', error, info?.componentStack);
    }
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F5F5F7] dark:bg-[#0B0D11] px-4 text-[#1D1D1F] dark:text-[#F5F5F7]">
          <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#151821] border border-black/[0.08] dark:border-white/[0.10] p-6 text-center shadow-sm space-y-4">
            <h1 className="text-base font-bold">Terjadi Kendala Tampilan</h1>
            <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
              Halaman gagal dimuat karena kendala teknis. Data yang sudah tersimpan tetap aman.
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-[10px] bg-[#C81E1E] text-white text-xs font-semibold hover:bg-[#A61717] transition-colors cursor-pointer"
            >
              Muat Ulang Halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
