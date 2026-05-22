import { Component, ErrorInfo, ReactNode } from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'

interface Props {
  children: ReactNode
}
interface State {
  hasError: boolean
  error?: Error
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // In prod this would ship to Sentry / Datadog
    console.error('[ErrorBoundary]', error, info)
  }

  reset = () => this.setState({ hasError: false, error: undefined })

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="card-glass max-w-md text-center">
            <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-risk-high/10 border border-risk-high/30 text-risk-high">
              <AlertTriangle size={26} />
            </div>
            <h2 className="text-xl font-bold text-fg">Something went wrong</h2>
            <p className="mt-2 text-sm text-fg-mute">
              An unexpected error occurred while rendering this view.
            </p>
            {this.state.error && (
              <pre className="mt-3 text-left text-[11px] text-fg-dim bg-bg-elev border border-border rounded-lg p-2 overflow-auto max-h-32">
                {this.state.error.message}
              </pre>
            )}
            <button onClick={this.reset} className="btn btn-md btn-primary mt-5 mx-auto">
              <RefreshCw size={14} /> Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
