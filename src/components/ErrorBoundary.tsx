import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    if (import.meta.env.DEV) {
      console.error('OEM ErrorBoundary:', error.message);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--oem-canvas)] px-4">
          <div className="max-w-lg w-full bg-white border border-[var(--oem-border)] rounded-xl p-8 shadow-sm text-center">
            <h1 className="text-xl font-bold text-[var(--oem-purple-deep)] mb-3">
              Interruption momentanée
            </h1>
            <p className="text-sm text-[var(--oem-text-muted)] mb-6">
              Une erreur technique s’est produite lors du chargement de cette page. Vos brouillons
              locaux restent enregistrés sur votre appareil.
            </p>
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/';
                window.location.reload();
              }}
              className="px-5 py-2.5 rounded-lg bg-[var(--oem-purple-primary)] text-white text-sm font-semibold hover:bg-[var(--oem-purple-deep)] transition-colors"
            >
              Revenir à l’accueil
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
