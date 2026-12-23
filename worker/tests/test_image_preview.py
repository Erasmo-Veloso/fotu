import io

import pytest

from fotu_worker.image_preview import make_preview


def test_heif_preview_is_jpeg_without_exif():
    image_module = pytest.importorskip("PIL.Image")
    heif = pytest.importorskip("pillow_heif")
    heif.register_heif_opener()
    source = image_module.new("RGB", (80, 40), "blue")
    encoded = io.BytesIO()
    source.save(encoded, format="HEIF")
    preview = make_preview(encoded.getvalue(), "image/heic")
    with image_module.open(io.BytesIO(preview)) as decoded:
        assert decoded.format == "JPEG"
        assert decoded.size == (80, 40)
        assert not decoded.getexif()


def test_rejects_invalid_and_unsupported_images():
    pytest.importorskip("PIL.Image")
    with pytest.raises(ValueError):
        make_preview(b"", "image/heic")
    with pytest.raises(ValueError):
        make_preview(b"invalid", "image/unknown")
