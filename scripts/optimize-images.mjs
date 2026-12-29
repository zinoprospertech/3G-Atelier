import { readdir, mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const imageDirectory = path.resolve("public/images");
const outputDirectory = path.join(imageDirectory, "optimized");
await mkdir(outputDirectory, { recursive: true });

const files = (await readdir(imageDirectory))
  .filter((file) => /^(?:p[1-8]\.png|about\.jpg|m[1-3]\.jpg)$/i.test(file));

for (const file of files) {
  const input = path.join(imageDirectory, file);
  const name = path.parse(file).name.toLowerCase();
  const metadata = await sharp(input).metadata();
  if (!metadata.width) throw new Error(`Could not read image dimensions: ${file}`);

  for (const width of [480, 800]) {
    const output = path.join(outputDirectory, `${name}-${width}.webp`);
    await sharp(input)
      .rotate()
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 66, effort: 6 })
      .toFile(output);
    const result = await sharp(output).metadata();
    console.log(`${file} -> ${path.basename(output)} (${result.width}px)`);
  }
}
