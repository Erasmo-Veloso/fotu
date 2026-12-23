"""Convert a bounded HEIC/RAW input on stdin to a metadata-free JPEG on stdout."""

import io
import sys
import warnings

MAX_INPUT = 50 * 1024 * 1024
MAX_PIXELS = 100_000_000
MAX_EDGE = 3200
RAW_TYPES = {
    "image/x-adobe-dng", "image/x-canon-cr2", "image/x-canon-cr3",
    "image/x-nikon-nef", "image/x-sony-arw",
}
PREVIEW_TYPES = RAW_TYPES | {"image/heic", "image/heif"}


def make_preview(data: bytes, content_type: str) -> bytes:
    from PIL import Image, ImageOps

    if not data or len(data) > MAX_INPUT:
        raise ValueError("Invalid image size")
    if content_type in {"image/heic", "image/heif"}:
        import pillow_heif

        pillow_heif.register_heif_opener()
        Image.MAX_IMAGE_PIXELS = MAX_PIXELS
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as source:
                if source.format != "HEIF" or source.width * source.height > MAX_PIXELS:
                    raise ValueError("Invalid HEIF image")
                image = ImageOps.exif_transpose(source).convert("RGB")
    elif content_type in RAW_TYPES:
        import rawpy

        with rawpy.imread(io.BytesIO(data)) as raw:
            if raw.sizes.raw_width * raw.sizes.raw_height > MAX_PIXELS:
                raise ValueError("RAW image is too large")
            pixels = raw.postprocess(
                use_camera_wb=True, output_bps=8,
                half_size=raw.sizes.width * raw.sizes.height > 32_000_000,
            )
        image = Image.fromarray(pixels).convert("RGB")
    else:
        raise ValueError("Unsupported image type")
    image.thumbnail((MAX_EDGE, MAX_EDGE), Image.Resampling.LANCZOS)
    output = io.BytesIO()
    image.save(output, format="JPEG", quality=88, optimize=True)
    return output.getvalue()


def main() -> int:
    try:
        content_type = sys.argv[1]
        data = sys.stdin.buffer.read(MAX_INPUT + 1)
        sys.stdout.buffer.write(make_preview(data, content_type))
        return 0
    except ImportError:
        return 3
    except Exception:
        return 42


if __name__ == "__main__":
    sys.exit(main())
