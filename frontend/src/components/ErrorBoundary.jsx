import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: 'var(--bg-canvas, #f4f6f8)',
            color: 'var(--text-primary, #1f2328)',
            fontFamily: 'var(--font-sans, "Segoe UI", sans-serif)',
          }}
        >
          <div
            style={{
              maxWidth: '460px',
              width: '100%',
              padding: '28px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-surface, #ffffff)',
              border: '1px solid var(--border-subtle, #d0d7de)',
              textAlign: 'center',
            }}
          >
            <h2 style={{ margin: '0 0 8px', fontSize: '1.2rem' }}>
              {document.documentElement.lang === 'en'
                ? 'An Unexpected Error Occurred'
                : 'Beklenmeyen Bir Hata Oluştu'}
            </h2>
            <p style={{ margin: '0 0 18px', fontSize: '0.92rem', color: 'var(--text-secondary, #57606a)' }}>
              {document.documentElement.lang === 'en'
                ? 'The interface ran into a temporary issue. Reload the page to pick up where you left off.'
                : 'Arayüz geçici bir sorunla karşılaştı. Sayfayı yenileyerek kaldığınız yerden devam edebilirsiniz.'}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => window.location.reload()}
            >
              {document.documentElement.lang === 'en' ? 'Reload Page' : 'Sayfayı Yenile'}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
