import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ShareArticleButton from './ShareArticleButton';

describe('ShareArticleButton', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });

  it('uses the native share sheet when it is available', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });

    render(<ShareArticleButton title="Gran triunfo" url="https://canv.com/noticias/triunfo" />);
    fireEvent.click(screen.getByRole('button', { name: /compartir la noticia/i }));

    await waitFor(() =>
      expect(share).toHaveBeenCalledWith({
        title: 'Gran triunfo',
        text: 'Gran triunfo — C.A.N.V.',
        url: 'https://canv.com/noticias/triunfo',
      }),
    );
  });

  it('falls back to WhatsApp when native sharing is unavailable', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(<ShareArticleButton title="Gran triunfo" url="https://canv.com/noticias/triunfo" />);
    fireEvent.click(screen.getByRole('button', { name: /compartir la noticia/i }));

    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        'https://wa.me/?text=Gran%20triunfo%0Ahttps%3A%2F%2Fcanv.com%2Fnoticias%2Ftriunfo',
        '_blank',
        'noopener,noreferrer',
      ),
    );
  });
});
