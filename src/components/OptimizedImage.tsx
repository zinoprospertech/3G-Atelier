import type { ImgHTMLAttributes } from "react";

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & {
  src: string;
};

function webpSet(src: string) {
  const match = src.match(/^\/images\/(p[1-8]|about|m[1-3])\.(?:png|jpg|jpeg)$/i);
  if (!match) return undefined;
  const name = match[1].toLowerCase();
  return [480, 800, 1100]
    .map((width) => `/images/optimized/${name}-${width}.webp ${width}w`)
    .join(", ");
}

export default function OptimizedImage({ src, alt, sizes, ...props }: Props) {
  const srcSet = webpSet(src);
  return (
    <picture>
      {srcSet && <source type="image/webp" srcSet={srcSet} sizes={sizes ?? "100vw"} />}
      <img src={src} alt={alt} sizes={sizes ?? "100vw"} {...props} />
    </picture>
  );
}
