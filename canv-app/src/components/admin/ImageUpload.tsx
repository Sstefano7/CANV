import { useState, useRef } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { logAdminError } from '../../lib/adminUtils';
import { useToast } from './AdminToast';

interface ImageUploadProps {
  bucket: string;
  value: string;
  onChange: (url: string) => void;
  label?: string;
}

export default function ImageUpload({ bucket, value, onChange, label }: ImageUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [imgError, setImgError] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  // Reset img error if value changes externally
  if (value && imgError && !value.includes('supabase')) {
    // We only reset simple checks, actual error tracking is per load.
  }

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setImgError(false);
    const ext = file.name.split('.').pop() || 'jpg';
    const path = `${Date.now()}.${ext}`;
    const { data, error } = await supabase.storage.from(bucket).upload(path, file, { upsert: true });
    logAdminError('subir imagen', error);
    
    if (error) {
      toast('Error al subir imagen: ' + error.message, 'error');
    } else if (data) {
      const publicUrl = (data as any).publicUrl || supabase.storage.from(bucket).getPublicUrl(path).data?.publicUrl;
      if (publicUrl) {
        setImgError(false);
        onChange(publicUrl);
        toast('Imagen subida con éxito', 'success');
      }
    }
    
    setUploading(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
      {label && <label className="form-label">{label}</label>}
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFile}
          disabled={uploading}
          style={{ fontSize: 'var(--text-sm)', flex: 1, minWidth: 140 }}
        />
        <span style={{ color: 'var(--color-text-muted)', fontSize: 'var(--text-sm)' }}>o URL:</span>
        <input
          className="admin-input"
          type="text"
          value={value}
          onChange={(e) => {
            setImgError(false);
            onChange(e.target.value);
          }}
          placeholder="https://... (debe ser link directo .jpg/.png)"
          style={{ flex: 2, minWidth: 200 }}
        />
        {uploading && <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }} />}
      </div>
      {value && (
        <div style={{ marginTop: 'var(--space-1)' }}>
          {!imgError ? (
            <img
              src={value}
              alt="preview"
              style={{
                width: 80,
                height: 80,
                objectFit: 'cover',
                borderRadius: 'var(--radius-md)',
              }}
              onError={() => setImgError(true)}
            />
          ) : (
            <div
              style={{
                fontSize: 'var(--text-xs)',
                color: 'var(--color-danger)',
                background: 'var(--color-danger-light, #fee2e2)',
                padding: 'var(--space-2)',
                borderRadius: 'var(--radius-md)',
                display: 'inline-block',
                fontWeight: 600,
              }}
            >
              Link de imagen inválido o sin permisos. <br />
              (Asegurate de que sea un link directo a la imagen)
            </div>
          )}
        </div>
      )}
    </div>
  );
}
