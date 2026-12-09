// Каталог картинок сайта. Источник — ../assets-optimized (этап А сжатия, те же пути, что в assets/)
// и src/assets/images (производные: кадрирование аватара и т. п.).
// Путь задаётся относительно assets/: 'visual/glinka/01.jpg', 'figma/image-c884f3ccc727.png'.
import type { ImageMetadata } from 'astro';

type Loader = () => Promise<ImageMetadata>;

const optimized = import.meta.glob<ImageMetadata>('../../../assets-optimized/**/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp}', {
  import: 'default',
});
const local = import.meta.glob<ImageMetadata>('../assets/images/**/*.{jpg,jpeg,png,webp}', { import: 'default' });

const OPT_PREFIX = '../../../assets-optimized/';
const LOCAL_PREFIX = '../assets/images/';

/** Загрузить метаданные картинки. `path` — от assets/ или 'local:<файл>' для src/assets/images. */
export function loadImage(path: string): Promise<ImageMetadata> {
  const loader: Loader | undefined = path.startsWith('local:')
    ? local[LOCAL_PREFIX + path.slice('local:'.length)]
    : optimized[OPT_PREFIX + path];
  if (!loader) throw new Error(`Картинка не найдена: ${path} (ищется в assets-optimized/ или src/assets/images/)`);
  return loader();
}

/** Есть ли картинка в каталоге */
export function hasImage(path: string): boolean {
  return path.startsWith('local:') ? LOCAL_PREFIX + path.slice(6) in local : OPT_PREFIX + path in optimized;
}
