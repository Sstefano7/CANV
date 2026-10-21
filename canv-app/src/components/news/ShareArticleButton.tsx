import { useState } from 'react';
import { Share } from '../../icons';

type ShareArticleButtonProps = {
  title: string;
  url: string;
};

export default function ShareArticleButton({ title, url }: ShareArticleButtonProps) {
  const [status, setStatus] = useState('');

  const handleShare = async () => {
    const shareData = {
      title,
      text: `${title} — C.A.N.V.`,
      url,
    };

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        setStatus('Noticia compartida.');
        return;
      } catch (error) {
        // Cerrar el selector de compartir no debe abrir otra aplicación.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    const message = encodeURIComponent(`${title}\n${url}`);
    window.open(`https://wa.me/?text=${message}`, '_blank', 'noopener,noreferrer');
    setStatus('Abrimos WhatsApp para compartir la noticia.');
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-outline-white btn-sm"
        onClick={handleShare}
        aria-label={`Compartir la noticia: ${title}`}
      >
        <Share size={15} aria-hidden="true" />
        Compartir
      </button>
      <span className="sr-only" aria-live="polite">
        {status}
      </span>
    </>
  );
}
