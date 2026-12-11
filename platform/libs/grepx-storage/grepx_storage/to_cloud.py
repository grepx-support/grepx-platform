# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Move a product's files (photos, attachments, pictures) from this server's disk to S3-compatible cloud storage.

    python -m grepx_storage.to_cloud            # with S3_BUCKET, S3_ENDPOINT_URL, S3_REGION, S3_ACCESS_KEY, S3_SECRET_KEY set

Copies every file under data/uploads (or UPLOAD_DIR) to the bucket with the same keys, checks each one read back,
skips those already there, deletes nothing. Run it, then set MEDIA_STORAGE=s3 and restart: files still only on the
disk keep opening until you set MEDIA_LOCAL_FALLBACK=off. Safe to run again (e.g. once more after the switch)."""
import sys

from .storage import LocalStorage, copy_all, local_root, s3_from_env


def main() -> int:
    root = local_root()
    print(f"from {root} to the bucket ...")
    out = copy_all(LocalStorage(root), s3_from_env())
    print(f"copied {out['copied']}, already there {out['already']}, failed {len(out['failed'])}")
    for key, why in out["failed"][:20]:
        print(f"  {key}: {why}")
    return 1 if out["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
