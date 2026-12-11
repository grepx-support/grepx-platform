# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""grepx_storage — blob storage strategy (local disk or S3-compatible), shared by BFFs and media-service.

    store = storage_from_env()        # MEDIA_STORAGE=local|s3
    store.put("staging/ab.bin", data); store.get(key); store.delete(key); store.url(key)
"""
from .storage import FallbackStorage, LocalStorage, S3Storage, Storage, copy_all, local_root, s3_from_env, storage_from_env

__all__ = ["Storage", "LocalStorage", "S3Storage", "FallbackStorage", "storage_from_env", "copy_all", "local_root", "s3_from_env"]
