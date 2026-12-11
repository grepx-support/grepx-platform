# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Storage strategy: one interface, local and S3 implementations, chosen by env."""
from __future__ import annotations

import os
from abc import ABC, abstractmethod
from pathlib import Path
from typing import Optional


class Storage(ABC):
    @abstractmethod
    def put(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> None: ...

    @abstractmethod
    def get(self, key: str) -> Optional[bytes]: ...

    @abstractmethod
    def delete(self, key: str) -> None: ...

    def url(self, key: str) -> Optional[str]:
        """Public URL when the backend serves files itself; None means 'serve through the BFF'."""
        return None


class LocalStorage(Storage):
    def __init__(self, root: str | Path):
        self.root = Path(root)

    def _path(self, key: str) -> Path:
        path = (self.root / key).resolve()
        if self.root.resolve() not in path.parents:
            raise ValueError("key escapes storage root")
        return path

    def put(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        path = self._path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def get(self, key: str) -> Optional[bytes]:
        path = self._path(key)
        return path.read_bytes() if path.exists() else None

    def delete(self, key: str) -> None:
        self._path(key).unlink(missing_ok=True)

    def exists(self, key: str) -> bool:
        return self._path(key).is_file()

    def keys(self, skip: tuple = ("staged/",)):
        """Every file kept here, as its key (staged uploads not yet kept are left out)."""
        if not self.root.is_dir():
            return
        for path in sorted(self.root.rglob("*")):
            if path.is_file():
                key = path.relative_to(self.root).as_posix()
                if not key.startswith(skip):
                    yield key


class S3Storage(Storage):
    def __init__(self, bucket: str, public_url: str = "", **client_kwargs):
        import boto3
        self.bucket, self.public_url = bucket, public_url.rstrip("/")
        self.s3 = boto3.client("s3", **{k: v for k, v in client_kwargs.items() if v})

    def put(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        self.s3.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)

    def get(self, key: str) -> Optional[bytes]:
        try:
            return self.s3.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except Exception:
            return None

    def delete(self, key: str) -> None:
        self.s3.delete_object(Bucket=self.bucket, Key=key)

    def exists(self, key: str) -> bool:
        try:
            self.s3.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception:
            return False

    def url(self, key: str) -> Optional[str]:
        return f"{self.public_url}/{key}" if self.public_url else None


class FallbackStorage(Storage):
    """The cloud first, the server's own disk second - while files move to the cloud (or when some never did): a read
    tries the cloud, then the old local copy; new files go to the cloud; a delete removes both. So switching to the
    cloud never loses a photo, even before every old file was copied."""

    def __init__(self, primary: Storage, old: Storage):
        self.primary, self.old = primary, old

    def put(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> None:
        self.primary.put(key, data, content_type)

    def get(self, key: str) -> Optional[bytes]:
        data = self.primary.get(key)
        return data if data is not None else self.old.get(key)

    def delete(self, key: str) -> None:
        self.primary.delete(key)
        self.old.delete(key)

    def url(self, key: str) -> Optional[str]:
        return self.primary.url(key)


def local_root() -> str:
    from grepx_config import workspace_root
    return os.environ.get("UPLOAD_DIR") or str(workspace_root() / "data" / "uploads")


def s3_from_env() -> "S3Storage":
    return S3Storage(os.environ["S3_BUCKET"], os.environ.get("S3_PUBLIC_URL", ""),
                     endpoint_url=os.environ.get("S3_ENDPOINT_URL"), region_name=os.environ.get("S3_REGION"),
                     aws_access_key_id=os.environ.get("S3_ACCESS_KEY"), aws_secret_access_key=os.environ.get("S3_SECRET_KEY"))


def storage_from_env() -> Storage:
    """MEDIA_STORAGE=local (default: data/uploads on this server, or UPLOAD_DIR) or s3 (any S3-compatible store - AWS S3,
    Cloudflare R2, Backblaze B2, Wasabi, MinIO - with S3_BUCKET, S3_ENDPOINT_URL, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY).
    With s3, files still on this server's disk keep opening (FallbackStorage) unless MEDIA_LOCAL_FALLBACK=off."""
    if os.environ.get("MEDIA_STORAGE", "local") == "s3":
        cloud, root = s3_from_env(), local_root()
        if os.environ.get("MEDIA_LOCAL_FALLBACK", "on") != "off" and Path(root).is_dir():
            return FallbackStorage(cloud, LocalStorage(root))
        return cloud
    return LocalStorage(local_root())


def copy_all(src: "LocalStorage", dst: Storage, report=print) -> dict:
    """Copy every kept file from this server's disk to another store (the cloud), under the same keys - so the records
    pointing at them keep working. Files already there are skipped; nothing is deleted. Safe to run again."""
    import mimetypes
    out = {"copied": 0, "already": 0, "failed": []}
    for key in src.keys():
        try:
            if getattr(dst, "exists", None) and dst.exists(key):
                out["already"] += 1
                continue
            data = src.get(key)
            dst.put(key, data, mimetypes.guess_type(key)[0] or "application/octet-stream")
            if dst.get(key) != data:
                raise IOError("read back differs")
            out["copied"] += 1
            if out["copied"] % 100 == 0:
                report(f"  {out['copied']} copied ...")
        except Exception as exc:                       # one bad file does not stop the rest
            out["failed"].append((key, str(exc)))
    return out
