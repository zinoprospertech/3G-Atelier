import { useEffect, useState, type ChangeEvent } from "react";
import { ImagePlus } from "lucide-react";

type UploadPermission = "site_info" | "pages_navigation" | "catalog" | "gallery" | "seo";

export default function ImageUploadField({
  label,
  value,
  permission,
  description,
  wide = false,
  maxLength = 2000,
  onChange,
}: {
  label: string;
  value: string;
  permission: UploadPermission;
  description: string;
  wide?: boolean;
  maxLength?: number;
  onChange: (value: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [imageError, setImageError] = useState(false);

  useEffect(() => setImageError(false), [value]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setMessage("Choose a JPEG, PNG, or WebP image.");
      input.value = "";
      return;
    }
    if (file.size < 1 || file.size > 1024 * 1024) {
      setMessage("Images must be between 1 byte and 1 MB.");
      input.value = "";
      return;
    }

    setBusy(true);
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(`/api/admin/media?permission=${permission}`, {
        method: "POST",
        headers: { accept: "application/json" },
        body: form,
      });
      let result: { url?: string; message?: string };
      try {
        result = await response.json() as typeof result;
      } catch {
        throw new Error(`Image upload failed with HTTP ${response.status}.`);
      }
      if (!response.ok) {
        throw new Error(result.message || `Image upload failed with HTTP ${response.status}.`);
      }
      if (!result.url) throw new Error("The uploaded image URL was not returned.");
      onChange(result.url);
      setMessage("Image uploaded and added to this draft.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not upload this image.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }

  return (
    <div className={`cms-image-field${wide ? " cms-field-wide" : ""}`}>
      <label className="cms-field-label">
        {label}
        <input
          className="cms-input"
          type="text"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="/images/photo.jpg or https://…"
          maxLength={maxLength}
          required
        />
      </label>
      <p className="cms-field-help">{description}</p>
      <div className="cms-image-field-controls">
        <label className="cms-secondary-button">
          <ImagePlus size={16} />
          {busy ? "Uploading…" : "Upload image"}
          <input
            aria-label={`Upload ${label.toLowerCase()}`}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => void upload(event)}
            disabled={busy}
          />
        </label>
        {value && !imageError && (
          <img
            className="cms-image-field-preview"
            src={value}
            alt={`${label} preview`}
            loading="lazy"
            onError={() => setImageError(true)}
          />
        )}
      </div>
      {message && <p className="cms-field-help" role="status">{message}</p>}
    </div>
  );
}
