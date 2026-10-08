import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from '../../icons';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class AdminErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[AdminErrorBoundary] Uncaught error in admin page:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: 'var(--space-8)',
            maxWidth: '650px',
            margin: 'var(--space-8) auto',
            background: '#fff',
            borderRadius: 'var(--radius-xl)',
            boxShadow: 'var(--shadow-md)',
            border: '1px solid #fee2e2',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              background: '#fef2f2',
              color: '#dc2626',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto var(--space-4)',
            }}
          >
            <AlertCircle size={28} />
          </div>
          <h2
            style={{
              fontFamily: 'var(--font-heading)',
              fontSize: 'var(--text-xl)',
              color: '#991b1b',
              margin: '0 0 var(--space-2)',
            }}
          >
            Ocurrió un error al cargar este módulo
          </h2>
          <p
            style={{
              color: 'var(--color-text-muted)',
              fontSize: 'var(--text-sm)',
              marginBottom: 'var(--space-4)',
            }}
          >
            Se produjo un error inesperado al renderizar los datos.
          </p>
          {this.state.error && (
            <div
              style={{
                background: '#f8fafc',
                padding: 'var(--space-3)',
                borderRadius: 'var(--radius-md)',
                fontSize: '12px',
                fontFamily: 'monospace',
                color: '#475569',
                textAlign: 'left',
                overflowX: 'auto',
                marginBottom: 'var(--space-4)',
                border: '1px solid #e2e8f0',
              }}
            >
              {this.state.error.message}
            </div>
          )}
          <button className="btn btn-primary" onClick={this.handleReset}>
            <RefreshCw size={14} style={{ marginRight: '6px' }} /> Reintentar y recargar
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
