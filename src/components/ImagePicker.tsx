import { useEffect, useId, useState } from "react";
import { useData } from "../data/context";
import type { ImageFolder, UploadedImage } from "../domain/types";
import { ACCEPTED_IMAGE_TYPES, prepareImage } from "../lib/image-upload";

/** Shows a stored image by path, downloading private images with the visitor's auth. */
export function StoredImage({
  path,
  url,
  alt,
  className,
}: {
  path?: string;
  url?: string;
  alt: string;
  className?: string;
}) {
  const { adapter } = useData();
  const [resolved, setResolved] = useState<{ path: string; src: string }>();
  useEffect(() => {
    if (url || !path) return;
    let live = true;
    adapter
      .resolveImage(path)
      .then((src) => live && setResolved({ path, src }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [adapter, path, url]);
  const src = url ?? (resolved && resolved.path === path ? resolved.src : undefined);
  if (!src) return null;
  return <img className={className} src={src} alt={alt} loading="lazy" decoding="async" />;
}

/**
 * Admin photo field. The chosen file is resized and re-encoded in the browser
 * (which strips EXIF and GPS data) before anything is uploaded.
 */
export function ImagePicker({
  label,
  folder,
  value,
  onChange,
}: {
  label: string;
  folder: ImageFolder;
  value?: UploadedImage;
  onChange: (image: UploadedImage | undefined) => void;
}) {
  const { adapter } = useData();
  const inputId = useId();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const choose = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    try {
      setStatus("Resizing…");
      const prepared = await prepareImage(file, {
        maxEdge: folder === "registry-items" ? 1200 : 1600,
      });
      setStatus("Uploading…");
      onChange(await adapter.uploadImage(folder, prepared.blob));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not upload that photo.");
    } finally {
      setStatus("");
    }
  };

  return (
    <div className="field-wrap image-picker">
      <span>{label}</span>
      {value && <StoredImage className="image-preview" path={value.path} url={value.url} alt="" />}
      <div className="button-row">
        <label className={`button ${status ? "is-busy" : ""}`} htmlFor={inputId}>
          {status || (value ? "Replace photo" : "Choose photo")}
        </label>
        <input
          id={inputId}
          className="visually-hidden"
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          onChange={choose}
          disabled={Boolean(status)}
        />
        {value && !status && (
          <button className="text-button danger" type="button" onClick={() => onChange(undefined)}>
            Remove photo
          </button>
        )}
      </div>
      <small className="field-hint">
        Resized in your browser. Camera and location details are removed before upload.
      </small>
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
