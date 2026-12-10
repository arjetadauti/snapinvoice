import { useState } from 'react'

export function UploadLink({ token }: { token: string }) {
  const url = `${window.location.origin}/u/${token}`
  const [copied, setCopied] = useState(false)
  return (
    <div className="upload-link">
      <div className="muted">Personal upload link: send it to the business by email, Viber or WhatsApp.</div>
      <div className="copy-row">
        <code>{url}</code>
        <button
          type="button"
          className="btn btn-small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
        <a className="btn btn-small" href={url} target="_blank" rel="noreferrer">
          Open
        </a>
      </div>
    </div>
  )
}
